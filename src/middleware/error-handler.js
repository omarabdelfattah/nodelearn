// WHY: Centralized error handling. This is THE most important middleware
// in an Express app. Instead of try/catch in every handler, errors bubble
// up here automatically.
//
// HOW IT WORKS: Express recognizes error-handling middleware by its 4
// parameters: (err, req, res, next). When any middleware or handler calls
// next(err) or throws, Express skips all normal middleware and jumps to
// the first error handler it finds.
//
// This is fundamentally different from Laravel's exception handler.
// In Express, error handling is just another middleware — it's part of
// the chain, not a separate system.
//
// COMMON MISTAKE: Forgetting the 4th parameter (next). Express checks
// the function's parameter count. If you write (err, req, res) with only
// 3 params, Express won't recognize it as an error handler!

function errorHandler(err, req, res, next) {
  // Default to 500 if no status code was set
  const statusCode = err.statusCode || 500;

  // Only show the real message for operational errors (ones we threw on purpose).
  // For unexpected errors (bugs), show a generic message to avoid leaking internals.
  const message = err.isOperational ? err.message : 'Internal server error';

  // Log unexpected errors — these are bugs that need fixing
  if (!err.isOperational) {
    console.error('UNEXPECTED ERROR:', err);
  }

  res.status(statusCode).json({
    status: 'error',
    message,
    // Include stack trace in development for debugging.
    // NEVER in production — it leaks file paths and internal structure.
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}

module.exports = errorHandler;
