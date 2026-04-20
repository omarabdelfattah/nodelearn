// WHY SEPARATE app.js AND server.js:
//
// app.js creates and configures the Express application.
// server.js starts the HTTP server.
//
// This separation exists so you can import `app` in tests without starting
// a real server. In tests, you'd do: const app = require('./app') and pass
// it to supertest. No port conflicts, no cleanup.
//
// This is standard practice in production Node.js apps.

const express = require('express');
const logger = require('./middleware/logger');
const errorHandler = require('./middleware/error-handler');
const AppError = require('./errors/app-error');

// Import route modules
const authRoutes = require('./routes/auth.routes');
const usersRoutes = require('./routes/users.routes');
const tasksRoutes = require('./routes/tasks.routes');
const streamRoutes = require('./routes/stream.routes');
const githubRoutes = require('./routes/github.routes');

const app = express();

// --- MIDDLEWARE ORDER MATTERS ---
// Express processes middleware in the order you mount them.
// This is fundamentally different from framework-based routing where
// middleware is configured in a separate file or annotation.

// 1. Parse JSON bodies. Without this, req.body is undefined.
app.use(express.json());

// 2. Log every request. Mounted early so it captures everything,
//    including requests that fail validation or auth.
app.use(logger);

// --- ROUTES ---
// Each route module is a mini-app with its own middleware and handlers.
// The first argument is the path prefix.
app.use('/auth', authRoutes);
app.use('/users', usersRoutes);
app.use('/tasks', tasksRoutes);
app.use('/stream', streamRoutes);
app.use('/github', githubRoutes);

// Health check — useful for load balancers and uptime monitoring
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// --- 404 CATCH-ALL ---
// If no route matched, create a 404 error. This MUST come after all routes.
app.use((req, res, next) => {
  next(AppError.notFound(`Cannot ${req.method} ${req.originalUrl}`));
});

// --- ERROR HANDLER ---
// MUST be the last middleware. Express identifies it by the 4-parameter
// signature (err, req, res, next). All errors from the entire app end up here.
app.use(errorHandler);

module.exports = app;
