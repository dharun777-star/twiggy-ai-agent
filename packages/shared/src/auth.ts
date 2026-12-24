import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { CommerceError } from './errors.js';

export interface AuthTokenPayload {
  userId: string;
  email: string;
  isEvalUser?: boolean;
}

function getJwtSecretKey(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ??
    (process.env.NODE_ENV === 'test'
      ? 'twiggy-genie-test-secret-do-not-use-in-prod-32chars'
      : undefined);

  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET environment variable must be set (min 16 chars)');
  }
  return new TextEncoder().encode(secret);
}

export async function signAccessToken(
  payload: AuthTokenPayload,
  expiresIn = process.env.JWT_EXPIRES_IN ?? '7d',
): Promise<string> {
  return new SignJWT({
    email: payload.email,
    isEvalUser: Boolean(payload.isEvalUser),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.userId)
    .setJti(crypto.randomUUID())
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getJwtSecretKey());
}

export async function verifyAccessToken(
  token: string,
): Promise<AuthTokenPayload> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey(), {
      algorithms: ['HS256'],
    });
    if (!payload.sub || typeof payload.sub !== 'string') {
      throw new CommerceError('UNAUTHORIZED', 'Invalid token subject', 401);
    }
    return {
      userId: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : '',
      isEvalUser: Boolean(payload.isEvalUser),
    };
  } catch (err) {
    if (err instanceof CommerceError) throw err;
    throw new CommerceError(
      'UNAUTHORIZED',
      'Invalid or expired bearer token',
      401,
    );
  }
}

export function extractBearerToken(authHeader?: string | string[]): string | null {
  if (!authHeader) return null;
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  const match = /^Bearer\s+(.+)$/i.exec(raw.trim());
  return match ? match[1].trim() : null;
}
