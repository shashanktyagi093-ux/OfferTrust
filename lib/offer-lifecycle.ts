import { appendAudit } from "./audit";
import { getDb, transaction } from "./db";
import { createNotification, notifyOrgMembers } from "./notifications";
import { nowIso } from "./time";
import type { OfferStatus, SessionUser } from "./types";

export type StatusUpdateFailureCode =
  | "NOT_FOUND"
  | "NOT_AUTHORIZED"
  | "INVALID_TRANSITION"
  | "INVALID_VERSION";

export type StatusUpdateResult =
  | { ok: true; status: OfferStatus; acceptedVersionId: string | null }
  | { ok: false; code: StatusUpdateFailureCode; message: string };

/**
 * Transitions an official offer through its lifecycle state machine while enforcing
 * role-specific transition rules and pinning candidate acceptance to a specific version.
 */
export function updateOfferStatus(
  actor: SessionUser,
  input: { offerId: string; nextStatus: OfferStatus; versionId?: string | null },
): StatusUpdateResult {
  const db = getDb();
  const offer = db
    .prepare(
      `SELECT o.id, o.org_id, o.candidate_user_id, o.reference, o.status,
              o.current_version_id, o.accepted_version_id,
              org.name AS org_name, u.name AS candidate_name
         FROM offers o
         JOIN organizations org ON org.id = o.org_id
         JOIN users u ON u.id = o.candidate_user_id
        WHERE o.id = ?`,
    )
    .get(input.offerId) as
    | {
        id: string;
        org_id: string;
        candidate_user_id: string;
        reference: string;
        status: string;
        current_version_id: string | null;
        accepted_version_id: string | null;
        org_name: string;
        candidate_name: string;
      }
    | undefined;

  if (!offer) {
    return { ok: false, code: "NOT_FOUND", message: "Offer not found." };
  }

  const isCandidateOwner =
    actor.platform_role === "CANDIDATE" && offer.candidate_user_id === actor.id;
  const hrMembership = actor.memberships.find(
    (m) =>
      m.org_id === offer.org_id &&
      (m.org_role === "HR" || m.org_role === "ADMIN") &&
      m.approval_status === "APPROVED",
  );
  const isIssuingHr = actor.platform_role === "HR" && Boolean(hrMembership);

  if (!isCandidateOwner && !isIssuingHr) {
    return {
      ok: false,
      code: "NOT_AUTHORIZED",
      message: "You are not authorized to update this offer's status.",
    };
  }

  const current = offer.status as OfferStatus;
  const next = input.nextStatus;

  if (isCandidateOwner) {
    const allowed =
      (current === "OFFERED" && (next === "ACCEPTED" || next === "DECLINED")) ||
      (current === "ACCEPTED" && next === "WITHDRAWN");
    if (!allowed) {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        message: `Candidates cannot move an offer from ${current} to ${next}.`,
      };
    }
  } else {
    const allowed =
      (current === "OFFERED" && next === "WITHDRAWN") ||
      (current === "ACCEPTED" && next === "JOINED");
    if (!allowed) {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        message: `HR cannot move an offer from ${current} to ${next}.`,
      };
    }
  }

  let acceptedVersionId = offer.accepted_version_id;
  let acceptedVersionNo: number | null = null;
  if (next === "ACCEPTED") {
    const targetVersionId = input.versionId?.trim() || offer.current_version_id;
    if (!targetVersionId) {
      return {
        ok: false,
        code: "INVALID_VERSION",
        message: "No published version is available to accept.",
      };
    }
    const ver = db
      .prepare("SELECT id, version_no FROM offer_versions WHERE id = ? AND offer_id = ?")
      .get(targetVersionId, offer.id) as { id: string; version_no: number } | undefined;
    if (!ver) {
      return {
        ok: false,
        code: "INVALID_VERSION",
        message: "That version does not belong to this offer.",
      };
    }
    acceptedVersionId = ver.id;
    acceptedVersionNo = ver.version_no;
  }

  const now = nowIso();
  transaction(db, () => {
    db.prepare(
      `UPDATE offers
          SET status = ?,
              candidate_response = ?,
              accepted_version_id = ?,
              response_updated_at = ?,
              updated_at = ?
        WHERE id = ?`,
    ).run(next, next, acceptedVersionId, now, now, offer.id);

    appendAudit(db, {
      actorUserId: actor.id,
      actorRole: actor.platform_role,
      action: "OFFER_STATUS_UPDATED",
      entityType: "offer",
      entityId: offer.id,
      payload: {
        reference: offer.reference,
        from: current,
        to: next,
        acceptedVersionId,
        acceptedVersionNo,
      },
    });

    if (isCandidateOwner) {
      const versionLabel = acceptedVersionNo ? ` (v${acceptedVersionNo})` : "";
      notifyOrgMembers(
        db,
        offer.org_id,
        {
          type: "OFFER_STATUS",
          title: `${offer.reference} marked ${next}${versionLabel}`,
          body: `${offer.candidate_name} updated ${offer.reference} to ${next}${versionLabel}.`,
          link: `/hr/offers/${offer.id}`,
          createdAt: now,
        },
        true,
      );
    } else {
      createNotification(db, offer.candidate_user_id, {
        type: "OFFER_STATUS",
        title: `${offer.reference} marked ${next}`,
        body: `${offer.org_name} updated ${offer.reference} to ${next}.`,
        link: `/app/offers/${offer.id}`,
        createdAt: now,
      });
    }
  });

  return { ok: true, status: next, acceptedVersionId };
}
