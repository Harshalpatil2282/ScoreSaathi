import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  typ: 'access';
}

export function signAccessToken(userId: string, email: string): string {
  const payload: AccessTokenPayload = { sub: userId, email, typ: 'access' };
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    issuer: 'scoresaathi-api',
    audience: 'scoresaathi-web',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, {
    issuer: 'scoresaathi-api',
    audience: 'scoresaathi-web',
  }) as AccessTokenPayload;
  if (decoded.typ !== 'access' || !decoded.sub) {
    throw new Error('Invalid token type');
  }
  return decoded;
}
