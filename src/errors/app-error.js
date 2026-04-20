// WHY: We need to distinguish between errors WE expect (bad user input,
// not found, unauthorized) vs bugs (TypeError, null reference, etc).
//
// isOperational = true  → expected error, show message to client
// isOperational = false → bug, log it, show generic "Internal server error"
//
// This pattern is used across most production Node.js apps. The centralized
// error handler (middleware/error-handler.js) reads these properties.

class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;

    // Captures the stack trace, excluding the constructor call from it.
    // This makes debugging easier — the stack points to where the error
    // was thrown, not where AppError was instantiated.
    Error.captureStackTrace(this, this.constructor);
  }

  // Factory methods — cleaner than remembering status codes everywhere
  static badRequest(message) {
    return new AppError(message, 400);
  }

  static unauthorized(message = 'Unauthorized') {
    return new AppError(message, 401);
  }

  static forbidden(message = 'Forbidden') {
    return new AppError(message, 403);
  }

  static notFound(message = 'Not found') {
    return new AppError(message, 404);
  }

  static conflict(message) {
    return new AppError(message, 409);
  }
}

module.exports = AppError;
