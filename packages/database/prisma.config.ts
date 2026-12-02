import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "dotenv";
import { defineConfig } from "prisma/config";

function loadNonEmptyEnv(url: URL) {
  const filePath = fileURLToPath(url);
  if (!existsSync(filePath)) return;
  const parsed = parse(readFileSync(filePath, "utf8"));
  for (const [key, value] of Object.entries(parsed)) {
    if (value.trim() && !process.env[key]?.trim()) {
      process.env[key] = value;
    }
  }
}

loadNonEmptyEnv(new URL("../../backend/.env", import.meta.url));
loadNonEmptyEnv(new URL(".env", import.meta.url));
loadNonEmptyEnv(new URL("../../.env", import.meta.url));

const datasourceUrl =
  process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  ...(datasourceUrl ? { datasource: { url: datasourceUrl } } : {}),
});
