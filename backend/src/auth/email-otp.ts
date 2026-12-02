import { AuthError } from "./errors.js";

const OTP_SERVICE_URL = "https://mailservice-4jv2.onrender.com/api/v1/otp";
const OTP_SERVICE_TIMEOUT_MS = 50_000;

export interface EmailOtpSenderResponse {
  sent: true;
  expiresInSeconds: number;
  cooldownSeconds: number;
}

export interface EmailOtpService {
  send(email: string): Promise<EmailOtpSenderResponse>;
  verify(email: string, otp: string): Promise<boolean>;
}

export class RemoteEmailOtpService implements EmailOtpService {
  constructor(private readonly fetcher: typeof fetch = fetch) {}

  async send(email: string): Promise<EmailOtpSenderResponse> {
    const response = await this.request("/send", { email, appName: "Syncode" });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      throw this.serviceError(response.status, payload, "Unable to send code.");
    }

    if (
      typeof payload !== "object" ||
      payload === null ||
      !("sent" in payload) ||
      payload.sent !== true ||
      !("expiresInSeconds" in payload) ||
      typeof payload.expiresInSeconds !== "number" ||
      !("cooldownSeconds" in payload) ||
      typeof payload.cooldownSeconds !== "number" ||
      !Number.isInteger(payload.expiresInSeconds) ||
      payload.expiresInSeconds <= 0 ||
      !Number.isInteger(payload.cooldownSeconds) ||
      payload.cooldownSeconds < 0
    ) {
      throw new AuthError(
        502,
        "OTP_SERVICE_INVALID_RESPONSE",
        "The email verification service returned an invalid response.",
      );
    }

    return {
      sent: true,
      expiresInSeconds: payload.expiresInSeconds,
      cooldownSeconds: payload.cooldownSeconds,
    };
  }

  async verify(email: string, otp: string): Promise<boolean> {
    const response = await this.request("/verify", { email, otp });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok && response.status !== 400) {
      throw this.serviceError(
        response.status,
        payload,
        "Unable to verify code.",
      );
    }
    if (
      typeof payload !== "object" ||
      payload === null ||
      !("verified" in payload) ||
      typeof payload.verified !== "boolean"
    ) {
      throw new AuthError(
        502,
        "OTP_SERVICE_INVALID_RESPONSE",
        "The email verification service returned an invalid response.",
      );
    }

    return response.ok && payload.verified;
  }

  private async request(
    path: "/send" | "/verify",
    body: Record<string, string>,
  ): Promise<Response> {
    try {
      return await this.fetcher(`${OTP_SERVICE_URL}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(OTP_SERVICE_TIMEOUT_MS),
      });
    } catch {
      throw new AuthError(
        502,
        "OTP_SERVICE_UNAVAILABLE",
        "The email verification service is unavailable. Please try again.",
      );
    }
  }

  private serviceError(
    status: number,
    payload: unknown,
    fallback: string,
  ): AuthError {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "message" in payload &&
      typeof payload.message === "string"
        ? payload.message
        : fallback;
    if (status === 429) {
      return new AuthError(429, "OTP_COOLDOWN", message);
    }
    if (status === 502 || status >= 500) {
      return new AuthError(502, "OTP_SERVICE_UNAVAILABLE", message);
    }
    return new AuthError(status, "OTP_REQUEST_FAILED", message);
  }
}
