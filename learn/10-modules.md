# 10 — Modules: CJS vs ESM

> `require` vs `import`. The rift that confuses every Node developer for about a week.

---

## The TL;DR

| | CommonJS (CJS) | ES Modules (ESM) |
|---|---|---|
| File ext | `.js` (default) or `.cjs` | `.mjs` or `.js` with `"type": "module"` |
| Import | `const x = require('x')` | `import x from 'x'` |
| Export | `module.exports = x` | `export default x` |
| Top-level await | no | **yes** |
| `__dirname` | built-in | `import.meta.dirname` (Node 20+) |
| Loading | synchronous | asynchronous |
| Works with | ~everything | growing rapidly |

Your current project is CJS. That's fine. Most tutorials, most legacy codebases, most Stack Overflow answers — all CJS.

---

## Why the split exists

Node invented its own module system (CJS) in 2009 because JavaScript didn't have one. ES2015 finally gave JS a real spec (`import`/`export`). Node has been slowly migrating ever since. Both still coexist.

---

## Identifying which one a project uses

Check `package.json`:

```json
{
  "type": "module"     // this is an ESM project
}
```

No `"type"` field, or `"type": "commonjs"` → CJS. Your project is CJS.

---

## The CJS pattern (what you've been doing)

```js
// math.js
function add(a, b) { return a + b; }
function mul(a, b) { return a * b; }

module.exports = { add, mul };
```

```js
// consumer.js
const { add, mul } = require('./math');
```

**Synchronous.** `require()` runs the file immediately and returns its exports. Module cache = singleton (this is why `require('./prisma')` returns the same instance every time).

---

## The ESM pattern (where the ecosystem is going)

```js
// math.js
export function add(a, b) { return a + b; }
export function mul(a, b) { return a * b; }
// or: export default { add, mul };
```

```js
// consumer.js
import { add, mul } from './math.js';  // note: .js extension REQUIRED
```

**Asynchronous.** Static analysis. Better tree-shaking for bundlers.

---

## The gotchas you will hit

1. **ESM requires file extensions.** `import './math'` → error. Must be `import './math.js'`.
2. **No `__dirname` in ESM.** Use:
   ```js
   import { dirname } from 'node:path';
   import { fileURLToPath } from 'node:url';
   const __dirname = dirname(fileURLToPath(import.meta.url));
   ```
   Or, on Node 20.11+:
   ```js
   const __dirname = import.meta.dirname;
   ```
3. **JSON imports:** ESM needs `with { type: 'json' }`:
   ```js
   import pkg from './package.json' with { type: 'json' };
   ```
4. **Mixing:** CJS **can** `require()` CJS freely. ESM **can** `import` from CJS (with caveats). CJS **cannot** `require()` ESM directly — you need `await import(...)`.

---

## Should you migrate?

**Not yet.** Your current project is small, it works, and the entire backend ecosystem still runs fine on CJS. Migrate when:

- You want top-level `await` (e.g. in config files that fetch secrets)
- You're using a library that's ESM-only
- You start a greenfield project (then absolutely pick ESM)

---

## How to migrate (when the time comes)

1. Add `"type": "module"` to `package.json`
2. Add `.js` extensions to all relative imports: `./prisma` → `./prisma.js`
3. Replace `require()` with `import`, `module.exports = x` with `export default x`
4. Replace `__dirname` with the `fileURLToPath` trick
5. Run `node src/server.js` and fix whatever breaks (usually 1–2 things per file)

A small project like yours is ~2 hours of work.

---

## Dynamic import — works in both worlds

```js
const module = await import('./feature-flag.js');
```

Returns a Promise. Useful when you only need to load something conditionally, or when a CJS file needs to consume an ESM-only library.

---

## Real examples

1. **`chalk` v5** — the terminal color library famously went ESM-only, which broke every CJS project that used it overnight. This is why CJS ↔ ESM interop is practical knowledge, not academic trivia. If you can't upgrade `chalk`, you learn `await import('chalk')` fast.
2. **Modern tRPC / Hono / Astro / SvelteKit** — all ESM-first. Any greenfield project in 2025 starts `"type": "module"` and never looks back. The next time you `npm init`, default to ESM.
3. **Monorepos with mixed packages** — `apps/api` might be CJS (legacy), `apps/worker` might be ESM (new). The same Node runtime handles both. Tooling (TS, Vite, Turbopack) bridges the rest.

---

## The gotcha gotcha

In CJS:
```js
module.exports = { a: 1 };     // replaces whole exports
module.exports.b = 2;          // adds to exports
exports.c = 3;                  // works
exports = { d: 4 };            // BROKEN — reassigns the local var, doesn't update module.exports
```

Last line is the top-5 bug for new Node devs. Just always use `module.exports = { ... }` once at the bottom.

---

## Apply to nodelearn today (~20 min)

Feel both module systems live. Your project stays CJS, but you write one ESM sibling.

1. Create `scratch/esm-test.mjs` at the project root:
   ```js
   import { readFile } from 'node:fs/promises';
   import { fileURLToPath } from 'node:url';
   import { dirname, join } from 'node:path';

   const __dirname = dirname(fileURLToPath(import.meta.url));
   const pkg = JSON.parse(
     await readFile(join(__dirname, '..', 'package.json'), 'utf8')
   );
   console.log('app name:', pkg.name);
   console.log('express version:', pkg.dependencies.express);
   ```
2. Run: `node scratch/esm-test.mjs`
3. **Observe:** top-level `await` worked without any `async function main()` wrapper. That's the ESM killer feature.
4. Now try mixing — in the same file add:
   ```js
   const prisma = (await import('../src/prisma.js')).default;
   // won't work directly — prisma.js is CJS, exports via module.exports
   // try: const prismaMod = await import('../src/prisma.js'); console.log(prismaMod);
   ```
   Inspect what `await import(...)` returns for a CJS module. This is the interop gotcha in action.
5. Commit: `git add scratch && git commit -am "day 10: esm sandbox"`

You haven't migrated the project — that's intentional. But you've now touched both module systems with your own hands.

---

## Next

→ `11-concurrency.md` — `Promise.all`, `allSettled`, AbortController
