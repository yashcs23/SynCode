import { environment } from "./env.js";

function normalizeOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value.trim()).origin;
  } catch {
    return null;
  }
}

function getConfiguredAllowedOrigins(): Set<string> {
  const allowed = new Set<string>();

  const primary = normalizeOrigin(environment.FRONTEND_ORIGIN);
  if (primary) allowed.add(primary);

  const appOrigin = normalizeOrigin(environment.APP_URL);
  if (appOrigin) allowed.add(appOrigin);

  if (environment.FRONTEND_ORIGINS) {
    for (const entry of environment.FRONTEND_ORIGINS.split(",")) {
      const normalized = normalizeOrigin(entry);
      if (normalized) allowed.add(normalized);
    }
  }

  if (environment.NODE_ENV !== "production") {
    allowed.add("http://localhost:3000");
    allowed.add("http://127.0.0.1:3000");
    allowed.add("http://localhost:5173");
    allowed.add("http://127.0.0.1:5173");
    allowed.add("http://localhost:4173");
    allowed.add("http://127.0.0.1:4173");
  }

  return allowed;
}

export function isOriginAllowed(
  origin: string | undefined,
  headers?: {
    host?: string;
    forwardedHost?: string;
  },
): boolean {
  if (!origin) return false;

  const normalizedOrigin = normalizeOrigin(origin);
  if (!normalizedOrigin) return false;

  if (getConfiguredAllowedOrigins().has(normalizedOrigin)) {
    return true;
  }

  try {
    const originHost = new URL(normalizedOrigin).host;
    if (
      originHost &&
      (originHost === headers?.host || originHost === headers?.forwardedHost)
    ) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}
