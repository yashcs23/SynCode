import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";

config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });
config({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

const optionalNonEmptyString = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().trim().min(1).optional(),
);

const environmentSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_URL: optionalNonEmptyString,
  FRONTEND_ORIGIN: z
    .url()
    .refine((value) => {
      const url = new URL(value);
      return (
        url.pathname === "/" &&
        !url.search &&
        !url.hash &&
        !url.username &&
        !url.password
      );
    }, "FRONTEND_ORIGIN must be an origin without a path.")
    .transform((value) => new URL(value).origin)
    .optional(),
  FRONTEND_ORIGINS: optionalNonEmptyString,
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(49),
  RESET_TOKEN_TTL_MINUTES: z.coerce.number().int().min(5).max(60).default(30),
  SMTP_HOST: optionalNonEmptyString,
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: optionalNonEmptyString,
  SMTP_PASSWORD: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(1).optional(),
  ),
  SMTP_FROM: optionalNonEmptyString,
  SMTP_SECURE: z.enum(["true", "false"]).optional(),
  // Judge0 code execution
  JUDGE0_API_URL: optionalNonEmptyString,
  JUDGE0_API_KEY: optionalNonEmptyString,
  JUDGE0_API_HOST: optionalNonEmptyString,
});

const validatedEnvironmentSchema = environmentSchema.superRefine(
  (value, context) => {
    if (Boolean(value.SMTP_USER) !== Boolean(value.SMTP_PASSWORD)) {
      context.addIssue({
        code: "custom",
        path: ["SMTP_USER"],
        message: "SMTP_USER and SMTP_PASSWORD must be configured together.",
      });
    }
  },
);

export function parseEnvironment(input: NodeJS.ProcessEnv) {
  const parsed = validatedEnvironmentSchema.parse(input);
  let fallbackOrigin = "http://localhost:3000";
  if (parsed.APP_URL) {
    try {
      fallbackOrigin = new URL(parsed.APP_URL).origin;
    } catch {
      fallbackOrigin = "http://localhost:3000";
    }
  }
  return {
    ...parsed,
    FRONTEND_ORIGIN: parsed.FRONTEND_ORIGIN ?? fallbackOrigin,
  };
}

export const environment = parseEnvironment(process.env);
