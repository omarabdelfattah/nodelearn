// WHY: Auth middleware extracts and verifies the JWT from the Authorization
// header, then attaches the decoded payload to req.user.
//
// This is how most Node.js apps handle auth — a middleware that runs before
// protected routes. It's composable: you just add it to routes that need it.
//
// Usage in routes:
//   router.get('/me', auth, handler)         // single route
//   router.use(auth)                         // all routes below this line
//
// SECURITY NOTE: We throw a generic "Unauthorized" for ALL auth failures
// (missing token, expired token, invalid token). Never tell attackers
// specifically what went wrong with their token.

const AppError = require('../errors/app-error');
const { verifyToken } = require('../utils/jwt');

function auth(req, res, next) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    throw AppError.unauthorized();
  }

  const token = header.slice(7); // Remove 'Bearer ' prefix

  try {
    const payload = verifyToken(token);
    req.user = { userId: payload.userId };
    next();
  } catch {
    throw AppError.unauthorized();
  }
}

module.exports = auth;
