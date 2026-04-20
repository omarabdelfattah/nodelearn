# 13 — Buffers & Encoding

> When you leave the happy land of strings and JSON, you're in Buffer territory.

---

## What's a Buffer?

A fixed-size chunk of raw bytes. Node's `Buffer` is a subclass of `Uint8Array`. You use it for:

- File contents (before converting to string)
- Network payloads (raw TCP data)
- Binary formats (images, PDFs, zip files)
- Crypto (hashing, signing, encrypting)
- WebSocket binary messages

Strings in JavaScript are UTF-16. The world is UTF-8. Buffers are how Node bridges that.

---

## Creating buffers

```js
// from a string
const buf1 = Buffer.from('hello');              // [104, 101, 108, 108, 111]

// empty, fixed size, zeroed
const buf2 = Buffer.alloc(16);                  // 16 bytes of 0

// from hex
const buf3 = Buffer.from('48656c6c6f', 'hex');  // "Hello"

// from base64
const buf4 = Buffer.from('SGVsbG8=', 'base64'); // "Hello"
```

**Never use** `Buffer(size)` (the constructor) — it's deprecated and returns uninitialized memory. Use `Buffer.alloc()` (zeroed) or `Buffer.allocUnsafe()` (faster, may contain old RAM data) instead.

---

## Converting buffers → strings

```js
buf.toString('utf8');     // default, what you want 99% of the time
buf.toString('hex');       // for debugging, crypto output
buf.toString('base64');    // for embedding in JSON/URLs
```

**Gotcha:** if you slice a UTF-8 buffer in the middle of a multi-byte character, you get garbage. Use `StringDecoder` for incremental decoding:

```js
const { StringDecoder } = require('node:string_decoder');
const decoder = new StringDecoder('utf8');

decoder.write(chunk1);  // accumulates partial characters
decoder.write(chunk2);
const str = decoder.end();
```

Streams already use this under the hood when you set `{ encoding: 'utf8' }`.

---

## Reading and writing binary data

```js
const buf = Buffer.alloc(16);

buf.writeUInt8(0xFF, 0);         // byte at offset 0
buf.writeUInt32LE(1234, 4);      // 32-bit little-endian at offset 4
buf.writeDoubleBE(3.14, 8);      // 8-byte double big-endian at offset 8

const byte = buf.readUInt8(0);
const int  = buf.readUInt32LE(4);
```

LE = little-endian (Intel, x86). BE = big-endian (network protocols). **Network byte order is big-endian** — most protocols (TCP, IP, DNS) use BE.

You'll see these methods when parsing binary file formats or protocol headers.

---

## Common real uses

### Hashing
```js
const { createHash } = require('node:crypto');
const hash = createHash('sha256').update('hello').digest('hex');
// "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
```

### File fingerprint
```js
const { createReadStream } = require('node:fs');
const { createHash } = require('node:crypto');

const hash = createHash('sha256');
for await (const chunk of createReadStream('big-file')) hash.update(chunk);
console.log(hash.digest('hex'));
```

Constant memory even for 10GB files.

### Base64 encode/decode (embedding in JSON)
```js
const encoded = Buffer.from('secret data').toString('base64');    // "c2VjcmV0IGRhdGE="
const decoded = Buffer.from(encoded, 'base64').toString('utf8');  // "secret data"
```

### Detect file type from magic bytes
```js
async function sniffType(path) {
  const fd = await fs.open(path);
  const buf = Buffer.alloc(8);
  await fd.read(buf, 0, 8, 0);
  await fd.close();

  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'jpeg';
  if (buf.toString('hex', 0, 4) === '89504e47') return 'png';
  if (buf.toString('ascii', 0, 4) === '%PDF') return 'pdf';
  return 'unknown';
}
```

Never trust the file extension from an upload. Check the magic bytes.

---

## Concatenation

```js
const combined = Buffer.concat([bufA, bufB, bufC]);
```

Pass a length as the 2nd arg to skip the size calculation (perf optimization).

---

## The `TextEncoder` / `TextDecoder` API

Web-standard alternative. Works in browsers AND Node. Prefer it for cross-runtime code:

```js
const bytes = new TextEncoder().encode('hello');  // Uint8Array
const str   = new TextDecoder().decode(bytes);    // "hello"
```

---

## Real examples

1. **Image uploads in any SaaS** — the "make sure this JPEG is really a JPEG" check reads the first 3 bytes and verifies `0xFF 0xD8 0xFF`. Clients lie about `Content-Type`; magic bytes don't.
2. **JWT signing** — under the hood, `jsonwebtoken` builds a Buffer from your payload, HMAC-SHA256s it, and base64-encodes the result. You already use JWTs; the whole thing is ~20 lines of Buffer manipulation.
3. **Stripe webhook signature verification** — Stripe sends you `Stripe-Signature: t=...,v1=...`. You recompute `HMAC_SHA256(secret, t + "." + body)` and compare to `v1`. Every webhook handler in the world is a Buffer + crypto dance.

---

## The gotcha

`Buffer.from(someString)` defaults to `utf8`. But `Buffer.from(someArray)` treats the array as **raw byte values**. If you accidentally pass a number, `Buffer.from(100)` used to allocate a 100-byte buffer (fixed in modern Node, now throws). Old tutorials still show the bug. Read before you copy.

---

## Apply to nodelearn today (~25 min)

Add a gzipped JSON export of the user's tasks — streaming, constant memory.

1. Add to `src/routes/tasks.routes.js`:
   ```js
   const { createGzip } = require('node:zlib');
   const { pipeline } = require('node:stream/promises');
   const { Readable } = require('node:stream');

   router.get('/export.json.gz', asyncHandler(async (req, res) => {
     const tasks = await tasksService.list(req.user.userId, {});
     res.setHeader('Content-Type', 'application/gzip');
     res.setHeader('Content-Disposition', 'attachment; filename="tasks.json.gz"');

     const source = Readable.from([JSON.stringify(tasks, null, 2)]);
     await pipeline(source, createGzip(), res);
   }));
   ```
2. **Verify:**
   - `curl -O -J http://localhost:3000/tasks/export.json.gz -H "Authorization: Bearer <token>"`
   - `gunzip -c tasks.json.gz | head` → valid JSON
   - `ls -lh` — gzipped file is a fraction of the raw JSON
3. Bonus check: print the first 3 bytes of the response — gzip magic bytes are `1F 8B 08`. You just verified them by eye.
4. Commit: `git commit -am "day 13: gzipped export"`

You used `Buffer`/`Readable.from`, `pipeline`, and `createGzip` together — the Node std-lib triple-threat.

---

## Next

→ `14-redis.md` — cache, pub/sub, and the secret sauce of scaled Node apps
