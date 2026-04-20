const { z } = require('zod');

const createTaskSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().optional(),
});

// For updates, everything is optional — you only send what you want to change.
// This is the PATCH semantics: partial updates, not full replacement.
const updateTaskSchema = z.object({
  title: z.string().min(1, 'Title cannot be empty').optional(),
  description: z.string().optional(),
  completed: z.boolean().optional(),
});

module.exports = { createTaskSchema, updateTaskSchema };
