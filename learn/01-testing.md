# 01 — Testing with `node --test`

> No Jest. No Vitest. No config. Just Node.

---

## Why this first?

Until you can write tests, every change is a prayer. Tests turn "I hope this works" into "I know this works."

Node 18+ ships with a built-in test runner. Zero dependencies. Can't break from framework drama.

---

## 30-second hello world

Create `tests/sanity.test.js`:

```js
const { test } = require('node:test');
const assert = require('node:assert/strict');

test('1 + 1 = 2', () => {
  assert.equal(1 + 1, 2);
});
```

Run:
```
node --test
```

Green. You're testing.

---

## The real thing — test your actual code

```js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const AppError = require('../src/errors/app-error');

test('AppError.notFound has status 404', () => {
  const err = AppError.notFound('nope');
  assert.equal(err.statusCode, 404);
  assert.equal(err.isOperational, true);
});

test('AppError.conflict has status 409', () => {
  assert.equal(AppError.conflict('dup').statusCode, 409);
});
```

Key tools:
| Function | Use |
|---|---|
| `test(name, fn)` | define one test, `fn` can be async |
| `assert.equal(a, b)` | `===` check |
| `assert.deepEqual(a, b)` | object/array deep compare |
| `assert.rejects(fn, match)` | async function should throw |
| `assert.throws(fn, match)` | sync function should throw |
| `test.beforeEach(fn)` | setup before each test in a file |
| `test.describe('group', () => {...})` | nest tests under a group |

---

## Testing async services

```js
test('getById throws 404 for unknown task', async () => {
  await assert.rejects(
    () => tasksService.getById('fake-id', 'fake-user'),
    { statusCode: 404 }
  );
});
```

`await assert.rejects(...)` — matches the thrown error against the expected shape.

---

## Test pyramid in one sentence

Write **many fast unit tests** (pure functions), **some integration tests** (hit a real DB), **very few end-to-end tests** (spin up the whole server).

---

## Real examples

1. **Stripe's SDK test suite** — every API method has a unit test that asserts the exact JSON shape it builds, so a typo in a field name fails CI instead of breaking a customer's checkout in production.
2. **Prisma's own repo** — runs the same test suite against SQLite, Postgres, and MySQL. That's integration testing turned up to 11. You'll rarely need that much, but the pattern (run suite, swap backend, run again) is gold.
3. **A side-project todo app** — one test that asserts "creating a task returns the user's id on it" catches the #1 bug when refactoring: ownership accidentally getting dropped. This is the level of testing that actually saves your bacon on solo projects.

---

## The gotcha

Your services call Prisma. In tests you either:

1. **Integration:** point `DATABASE_URL` at a test DB (`nodelearn_test`). Truth, slower.
2. **Mock:** use Node's built-in mock — `test.mock.method(prisma.user, 'findUnique', ...)`. Fast, lies more.

Start with integration. You'll care about speed later.

---

## Apply to nodelearn today (~20 min)

Add your first real tests to the project.

1. Create a `tests/` folder at the project root: `D:/projects/nodelearn/tests/`
2. Create `tests/app-error.test.js`:
   ```js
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
   ```
3. Add a script to `package.json`: `"test": "node --test"`
4. Run: `npm test`
5. **Verify:** 5 green checks. Now break one test (change `404` to `405`), rerun, watch it fail loudly with the line number. Fix it back.
6. Commit: `git add tests package.json && git commit -m "day 01: first tests"`

You just built the safety net that every future change rides on.

---

## Next

→ `02-http-client.md` — calling other APIs from Node
