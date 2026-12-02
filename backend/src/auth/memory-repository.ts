import { randomUUID } from "node:crypto";
import { AuthError } from "./errors.js";
import type {
  AuthAccount,
  AuthRepository,
  AuthUser,
  PreferencesUpdate,
  ProfileUpdate,
  SessionIdentity,
  UserPreferences,
} from "./types.js";

interface StoredUser extends AuthUser {
  passwordHash: string | null;
  preferences: UserPreferences;
}

interface StoredSession {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  lastSeenAt: Date | null;
  revokedAt: Date | null;
}

interface StoredResetToken {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  consumedAt: Date | null;
}

const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "SYSTEM",
  editorFontSize: 14,
  editorTabSize: 2,
  editorLineNumbers: true,
  notifyRoomInvitations: true,
  notifyChallengeUpdates: true,
  notifyProductUpdates: false,
};

function toAuthUser(user: StoredUser): AuthUser {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    status: user.status,
    createdAt: user.createdAt,
  };
}

export class InMemoryAuthRepository implements AuthRepository {
  private readonly users = new Map<string, StoredUser>();
  private readonly sessions = new Map<string, StoredSession>();
  private readonly resetTokens = new Map<string, StoredResetToken>();

  async findAccountByEmail(email: string): Promise<AuthAccount | null> {
    for (const user of this.users.values()) {
      if (user.email === email) {
        return { user: toAuthUser(user), passwordHash: user.passwordHash };
      }
    }
    return null;
  }

  async findAccountById(userId: string): Promise<AuthAccount | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    return { user: toAuthUser(user), passwordHash: user.passwordHash };
  }

  async createAccount(input: {
    email: string;
    username: string | null;
    displayName: string;
    passwordHash: string;
  }): Promise<AuthUser> {
    for (const existing of this.users.values()) {
      if (existing.email === input.email) {
        throw new AuthError(
          409,
          "ALREADY_EXISTS",
          "An account with those details already exists.",
        );
      }
      if (input.username && existing.username === input.username) {
        throw new AuthError(
          409,
          "ALREADY_EXISTS",
          "An account with those details already exists.",
        );
      }
    }

    const user: StoredUser = {
      id: randomUUID(),
      email: input.email,
      username: input.username,
      displayName: input.displayName,
      avatarUrl: null,
      bio: null,
      status: "ACTIVE",
      createdAt: new Date(),
      passwordHash: input.passwordHash,
      preferences: { ...DEFAULT_PREFERENCES },
    };

    this.users.set(user.id, user);
    return toAuthUser(user);
  }

  async createSession(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    createdAt: Date;
  }): Promise<{ id: string }> {
    const id = randomUUID();
    this.sessions.set(id, {
      id,
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      createdAt: input.createdAt,
      lastSeenAt: null,
      revokedAt: null,
    });
    return { id };
  }

  async findSession(
    tokenHash: string,
    now: Date,
  ): Promise<SessionIdentity | null> {
    for (const session of this.sessions.values()) {
      if (
        session.tokenHash === tokenHash &&
        !session.revokedAt &&
        session.expiresAt > now
      ) {
        const user = this.users.get(session.userId);
        if (user && user.status === "ACTIVE") {
          return {
            id: session.id,
            userId: session.userId,
            user: toAuthUser(user),
          };
        }
      }
    }
    return null;
  }

  async touchSession(
    sessionId: string,
    now: Date,
    olderThan: Date,
  ): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (session && (!session.lastSeenAt || session.lastSeenAt < olderThan)) {
      session.lastSeenAt = now;
    }
  }

  async revokeSession(
    sessionId: string,
    userId: string,
    now: Date,
  ): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (session && session.userId === userId && !session.revokedAt) {
      session.revokedAt = now;
    }
  }

  async revokeAllSessions(
    userId: string,
    now: Date,
    exceptSessionId?: string,
  ): Promise<void> {
    for (const session of this.sessions.values()) {
      if (
        session.userId === userId &&
        !session.revokedAt &&
        session.id !== exceptSessionId
      ) {
        session.revokedAt = now;
      }
    }
  }

  async createPasswordResetToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    createdAt: Date;
  }): Promise<void> {
    this.resetTokens.set(input.tokenHash, {
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      createdAt: input.createdAt,
      consumedAt: null,
    });
  }

  async completePasswordReset(input: {
    tokenHash: string;
    passwordHash: string;
    now: Date;
  }): Promise<boolean> {
    const token = this.resetTokens.get(input.tokenHash);
    if (!token || token.consumedAt || token.expiresAt <= input.now) {
      return false;
    }
    const user = this.users.get(token.userId);
    if (!user || user.status !== "ACTIVE") {
      return false;
    }
    token.consumedAt = input.now;
    user.passwordHash = input.passwordHash;
    await this.revokeAllSessions(user.id, input.now);
    return true;
  }

  async completePasswordResetWithOtp(input: {
    email: string;
    passwordHash: string;
    now: Date;
  }): Promise<boolean> {
    for (const user of this.users.values()) {
      if (user.email === input.email && user.status === "ACTIVE") {
        user.passwordHash = input.passwordHash;
        await this.revokeAllSessions(user.id, input.now);
        return true;
      }
    }
    return false;
  }

  async changePassword(input: {
    userId: string;
    passwordHash: string;
    now: Date;
    exceptSessionId: string;
  }): Promise<void> {
    const user = this.users.get(input.userId);
    if (!user) {
      throw new AuthError(404, "NOT_FOUND", "Account not found.");
    }
    user.passwordHash = input.passwordHash;
    await this.revokeAllSessions(input.userId, input.now, input.exceptSessionId);
  }

  async updateProfile(
    userId: string,
    update: ProfileUpdate,
  ): Promise<AuthUser> {
    const user = this.users.get(userId);
    if (!user || user.status !== "ACTIVE") {
      throw new AuthError(
        404,
        "NOT_FOUND",
        "The requested account data was not found.",
      );
    }
    if (update.username !== undefined && update.username !== null) {
      for (const other of this.users.values()) {
        if (other.id !== userId && other.username === update.username) {
          throw new AuthError(
            409,
            "ALREADY_EXISTS",
            "An account with those details already exists.",
          );
        }
      }
    }
    if (update.displayName !== undefined) user.displayName = update.displayName;
    if (update.username !== undefined) user.username = update.username;
    if (update.bio !== undefined) user.bio = update.bio;
    if (update.avatarUrl !== undefined) user.avatarUrl = update.avatarUrl;
    return toAuthUser(user);
  }

  async getPreferences(userId: string): Promise<UserPreferences> {
    const user = this.users.get(userId);
    if (!user) {
      return { ...DEFAULT_PREFERENCES };
    }
    return { ...user.preferences };
  }

  async updatePreferences(
    userId: string,
    update: PreferencesUpdate,
  ): Promise<UserPreferences> {
    const user = this.users.get(userId);
    if (!user) {
      return { ...DEFAULT_PREFERENCES, ...update };
    }
    user.preferences = { ...user.preferences, ...update };
    return { ...user.preferences };
  }
}
