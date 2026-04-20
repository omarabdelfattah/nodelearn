const { Router } = require('express');
const asyncHandler = require('../utils/async-handler');
const githubService = require('../services/github.service');

const router = Router();
router.get('/:username', asyncHandler(async (req, res) => {
  res.json(await githubService.getUser(req.params.username));
}));
module.exports = router;