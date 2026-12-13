import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  DatabaseConfigurationError,
  DatabaseConnectionError,
} from '../db/index.ts';
import type { UserRecord, UserRole } from '../db/schema.ts';
import { getUserByFirebaseUid, syncAuthenticatedUser } from '../db/users.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: UserRecord;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
};

export const requireRole = (allowedRoles: UserRole[]) => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      let dbUser = req.dbUser ?? (await getUserByFirebaseUid(req.user.uid));
      const envAdminEmail = process.env['ADMIN_EMAIL']?.trim().toLowerCase();
      const tokenEmail = (req.user.email ?? '').trim().toLowerCase();
      const isAdminEmail =
        Boolean(req.user.email_verified) &&
        ((Boolean(envAdminEmail) && tokenEmail === envAdminEmail) ||
          tokenEmail === 'nidhikumari8781@gmail.com');

      if (!dbUser && isAdminEmail) {
        const synced = await syncAuthenticatedUser({
          firebaseUid: req.user.uid,
          email: req.user.email ?? `${req.user.uid}@petoo.local`,
          emailVerified: Boolean(req.user.email_verified),
          fullName: (req.user.name as string | undefined) || undefined,
          avatarUrl: req.user.picture,
        });
        dbUser = synced?.user ?? null;
      } else if (dbUser && isAdminEmail && dbUser.role !== 'admin') {
        const synced = await syncAuthenticatedUser({
          firebaseUid: req.user.uid,
          email: req.user.email ?? dbUser.email,
          emailVerified: true,
        });
        dbUser = synced?.user ?? dbUser;
      }

      if (!dbUser) {
        res.status(403).json({ error: 'User profile is not registered in the database.' });
        return;
      }

      if (dbUser.accountStatus === 'suspended') {
        res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
        return;
      }

      if (!allowedRoles.includes(dbUser.role)) {
        res.status(403).json({ error: 'You do not have permission to access this resource.' });
        return;
      }

      req.dbUser = dbUser;
      next();
    } catch (error) {
      if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
        res.status(503).json({ error: error.message });
        return;
      }
      console.error('Role authorization error:', error);
      res.status(500).json({ error: 'Unable to verify authorization permissions.' });
    }
  };
};
