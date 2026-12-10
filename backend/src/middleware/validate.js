import { badRequest } from '../utils/errors.js';

/** Валідація req[source] за zod-схемою; результат (з приведенням типів) записується назад. */
export const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(badRequest(details.map((d) => d.message).join('; '), 'VALIDATION_ERROR', details));
  }
  req[source] = result.data;
  next();
};
