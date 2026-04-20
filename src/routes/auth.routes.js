// WHY THIN HANDLERS: Each handler does 3 things max:
//   1. Extract data from the request
//   2. Call a service
//   3. Send the response
//
// That's it. No business logic here. If your handler is longer than ~10
// lines, the logic probably belongs in a service.
//
// Notice: the validate middleware runs BEFORE the handler. By the time
// we get here, req.body is already validated and stripped of unknown fields.

const { Router } = require('express');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/async-handler');
const { registerSchema, loginSchema } = require('../schemas/auth.schema');
const authService = require('../services/auth.service');

const router = Router();

router.post('/register', validate(registerSchema), asyncHandler(async (req, res) => {
  const result = await authService.register(req.body);
  res.status(201).json(result);
}));

router.post('/login', validate(loginSchema), asyncHandler(async (req, res) => {
  const result = await authService.login(req.body);
  res.json(result);
}));

module.exports = router;
