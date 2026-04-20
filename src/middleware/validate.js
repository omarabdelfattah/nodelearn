// WHY: Validation middleware factory. Instead of validating in every handler,
// we create a reusable middleware that takes a Zod schema and validates req.body.
//
// This is the "middleware factory" pattern — a function that RETURNS middleware.
// It's extremely common in Express and is one of the most powerful patterns
// in Node.js web development.
//
// Usage in routes:
//   router.post('/', validate(createTaskSchema), handler)
//
// WHY ZOD: Zod validates AND transforms. After validation, req.body contains
// only the fields defined in the schema — unknown fields are stripped. This
// prevents mass assignment vulnerabilities (a real security concern).

const AppError = require('../errors/app-error');

function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      // Format Zod errors into a readable message. Forward to the error
      // handler via next(err) — this is the standard sync-middleware pattern
      // and doesn't rely on Express 5's implicit throw-catching.
      const messages = result.error.issues.map(
        (issue) => `${issue.path.join('.')}: ${issue.message}`
      );
      return next(AppError.badRequest(messages.join(', ')));
    }

    // Replace the source with parsed data — this strips unknown fields
    // and applies any Zod transforms (like .trim() or .toLowerCase())
    req[source] = result.data;
    next();
  };
}

module.exports = validate;
