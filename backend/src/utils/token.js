import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const signToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role, tv: user.token_version }, env.jwtSecret, {
    expiresIn: `${env.sessionMinutes}m`,
  });

export const verifyToken = (token) => jwt.verify(token, env.jwtSecret);
