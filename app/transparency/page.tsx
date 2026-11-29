import { TransparencyDashboard } from "@/components/transparency-dashboard";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getTransparencyAnalytics, MIN_GROUP_SIZE } from "@/lib/transparency";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Package benchmarks - OfferTrust",
};

export default async function TransparencyPage() {
  await requireUser(["CANDIDATE", "HR", "ADMIN", "COORDINATOR"]);
  const analytics = getTransparencyAnalytics();

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Transparency dashboard"
        title="Verified package benchmarks"
        description={`Aggregate compensation analytics across approved companies and roles. Groups with fewer than ${MIN_GROUP_SIZE} verified offers are suppressed so no individual candidate's salary can be inferred.`}
      />

      <TransparencyDashboard
        analytics={analytics}
        minGroupSize={MIN_GROUP_SIZE}
      />
    </div>
  );
}
