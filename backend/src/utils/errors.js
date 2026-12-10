export class AppError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export const badRequest = (m, c = 'BAD_REQUEST', d) => new AppError(400, m, c, d);
export const unauthorized = (m = 'Потрібна авторизація', c = 'UNAUTHORIZED') => new AppError(401, m, c);
export const forbidden = (m = 'Недостатньо прав для виконання операції', c = 'FORBIDDEN') => new AppError(403, m, c);
export const notFound = (m = 'Ресурс не знайдено', c = 'NOT_FOUND') => new AppError(404, m, c);
export const conflict = (m, c = 'CONFLICT') => new AppError(409, m, c);

export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
