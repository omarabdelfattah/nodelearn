// WHY SERVICES: This is where business logic lives. Route handlers should
// be thin — extract data from the request, call a service, send the response.
// Services don't know about req/res. They take plain data and return plain data.
//
// This separation matters because:
//   1. Services are testable without spinning up an HTTP server
//   2. The same service can be called from routes, background jobs, CLI scripts
//   3. It keeps route files readable
//
// NOTICE: We import prisma directly. No repository, no interface, no factory.
// The module system handles the "injection". If you wanted to mock prisma in
// tests, you'd use Jest's module mocking — that's the Node way.

const bcrypt = require('bcrypt');
const prisma = require('../prisma');
const { signToken } = require('../utils/jwt');
const AppError = require('../errors/app-error');
const bus = require('../events/bus');

// WHY 12 ROUNDS: bcrypt's cost factor. 12 is the current sweet spot —
// ~250ms to hash on modern hardware. High enough to slow brute force,
// low enough to not block the event loop for too long.
//
// EVENT LOOP NOTE: bcrypt.hash() is async and runs in a thread pool (libuv).
// It does NOT block the event loop. If you used bcrypt.hashSync(), it WOULD
// block — every other request would wait. Never use sync crypto in a server.
const SALT_ROUNDS = 12;

async function register({ email, password, name }) {
  // Check if email already exists
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw AppError.conflict('Email already registered');
  }

  // Hash password — this is async, runs in libuv thread pool
  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

  // Create user — Prisma handles the SQL
  const user = await prisma.user.create({
    data: {
      email,
      password: hashedPassword,
      name,
    },
    // select controls which fields come back — never return the password
    select: {
      id: true,
      email: true,
      name: true,
      createdAt: true,
    },
  });

  bus.emit('user.registered', { id: user.id, email: user.email });

  const token = signToken({ userId: user.id });

  return { user, token };
}

async function login({ email, password }) {
  // Find user by email — we DO need the password field here for comparison
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    // SECURITY: Use the same generic message for "user not found" and
    // "wrong password". This prevents email enumeration attacks.
    throw AppError.unauthorized('Invalid credentials');
  }

  // Compare password — async, runs in thread pool
  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) {
    throw AppError.unauthorized('Invalid credentials');
  }

  const token = signToken({ userId: user.id });

  // Return user without password
  const { password: _, ...userWithoutPassword } = user;
  return { user: userWithoutPassword, token };
}

module.exports = { register, login };
