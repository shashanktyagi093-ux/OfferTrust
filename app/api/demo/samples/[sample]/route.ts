import { createDemoSample, DEMO_SAMPLES } from "@/lib/demo-samples";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ sample: string }> }) {
  const { sample } = await params;
  const fixture = DEMO_SAMPLES.find((item) => item.id === sample);
  if (!fixture) return new Response("Sample not found", { status: 404 });
  const bytes = await createDemoSample(fixture.id);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fixture.filename}"`,
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
