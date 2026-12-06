// A local stand-in for the Supabase market server: PostgREST over a local copy of the market database
// plus the two auth calls the page uses (password sign-in, sign-out). Used only by the automatic checks.
// Needs: a Postgres with the migrations, the seed and prepare.sql (PGHOST / PGPORT / PGDATABASE),
// and the PostgREST binary (POSTGREST, https://github.com/PostgREST/postgrest/releases).
const http = require('http');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const SECRET = 'local-market-check-secret-0123456789abcdef';
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const jwt = claims => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64(claims); return `${h}.${p}.${crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`; };
const PG = { host: process.env.PGHOST || '/var/tmp/pgmarket', port: process.env.PGPORT || '5499', db: process.env.PGDATABASE || 'm' };
const psql = (db, q) => execFileSync('psql', ['-h', PG.host, '-p', PG.port, '-d', db, '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-Atc', q], { encoding: 'utf8' }).trim();
const sql = q => psql(PG.db, q);

// start({ copy: true }) works on a fresh copy of the database, dropped by stop(): the checks never change the base copy
async function start({ copy = false } = {}) {
  const db = copy ? `${PG.db}_check_${process.pid}` : PG.db;
  if (copy) psql('postgres', `create database "${db}" template "${PG.db}"`);
  const sql = q => psql(db, q);
  const restPort = 3000 + Math.floor(Math.random() * 2000);
  const rest = spawn(process.env.POSTGREST || 'postgrest', [], {
    env: { ...process.env, PGRST_DB_URI: `postgres://authenticator:local@localhost:${PG.port}/${db}`, PGRST_DB_SCHEMAS: 'public',
      PGRST_DB_ANON_ROLE: 'anon', PGRST_DB_MAX_ROWS: '1000', PGRST_JWT_SECRET: SECRET, PGRST_SERVER_PORT: String(restPort), PGRST_LOG_LEVEL: 'error' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  // ready once the schema cache is loaded (503 until then)
  for (let i = 0; i < 100; i++) { try { await new Promise((res, rej) => http.get(`http://localhost:${restPort}/quotes?limit=1`, r => { r.resume(); r.statusCode === 200 ? res() : rej(); }).on('error', rej)); break; } catch (e) { await new Promise(r => setTimeout(r, 200)); } }

  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  const srv = http.createServer((req, rsp) => {
    if (req.method === 'OPTIONS') { rsp.writeHead(204, cors); return rsp.end(); }
    let body = '';
    req.on('data', d => { body += d; });
    req.on('end', () => {
      if (req.url.startsWith('/auth/v1/token')) {
        const { email, password } = JSON.parse(body || '{}');
        const id = email && /^[\w.-]+@bofp\.test$/.test(email) ? sql(`select id from auth.users where email = '${email}'`) : '';
        if (!id || password !== 'bofp-be7a56b5') { rsp.writeHead(400, { ...cors, 'content-type': 'application/json' }); return rsp.end(JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid login credentials' })); }
        const now = Math.floor(Date.now() / 1000), user = { id, aud: 'authenticated', role: 'authenticated', email, app_metadata: { provider: 'email' }, user_metadata: {} };
        rsp.writeHead(200, { ...cors, 'content-type': 'application/json' });
        return rsp.end(JSON.stringify({ access_token: jwt({ sub: id, role: 'authenticated', aud: 'authenticated', email, exp: now + 3600, iat: now }), token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: crypto.randomUUID(), user }));
      }
      if (req.url.startsWith('/auth/v1/')) { rsp.writeHead(204, cors); return rsp.end(); }
      if (!req.url.startsWith('/rest/v1/')) { rsp.writeHead(404, cors); return rsp.end(); }
      const headers = { ...req.headers }; delete headers.host;
      // the publishable key is not a JWT: requests without a session go as anon
      // the public key is not signed by this local server: requests that carry only it go as anon
      if (!/^Bearer ey/.test(headers.authorization || '') || headers.authorization === `Bearer ${headers.apikey}`) delete headers.authorization;
      const up = http.request({ port: restPort, path: req.url.slice(8), method: req.method, headers }, r => {
        rsp.writeHead(r.statusCode, { ...r.headers, ...cors }); r.pipe(rsp);
      });
      up.on('error', e => { rsp.writeHead(502, cors); rsp.end(String(e)); });
      up.end(body);
    });
  });
  await new Promise(r => srv.listen(0, r));
  return { url: `http://localhost:${srv.address().port}`, sql, stop: async () => {
    srv.close(); rest.kill(); await new Promise(r => rest.on('exit', r));
    if (copy) psql('postgres', `drop database if exists "${db}" with (force)`);
  } };
}
module.exports = { start, sql };
