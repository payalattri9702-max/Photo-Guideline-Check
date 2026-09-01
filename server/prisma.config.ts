import "dotenv/config";

import { defineConfig } from "prisma/config";

/**
 * CLI-only configuration (migrate, db push, studio). The running app connects
 * through the pg driver adapter in src/lib/prisma.ts instead.
 *
 * Migrations use DIRECT_URL because Supabase's transaction pooler (port 6543)
 * doesn't support the session-level locks the migration engine takes, which
 * makes `prisma db push` hang. DIRECT_URL should point at the session pooler
 * (port 5432) or the direct database host.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
