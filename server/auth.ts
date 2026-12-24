import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { AuthStatusResponse } from "../src/types/app.ts";
import { store, type AdminUserRecord } from "./store.ts";

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

interface SessionEntry {
  adminId: string;
  email: string;
  fullName: string;
  expiresAt: number;
}

const activeSessions = new Map<string, SessionEntry>();

function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return { hash: derived, salt };
}

function verifyPassword(password: string, expectedHashHex: string, saltHex: string): boolean {
  const { hash } = hashPassword(password, saltHex);
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(expectedHashHex, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getEnvAdminConfig(): { email: string; password: string | null } {
  const email = (process.env.ADMIN_EMAIL || "admin@meritledger.local").trim().toLowerCase();
  const rawPass = process.env.ADMIN_PASSWORD;
  const password = rawPass && rawPass.trim().length > 0 ? rawPass.trim() : null;
  return { email, password };
}

function issueSession(admin: { id: string; email: string; fullName: string }): string {
  const rawToken = crypto.randomBytes(32).toString("hex");
  activeSessions.set(hashToken(rawToken), {
    adminId: admin.id,
    email: admin.email,
    fullName: admin.fullName,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return rawToken;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token.length >= 32 ? token : null;
}

export function getSessionFromRequest(req: Request): SessionEntry | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const hashed = hashToken(token);
  const session = activeSessions.get(hashed);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    activeSessions.delete(hashed);
    return null;
  }
  return session;
}

export function revokeSessionFromRequest(req: Request): void {
  const token = extractBearerToken(req);
  if (!token) return;
  activeSessions.delete(hashToken(token));
}

export function getAuthStatus(req: Request): AuthStatusResponse {
  const envCfg = getEnvAdminConfig();
  const hasClaimedAdmin = store.getAdminCount() > 0;
  const session = getSessionFromRequest(req);

  return {
    requiresSetup: !envCfg.password && !hasClaimedAdmin,
    authenticated: Boolean(session),
    adminEmail: session?.email ?? null,
    adminName: session?.fullName ?? null,
    envPasswordConfigured: Boolean(envCfg.password),
  };
}

export function setupInitialAdmin(params: {
  email: string;
  password: string;
  fullName?: string;
}): { token: string; user: { id: string; email: string; fullName: string } } {
  const envCfg = getEnvAdminConfig();
  if (envCfg.password) {
    throw new Error(
      "Admin password is already managed via server environment variables. Please sign in directly."
    );
  }
  if (store.getAdminCount() > 0) {
    throw new Error("An admin account has already been configured. Please sign in.");
  }

  const email = params.email.trim().toLowerCase();
  const password = params.password;
  const fullName = params.fullName?.trim() || "Recruiter Admin";

  if (!email.includes("@") || email.length < 5) {
    throw new Error("Please enter a valid admin email address.");
  }
  if (password.length < 8) {
    throw new Error("Admin password must be at least 8 characters.");
  }

  const { hash, salt } = hashPassword(password);
  const admin: AdminUserRecord = {
    id: crypto.randomUUID(),
    email,
    fullName,
    passwordHash: hash,
    passwordSalt: salt,
    role: "admin",
    lastLoginAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };

  store.saveAdmin(admin);
  const token = issueSession(admin);
  return {
    token,
    user: { id: admin.id, email: admin.email, fullName: admin.fullName },
  };
}

export function loginAdmin(params: {
  email: string;
  password: string;
}): { token: string; user: { id: string; email: string; fullName: string } } {
  const email = params.email.trim().toLowerCase();
  const password = params.password;
  const envCfg = getEnvAdminConfig();

  // Environment password always takes precedence when configured
  if (envCfg.password) {
    if (
      !timingSafeStringEqual(email, envCfg.email) ||
      !timingSafeStringEqual(password, envCfg.password)
    ) {
      throw new Error("Invalid admin email or password.");
    }
    const admin = {
      id: "env-admin",
      email: envCfg.email,
      fullName: "Recruiter Admin",
    };
    return { token: issueSession(admin), user: admin };
  }

  const stored = store.getAdminByEmail(email);
  if (!stored || !verifyPassword(password, stored.passwordHash, stored.passwordSalt)) {
    throw new Error("Invalid admin email or password.");
  }

  store.saveAdmin({ ...stored, lastLoginAt: new Date().toISOString() });
  return {
    token: issueSession(stored),
    user: { id: stored.id, email: stored.email, fullName: stored.fullName },
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const session = getSessionFromRequest(req);
  if (!session) {
    res.status(401).json({
      error: "Authentication required. Please sign in to continue.",
    });
    return;
  }
  (req as Request & { adminSession?: SessionEntry }).adminSession = session;
  next();
}
