// WHY: Logging middleware demonstrates a core Express concept — middleware
// runs in ORDER. This is mounted early in the chain so it captures every
// request, even ones that fail validation or auth.
//
// HOW IT WORKS: Express middleware has access to (req, res, next). We log
// the start, then listen for the 'finish' event on the response (which is
// a Node.js EventEmitter). This is event-driven — we don't block waiting
// for the response. The event loop handles calling our callback when the
// response is done.
//
// IN PRODUCTION: You'd replace console.log with a structured logger like
// pino (fast, JSON output, works well with log aggregators like ELK/Datadog).
// We use console.log here to keep dependencies minimal.

function logger(req, res, next) {
  const start = Date.now();

  // res is an EventEmitter — 'finish' fires when the response is fully sent.
  // This is the Node.js way: event-driven, non-blocking.
  res.on('finish', () => {
    const duration = Date.now() - start;
    const status = res.statusCode;
    const color = status >= 400 ? '\x1b[31m' : '\x1b[32m'; // red for errors, green for success
    const reset = '\x1b[0m';

    console.log(
      `${color}${req.method}${reset} ${req.originalUrl} ${color}${status}${reset} ${duration}ms`
    );
  });

  // IMPORTANT: Always call next() in middleware, or the request hangs.
  // This is the #1 mistake beginners make with Express middleware.
  next();
}

module.exports = logger;
