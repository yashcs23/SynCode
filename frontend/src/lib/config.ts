const rawApiUrl =
  (import.meta.env.VITE_API_URL as string | undefined)?.trim() ?? "";

export const API_BASE_URL = rawApiUrl.replace(/\/+$/, "");

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

export function getSocketOrigin(): string {
  if (API_BASE_URL) {
    return new URL(API_BASE_URL, window.location.origin).origin;
  }
  return window.location.origin;
}

export function getYjsWsUrl(): string {
  if (API_BASE_URL) {
    const parsed = new URL(API_BASE_URL, window.location.origin);
    const protocol = parsed.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${parsed.host}/yws`;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/yws`;
}
