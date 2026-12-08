/* global Deno:readonly */
const start = Deno.serve
const port = Number(Deno.args[0])
Object.assign(Deno, { serve: (handler) => start({ hostname: '127.0.0.1', port }, handler) })
await import(Deno.args[1])
