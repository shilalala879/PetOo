import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  DatabaseConfigurationError,
  DatabaseConnectionError,
} from '../db/index.ts';
import type { UserRecord, UserRole } from '../db/schema.ts';
import {
  getEffectiveApprovedRolesForUser,
  getUserByFirebaseUid,
  isConfiguredAdminEmail,
  syncAuthenticatedUser,
} from '../db/users.ts';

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
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return;
  }

  // Enforce centralized database account status check on every authenticated route
  // except GET /api/auth/me (so suspended users receive a structured accountStatus for the UI lock screen).
  try {
    const dbUser = await getUserByFirebaseUid(req.user.uid);
    if (dbUser) {
      req.dbUser = dbUser;
      const isProfileRead = req.method === 'GET' && req.path === '/api/auth/me';
      if (dbUser.accountStatus === 'suspended' && !isProfileRead) {
        res.status(403).json({
          error: 'Your account has been suspended. Please contact support.',
          code: 'ACCOUNT_SUSPENDED',
        });
        return;
      }
    }
    next();
  } catch (error) {
    if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
      res.status(503).json({ error: error.message });
      return;
    }
    console.error('Account status check error:', error);
    res.status(500).json({ error: 'Unable to verify account status.' });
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
      const tokenEmail = (req.user.email ?? '').trim().toLowerCase();
      const isEnvAdminEmail =
        Boolean(req.user.email_verified) && isConfiguredAdminEmail(tokenEmail);

      if (!dbUser && isEnvAdminEmail) {
        const synced = await syncAuthenticatedUser({
          firebaseUid: req.user.uid,
          email: req.user.email ?? `${req.user.uid}@petoo.local`,
          emailVerified: Boolean(req.user.email_verified),
          fullName: (req.user.name as string | undefined) || undefined,
          avatarUrl: req.user.picture,
        });
        dbUser = synced?.user ?? null;
      } else if (dbUser && isEnvAdminEmail && dbUser.role !== 'admin') {
        const effectiveRoles = await getEffectiveApprovedRolesForUser(dbUser);
        if (!effectiveRoles.includes('admin')) {
          const synced = await syncAuthenticatedUser({
            firebaseUid: req.user.uid,
            email: req.user.email ?? dbUser.email,
            emailVerified: true,
          });
          dbUser = synced?.user ?? dbUser;
        }
      }

      if (!dbUser) {
        res.status(403).json({ error: 'User profile is not registered in the database.' });
        return;
      }

      if (dbUser.accountStatus === 'suspended') {
        res.status(403).json({
          error: 'Your account has been suspended. Please contact support.',
          code: 'ACCOUNT_SUSPENDED',
        });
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
