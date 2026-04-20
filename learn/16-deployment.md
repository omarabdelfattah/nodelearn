# 16 — Deployment

> Getting your Node app onto a real server without it catching fire.

---

## The two realistic paths

| Path | When to use |
|---|---|
| **PM2 on a VPS** (DigitalOcean, Hetzner, Linode) | simple apps, small teams, low cost, full control |
| **Container on a PaaS** (Fly.io, Railway, Render) | zero-ops, pay per use, git-push-to-deploy |

Skip Kubernetes until you actually need it. You probably don't. Most indie/small-team Node apps run fine on a $5 VPS.

---

## Path A: PM2 + VPS (the pragmatic path)

### Setup once:
```
# on the server
sudo apt install nodejs npm postgresql nginx
sudo npm install -g pm2

# clone your repo, install deps, run migrations
git clone <your repo>
cd your-app
npm ci --production
npx prisma migrate deploy
```

### Start the app:
```
pm2 start src/server.js --name api -i max
pm2 start src/workers/email.worker.js --name email-worker
pm2 save
pm2 startup   # generates a systemd unit that auto-restarts on boot
```

### Zero-downtime deploys:
```
git pull
npm ci --production
npx prisma migrate deploy
pm2 reload api    # old workers finish requests, new ones take over
```

### Nginx in front:
```nginx
server {
    listen 80;
    server_name yourapp.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;     # WebSocket support
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Run `certbot --nginx` to get HTTPS for free. You're live.

---

## Path B: Docker + PaaS

### The Dockerfile

```dockerfile
FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --production

FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate

FROM node:22-alpine
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY . .
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "src/server.js"]
```

Why the multi-stage:
1. **`deps`** = production-only deps (smaller)
2. **`build`** = needs full deps to run `prisma generate`
3. **Final image** = tiny Alpine + production deps + generated Prisma client

Final image ~150 MB (vs ~1.2 GB if you just `COPY . .` with dev deps). Smaller images pull faster, start faster, attack surface smaller.

### `.dockerignore`

```
node_modules
.env
.env.*
.git
tests
*.log
```

Never copy your local `node_modules` or `.env` into the image. Hard-learned lesson.

### Build & run

```
docker build -t my-api .
docker run -p 3000:3000 --env-file .env my-api
```

### Deploy to Fly.io (as one example)

```
fly launch                    # generates fly.toml
fly secrets set JWT_SECRET=...
fly deploy                     # builds image, deploys globally
```

Railway, Render, Fly — all similar. Git push → CI builds → deploys.

---

## Process signal handling (you already did this)

Your `server.js` listens for `SIGTERM` and `SIGINT`. Docker/PM2/systemd all send `SIGTERM` when stopping. Your graceful shutdown = in-flight requests finish, DB closes cleanly, no connection resets. **This is non-negotiable for production.**

---

## Health checks — the platform wants these

Load balancers and orchestrators (K8s, Fly, Railway) ping your app regularly to know if it's alive. You already have `GET /health`. Make it richer:

```js
app.get('/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    await redis.ping();
    res.json({ status: 'ok' });
  } catch (err) {
    res.status(503).json({ status: 'degraded', error: err.message });
  }
});
```

**Liveness** (am I running?) vs **Readiness** (can I serve traffic?) — more in `17-observability.md`.

---

## Environment setup

Production `.env` should NEVER be committed. Get values from:

- PaaS dashboard (Fly secrets, Railway env vars)
- Systemd `Environment=` directives + a non-world-readable file
- Secret manager (AWS Secrets Manager, Vault)

And: **use a real `DATABASE_URL`** with connection pooling params:
```
postgresql://user:pass@host:5432/db?connection_limit=10&pool_timeout=20
```

---

## Running migrations in production

**Never** run `prisma migrate dev` in prod. It's a dev-only command that can reset data.

**Use:**
```
npx prisma migrate deploy
```

Runs only pending migrations, no prompts, no schema sync. Put this in your deploy script, **before** the new app version starts.

---

## Rollbacks

Rollbacks are not "press the button." They require:
- **App rollback:** redeploy the previous image/commit (easy)
- **DB rollback:** much harder — you usually forward-fix with a new migration, don't reverse

**Rule:** never write a migration that can't coexist with both the old and new app versions. That means: add columns nullable, backfill, then make non-null in a follow-up migration.

This is the #1 outage cause in small-team deploys.

---

## The gotcha

`npm ci` vs `npm install`:
- `npm ci`: exact install from `package-lock.json`, fast, reproducible. **Use in CI and prod.**
- `npm install`: can update `package-lock.json`, slower. Use only in dev when adding deps.

If your prod doesn't pin versions, you get "works on my machine" deploys.

---

## Real examples

1. **Fly.io `fly launch`** — scans your repo, generates a `Dockerfile` + `fly.toml`, deploys globally in one command. Under the hood it's the same multi-stage Dockerfile you're about to write.
2. **Railway's GitHub auto-deploy** — every push to `main` triggers a Docker build and rolling deploy. Failing health check = automatic rollback. Zero config on your side.
3. **Netflix's "Spinnaker" pipelines** — same idea at planet scale: build → canary → auto-promote. Your PM2 `reload` is the indie-dev version of the same "graceful handoff" story.

---

## Apply to nodelearn today (~30 min)

Containerize your nodelearn app.

1. Create `D:/projects/nodelearn/Dockerfile`:
   ```dockerfile
   FROM node:22-alpine AS deps
   WORKDIR /app
   COPY package*.json ./
   RUN npm ci --omit=dev

   FROM node:22-alpine AS build
   WORKDIR /app
   COPY package*.json ./
   RUN npm ci
   COPY prisma ./prisma
   RUN npx prisma generate

   FROM node:22-alpine
   WORKDIR /app
   COPY --from=deps /app/node_modules ./node_modules
   COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
   COPY . .
   ENV NODE_ENV=production
   EXPOSE 3000
   CMD ["node", "src/server.js"]
   ```
2. Create `D:/projects/nodelearn/.dockerignore`:
   ```
   node_modules
   .env
   .env.*
   .git
   tests
   learn
   exports
   *.log
   ```
3. Build: `docker build -t nodelearn .`
4. Point `DATABASE_URL` at your host DB using `host.docker.internal` instead of `localhost`:
   ```
   docker run --rm -p 3000:3000 \
     -e DATABASE_URL="postgresql://postgres:postgres@host.docker.internal:5432/nodelearn" \
     -e JWT_SECRET="your-secret-key-at-least-32-characters-long!!" \
     -e NODE_ENV=production \
     nodelearn
   ```
5. **Verify:**
   - `curl http://localhost:3000/health` → `{"status":"ok"}`
   - `docker image ls nodelearn` → image size under ~250MB
   - Ctrl+C the container — watch your graceful shutdown handler log "SIGTERM received"
6. Commit `Dockerfile` + `.dockerignore`: `git commit -am "day 16: dockerize"`

You now have the same artifact running in dev and any PaaS. That's deployment solved.

---

## Next

→ `17-observability.md` — how to know what's happening in production
