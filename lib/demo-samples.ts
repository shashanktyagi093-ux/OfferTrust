import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export const DEMO_SAMPLES = [
  { id: "original", filename: "OT-001-v1.pdf", title: "Original offer", detail: "INR 10 lakh fixed + up to INR 2 lakh variable. Joins 1 February 2027.", outcome: "Matches the published v1 terms." },
  { id: "altered", filename: "OT-001-altered.pdf", title: "Changed pay split", detail: "INR 12 lakh fixed + zero variable. The headline CTC stays INR 12 lakh.", outcome: "Fixed and variable pay differ from the issuer record." },
  { id: "revision", filename: "OT-001-v2.pdf", title: "Revision sample", detail: "Original pay split. Joining moves to 15 February 2027.", outcome: "Matches v2 after the issuer publishes that revision." },
  { id: "missing", filename: "OT-001-missing-annexure.pdf", title: "Missing salary annexure", detail: "Salary details refer to Annexure A. The annexure is absent.", outcome: "Salary stays unknown and needs evidence." },
] as const;

export type DemoSampleId = (typeof DEMO_SAMPLES)[number]["id"];

// These public files contain only fixed fictional demo data.
export async function createDemoSample(id: DemoSampleId): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`OfferTrust fictional sample - ${id}`);
  doc.setAuthor("Nexora Labs Private Limited (fictional)");
  doc.setCreationDate(new Date("2026-11-12T09:30:00Z"));
  doc.setModificationDate(new Date("2026-11-12T09:30:00Z"));
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595.28, 841.89]);
  let y = 780;
  const line = (value: string, heading = false) => {
    page.drawText(value, { x: 48, y, size: heading ? 17 : 11, font: heading ? bold : regular, color: rgb(0.12, 0.1, 0.2) });
    y -= heading ? 32 : 24;
  };
  line("Nexora Labs Private Limited", true);
  line("Offer of employment", true);
  line("Reference: OT-001");
  line("Candidate: Aisha Rahman");
  line("Role: Software Engineer (SDE-1)");
  line("Location: Bengaluru, India");
  line("Currency: INR");
  line("Pay period: Annual");
  line(`Joining date: ${id === "revision" ? "15" : "1"} February 2027`);
  if (id === "missing") {
    line("Compensation is detailed in Annexure A.");
    line("Annexure A is absent from this sample.");
  } else {
    line(`Fixed pay: INR ${id === "altered" ? "12,00,000" : "10,00,000"}`);
    line(`Variable pay (up to): INR ${id === "altered" ? "0" : "2,00,000"}`);
    line("Total CTC: INR 12,00,000");
    line("Variable pay depends on performance and is not guaranteed.");
  }
  y -= 16;
  line("Authorised signatory: Priya Menon, People Operations");
  page.drawText("Fictional OfferTrust demo sample. Issuer review establishes its status.", {
    x: 48, y: 45, size: 9, font: regular, color: rgb(0.4, 0.38, 0.45),
  });
  return doc.save({ useObjectStreams: false });
}
