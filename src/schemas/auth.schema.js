// WHY CO-LOCATED SCHEMAS: Validation schemas live near the routes that use
// them. In Node.js, you don't need a separate "FormRequest" class like
// Laravel. A plain Zod schema does the job — it validates, transforms,
// and strips unknown fields in one step.

const { z } = require('zod');

const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(1, 'Name is required'),
});

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

module.exports = { registerSchema, loginSchema };
