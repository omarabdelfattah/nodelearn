const { Router } = require('express');
const auth = require('../middleware/auth');
const asyncHandler = require('../utils/async-handler');
const usersService = require('../services/users.service');

const router = Router();

// GET /users/me — get the authenticated user's profile.
// The auth middleware puts userId on req.user, then the handler uses it.
router.get('/me', auth, asyncHandler(async (req, res) => {
  const user = await usersService.getProfile(req.user.userId);
  res.json(user);
}));

module.exports = router;
