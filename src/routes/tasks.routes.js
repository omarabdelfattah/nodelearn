const { Router } = require('express');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/async-handler');
const { createTaskSchema, updateTaskSchema } = require('../schemas/tasks.schema');
const tasksService = require('../services/tasks.service');

const router = Router();

// All task routes require authentication.
// router.use(auth) applies the middleware to every route below it.
// This is cleaner than adding `auth` to each route individually.
router.use(auth);

// GET /tasks?completed=true — list user's tasks with optional filter
router.get('/', asyncHandler(async (req, res) => {
  const tasks = await tasksService.list(req.user.userId, req.query);
  res.json(tasks);
}));

// POST /tasks — create a new task
router.post('/', validate(createTaskSchema), asyncHandler(async (req, res) => {
  const task = await tasksService.create(req.user.userId, req.body);
  res.status(201).json(task);
}));

// GET /tasks/:id — get a single task
router.get('/:id', asyncHandler(async (req, res) => {
  const task = await tasksService.getById(req.params.id, req.user.userId);
  res.json(task);
}));

// PATCH /tasks/:id — partial update (not PUT, because we only send changed fields)
router.patch('/:id', validate(updateTaskSchema), asyncHandler(async (req, res) => {
  const task = await tasksService.update(req.params.id, req.user.userId, req.body);
  res.json(task);
}));

// DELETE /tasks/:id
router.delete('/:id', asyncHandler(async (req, res) => {
  await tasksService.remove(req.params.id, req.user.userId);
  res.status(204).end();
}));

// GET /tasks/export — download user's tasks as CSV
router.get('/export', asyncHandler(async (req, res) => {
  const file = await tasksService.exportCsv(req.user.userId);
  res.download(file);
}));

module.exports = router;
