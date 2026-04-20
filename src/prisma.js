// WHY: In Node.js, the module system IS your dependency injection.
//
// When you require() a module, Node caches it. Every file that does
// require('./prisma') gets the SAME instance. This is how singletons
// work in Node — no DI container, no service locator, no framework magic.
//
// Compare this to Laravel where you'd register a singleton in a service
// provider. In Node, it's just... a module.

const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

module.exports = prisma;
