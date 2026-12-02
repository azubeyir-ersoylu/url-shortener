/**
 * An error that is safe to show to the client.
 * The central error handler turns it into { error: { code, message } }.
 */
export class AppError extends Error {
  /**
   * @param {number} status  HTTP status code
   * @param {string} code    machine-readable error code, e.g. INVALID_URL
   * @param {string} message human-readable message
   */
  constructor(status, code, message) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

export const notFound = (message = 'Resource not found') =>
  new AppError(404, 'NOT_FOUND', message);
