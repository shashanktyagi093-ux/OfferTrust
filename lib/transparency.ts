import { getDb } from "./db";
import { formatPaise } from "./money";

export const MIN_GROUP_SIZE = 2;

export interface CompensationBenchmarkRow {
  org_name: string;
  role_title: string;
  offer_count: number;
  suppressed: boolean;
  min_ctc: string | null;
  avg_ctc: string | null;
  max_ctc: string | null;
  avg_fixed_ctc: string | null;
  avg_variable_ctc: string | null;
  min_ctc_paise: number | null;
  avg_ctc_paise: number | null;
  max_ctc_paise: number | null;
  avg_fixed_paise: number | null;
  avg_variable_paise: number | null;
}

export interface TransparencyAnalytics {
  benchmarks: CompensationBenchmarkRow[];
  totalApprovedOffers: number;
  approvedCompaniesCount: number;
  overallAvgCtc: string | null;
  statusDistribution: Array<{ status: string; count: number }>;
  verificationHealth: {
    verified: number;
    pending: number;
    rejected: number;
    expired: number;
    duplicates: number;
  };
  fraudStats: {
    totalReports: number;
    blacklistedCount: number;
    fraudCatchRatePct: number;
    verificationCompletionPct: number;
  };
}

/**
 * Transparency Dashboard aggregate query.
 * Enforces MIN_GROUP_SIZE suppression so no individual candidate's
 * compensation can ever be inferred from a 1-person bucket.
 */
export function listCompensationBenchmarks(): CompensationBenchmarkRow[] {
  const rows = getDb()
    .prepare(
      `SELECT org.name AS org_name,
              v.role_title,
              COUNT(DISTINCT o.id) AS offer_count,
              MIN(v.ctc_total_paise) AS min_ctc_paise,
              CAST(ROUND(AVG(v.ctc_total_paise)) AS INTEGER) AS avg_ctc_paise,
              MAX(v.ctc_total_paise) AS max_ctc_paise,
              CAST(ROUND(AVG(v.fixed_pay_paise)) AS INTEGER) AS avg_fixed_paise,
              CAST(ROUND(AVG(v.variable_pay_paise)) AS INTEGER) AS avg_variable_paise
         FROM offers o
         JOIN organizations org ON org.id = o.org_id
         JOIN offer_versions v ON v.id = o.current_version_id
        WHERE org.approval_status = 'APPROVED'
        GROUP BY org.name, v.role_title
        ORDER BY offer_count DESC, org.name ASC, v.role_title ASC`,
    )
    .all() as Array<{
    org_name: string;
    role_title: string;
    offer_count: number;
    min_ctc_paise: number;
    avg_ctc_paise: number;
    max_ctc_paise: number;
    avg_fixed_paise: number;
    avg_variable_paise: number;
  }>;

  return rows.map((row) => {
    const suppressed = row.offer_count < MIN_GROUP_SIZE;
    return {
      org_name: row.org_name,
      role_title: row.role_title,
      offer_count: row.offer_count,
      suppressed,
      min_ctc: suppressed ? null : formatPaise(row.min_ctc_paise),
      avg_ctc: suppressed ? null : formatPaise(row.avg_ctc_paise),
      max_ctc: suppressed ? null : formatPaise(row.max_ctc_paise),
      avg_fixed_ctc: suppressed ? null : formatPaise(row.avg_fixed_paise),
      avg_variable_ctc: suppressed ? null : formatPaise(row.avg_variable_paise),
      min_ctc_paise: suppressed ? null : row.min_ctc_paise,
      avg_ctc_paise: suppressed ? null : row.avg_ctc_paise,
      max_ctc_paise: suppressed ? null : row.max_ctc_paise,
      avg_fixed_paise: suppressed ? null : row.avg_fixed_paise,
      avg_variable_paise: suppressed ? null : row.avg_variable_paise,
    };
  });
}

export function getTransparencyAnalytics(): TransparencyAnalytics {
  const db = getDb();
  const benchmarks = listCompensationBenchmarks();

  const aggRow = db
    .prepare(
      `SELECT COUNT(DISTINCT o.id) AS total_offers,
              COUNT(DISTINCT org.id) AS total_orgs,
              CAST(ROUND(AVG(v.ctc_total_paise)) AS INTEGER) AS avg_ctc_paise
         FROM offers o
         JOIN organizations org ON org.id = o.org_id
         JOIN offer_versions v ON v.id = o.current_version_id
        WHERE org.approval_status = 'APPROVED'`,
    )
    .get() as {
    total_offers: number;
    total_orgs: number;
    avg_ctc_paise: number | null;
  };

  const statusRows = db
    .prepare(
      `SELECT o.status, COUNT(*) AS count
         FROM offers o
         JOIN organizations org ON org.id = o.org_id
        WHERE org.approval_status = 'APPROVED'
        GROUP BY o.status`,
    )
    .all() as Array<{ status: string; count: number }>;

  const statusMap = new Map(statusRows.map((r) => [r.status, r.count]));
  const statusDistribution = [
    "OFFERED",
    "ACCEPTED",
    "JOINED",
    "DECLINED",
    "WITHDRAWN",
  ].map((status) => ({
    status,
    count: statusMap.get(status) ?? 0,
  }));

  const verRows = db
    .prepare(
      `SELECT verification_status,
              COUNT(*) AS count,
              SUM(CASE WHEN is_duplicate = 1 THEN 1 ELSE 0 END) AS dup_count
         FROM candidate_submissions
        GROUP BY verification_status`,
    )
    .all() as Array<{
    verification_status: string;
    count: number;
    dup_count: number;
  }>;

  const verMap = new Map(verRows.map((r) => [r.verification_status, r.count]));
  const duplicates = verRows.reduce((acc, r) => acc + (r.dup_count ?? 0), 0);
  const verifiedCount = verMap.get("VERIFIED") ?? 0;
  const pendingCount = verMap.get("PENDING_VERIFICATION") ?? 0;
  const rejectedCount = verMap.get("REJECTED") ?? 0;
  const expiredCount = verMap.get("EXPIRED") ?? 0;
  const totalSubmissions =
    verifiedCount + pendingCount + rejectedCount + expiredCount;

  const reportStats = db
    .prepare("SELECT COUNT(*) AS count FROM fraud_reports")
    .get() as { count: number };
  const blacklistStats = db
    .prepare(
      "SELECT COUNT(*) AS count FROM blacklist_entries WHERE status = 'ACTIVE'",
    )
    .get() as { count: number };

  const caughtSignals = rejectedCount + duplicates;
  const fraudCatchRatePct =
    totalSubmissions > 0
      ? Math.min(100, Math.round((caughtSignals / totalSubmissions) * 100))
      : 0;
  const verificationCompletionPct =
    totalSubmissions > 0
      ? Math.round(
          ((verifiedCount + rejectedCount + expiredCount) / totalSubmissions) *
            100,
        )
      : 0;

  return {
    benchmarks,
    totalApprovedOffers: aggRow.total_offers ?? 0,
    approvedCompaniesCount: aggRow.total_orgs ?? 0,
    overallAvgCtc:
      (aggRow.total_offers ?? 0) >= MIN_GROUP_SIZE && aggRow.avg_ctc_paise
        ? formatPaise(aggRow.avg_ctc_paise)
        : null,
    statusDistribution,
    verificationHealth: {
      verified: verifiedCount,
      pending: pendingCount,
      rejected: rejectedCount,
      expired: expiredCount,
      duplicates,
    },
    fraudStats: {
      totalReports: reportStats.count ?? 0,
      blacklistedCount: blacklistStats.count ?? 0,
      fraudCatchRatePct,
      verificationCompletionPct,
    },
  };
}
