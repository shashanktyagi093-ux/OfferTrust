import { PageHeader, SectionTitle, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listOrganizations, platformStats } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Platform admin - OfferTrust",
};

function approvalPill(status: string) {
  if (status === "APPROVED") return "ot-pill-ok";
  if (status === "PENDING") return "ot-pill-warn";
  return "ot-pill-neutral";
}

export default async function AdminHome() {
  await requireUser(["ADMIN"]);
  const organizations = listOrganizations();
  const stats = platformStats();

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Platform admin"
        title="Organization registry"
        description="Who is allowed to issue offers at all. Approval actions and issuer provisioning arrive in Phase 2 - this page is the read model they will write to."
      />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="Organizations" value={stats.organizations} hint={`${stats.approvedOrganizations} approved`} />
        <Stat label="Pending approvals" value={stats.pendingOrganizations} hint="Queue for Phase 2" />
        <Stat label="Offer records" value={stats.offers} hint="Issuer-confirmed" />
        <Stat label="Private documents" value={stats.documents} hint="Not publicly reachable" />
      </div>

      <section>
        <SectionTitle
          title="Organizations"
          hint="Pending first, then approved"
        />

        <div className="space-y-2.5">
          {organizations.map((organization) => (
            <article key={organization.id} className="ot-card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-[15px] font-semibold">{organization.name}</h3>
                    <span className={approvalPill(organization.approval_status)}>
                      {organization.approval_status}
                    </span>
                  </div>
                  <p className="ot-mono mt-1 text-[11px] text-muted">
                    {organization.slug} · {organization.website?.replace("https://", "") ?? "no website"}
                  </p>
                </div>

                <dl className="flex gap-5 text-right">
                  {[
                    ["Members", organization.member_count],
                    ["Issuers", organization.issuer_count],
                    ["Offers", organization.offer_count],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-[10.5px] tracking-wide text-muted uppercase">
                        {label}
                      </dt>
                      <dd className="font-serif text-lg leading-tight font-semibold">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              {organization.approval_status === "PENDING" ? (
                <p className="mt-3 border-t border-line pt-3 text-[12px] text-muted">
                  Cannot issue official offers. Issuance stays disabled until an
                  admin records a decision.
                </p>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      <div className="ot-card bg-paper/70 p-4 text-[12.5px] leading-relaxed text-muted">
        <span className="font-medium text-ink">Privacy note.</span> Platform
        admins can see organization records, but not candidate letters. Reading a
        document always requires ownership or an HR seat in the issuing
        organization - and every such read will be written to the audit trail in
        Phase 5.
      </div>
    </div>
  );
}
