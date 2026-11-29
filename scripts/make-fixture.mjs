// Generates the harmless Phase 1 fixture letter as a real, text-bearing PDF.
// Deterministic output so the SHA-256 stays stable across machines.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const force = process.argv.includes("--force");
const outDir = path.join(process.cwd(), "fixtures");
const outFile = path.join(outDir, "OT-001-v1.pdf");

if (existsSync(outFile) && !force) {
  console.log(`fixture already present: ${outFile}`);
  process.exit(0);
}

const doc = await PDFDocument.create();
doc.setTitle("Offer of Employment - OT-001");
doc.setAuthor("Nexora Labs Private Limited");
doc.setSubject("Fictional demo offer letter for OfferTrust");
doc.setCreationDate(new Date("2026-11-12T09:30:00Z"));
doc.setModificationDate(new Date("2026-11-12T09:30:00Z"));

const page = doc.addPage([595.28, 841.89]);
const { width, height } = page.getSize();
const regular = await doc.embedFont(StandardFonts.Helvetica);
const bold = await doc.embedFont(StandardFonts.HelveticaBold);

const ink = rgb(0.086, 0.102, 0.114);
const muted = rgb(0.373, 0.42, 0.439);
const accent = rgb(0.051, 0.416, 0.357);
const rule = rgb(0.898, 0.886, 0.851);

let y = height - 64;
const left = 56;

const text = (value, { size = 10.5, font = regular, color = ink, gap = 16 } = {}) => {
  page.drawText(value, { x: left, y, size, font, color });
  y -= gap;
};

page.drawRectangle({ x: left, y: y - 4, width: 26, height: 4, color: accent });
y -= 26;

text("NEXORA LABS PRIVATE LIMITED", { size: 9, font: bold, color: muted, gap: 30 });
text("Offer of Employment", { size: 26, font: bold, gap: 10 });
text("Private and confidential - issued through OfferTrust", {
  size: 9.5,
  color: muted,
  gap: 34,
});

page.drawLine({
  start: { x: left, y },
  end: { x: width - left, y },
  thickness: 0.8,
  color: rule,
});
y -= 28;

const field = (label, value) => {
  page.drawText(label, { x: left, y, size: 8.5, font: bold, color: muted });
  page.drawText(value, { x: left + 132, y, size: 11, font: regular, color: ink });
  y -= 20;
};

field("Reference", "OT-001");
field("Issued", "12 November 2026");
field("Candidate", "Aisha Rahman");
field("Role", "Software Engineer (SDE-1)");
field("Location", "Bengaluru, India");
field("Employment type", "Full-time, permanent");
field("Currency", "INR");
field("Pay period", "Annual");

y -= 10;
page.drawLine({
  start: { x: left, y },
  end: { x: width - left, y },
  thickness: 0.8,
  color: rule,
});
y -= 26;

text("Compensation", { size: 8.5, font: bold, color: muted, gap: 22 });
field("Fixed pay", "INR 10,00,000");
field("Variable pay (up to)", "INR 2,00,000");
field("Total CTC", "INR 12,00,000");

y -= 12;
page.drawLine({
  start: { x: left, y },
  end: { x: width - left, y },
  thickness: 0.8,
  color: rule,
});
y -= 26;

field("Joining date", "1 February 2027");
field("Reporting to", "Engineering Manager, Platform");

y -= 14;
text(
  "This offer is issued by Nexora Labs Private Limited and is valid only when verified",
  { size: 9.5, color: muted, gap: 14 },
);
text("in OfferTrust. The detailed salary structure is set out in Annexure A.", {
  size: 9.5,
  color: muted,
  gap: 30,
});

text("Authorised signatory", { size: 9.5, font: bold, gap: 16 });
text("Priya Menon, People Operations", { size: 9.5, color: muted, gap: 16 });

page.drawText("Fictional document generated for the OfferTrust hackathon demo.", {
  x: left,
  y: 48,
  size: 8,
  font: regular,
  color: muted,
});

mkdirSync(outDir, { recursive: true });
const bytes = await doc.save({ useObjectStreams: false });
writeFileSync(outFile, bytes);
console.log(`wrote ${outFile} (${bytes.byteLength} bytes)`);
