# 03 — Filesystem with `fs/promises`

> Reading files, writing files, walking directories — the async way.

---

## Why you need this

Configs, log files, uploaded images, generated PDFs, CSV exports, cached responses. Anything that hits disk.

---

## The three imports you'll use

```js
const fs = require('node:fs/promises');  // async versions — use these
const path = require('node:path');        // cross-platform path joining
const { createReadStream, createWriteStream } = require('node:fs'); // for big files
```

**Never use `fs` (the sync/callback version) in a server.** `fs/promises` returns real promises and plays nice with `await`.

---

## Read a file

```js
const content = await fs.readFile('./config.json', 'utf8');
const parsed = JSON.parse(content);
```

**Gotcha:** forgetting `'utf8'` gives you a raw `Buffer` instead of a string. Usually not what you want.

---

## Write a file

```js
await fs.writeFile('./output.txt', 'hello world', 'utf8');
```

Overwrites. To append:

```js
await fs.appendFile('./log.txt', 'new line\n', 'utf8');
```

---

## Check if a file exists (the correct way)

```js
try {
  await fs.access('./file.txt');
  // exists
} catch {
  // doesn't exist
}
```

There's no `fs.exists()` on purpose — it encourages race conditions (TOCTOU: file exists at check time, gone by read time). Just try the operation and catch.

---

## List a directory

```js
const entries = await fs.readdir('./uploads');
console.log(entries); // ['a.jpg', 'b.pdf', 'notes']
```

With file types:
```js
const entries = await fs.readdir('./uploads', { withFileTypes: true });
for (const e of entries) {
  if (e.isDirectory()) console.log('dir:', e.name);
  else console.log('file:', e.name);
}
```

---

## The `path` module — always use it

**Bad:**
```js
const full = './uploads/' + filename;  // breaks on Windows, vulnerable to '../'
```

**Good:**
```js
const full = path.join(__dirname, 'uploads', filename);
```

`path.join` handles separators (`/` vs `\`) across OS. `__dirname` is the directory of the current file, not where `node` was launched.

---

## Security: path traversal attack

If user input becomes part of a path, **sanitize it**:

```js
const filename = req.params.name;          // user-controlled
const safe = path.basename(filename);       // strips '../../../etc/passwd'
const full = path.join('./uploads', safe);
await fs.readFile(full);
```

`path.basename` throws away any directory parts. Without this, a user can read `../../../.env`. Real bug, real CVE, happens constantly.

---

## Big files → use streams

Reading a 2GB file with `fs.readFile` loads it all into RAM. Instead:

```js
const { createReadStream } = require('node:fs');
createReadStream('./big.csv').pipe(res); // stream straight to response
```

More in `05-streams.md`.

---

## Real examples

1. **Vercel's Next.js build cache** — reads/writes chunks of compiled pages to disk via `fs/promises`. When you hit `next build`, thousands of `.html` and `.js` files get written with `path.join(distDir, route)`. `path.join` not `+` — otherwise Windows devs can't ship.
2. **A PDF receipt service** — user hits `/invoice/:id/pdf`, your backend generates the PDF to `/tmp/invoice-<id>.pdf`, streams it back with `createReadStream`, then deletes with `fs.unlink`. Tempfile + stream + cleanup is the whole pattern.
3. **GitHub Actions log archival** — long-running CI writes logs via `fs.appendFile` as they happen, then at the end gzips them with a stream. Every CI system you've ever used does a version of this.

---

## The gotcha

Relative paths (`./config.json`) are **relative to where you ran `node`**, not the file doing the reading. In dev they look the same. In prod they bite.

**Always** anchor with `__dirname`:
```js
path.join(__dirname, 'config.json')
```

---

## Apply to nodelearn today (~20 min)

Add a CSV export of the current user's tasks.

1. Add to `src/services/tasks.service.js`:
   ```js
   const fs = require('node:fs/promises');
   const path = require('node:path');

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

   module.exports = { ...module.exports, exportCsv };
   ```
2. Add a route in `src/routes/tasks.routes.js`:
   ```js
   router.get('/export', asyncHandler(async (req, res) => {
     const file = await tasksService.exportCsv(req.user.userId);
     res.download(file);
   }));
   ```
3. Add `exports/` to `.gitignore` (you don't want to commit user data).
4. **Verify:**
   - Register + create 2 tasks
   - `curl -OJ http://localhost:3000/tasks/export -H "Authorization: Bearer <token>"`
   - Open the downloaded CSV — see your tasks
5. Commit: `git commit -am "day 03: csv export"`

You just used `fs/promises`, `path.join` (cross-platform safe), and `__dirname` anchoring all at once.

---

## Next

→ `04-events.md` — EventEmitter, the pattern under Express itself
