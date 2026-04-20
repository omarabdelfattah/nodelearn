# 20 — TypeScript for Node Backends

> Most Node backend jobs in 2026 expect TypeScript. Learn it when the plain-JS patterns are solid.

---

## Why (honestly)

TS isn't magic. It's a static type checker bolted onto JavaScript. In return for some annotation work, you get:

- Autocomplete that actually works (the big win — editors know your types)
- "Did you forget a field?" errors at compile time, not 3am
- Safer refactors (rename a field, see every place it breaks)
- Self-documenting function signatures
- Prisma's generated types — knowing exactly what shape your DB returns

**When NOT to use it:** tiny prototypes, throwaway scripts, or when you haven't yet internalized plain JS. Learn JS first. TS second. You're in the right order.

---

## The setup

```
npm install --save-dev typescript @types/node tsx
npx tsc --init
```

### `tsconfig.json` for Node backends (good starting point)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "moduleResolution": "node",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "forceConsistentCasingInFileNames": true,
    "declaration": false,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

**The key flag: `"strict": true`.** Turns on all the useful checks. Don't disable it to "get code to compile faster" — that's defeating the point.

### Run in dev
```
npx tsx watch src/server.ts
```

`tsx` is the Node runner that understands TypeScript directly (no build step in dev). For production:

```
npx tsc
node dist/server.js
```

---

## The type you'll use 80% of the time

```ts
interface User {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
}

function greet(user: User): string {
  return `hi ${user.name}`;
}
```

Function params typed, return types inferred (or explicit for docs). That's it — most of your TS will look like this.

---

## Prisma + TypeScript = dream team

Prisma generates fully-typed clients from `schema.prisma`. The moment you do:

```ts
const user = await prisma.user.findUnique({ where: { id } });
//     ^ TypeScript knows: User | null
```

Your editor autocompletes every field. Typos become compile errors. Adding a column to `schema.prisma` + running `prisma generate` instantly updates every type in your app.

This alone is worth migrating to TS for.

---

## Express + TypeScript

```ts
import { Request, Response, NextFunction, RequestHandler } from 'express';

interface AuthedRequest extends Request {
  user: { userId: string };
}

const getMe: RequestHandler = async (req, res) => {
  const userId = (req as AuthedRequest).user.userId;
  const user = await prisma.user.findUnique({ where: { id: userId } });
  res.json(user);
};
```

For bigger apps, extend the Express Request globally via module augmentation:

```ts
// src/types/express.d.ts
declare global {
  namespace Express {
    interface Request {
      user?: { userId: string };
    }
  }
}
export {};
```

Now `req.user` is typed everywhere without casting.

---

## Zod + TypeScript = types from runtime validation

You already use Zod. In TypeScript, Zod shines:

```ts
import { z } from 'zod';

const createTaskSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
});

type CreateTaskInput = z.infer<typeof createTaskSchema>;
// { title: string; description?: string }

async function create(userId: string, data: CreateTaskInput) {
  return prisma.task.create({ data: { ...data, userId } });
}
```

**One source of truth for both runtime validation AND compile-time type.** This is the killer combo.

---

## Common patterns

### Type a config object (with Zod)
```ts
const configSchema = z.object({
  PORT: z.coerce.number().default(3000),
  JWT_SECRET: z.string().min(32),
  DATABASE_URL: z.string().url(),
});

export const config = configSchema.parse(process.env);
export type Config = z.infer<typeof configSchema>;
```

### `Promise<T>` everywhere
```ts
async function getUser(id: string): Promise<User | null> {
  return prisma.user.findUnique({ where: { id } });
}
```

### Discriminated unions — the powerful pattern
```ts
type Result<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function parse(s: string): Result<number> {
  const n = Number(s);
  return isNaN(n) ? { ok: false, error: 'not a number' } : { ok: true, data: n };
}

const r = parse('42');
if (r.ok) {
  console.log(r.data);  // TS knows r.data exists here
} else {
  console.log(r.error); // TS knows r.error exists here
}
```

---

## The traps

1. **`any`.** The escape hatch that defeats the whole point. Every time you type `any`, stop and ask "can this be `unknown` instead?" `unknown` forces you to narrow before use. Set `noImplicitAny: true` (it's on by default in `strict`).
2. **Type assertions (`as`).** Saying "trust me bro" to the compiler. Use sparingly, and only when you genuinely know more than TS.
3. **Over-generics.** You don't need `<T extends Record<string, unknown>>` for every utility function. Start concrete, generalize when patterns emerge.
4. **Fighting the types.** If a type feels impossible to express, your data model probably needs rethinking, not the types.

---

## Migrating your current project to TypeScript

~2 hours of work for your current codebase:

1. `npm install -D typescript @types/node @types/express @types/bcrypt @types/jsonwebtoken tsx`
2. `npx tsc --init` (use the config above)
3. Rename `src/**/*.js` → `src/**/*.ts`
4. Fix errors file by file. Most are `req: Request, res: Response` annotations.
5. Update `package.json`:
   ```json
   "scripts": {
     "dev": "tsx watch src/server.ts",
     "build": "tsc",
     "start": "node dist/server.js"
   }
   ```
6. Add `dist/` to `.gitignore`

Worth doing **after** you've finished this learning folder. Not before.

---

## Real examples

1. **Refactoring a 500-file codebase in an afternoon** — rename a model field, let the compiler tell you every broken reference. Impossible in plain JS. Routine in TS. This is the "why senior devs insist on TS" argument in one sentence.
2. **Prisma's generated types catching schema drift** — add a new column, hit save on `schema.prisma`, run `prisma generate`. If any service still references the old shape, compile error. The DB and the code stay honest with each other.
3. **tRPC** — end-to-end typed APIs. You define the server, the client auto-infers types. Change the server, the client immediately has compile errors on the frontend. This is what TS unlocks at scale.

---

## Apply to nodelearn today (~25 min)

Taste TypeScript without migrating the whole app.

1. `npm install --save-dev typescript @types/node tsx`
2. Create `tsconfig.json` at the project root with the config from above.
3. Create `scratch/ts-taste.ts`:
   ```ts
   import { z } from 'zod';

   const createTaskSchema = z.object({
     title: z.string().min(1),
     description: z.string().optional(),
     priority: z.enum(['low', 'med', 'high']).default('med'),
   });

   type CreateTaskInput = z.infer<typeof createTaskSchema>;

   function summarize(input: CreateTaskInput): string {
     return `${input.priority.toUpperCase()}: ${input.title}`;
   }

   const parsed = createTaskSchema.parse({ title: 'ship it' });
   console.log(summarize(parsed));
   ```
4. Run: `npx tsx scratch/ts-taste.ts` → prints `MED: ship it`
5. Now break it:
   - Change `input.title` → `input.titel`. VS Code/editor shows a red squiggle **before you run**. That's the whole pitch.
   - Remove `title` from the parsed object. Zod throws at runtime — but TS also knew statically that `title` was required.
6. **Decide:** finish the `learn/` folder first, then migrate the whole nodelearn project using the 6-step plan above. Don't migrate today.
7. Commit: `git commit -am "day 20: ts taste test"`

You've now touched the exact combo (Zod + inferred types) that powers 90% of production TS backends.

---

## Next

→ `21-your-first-app.md` — time to build something of your own
