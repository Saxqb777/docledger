/**
 * Generates a realistic 3-page sample invoice PDF using pdf-lib (pure JS, no
 * native deps). The output lives at samples/sample-invoice.pdf and is also
 * copied to public/sample-invoice.pdf so the DropZone "Process sample" button
 * can fetch it from the static web root.
 *
 * Usage:  npm run make:sample
 */
import { PDFDocument, rgb, StandardFonts, PageSizes } from "pdf-lib";
import fs from "fs/promises";
import path from "path";

const BLUE = rgb(0.055, 0.647, 0.914); // accent-500 #0EA5E9
const DARK = rgb(0.059, 0.09, 0.165);  // ink-900
const GRAY = rgb(0.392, 0.455, 0.545); // ink-500
const LIGHT = rgb(0.882, 0.918, 0.941); // accent-100

async function main() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // ── Page 1: Invoice header + line items ───────────────────────────────
  const p1 = doc.addPage(PageSizes.A4);
  const { width, height } = p1.getSize();
  const M = 56; // margin

  // Header band
  p1.drawRectangle({ x: 0, y: height - 80, width, height: 80, color: BLUE });
  p1.drawText("INVOICE", {
    x: M, y: height - 52, font: bold, size: 28, color: rgb(1, 1, 1),
  });
  p1.drawText("DocLedger Demo Corp", {
    x: M, y: height - 68, font, size: 10, color: rgb(0.8, 0.93, 0.98),
  });

  // Invoice meta
  function row(label: string, value: string, y: number) {
    p1.drawText(label, { x: M, y, font, size: 10, color: GRAY });
    p1.drawText(value, { x: 230, y, font: bold, size: 10, color: DARK });
  }

  let y = height - 110;
  row("Invoice Number:", "INV-2024-00847", y); y -= 18;
  row("Invoice Date:", "15 November 2024", y); y -= 18;
  row("Due Date:", "15 December 2024", y); y -= 18;
  row("Currency:", "AED", y); y -= 18;
  row("Payment Terms:", "Net 30", y); y -= 30;

  // Parties
  p1.drawText("BILL TO", { x: M, y, font: bold, size: 9, color: BLUE }); y -= 14;
  ["Bright Horizons Trading LLC", "P.O. Box 4821, Dubai, UAE", "TRN: 100234567890123",
    "accounts@brighthorizons.ae"].forEach((line) => {
    p1.drawText(line, { x: M, y, font, size: 10, color: DARK }); y -= 14;
  });

  y -= 10;
  p1.drawText("FROM", { x: M, y, font: bold, size: 9, color: BLUE }); y -= 14;
  ["DocLedger Demo Corp", "Suite 12, Building 7, DIFC, Dubai, UAE",
    "TRN: 100987654321000", "billing@docledger.dev"].forEach((line) => {
    p1.drawText(line, { x: M, y, font, size: 10, color: DARK }); y -= 14;
  });

  y -= 20;

  // Line items table header
  const cols = [M, 240, 330, 410, 490];
  p1.drawRectangle({ x: M, y: y - 4, width: width - M * 2, height: 20, color: LIGHT });
  ["Description", "Qty", "Unit Price (AED)", "VAT 5%", "Amount (AED)"].forEach((h, i) => {
    p1.drawText(h, { x: cols[i], y: y + 2, font: bold, size: 9, color: DARK });
  });
  y -= 18;

  const items = [
    ["Cloud Platform Subscription (Pro)", "1", "18,500.00", "925.00", "19,425.00"],
    ["API Overage Charges – Oct 2024", "1", "3,200.00", "160.00", "3,360.00"],
    ["Priority Support Package", "1", "4,800.00", "240.00", "5,040.00"],
    ["Onboarding & Training (2 days)", "2", "1,500.00", "150.00", "3,150.00"],
    ["Custom Integration Development", "1", "12,000.00", "600.00", "12,600.00"],
  ];

  items.forEach(([desc, qty, unit, vat, total], idx) => {
    if (idx % 2 === 0) {
      p1.drawRectangle({ x: M, y: y - 4, width: width - M * 2, height: 18, color: rgb(0.98, 0.99, 0.99) });
    }
    [desc, qty, unit, vat, total].forEach((v, i) => {
      p1.drawText(v, { x: cols[i], y, font, size: 9, color: DARK });
    });
    y -= 18;
  });

  // Totals
  y -= 10;
  p1.drawLine({ start: { x: M, y }, end: { x: width - M, y }, thickness: 0.5, color: LIGHT });
  y -= 14;

  function totRow(label: string, value: string, isBold = false) {
    p1.drawText(label, { x: 330, y, font: isBold ? bold : font, size: 10, color: isBold ? DARK : GRAY });
    p1.drawText(value, { x: 490, y, font: isBold ? bold : font, size: 10, color: isBold ? DARK : GRAY });
    y -= 16;
  }
  totRow("Subtotal:", "39,500.00");
  totRow("VAT (5%):", "2,075.00");
  totRow("TOTAL DUE:", "AED 41,575.00", true);

  // Footer
  p1.drawText("Page 1 of 3", { x: width / 2 - 24, y: 30, font, size: 9, color: GRAY });

  // ── Page 2: Payment details + Terms ───────────────────────────────────
  const p2 = doc.addPage(PageSizes.A4);
  p2.drawRectangle({ x: 0, y: height - 50, width, height: 50, color: BLUE });
  p2.drawText("PAYMENT INFORMATION", { x: M, y: height - 30, font: bold, size: 14, color: rgb(1, 1, 1) });

  let y2 = height - 80;

  function section(title: string) {
    p2.drawText(title, { x: M, y: y2, font: bold, size: 11, color: BLUE }); y2 -= 18;
    p2.drawLine({ start: { x: M, y: y2 }, end: { x: width - M, y: y2 }, thickness: 0.5, color: LIGHT });
    y2 -= 14;
  }

  function field(label: string, value: string) {
    p2.drawText(label + ":", { x: M, y: y2, font, size: 10, color: GRAY });
    p2.drawText(value, { x: 200, y: y2, font: bold, size: 10, color: DARK });
    y2 -= 16;
  }

  section("Bank Transfer Details");
  field("Bank Name", "Emirates NBD");
  field("Account Name", "DocLedger Demo Corp LLC");
  field("Account Number", "1012345678901");
  field("IBAN", "AE070260001012345678901");
  field("Swift Code", "EBILAEAD");
  field("Branch", "DIFC, Dubai, UAE");
  y2 -= 10;

  section("Payment Reference");
  p2.drawText("Please use invoice number INV-2024-00847 as your payment reference.", {
    x: M, y: y2, font, size: 10, color: DARK,
  });
  y2 -= 30;

  section("Terms & Conditions");
  const terms = [
    "1. Payment is due within 30 days of invoice date.",
    "2. Late payments accrue 2% interest per month.",
    "3. All prices are in UAE Dirhams (AED) unless stated otherwise.",
    "4. This invoice is subject to UAE VAT at 5% as per Federal Tax Authority regulations.",
    "5. In case of disputes, please contact billing@docledger.dev within 7 days.",
    "6. TRN: 100987654321000. This is a computer-generated invoice.",
  ];
  terms.forEach((t) => {
    p2.drawText(t, { x: M, y: y2, font, size: 9, color: DARK }); y2 -= 14;
  });

  p2.drawText("Page 2 of 3", { x: width / 2 - 24, y: 30, font, size: 9, color: GRAY });

  // ── Page 3: Itemised breakdown / appendix ─────────────────────────────
  const p3 = doc.addPage(PageSizes.A4);
  p3.drawRectangle({ x: 0, y: height - 50, width, height: 50, color: BLUE });
  p3.drawText("APPENDIX: SERVICE BREAKDOWN", { x: M, y: height - 30, font: bold, size: 14, color: rgb(1, 1, 1) });

  let y3 = height - 80;
  p3.drawText("Cloud Platform Subscription — Usage Metrics (October 2024)", {
    x: M, y: y3, font: bold, size: 11, color: DARK,
  });
  y3 -= 20;

  const metrics = [
    ["API Calls", "12,450,000", "Included"],
    ["API Calls (Overage)", "3,200,000", "AED 0.001 / call"],
    ["Storage Used", "482 GB", "Included (500 GB plan)"],
    ["Active Users", "48", "Included (unlimited)"],
    ["Uptime SLA", "99.97%", "Exceeds 99.9% guarantee"],
    ["Support Tickets Resolved", "14", "Avg. 2.3 h response"],
  ];

  p3.drawRectangle({ x: M, y: y3 - 4, width: width - M * 2, height: 18, color: LIGHT });
  ["Metric", "Value", "Notes"].forEach((h, i) => {
    p3.drawText(h, { x: M + i * 160, y: y3 + 2, font: bold, size: 9, color: DARK });
  });
  y3 -= 18;

  metrics.forEach(([metric, value, note], idx) => {
    if (idx % 2 === 0) {
      p3.drawRectangle({ x: M, y: y3 - 4, width: width - M * 2, height: 18, color: rgb(0.98, 0.99, 0.99) });
    }
    [metric, value, note].forEach((v, i) => {
      p3.drawText(v, { x: M + i * 160, y: y3, font, size: 9, color: DARK });
    });
    y3 -= 18;
  });

  y3 -= 20;
  p3.drawText("Authorised Signatory", { x: M, y: y3, font: bold, size: 10, color: DARK }); y3 -= 40;
  p3.drawLine({ start: { x: M, y: y3 }, end: { x: M + 160, y: y3 }, thickness: 0.5, color: DARK });
  y3 -= 12;
  p3.drawText("Rania Al-Mahmoud", { x: M, y: y3, font, size: 10, color: DARK }); y3 -= 12;
  p3.drawText("Finance Director, DocLedger Demo Corp", { x: M, y: y3, font, size: 9, color: GRAY });

  p3.drawText("Page 3 of 3", { x: width / 2 - 24, y: 30, font, size: 9, color: GRAY });

  // Save
  const pdfBytes = await doc.save();
  const buf = Buffer.from(pdfBytes);

  const outDir = path.resolve(process.cwd(), "samples");
  const pubDir = path.resolve(process.cwd(), "public");
  await fs.mkdir(outDir, { recursive: true });
  await fs.mkdir(pubDir, { recursive: true });

  const samplePath = path.join(outDir, "sample-invoice.pdf");
  const publicPath = path.join(pubDir, "sample-invoice.pdf");
  await fs.writeFile(samplePath, buf);
  await fs.writeFile(publicPath, buf);

  console.log(`✓ Sample PDF written (3 pages, ${buf.length} bytes)`);
  console.log(`  → ${samplePath}`);
  console.log(`  → ${publicPath} (served statically for the DropZone button)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
