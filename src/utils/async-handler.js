// WHY THIS EXISTS:
//
// In Express 4, if an async route handler throws or rejects, Express does
// NOT catch it — the error vanishes and the request hangs forever. The
// wrapper below catches rejected promises and forwards them to next(err),
// which is how Express routes errors into the error-handler middleware.
//
// Express 5 (which this project uses) DOES catch async errors natively, so
// in theory this wrapper is optional here. We use it anyway on EVERY async
// handler in this project because:
//   1. It makes the async-error-forwarding intent explicit at the call site
//   2. Most Express code you'll read in the wild is still Express 4, so
//      the pattern is the one you want burned into muscle memory
//   3. It's identical cost either way, and keeps behavior portable
//
// The one place we DON'T use asyncHandler is synchronous middleware — there,
// `return next(err)` is the idiomatic way to forward errors (see validate.js).
//
// COMMON MISTAKE: Forgetting to handle async errors is the #1 source of
// silent failures in Express apps.

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;
