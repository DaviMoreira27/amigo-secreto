import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify, JWTPayload } from 'jose';
import type { CookieOptions, NextFunction, Request, Response } from 'express';

export const ORG_COOKIE = 'org_session';
export const P_COOKIE = 'p_session';
export const ORG_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
export const P_MAX_AGE = 30 * 24 * 60 * 60 * 1000;

const secret = new TextEncoder().encode(
  process.env['JWT_SECRET'] ?? 'dev-secret-amigo-secreto-change-me',
);

export function hash(value: string): Promise<string> {
  return bcrypt.hash(value, 10);
}

export function compare(value: string, hashed: string): Promise<boolean> {
  return bcrypt.compare(value, hashed);
}

export function signToken(payload: JWTPayload, expiresIn: string): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(secret);
}

export async function verifyToken(token: string | undefined): Promise<JWTPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
    return payload;
  } catch {
    return null;
  }
}

export function cookieOpts(maxAgeMs?: number): CookieOptions {
  const opts: CookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env['NODE_ENV'] === 'production' || !!process.env['VERCEL'],
    path: '/',
  };
  if (maxAgeMs !== undefined) opts.maxAge = maxAgeMs;
  return opts;
}

export async function requireOrg(req: Request, res: Response, next: NextFunction) {
  const payload = await verifyToken(req.cookies?.[ORG_COOKIE]);
  if (!payload || payload['typ'] !== 'org' || typeof payload['sub'] !== 'string') {
    res.status(401).json({ error: 'Não autenticado' });
    return;
  }
  res.locals['orgId'] = payload['sub'];
  next();
}
