import { defineConfig } from "drizzle-kit";

// Migrations prefer the direct (unpooled) Neon connection when it is set.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "" },
});
