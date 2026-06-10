-- CreateEnum
CREATE TYPE "RecordTypeStatus" AS ENUM ('active', 'draft');

-- CreateEnum
CREATE TYPE "UsageEventType" AS ENUM ('extraction', 'classification', 'validation');

-- CreateEnum
CREATE TYPE "FlagSeverity" AS ENUM ('info', 'warning', 'error');

-- CreateEnum
CREATE TYPE "FlagSource" AS ENUM ('deterministic', 'ai');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "RecordStatus" ADD VALUE 'needs_review';
ALTER TYPE "RecordStatus" ADD VALUE 'auto_approved';

-- AlterTable
ALTER TABLE "record_types" ADD COLUMN     "status" "RecordTypeStatus" NOT NULL DEFAULT 'active';

-- AlterTable
ALTER TABLE "usage_events" ADD COLUMN     "event_type" "UsageEventType" NOT NULL DEFAULT 'extraction';

-- CreateTable
CREATE TABLE "record_flags" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "record_id" TEXT NOT NULL,
    "field_key" TEXT,
    "severity" "FlagSeverity" NOT NULL,
    "code" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "source" "FlagSource" NOT NULL,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "record_flags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_settings" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "org_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "record_flags_record_id_idx" ON "record_flags"("record_id");

-- CreateIndex
CREATE INDEX "record_flags_org_id_idx" ON "record_flags"("org_id");

-- CreateIndex
CREATE UNIQUE INDEX "org_settings_org_id_key_key" ON "org_settings"("org_id", "key");

-- AddForeignKey
ALTER TABLE "record_flags" ADD CONSTRAINT "record_flags_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "orgs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_flags" ADD CONSTRAINT "record_flags_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_settings" ADD CONSTRAINT "org_settings_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "orgs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
