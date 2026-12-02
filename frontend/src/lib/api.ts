import type { SupportedLanguage, RunCodeResponse } from "../types.js";
import { apiUrl } from "./config.js";

export interface User {
  id: string;
  email: string | null;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  createdAt: string;
}

export interface UserPreferences {
  theme: "LIGHT" | "DARK" | "SYSTEM";
  editorFontSize: number;
  editorTabSize: number;
  editorLineNumbers: boolean;
  notifyRoomInvitations: boolean;
  notifyChallengeUpdates: boolean;
  notifyProductUpdates: boolean;
}

export interface RoomSummary {
  roomId: string;
  title: string;
  ownerName: string;
  language: SupportedLanguage;
  participantCount: number;
  createdAt: number;
  lastActiveAt: number;
}

export interface ActivityEvent {
  id: string;
  roomId: string;
  actor: string;
  action: string;
  timestamp: number;
}

export interface OtpRequestResponse {
  sent: boolean;
  expiresInSeconds: number;
  cooldownSeconds: number;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      ...init,
      credentials: "include",
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError(
      0,
      "Unable to reach the Syncode API. Check your connection.",
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const errorPayload =
      typeof payload === "object" && payload !== null && "error" in payload
        ? payload.error
        : null;
    const error =
      typeof errorPayload === "object" && errorPayload !== null
        ? errorPayload
        : null;
    throw new ApiError(
      response.status,
      error && "message" in error && typeof error.message === "string"
        ? error.message
        : "The request could not be completed.",
      error && "code" in error && typeof error.code === "string"
        ? error.code
        : undefined,
    );
  }

  return payload as T;
}

export const api = {
  me: () => request<{ user: User }>("/api/auth/me"),
  login: (email: string, password: string) =>
    request<{ user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  sendEmailOtp: (email: string) =>
    request<OtpRequestResponse>("/api/auth/otp/send", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  loginWithOtp: (email: string, otp: string) =>
    request<{ user: User }>("/api/auth/otp/login", {
      method: "POST",
      body: JSON.stringify({ email, otp }),
    }),
  register: (input: {
    email: string;
    displayName: string;
    password: string;
    otp: string;
  }) =>
    request<{ user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  logout: () => request<void>("/api/auth/logout", { method: "POST" }),
  logoutOtherSessions: () =>
    request<void>("/api/auth/logout-other-sessions", { method: "POST" }),
  forgotPassword: (email: string) =>
    request<{ message: string }>("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  resetPassword: (token: string, password: string) =>
    request<void>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, password }),
    }),
  resetPasswordWithOtp: (email: string, otp: string, password: string) =>
    request<void>("/api/auth/reset-password/otp", {
      method: "POST",
      body: JSON.stringify({ email, otp, password }),
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  updateProfile: (input: {
    displayName?: string;
    username?: string | null;
    bio?: string | null;
    avatarUrl?: string | null;
  }) =>
    request<{ user: User }>("/api/auth/profile", {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  getPreferences: () =>
    request<{ preferences: UserPreferences }>("/api/auth/preferences"),
  updatePreferences: (input: Partial<UserPreferences>) =>
    request<{ preferences: UserPreferences }>("/api/auth/preferences", {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  listRooms: () => request<{ rooms: RoomSummary[] }>("/api/rooms"),
  createRoom: (input: {
    title?: string;
    language: SupportedLanguage;
    ownerName?: string;
  }) =>
    request<{ room: RoomSummary }>("/api/rooms", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  getRoom: (roomId: string) =>
    request<{
      roomId: string;
      title: string;
      language: SupportedLanguage;
      participantCount: number;
      createdAt: number;
    }>(`/api/room/${encodeURIComponent(roomId)}`),
  getStarter: (language: SupportedLanguage) =>
    request<{ language: SupportedLanguage; starterCode: string }>(
      `/api/starter/${language}`,
    ),
  getActivity: () => request<{ activity: ActivityEvent[] }>("/api/activity"),
  runCode: (input: {
    sourceCode: string;
    language: SupportedLanguage;
    stdin?: string;
    customRunnerUrl?: string;
    customApiKey?: string;
  }) =>
    request<RunCodeResponse>("/api/run", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  testRunner: (url: string, apiKey?: string) =>
    request<{ ok: boolean; version?: string; message: string }>(
      "/api/test-runner",
      {
        method: "POST",
        body: JSON.stringify({ url, apiKey }),
      },
    ),
};
