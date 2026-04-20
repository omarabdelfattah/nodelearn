const { test } = require('node:test');
const assert = require('node:assert/strict');
const AppError = require('../src/errors/app-error');

test('AppError.badRequest has status 400', () => {
  assert.equal(AppError.badRequest('x').statusCode, 400);
});
test('AppError.unauthorized has status 401', () => {
  assert.equal(AppError.unauthorized('x').statusCode, 401);
});
test('AppError.notFound has status 404', () => {
  assert.equal(AppError.notFound('x').statusCode, 404);
});
test('AppError.conflict has status 409', () => {
  assert.equal(AppError.conflict('x').statusCode, 409);
});
test('all AppErrors are operational', () => {
  assert.equal(AppError.notFound('x').isOperational, true);
});

test('AppError keeps provided message', () => {
  const err = AppError.badRequest('invalid payload');
  assert.equal(err.message, 'invalid payload');
});