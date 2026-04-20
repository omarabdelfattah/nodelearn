// WHY: Thin wrapper around jsonwebtoken. Keeps the JWT details (secret,
// expiry) in one place. Services call signToken/verifyToken without
// knowing about the config or the jwt library directly.
//
// This is NOT over-abstraction — it's practical. If you later switch to
// a different token strategy (e.g., Paseto), you change one file.

const jwt = require('jsonwebtoken');
const config = require('../config');

function signToken(payload) {
  return jwt.sign(payload, config.JWT_SECRET, {
    expiresIn: config.JWT_EXPIRES_IN,
  });
}

function verifyToken(token) {
  return jwt.verify(token, config.JWT_SECRET);
}

module.exports = { signToken, verifyToken };
