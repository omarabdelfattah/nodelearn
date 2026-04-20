const AppError = require('../errors/app-error');

async function getUser(username) {
  const res = await fetch(`https://api.github.com/users/${username}`, {
    headers: { 'User-Agent': 'nodelearn' },
    signal: AbortSignal.timeout(5000),
  });
  if (res.status === 404) throw AppError.notFound('GitHub user not found');
  if (!res.ok) throw AppError.badRequest(`GitHub API failed: ${res.status}`);
  const data = await res.json();
  return { name: data.name, bio: data.bio, followers: data.followers };
}

module.exports = { getUser };