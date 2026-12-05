// Local stand-in for the public Fake Store API (https://fakestoreapi.com), with no dependencies.
//
// Why: Fake Store sits behind Cloudflare, which answers 403 to data-center IPs such as GitHub
// Actions runners. Tests that run there use this stub instead (ADR 0019). It reproduces the
// part of Fake Store's contract this system uses, including its quirks: unknown ids answer
// "200 OK" with an empty body, and a successful login answers 201.
//
//   node tools/fake-store-stub/server.mjs        (PORT=4000 by default)
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT ?? 4000);
const readJson = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const products = readJson('./data/products.json');
const users = readJson('./data/users.json');

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(body === undefined ? '' : JSON.stringify(body));
}

function sendText(res, status, text) {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8' });
  res.end(text);
}

/** Same semantics as Fake Store: `limit` (0 or missing = all) and `sort=desc` by id. */
function listProducts(items, searchParams) {
  const limit = Number(searchParams.get('limit')) || items.length;
  const direction = searchParams.get('sort') === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => (a.id - b.id) * direction).slice(0, limit);
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => resolve(raw));
  });
}

async function login(req, res) {
  let credentials;
  try {
    credentials = JSON.parse((await readBody(req)) || '{}');
  } catch {
    credentials = {};
  }
  const { username, password } = credentials;
  if (!username || !password) {
    sendText(res, 400, 'username and password are not provided in JSON format');
    return;
  }
  const user = users.find((u) => u.username === username && u.password === password);
  if (user) {
    send(res, 201, { token: `stub-token-${user.id}` });
  } else {
    sendText(res, 401, 'username or password is incorrect');
  }
}

/** GET routes: [pattern, handler(match, searchParams) -> body]. `undefined` = empty 200. */
const GET_ROUTES = [
  [/^\/health$/, () => ({ status: 'up' })],
  [/^\/products$/, (_m, query) => listProducts(products, query)],
  [/^\/products\/categories$/, () => [...new Set(products.map((p) => p.category))]],
  [
    /^\/products\/category\/([^/]+)$/,
    (m, query) => {
      const category = decodeURIComponent(m[1]);
      return listProducts(
        products.filter((p) => p.category === category),
        query,
      );
    },
  ],
  [/^\/products\/(\d+)$/, (m) => products.find((p) => p.id === Number(m[1]))],
  [/^\/users$/, () => users],
  [/^\/users\/(\d+)$/, (m) => users.find((u) => u.id === Number(m[1]))],
];

const server = createServer((req, res) => {
  // Base only to parse the path and query; no request is made to it.
  const url = new URL(req.url ?? '/', 'http://localhost');

  if (req.method === 'POST' && url.pathname === '/auth/login') {
    void login(req, res);
    return;
  }
  if (req.method === 'GET') {
    for (const [pattern, handler] of GET_ROUTES) {
      const match = pattern.exec(url.pathname);
      if (match) {
        send(res, 200, handler(match, url.searchParams));
        return;
      }
    }
  }
  send(res, 404, { message: `${req.method} ${url.pathname} is not part of the stub` });
});

server.listen(PORT, () => {
  process.stdout.write(`Fake Store stub listening on port ${PORT}\n`);
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
