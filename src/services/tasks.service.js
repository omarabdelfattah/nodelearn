// WHY OWNERSHIP CHECKS: Every task operation verifies that the task belongs
// to the requesting user. We return "not found" even when the task exists
// but belongs to someone else — this prevents enumeration attacks (an attacker
// can't tell if a task ID is valid by getting 403 vs 404).

const prisma = require('../prisma');
const AppError = require('../errors/app-error');
const bus = require('../events/bus');
const fs = require('node:fs/promises');
const path = require('node:path');

async function list(userId, filters = {}) {
  const where = { userId };

  // Optional filter by completion status
  if (filters.completed !== undefined) {
    where.completed = filters.completed === 'true';
  }

  return prisma.task.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });
}

async function getById(id, userId) {
  const task = await prisma.task.findUnique({ where: { id } });

  // Same message for "doesn't exist" and "not yours" — intentional
  if (!task || task.userId !== userId) {
    throw AppError.notFound('Task not found');
  }

  return task;
}

async function create(userId, data) {
  const task = await prisma.task.create({
    data: {
      ...data,
      userId,
    },
  });

  bus.emit('task.created', task);
  return task;
}

async function update(id, userId, data) {
  // Verify ownership first
  await getById(id, userId);

  return prisma.task.update({
    where: { id },
    data,
  });
}

async function remove(id, userId) {
  // Verify ownership first
  await getById(id, userId);

  return prisma.task.delete({ where: { id } });
}

async function exportCsv(userId) {
  const tasks = await prisma.task.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
  const header = 'id,title,completed,createdAt\n';
  const rows = tasks.map(t =>
    `${t.id},"${t.title.replace(/"/g, '""')}",${t.completed},${t.createdAt.toISOString()}`
  ).join('\n');
  const outDir = path.join(__dirname, '..', '..', 'exports');
  await fs.mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, `tasks-${userId}.csv`);
  await fs.writeFile(outPath, header + rows, 'utf8');
  return outPath;
}

module.exports = { list, getById, create, update, remove, exportCsv };
