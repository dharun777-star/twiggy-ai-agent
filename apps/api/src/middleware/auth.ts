import { NextFunction, Request, Response } from 'express';
import { prisma } from '@twiggy/database';
import {
  CommerceError,
  extractBearerToken,
  verifyAccessToken,
} from '@twiggy/shared';

export interface AuthenticatedRequest extends Request {
  authUser?: {
    userId: string;
    email: string;
    isEvalUser: boolean;
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw new CommerceError(
        'UNAUTHORIZED',
        'Authorization Bearer token is required',
        401,
      );
    }

    const payload = await verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, isEvalUser: true },
    });

    if (!user) {
      throw new CommerceError(
        'UNAUTHORIZED',
        'User for this bearer token no longer exists',
        401,
      );
    }

    req.authUser = {
      userId: user.id,
      email: user.email,
      isEvalUser: user.isEvalUser,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      next();
      return;
    }

    const payload = await verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, isEvalUser: true },
    });

    if (user) {
      req.authUser = {
        userId: user.id,
        email: user.email,
        isEvalUser: user.isEvalUser,
      };
    }
    next();
  } catch (err) {
    next(err);
  }
}
