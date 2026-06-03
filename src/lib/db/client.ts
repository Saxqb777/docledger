import { PrismaClient } from "@prisma/client";

/**
 * Prisma singleton. In dev, Next's hot-reload would otherwise spawn a new
 * client (and connection pool) on every reload, exhausting Postgres.
 *
 * NOTE: route handlers and components should NOT import this directly for data
 * access — go through the tenant-scoped layer (lib/db/tenant.ts) so every query
 * is forced to carry an org_id. This export exists for that layer, migrations,
 * and the seed script.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
