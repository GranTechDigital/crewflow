// Receptor temporário de diagnóstico. Não envia dados ao Drake nem segue URLs.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes, randomUUID, timingSafeEqual } = require('node:crypto');

const directory = path.resolve(__dirname, '../tmp/drake-webhook');
const port = Number(process.env.DRAKE_CAPTURE_PORT || 3110);
const limit = 2 * 1024 * 1024;
const route = '/api/intake/events';
const configPath = path.join(directory, 'config.local.json');

async function main() {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Porta inválida.');
  await fs.mkdir(directory, { recursive: true });
  try {
    await fs.writeFile(configPath, JSON.stringify({ token: randomBytes(32).toString('hex') }, null, 2), { flag: 'wx', mode: 0o600 });
  } catch (error) { if (error.code !== 'EEXIST') throw error; }
  const { token } = JSON.parse(await fs.readFile(configPath, 'utf8'));
  if (typeof token !== 'string' || token.length < 32) throw Error('Token local inválido.');
  const expected = Buffer.from(token);
  const server = http.createServer(async (request, response) => {
    const reply = (status, body) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      response.end(JSON.stringify(body));
    };
    try {
      if (request.method === 'GET' && request.url === '/healthz') return reply(200, { ok: true });
      if (request.url !== route) return reply(404, { error: 'Rota não encontrada.' });
      if (request.method !== 'POST') return reply(405, { error: 'Use POST.' });
      const supplied = Buffer.from(String(request.headers.authorization || '').replace(/^Bearer\s+/i, ''));
      if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return reply(401, { error: 'Token inválido.' });
      if (!/^application\/(json|[\w.+-]+\+json)(?:\s*;|$)/i.test(request.headers['content-type'] || '')) return reply(415, { error: 'Use Content-Type: application/json.' });
      if (request.headers['content-encoding'] && request.headers['content-encoding'] !== 'identity') return reply(415, { error: 'Envie JSON sem compressão.' });
      if (Number(request.headers['content-length']) > limit) return reply(413, { error: 'Limite de 2 MB.' });
      const chunks = []; let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > limit) return reply(413, { error: 'Limite de 2 MB.' });
        chunks.push(chunk);
      }
      const rawBody = Buffer.concat(chunks).toString('utf8');
      let body;
      try { body = JSON.parse(rawBody); } catch { return reply(400, { error: 'JSON inválido.' }); }
      if (!body || typeof body !== 'object') return reply(400, { error: 'Envie um objeto ou array JSON.' });
      const id = randomUUID();
      const receivedAt = new Date().toISOString();
      const filename = `${receivedAt.replace(/[:.]/g, '-')}-${id}.json`;
      await fs.writeFile(path.join(directory, filename), JSON.stringify({ id, receivedAt, contentType: request.headers['content-type'], bytes: size, body, rawBody }, null, 2), { flag: 'wx', mode: 0o600 });
      console.log(JSON.stringify({ receivedAt, id, bytes: size, filename }));
      return reply(200, { received: true, id });
    } catch {
      if (!response.headersSent && !response.destroyed) reply(500, { error: 'Não foi possível salvar o recebimento.' });
    }
  });
  server.requestTimeout = 30000;
  server.headersTimeout = 15000;
  server.maxHeadersCount = 50;
  server.on('error', error => { console.error(error.message); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => console.log(`Receptor: http://127.0.0.1:${port}${route}\nToken: ${configPath}\nRecebimentos: ${directory}`));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
