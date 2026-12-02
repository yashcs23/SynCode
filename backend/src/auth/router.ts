import { Router, type Request, type Response } from "express";
import { isDatabaseConfigured } from "@syncode/database";
import { isOriginAllowed } from "../cors.js";
import { AuthError } from "./errors.js";
import { RemoteEmailOtpService, type EmailOtpService } from "./email-otp.js";
import { createPasswordResetEmailSender } from "./email.js";
import { InMemoryAuthRepository } from "./memory-repository.js";
import { PrismaAuthRepository } from "./prisma-repository.js";
import { createRateLimiter } from "./rate-limit.js";
import { AuthService, SESSION_COOKIE } from "./service.js";
import type { AuthUser, SessionIdentity } from "./types.js";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  otpLoginSchema,
  otpPasswordResetSchema,
  otpSendSchema,
  preferencesUpdateSchema,
  profileUpdateSchema,
  registerSchema,
  resetPasswordSchema,
} from "./validation.js";

const authService = new AuthService(
  isDatabaseConfigured
    ? new PrismaAuthRepository()
    : new InMemoryAuthRepository(),
  createPasswordResetEmailSender(),
);

function getSessionCookieOptions(request: Request) {
  const isHttps =
    request.secure ||
    request.get("x-forwarded-proto") === "https" ||
    request.get("origin")?.startsWith("https://");

  return {
    httpOnly: true,
    secure: Boolean(isHttps),
    sameSite: (isHttps ? "none" : "lax") as "none" | "lax",
    path: "/",
  };
}

function setSessionCookie(
  request: Request,
  response: Response,
  token: string,
  expiresAt: Date,
) {
  clearLegacySessionCookie(request, response);
  response.cookie(SESSION_COOKIE, token, {
    ...getSessionCookieOptions(request),
    expires: expiresAt,
  });
}

function clearSessionCookie(request: Request, response: Response) {
  response.clearCookie(SESSION_COOKIE, getSessionCookieOptions(request));
  clearLegacySessionCookie(request, response);
}

function clearLegacySessionCookie(request: Request, response: Response) {
  response.clearCookie(SESSION_COOKIE, {
    ...getSessionCookieOptions(request),
    path: "/api/auth",
  });
}

function sessionFrom(response: Response): SessionIdentity {
  return response.locals.session as SessionIdentity;
}

function parseBody<T>(
  schema: {
    safeParse: (
      input: unknown,
    ) => { success: true; data: T } | { success: false };
  },
  request: Request,
): T {
  const parsed = schema.safeParse(request.body);
  if (!parsed.success) {
    throw new AuthError(400, "INVALID_REQUEST", "Request data is invalid.");
  }
  return parsed.data;
}

function readCookies(request: Request, name: string): string[] {
  const header = request.headers.cookie;
  if (!header) {
    return [];
  }

  const values: string[] = [];
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) {
      continue;
    }
    const value = part.slice(separator + 1).trim();
    if (/^[A-Za-z0-9_-]{40,64}$/.test(value)) {
      values.push(value);
    }
  }

  return values;
}

function requireOrigin(
  request: Request,
  _response: Response,
  next: (error?: unknown) => void,
) {
  const origin = request.get("origin");
  if (!origin) {
    if (!request.headers.cookie) {
      next();
      return;
    }
    const referer = request.get("referer");
    const hostHeader = request.get("host");
    if (referer && hostHeader) {
      try {
        if (new URL(referer).host === hostHeader) {
          next();
          return;
        }
      } catch {
        // reject below
      }
    }
    next(
      new AuthError(403, "INVALID_ORIGIN", "Request origin is not allowed."),
    );
    return;
  }

  if (
    !isOriginAllowed(origin, {
      host: request.get("host"),
      forwardedHost: request.get("x-forwarded-host"),
    })
  ) {
    next(
      new AuthError(403, "INVALID_ORIGIN", "Request origin is not allowed."),
    );
    return;
  }
  next();
}

function requireSession(service: AuthService) {
  return async (
    request: Request,
    response: Response,
    next: (error?: unknown) => void,
  ) => {
    try {
      let session: SessionIdentity | null = null;
      for (const token of readCookies(request, SESSION_COOKIE)) {
        session = await service.resolveSession(token);
        if (session) break;
      }
      if (!session) {
        next(new AuthError(401, "UNAUTHENTICATED", "Sign in to continue."));
        return;
      }
      response.locals.session = session;
      next();
    } catch (error) {
      next(error);
    }
  };
}

function publicUser(user: AuthUser) {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    createdAt: user.createdAt,
  };
}

export function createAuthRouter(
  service: AuthService = authService,
  otpService: EmailOtpService = new RemoteEmailOtpService(),
) {
  const router = Router();
  const requireAuth = requireSession(service);

  router.use((request, _response, next) => {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
      requireOrigin(request, _response, next);
      return;
    }
    next();
  });

  router.post(
    "/register",
    createRateLimiter(5, 15 * 60 * 1000),
    async (request, response) => {
      const input = parseBody(registerSchema, request);
      if (!(await otpService.verify(input.email, input.otp))) {
        throw new AuthError(
          400,
          "INVALID_OTP",
          "The verification code is invalid, expired, or locked.",
        );
      }
      const { user, session } = await service.register({
        email: input.email,
        username: input.username,
        displayName: input.displayName,
        password: input.password,
      });
      setSessionCookie(request, response, session.token, session.expiresAt);
      response.status(201).json({ user: publicUser(user) });
    },
  );

  router.post(
    "/otp/send",
    createRateLimiter(10, 15 * 60 * 1000),
    async (request, response) => {
      const { email } = parseBody(otpSendSchema, request);
      response.json(await otpService.send(email));
    },
  );

  router.post(
    "/otp/login",
    createRateLimiter(10, 15 * 60 * 1000),
    async (request, response) => {
      const { email, otp } = parseBody(otpLoginSchema, request);
      if (!(await otpService.verify(email, otp))) {
        throw new AuthError(
          400,
          "INVALID_OTP",
          "The verification code is invalid, expired, or locked.",
        );
      }
      const { user, session } = await service.loginWithOtp(email);
      setSessionCookie(request, response, session.token, session.expiresAt);
      response.json({ user: publicUser(user) });
    },
  );

  router.post(
    "/login",
    createRateLimiter(10, 15 * 60 * 1000),
    async (request, response) => {
      const input = parseBody(loginSchema, request);
      const { user, session } = await service.login(input);
      setSessionCookie(request, response, session.token, session.expiresAt);
      response.json({ user: publicUser(user) });
    },
  );

  router.post("/logout", async (request, response) => {
    let session: SessionIdentity | null = null;
    for (const token of readCookies(request, SESSION_COOKIE)) {
      session = await service.resolveSession(token);
      if (session) break;
    }
    await service.logout(session);
    clearSessionCookie(request, response);
    response.status(204).end();
  });

  router.post(
    "/logout-other-sessions",
    requireAuth,
    async (_request, response) => {
      await service.logoutOtherSessions(sessionFrom(response));
      response.status(204).end();
    },
  );

  router.get("/me", requireAuth, (_request, response) => {
    response.json({ user: publicUser(sessionFrom(response).user) });
  });

  router.post(
    "/forgot-password",
    createRateLimiter(5, 60 * 60 * 1000),
    async (request, response) => {
      const { email } = parseBody(forgotPasswordSchema, request);
      await service.requestPasswordReset(email);
      response.json({
        message:
          "If an account exists for that email, a reset link has been sent.",
      });
    },
  );

  router.post(
    "/reset-password",
    createRateLimiter(10, 60 * 60 * 1000),
    async (request, response) => {
      const { token, password } = parseBody(resetPasswordSchema, request);
      await service.resetPassword(token, password);
      clearSessionCookie(request, response);
      response.status(204).end();
    },
  );

  router.post(
    "/reset-password/otp",
    createRateLimiter(10, 60 * 60 * 1000),
    async (request, response) => {
      const { email, otp, password } = parseBody(
        otpPasswordResetSchema,
        request,
      );
      if (!(await otpService.verify(email, otp))) {
        throw new AuthError(
          400,
          "INVALID_OTP",
          "The verification code is invalid, expired, or locked.",
        );
      }
      await service.resetPasswordWithOtp(email, password);
      clearSessionCookie(request, response);
      response.status(204).end();
    },
  );

  router.post(
    "/change-password",
    createRateLimiter(10, 15 * 60 * 1000),
    requireAuth,
    async (request, response) => {
      const { currentPassword, newPassword } = parseBody(
        changePasswordSchema,
        request,
      );
      await service.changePassword(
        sessionFrom(response),
        currentPassword,
        newPassword,
      );
      response.status(204).end();
    },
  );

  router.patch("/profile", requireAuth, async (request, response) => {
    const update = parseBody(profileUpdateSchema, request);
    const user = await service.updateProfile(
      sessionFrom(response).userId,
      update,
    );
    response.json({ user: publicUser(user) });
  });

  router.get("/preferences", requireAuth, async (_request, response) => {
    const preferences = await service.getPreferences(
      sessionFrom(response).userId,
    );
    response.json({ preferences });
  });

  router.patch("/preferences", requireAuth, async (request, response) => {
    const update = parseBody(preferencesUpdateSchema, request);
    const preferences = await service.updatePreferences(
      sessionFrom(response).userId,
      update,
    );
    response.json({ preferences });
  });

  return router;
}
