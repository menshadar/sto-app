import { verifyToken, signToken } from '../utils/token.js';
import { unauthorized, forbidden, asyncHandler } from '../utils/errors.js';
import * as userRepo from '../modules/users/user.repository.js';

async function resolveUser(req, res, required) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    if (required) throw unauthorized();
    return;
  }
  let payload;
  try {
    payload = verifyToken(header.slice(7));
  } catch {
    throw unauthorized('Сесію завершено. Увійдіть повторно.', 'SESSION_EXPIRED');
  }
  const user = await userRepo.findById(payload.sub);
  if (!user || !user.is_active || user.token_version !== payload.tv) {
    throw unauthorized('Сесію завершено. Увійдіть повторно.', 'SESSION_EXPIRED');
  }
  req.user = user;
  // Ковзна сесія: кожен запит продовжує термін дії токена (автовихід після SESSION_MINUTES неактивності)
  res.setHeader('X-New-Token', signToken(user));
}

export const authenticate = asyncHandler(async (req, res, next) => {
  await resolveUser(req, res, true);
  next();
});

/** Для сценаріїв, де авторизація необов'язкова (гостьовий онлайн-запис). */
export const optionalAuth = asyncHandler(async (req, res, next) => {
  await resolveUser(req, res, false);
  next();
});

export const authorize = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : next(forbidden());
