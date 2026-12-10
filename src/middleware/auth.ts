import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import type { UserRecord, UserRole } from '../db/schema.ts';
import { getUserByFirebaseUid } from '../db/users.ts';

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
      const dbUser = req.dbUser ?? (await getUserByFirebaseUid(req.user.uid));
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
      console.error('Role authorization error:', error);
      res.status(500).json({ error: 'Unable to verify authorization permissions.' });
    }
  };
};
