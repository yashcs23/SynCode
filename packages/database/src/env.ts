import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "dotenv";
import { z } from "zod";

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

loadNonEmptyEnv(new URL("../../../backend/.env", import.meta.url));
loadNonEmptyEnv(new URL("../.env", import.meta.url));
loadNonEmptyEnv(new URL("../../../.env", import.meta.url));

const databaseUrlSchema = z.string().refine((value) => {
  try {
    const parsedUrl = new URL(value);

    return (
      (parsedUrl.protocol === "postgresql:" || parsedUrl.protocol === "postgres:") &&
      Boolean(parsedUrl.hostname)
    );
  } catch {
    return false;
  }
}, "Expected a valid PostgreSQL connection URL.");

const databaseUrl = databaseUrlSchema.safeParse(process.env.DATABASE_URL?.trim());

if (!databaseUrl.success) {
  console.warn(
    "[AI Studio] DATABASE_URL not configured — running with in-memory auth fallback.",
  );
}

export const databaseEnvironment = {
  DATABASE_URL: databaseUrl.success ? databaseUrl.data : null,
};
