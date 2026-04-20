// WHY STREAMING: Node.js was built for I/O. Streaming is one of its
// superpowers — you can process data chunk by chunk without loading
// everything into memory. This is how Node handles large files, real-time
// data, and server-sent events efficiently.
//
// These examples demonstrate two streaming patterns:
//   1. Server-Sent Events (SSE) — push data to the client over time
//   2. File streaming — pipe a file to the response without buffering

const { Router } = require('express');
const { Readable } = require('stream');

const router = Router();

// EXAMPLE 1: Server-Sent Events (SSE) countdown
//
// SSE is a simple protocol for server → client streaming. The client
// opens a connection and the server pushes events. Unlike WebSockets,
// SSE is one-directional and works over plain HTTP.
//
// EVENT LOOP LESSON: setInterval() is non-blocking. Between each tick,
// the event loop is free to handle other requests. This is why Node can
// serve thousands of concurrent SSE connections on a single thread —
// none of them block.
router.get('/countdown', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  let count = 10;

  const interval = setInterval(() => {
    // SSE format: "data: <payload>\n\n"
    res.write(`data: ${JSON.stringify({ count, message: `${count} seconds remaining` })}\n\n`);

    if (count <= 0) {
      res.write(`data: ${JSON.stringify({ count: 0, message: 'Done!' })}\n\n`);
      clearInterval(interval);
      res.end();
    }

    count--;
  }, 1000);

  // IMPORTANT: Clean up when the client disconnects.
  // Without this, the interval keeps running even after the client is gone.
  // This is a common memory leak in Node.js SSE implementations.
  req.on('close', () => {
    clearInterval(interval);
  });
});

// EXAMPLE 2: Stream generated data (simulates a large CSV export)
//
// Instead of building the entire CSV in memory and then sending it,
// we create a readable stream that generates rows on demand. Node pipes
// it to the response with backpressure handling — if the client is slow,
// Node automatically pauses the stream instead of buffering everything.
//
// In a real app, you'd stream from a database cursor or a file on disk.
// router.get('/csv', (req, res) => {
//   res.setHeader('Content-Type', 'text/csv');
//   res.setHeader('Content-Disposition', 'attachment; filename="tasks-export.csv"');

//   // Create a readable stream that generates CSV rows
//   let row = 0;
//   const totalRows = 1000;

//   const csvStream = new Readable({
//     read() {
//       if (row === 0) {
//         this.push('id,title,completed,created_at\n');
//         row++;
//         return;
//       }

//       if (row > totalRows) {
//         this.push(null); // null signals "end of stream"
//         return;
//       }

//       // Simulate a row of data
//       this.push(`${row},Task ${row},${row % 2 === 0},2024-01-${String(row % 28 + 1).padStart(2, '0')}\n`);
//       row++;
//     },
//   });

//   // .pipe() connects the readable stream to the response (a writable stream).
//   // It handles backpressure automatically — if the client reads slowly,
//   // the readable stream pauses. No buffering, no memory issues.
//   csvStream.pipe(res);

//   // Handle errors in the stream
//   csvStream.on('error', (err) => {
//     console.error('Stream error:', err);
//     res.end();
//   });
// });


const prisma = require('../prisma');
const auth = require('../middleware/auth');
router.get('/tasks.ndjson', auth, async (req, res) => {
  res.setHeader('Content-Type', 'application/x-ndjson');
  res.setHeader('Cache-Control', 'no-cache');

  let cursor = undefined;
  while (true) {
    const batch = await prisma.task.findMany({
      where: { userId: req.user.userId },
      take: 100,
      ...(cursor && { skip: 1, cursor: { id: cursor } }),
      orderBy: { id: 'asc' },
    });
    if (batch.length === 0) break;
    for (const t of batch) res.write(JSON.stringify(t) + '\n');
    cursor = batch[batch.length - 1].id;
  }
  res.end();
});

module.exports = router;
