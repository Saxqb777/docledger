/**
 * Demo seed — creates a usable account + record type templates so the app
 * looks real on first login.
 *
 * Usage:  npm run seed
 * Login:  admin@docledger.dev / demo1234
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding demo data...");

  // Org
  const org = await prisma.org.upsert({
    where: { slug: "demo-corp" },
    update: {},
    create: { name: "Demo Corp", slug: "demo-corp" },
  });
  console.log("  Org:", org.name);

  // Admin user
  const passwordHash = await bcrypt.hash("demo1234", 12);
  const user = await prisma.user.upsert({
    where: { email: "admin@docledger.dev" },
    update: {},
    create: {
      orgId: org.id,
      email: "admin@docledger.dev",
      passwordHash,
      name: "Demo Admin",
      role: "admin",
    },
  });
  console.log("  User:", user.email);

  // Org setting: auto-approve threshold
  await prisma.orgSetting.upsert({
    where: { orgId_key: { orgId: org.id, key: "auto_approve_threshold" } },
    create: { orgId: org.id, key: "auto_approve_threshold", value: "0.95" },
    update: {},
  });

  // Record types
  const invoiceType = await prisma.recordType.upsert({
    where: {
      id: (
        await prisma.recordType.findFirst({
          where: { orgId: org.id, name: "Invoice", deletedAt: null },
        })
      )?.id ?? "nonexistent",
    },
    update: {},
    create: {
      orgId: org.id,
      name: "Invoice",
      description: "Supplier invoices, purchase invoices",
      status: "active",
      version: 1,
      createdBy: user.id,
    },
  });

  await prisma.recordType.upsert({
    where: {
      id: (
        await prisma.recordType.findFirst({
          where: { orgId: org.id, name: "Receipt", deletedAt: null },
        })
      )?.id ?? "nonexistent",
    },
    update: {},
    create: {
      orgId: org.id,
      name: "Receipt",
      description: "Payment receipts, expense receipts",
      status: "active",
      version: 1,
      createdBy: user.id,
    },
  });

  // Draft record type — created with low classification confidence
  await prisma.recordType.upsert({
    where: {
      id: (
        await prisma.recordType.findFirst({
          where: { orgId: org.id, name: "Unknown Document", deletedAt: null },
        })
      )?.id ?? "nonexistent",
    },
    update: {},
    create: {
      orgId: org.id,
      name: "Unknown Document",
      description: "Created with low classification confidence",
      status: "draft",
      version: 1,
      createdBy: user.id,
    },
  });

  console.log("  Record types: Invoice, Receipt, Unknown Document (draft)");

  // Seed standard fields for Invoice type
  const invoiceFields = [
    { name: "vendor_name", label: "Vendor Name", fieldType: "text" as const, order: 0, required: true },
    { name: "invoice_number", label: "Invoice Number", fieldType: "text" as const, order: 1, required: true },
    { name: "invoice_date", label: "Invoice Date", fieldType: "date" as const, order: 2, required: false },
    { name: "due_date", label: "Due Date", fieldType: "date" as const, order: 3, required: false },
    { name: "subtotal", label: "Subtotal", fieldType: "money" as const, order: 4, required: false },
    { name: "vat_amount", label: "VAT Amount", fieldType: "money" as const, order: 5, required: false },
    { name: "total_amount", label: "Total Amount", fieldType: "money" as const, order: 6, required: false },
  ];

  for (const f of invoiceFields) {
    const exists = await prisma.field.findFirst({
      where: { orgId: org.id, recordTypeId: invoiceType.id, name: f.name, deletedAt: null },
    });
    if (!exists) {
      await prisma.field.create({
        data: {
          orgId: org.id,
          recordTypeId: invoiceType.id,
          recordTypeVersion: invoiceType.version,
          name: f.name,
          label: f.label,
          fieldType: f.fieldType,
          isRequired: f.required,
          displayOrder: f.order,
          createdBy: user.id,
        },
      });
    }
  }
  console.log("  Invoice fields seeded");

  console.log("\nSeed complete!");
  console.log("  Login: admin@docledger.dev / demo1234");
  console.log("  Then: npm run make:sample  ->  upload samples/sample-invoice.pdf");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
