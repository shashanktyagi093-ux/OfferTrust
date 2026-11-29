import { PageHeader, EmptyState, SectionTitle, Stat } from "@/components/ui";
import { primaryMembership, requireUser } from "@/lib/auth";
import {
  getOrganization,
  listDocumentsForOrg,
  listMembersForOrg,
} from "@/lib/queries";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Hiring team - OfferTrust",
};

export default async function HrHome() {
  const user = await requireUser(["HR"]);
  const membership = primaryMembership(user);
  const org = membership ? getOrganization(membership.org_id) : undefined;

  if (!membership || !org) {
    return (
      <div className="space-y-8">
        <PageHeader
          eyebrow="Hiring team"
          title="No organization membership"
          description="This account is not attached to an organization, so it has no letters in scope."
        />
        <EmptyState
          title="Nothing to show yet"
          body="Ask a platform admin to attach this account to an approved organization."
        />
      </div>
    );
  }

  const documents = listDocumentsForOrg(org.id);
  const members = listMembersForOrg(org.id);
  const issuers = members.filter((member) => member.is_authorized_issuer === 1);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Hiring team workspace"
        title={org.name}
        description="Letters your organization issued, and the boundary that keeps other companies out of them."
        actions={
          <>
            <span
              className={
                org.approval_status === "APPROVED"
                  ? "ot-pill-ok"
                  : org.approval_status === "PENDING"
                    ? "ot-pill-warn"
                    : "ot-pill-neutral"
              }
            >
              <span className="size-1.5 rounded-full bg-current" />
              {org.approval_status === "APPROVED"
                ? "Organization approved"
                : org.approval_status === "PENDING"
                  ? "Approval pending"
                  : "Suspended"}
            </span>
            {membership.is_authorized_issuer ? (
              <span className="ot-pill-neutral">Authorized issuer</span>
            ) : (
              <span className="ot-pill-neutral">Recruiter seat</span>
            )}
          </>
        }
      />

      {org.approval_status !== "APPROVED" ? (
        <div className="rounded-xl border border-warn/25 bg-warn-soft px-4 py-3 text-[12.5px] leading-relaxed text-warn">
          This organization is not approved yet. It can read its own records,
          but official issuance stays locked until a platform admin approves it
          in Phase 2.
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="Letters in scope" value={documents.length} hint="Your organization only" />
        <Stat label="Authorized issuers" value={issuers.length} hint="Can publish versions" />
        <Stat label="Review queue" value={0} hint="Candidate uploads, Phase 3" />
        <Stat label="Company B documents" value={0} hint="Never visible here" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_0.85fr]">
        <section>
          <SectionTitle
            id="letters"
            title="Letters issued by this organization"
            hint={`${documents.length} record${documents.length === 1 ? "" : "s"}`}
          />

          {documents.length === 0 ? (
            <EmptyState
              title="No letters yet"
              body="Official issuance arrives in Phase 2. This queue will fill with the letters your HR team publishes."
            />
          ) : (
            <ul className="space-y-2.5">
              {documents.map((document) => (
                <li key={document.id} className="ot-card p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="ot-mono text-[11px] text-muted">
                        {document.reference ?? "Unlinked"} · {document.filename}
                      </p>
                      <h3 className="mt-1 text-[14.5px] font-semibold">
                        {document.owner_name}
                      </h3>
                      <p className="mt-0.5 text-[12px] text-muted">
                        SHA-256{" "}
                        <span className="ot-mono">
                          {document.sha256.slice(0, 16)}…
                        </span>
                      </p>
                    </div>
                    <a
                      href={`/api/documents/${document.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="ot-btn-ghost"
                    >
                      Open letter <span aria-hidden>↗</span>
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6">
            <SectionTitle title="Review queue" hint="Phase 3" />
            <EmptyState
              title="No candidate submissions to review"
              body="When a candidate uploads a letter naming your company, it lands here for a side-by-side check against your official record."
              note="Pending verification · not yet implemented"
            />
          </div>
        </section>

        <aside className="space-y-4">
          <div className="ot-card p-4">
            <p className="ot-label">Organization</p>
            <dl className="mt-2 space-y-0">
              {[
                ["Legal name", org.name],
                ["Slug", org.slug],
                ["Website", org.website?.replace("https://", "") ?? "Not recorded"],
                ["Approval", org.approval_status],
                ["Your seat", membership.org_role],
                ["Issuer rights", membership.is_authorized_issuer ? "Yes" : "No"],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-baseline justify-between gap-3 border-b border-line py-2 text-[12px] last:border-b-0"
                >
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-right font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="ot-card p-4">
            <p className="ot-label">Team</p>
            <ul className="mt-2 space-y-2">
              {members.map((member) => (
                <li key={member.id} className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[12.5px] font-medium">{member.name}</p>
                    <p className="text-[11px] text-muted">{member.org_role}</p>
                  </div>
                  {member.is_authorized_issuer ? (
                    <span className="ot-pill-ok">Issuer</span>
                  ) : (
                    <span className="ot-pill-neutral">Read only</span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="ot-card bg-paper/70 p-4">
            <p className="ot-label">Isolation check</p>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              Zephyr Systems is a separate organization. Daniel Vaz at Zephyr
              receives a <span className="ot-mono text-ink">403</span> when
              requesting the Nexora letter, even though he is a valid signed-in
              recruiter.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
