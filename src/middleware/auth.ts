import type { NextFunction, Request, Response } from "express";
import crypto from "node:crypto";
import { ApiError } from "../lib/http.js";
import { env } from "../config/env.js";

export type AuthUser = { sub: string; role: "admin" | "moderator"; email: string };

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

/**
 * Minimal JWT-like signed token (HMAC SHA256) to avoid extra deps.
 * Format: base64url(payload).base64url(signature)
 * Payload: { sub, role, email, iat, exp }
 */
function base64url(input: string | Buffer) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function unbase64url(input: string) {
  const pad = 4 - (input.length % 4 || 4);
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(pad);
  return Buffer.from(base64, "base64").toString("utf8");
}

export function signToken(payload: Omit<AuthUser, "sub"> & { sub?: string }, expiresInSec = 60 * 60 * 24 * 7) {
  const now = Math.floor(Date.now() / 1000);
  const full = {
    sub: payload.sub ?? "admin",
    role: payload.role,
    email: payload.email,
    iat: now,
    exp: now + expiresInSec,
  };
  const body = base64url(JSON.stringify(full));
  const sig = base64url(crypto.createHmac("sha256", env().JWT_SECRET).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyToken(token: string): AuthUser & { iat: number; exp: number } {
  const [body, sig] = token.split(".");
  if (!body || !sig) throw new ApiError(401, "Invalid token");
  const expected = base64url(crypto.createHmac("sha256", env().JWT_SECRET).update(body).digest());
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new ApiError(401, "Invalid token");
  }
  const parsed = JSON.parse(unbase64url(body)) as AuthUser & { iat: number; exp: number };
  if (parsed.exp < Math.floor(Date.now() / 1000)) throw new ApiError(401, "Token expired");
  return parsed;
}

export function requireAuth(roles?: Array<AuthUser["role"]>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return next(new ApiError(401, "Missing Authorization token"));
    try {
      const user = verifyToken(token);
      if (roles && !roles.includes(user.role)) {
        return next(new ApiError(403, "Forbidden"));
      }
      req.user = { sub: user.sub, role: user.role, email: user.email };
      next();
    } catch (err) {
      next(err);
    }
  };
}
