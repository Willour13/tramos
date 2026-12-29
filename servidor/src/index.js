// Buzón de tRamos: guarda mensajes cifrados hasta que los recoge su dueño. No sabe quién escribe ni qué dice.
const DAY = 864e5, MAX = 16000, CARD = 2000, FULL = 60, KEEP = 30 * DAY, IDLE = 400 * DAY;
const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,PUT,POST,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Authorization,Content-Type', 'Access-Control-Max-Age': '86400', 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' };
const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H }), bad = (e, s) => out({ e }, s);
const hex = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');

// Freno a los abusos, solo en memoria: no se guarda ninguna IP
let win = 0, hits = new Map();
function slow(ip, cost) { const w = Math.floor(Date.now() / 6e4); if (w !== win) { win = w; hits = new Map(); } const n = (hits.get(ip) || 0) + cost; hits.set(ip, n); return n > 240; }

let ready;
const init = db => ready ||= db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS box (id TEXT PRIMARY KEY, h TEXT NOT NULL, t INTEGER NOT NULL) WITHOUT ROWID'),
  db.prepare('CREATE TABLE IF NOT EXISTS msg (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, t INTEGER NOT NULL, m TEXT NOT NULL)'),
  db.prepare('CREATE INDEX IF NOT EXISTS msg_id ON msg (id)'),
  // Tarjetas de contacto: cifradas con un código que el servidor no conoce. Una por buzón
  db.prepare('CREATE TABLE IF NOT EXISTS card (id TEXT PRIMARY KEY, c TEXT NOT NULL UNIQUE, m TEXT NOT NULL) WITHOUT ROWID')]).catch(e => { ready = null; throw e; });

async function body(q) { const l = +(q.headers.get('Content-Length') || 0); if (l > MAX + 200) return null; const t = await q.text(); if (t.length > MAX + 200) return null; try { const j = JSON.parse(t); return j && typeof j === 'object' ? j : null; } catch { return null; } }

export default {
  async fetch(q, env) {
    if (q.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
    const u = new URL(q.url), p = /^\/v1\/(in|to|card)\/([A-Za-z0-9_-]{22})$/.exec(u.pathname);
    if (!p) return u.pathname === '/' ? out({ ok: 'tRamos', v: 1 }) : bad('ruta', 404);
    const [, k, id] = p, M = q.method;
    if (slow(q.headers.get('CF-Connecting-IP') || '-', M === 'PUT' ? 12 : k === 'card' ? 6 : 1)) return bad('despacio', 429);
    try {
      const db = env.DB; await init(db);
      if (k === 'card' && M === 'GET') { const c = await db.prepare('SELECT m FROM card WHERE c=?').bind(id).first(); return c ? out({ m: c.m }) : bad('nadie', 404); }
      if (k === 'to') {
        if (M !== 'POST') return bad('metodo', 405);
        const j = await body(q); if (!j || typeof j.m !== 'string' || !/^[A-Za-z0-9_-]{40,}$/.test(j.m) || j.m.length > MAX) return bad('mensaje', 400);
        const [b, c] = await db.batch([db.prepare('SELECT 1 x FROM box WHERE id=?').bind(id), db.prepare('SELECT COUNT(*) c FROM msg WHERE id=?').bind(id)]);
        if (!b.results.length) return bad('nadie', 404); if (c.results[0].c >= FULL) return bad('lleno', 409);
        await db.prepare('INSERT INTO msg (id,t,m) VALUES (?,?,?)').bind(id, Date.now(), j.m).run(); return out({ ok: 1 });
      }
      const a = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(q.headers.get('Authorization') || ''); if (!a) return bad('clave', 401);
      if (k === 'card') {
        if (M !== 'PUT') return bad('metodo', 405);
        const j = await body(q); if (!j || !/^[A-Za-z0-9_-]{22}$/.test(j.id) || typeof j.m !== 'string' || !/^[A-Za-z0-9_-]{40,}$/.test(j.m) || j.m.length > CARD) return bad('mensaje', 400);
        const [b, c] = await db.batch([db.prepare('SELECT h FROM box WHERE id=?').bind(j.id), db.prepare('SELECT id FROM card WHERE c=?').bind(id)]);
        if (!b.results.length) return bad('nadie', 404); if (b.results[0].h !== await hex(a[1])) return bad('clave', 403); if (c.results.length && c.results[0].id !== j.id) return bad('ocupado', 409);
        await db.prepare('INSERT INTO card (id,c,m) VALUES (?1,?2,?3) ON CONFLICT(id) DO UPDATE SET c=?2,m=?3').bind(j.id, id, j.m).run(); return out({ ok: 1 });
      }
      const h = await hex(a[1]), r = await db.prepare('SELECT h,t FROM box WHERE id=?').bind(id).first();
      if (M === 'PUT') { if (r) return r.h === h ? out({ ok: 1 }) : bad('clave', 403); await db.prepare('INSERT INTO box (id,h,t) VALUES (?,?,?)').bind(id, h, Date.now()).run(); return out({ ok: 1 }); }
      if (!r) return bad('nadie', 404); if (r.h !== h) return bad('clave', 403);
      if (M === 'GET') { if (Date.now() - r.t > DAY) await db.prepare('UPDATE box SET t=? WHERE id=?').bind(Date.now(), id).run(); const x = await db.prepare('SELECT n,t,m FROM msg WHERE id=? ORDER BY n LIMIT ?').bind(id, FULL).all(); return out({ m: x.results }); }
      if (M === 'DELETE') {
        if (u.searchParams.get('todo') === '1') { await db.batch([db.prepare('DELETE FROM msg WHERE id=?').bind(id), db.prepare('DELETE FROM card WHERE id=?').bind(id), db.prepare('DELETE FROM box WHERE id=?').bind(id)]); return out({ ok: 1 }); }
        const j = await body(q), N = Array.isArray(j?.n) ? j.n.filter(Number.isSafeInteger).slice(0, FULL) : []; if (!N.length) return bad('mensaje', 400);
        await db.prepare(`DELETE FROM msg WHERE id=? AND n IN (${N.map(() => '?').join()})`).bind(id, ...N).run(); return out({ ok: 1 });
      }
      return bad('metodo', 405);
    } catch (e) { return bad('servidor', 503); }
  },
  async scheduled(_, env) { await init(env.DB); const t = Date.now(); await env.DB.batch([env.DB.prepare('DELETE FROM msg WHERE t<?').bind(t - KEEP), env.DB.prepare('DELETE FROM msg WHERE id IN (SELECT id FROM box WHERE t<?)').bind(t - IDLE), env.DB.prepare('DELETE FROM card WHERE id IN (SELECT id FROM box WHERE t<?)').bind(t - IDLE), env.DB.prepare('DELETE FROM box WHERE t<?').bind(t - IDLE)]); }
};
