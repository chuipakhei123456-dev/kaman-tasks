// 柏熙交帶簿：Kaman 交帶嘅事、要記嘅嘢、時限同扣分
const DAY = 86400000;
const LATE_PER_DAY = 5; // 遲一日再扣 5 分
const SOON_MS = 2 * 3600000; // 到期前 2 個鐘提一次

const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function meta(db) {
  const { results } = await db.prepare('SELECT k, v FROM meta').all();
  const m = {};
  for (const r of results) m[r.k] = r.v;
  return m;
}
const setMeta = (db, k, v) => db.prepare('INSERT INTO meta (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, String(v));

function lostFor(t, now) {
  if (!t.due) return 0;
  const end = t.done ? t.doneAt : now;
  if (end <= t.due) return 0;
  return t.penalty + LATE_PER_DAY * Math.floor((end - t.due) / DAY);
}

async function state(db) {
  const now = Date.now();
  const m = await meta(db);
  const resetAt = parseInt(m.resetAt || '0', 10);
  const [{ results: tasks }, { results: notes }, { results: adj }] = await Promise.all([
    db.prepare('SELECT id, title, due, penalty, done, doneAt, created FROM tasks ORDER BY done, (due IS NULL), due, id').all(),
    db.prepare('SELECT id, text, created FROM notes ORDER BY id DESC').all(),
    db.prepare('SELECT id, delta, reason, created FROM adjust ORDER BY id DESC LIMIT 100').all(),
  ]);
  let lost = 0;
  const out = tasks.map((t) => {
    const l = lostFor(t, now);
    if ((t.due || t.created) >= resetAt) lost += l;
    return { ...t, done: !!t.done, lost: l };
  });
  const bonus = adj.filter((a) => a.created >= resetAt).reduce((x, a) => x + a.delta, 0);
  return { now, score: 100 - lost + bonus, tasks: out, notes, adjust: adj, resetAt, vapid: m.vapid_pub,
    mood: m.mood || 'auto', moodMsg: m.moodMsg || '', moodAt: parseInt(m.moodAt || '0', 10) };
}

async function api(req, env, path) {
  const db = env.DB;
  const pass = await db.prepare("SELECT v FROM meta WHERE k = 'passcode'").first();
  if (!pass || req.headers.get('x-pass') !== pass.v) return json({ error: 'passcode' }, 401);
  if (path === 'state') return json(await state(db));
  if (path === 'due') {
    const s = await state(db);
    const now = Date.now();
    const late = s.tasks.filter((t) => !t.done && t.due && t.due < now);
    const soon = s.tasks.filter((t) => !t.done && t.due && t.due >= now && t.due - now <= SOON_MS);
    const m = await meta(db);
    const fresh = now - parseInt(m.lastMsgAt || '0', 10) < 3 * 60000;
    return json({ late: late.map((t) => t.title), soon: soon.map((t) => t.title), score: s.score, msg: fresh ? m.lastMsg : '' });
  }
  if (req.method !== 'POST') return json({ error: 'not found' }, 404);
  const b = await req.json();
  const now = Date.now();
  switch (path) {
    case 'add': {
      const title = String(b.title || '').trim().slice(0, 80);
      if (!title) return json({ error: '要打低做咩先' }, 400);
      const due = b.due ? Math.floor(+b.due) : null;
      const penalty = Math.max(1, Math.min(100, parseInt(b.penalty || '10', 10)));
      await db.prepare('INSERT INTO tasks (title, due, penalty, created) VALUES (?1, ?2, ?3, ?4)').bind(title, due, penalty, now).run();
      break;
    }
    case 'done': {
      const t = await db.prepare('SELECT done FROM tasks WHERE id = ?1').bind(b.id).first();
      if (!t) return json({ error: '搵唔到' }, 400);
      if (t.done) await db.prepare('UPDATE tasks SET done = 0, doneAt = NULL WHERE id = ?1').bind(b.id).run();
      else await db.prepare('UPDATE tasks SET done = 1, doneAt = ?2 WHERE id = ?1').bind(b.id, now).run();
      break;
    }
    case 'remove':
      await db.prepare('DELETE FROM tasks WHERE id = ?1').bind(b.id).run();
      break;
    case 'note': {
      const text = String(b.text || '').trim().slice(0, 200);
      if (!text) return json({ error: '要打低記咩先' }, 400);
      await db.prepare('INSERT INTO notes (text, created) VALUES (?1, ?2)').bind(text, now).run();
      break;
    }
    case 'noteRemove':
      await db.prepare('DELETE FROM notes WHERE id = ?1').bind(b.id).run();
      break;
    case 'adjust': {
      const delta = Math.max(-100, Math.min(100, parseInt(b.delta, 10) || 0));
      if (!delta) return json({ error: '要揀加幾多定扣幾多' }, 400);
      const reason = String(b.reason || '').trim().slice(0, 80);
      await db.prepare('INSERT INTO adjust (delta, reason, created) VALUES (?1, ?2, ?3)').bind(delta, reason, now).run();
      await db.batch([setMeta(db, 'lastMsg', (delta > 0 ? '加咗 ' + delta + ' 分' : '扣咗 ' + -delta + ' 分') + (reason ? '：' + reason : '')), setMeta(db, 'lastMsgAt', now)]);
      await pushAll(env, await meta(db), 'me');
      break;
    }
    case 'adjustRemove':
      await db.prepare('DELETE FROM adjust WHERE id = ?1').bind(b.id).run();
      break;
    case 'mood': {
      const ok = ['auto', 'happy', 'love', 'normal', 'sad', 'angry', 'furious', 'hell'];
      const mood = ok.includes(b.mood) ? b.mood : 'auto';
      const msg = String(b.msg || '').trim().slice(0, 60);
      await db.batch([setMeta(db, 'mood', mood), setMeta(db, 'moodMsg', msg), setMeta(db, 'moodAt', now),
        setMeta(db, 'lastMsg', ({ auto: '心情變返正常', happy: '而家好開心', love: '好愛你', normal: '一般般', sad: '有啲唔開心', angry: '嬲緊你', furious: '超級嬲！', hell: '開咗地獄模式！' })[mood] + (msg ? '：' + msg : '')), setMeta(db, 'lastMsgAt', now)]);
      await pushAll(env, await meta(db), 'me');
      break;
    }
    case 'reset':
      await setMeta(db, 'resetAt', now).run();
      break;
    case 'subscribe': {
      const ep = String(b.endpoint || '');
      if (!/^https:\/\//.test(ep)) return json({ error: 'bad endpoint' }, 400);
      await db.batch([
        db.prepare('INSERT INTO subs (endpoint, created, who) VALUES (?1, ?2, ?3) ON CONFLICT(endpoint) DO UPDATE SET who = excluded.who').bind(ep, now, b.who === 'gf' ? 'gf' : 'me'),
        setMeta(db, 'site', new URL(req.url).origin),
      ]);
      break;
    }
    case 'test':
      await remind(env, true);
      break;
    default:
      return json({ error: 'not found' }, 404);
  }
  return json({ ok: true, state: await state(db) });
}

// ---------- Web Push (冇內容，手機收到後自己問 /api/due) ----------
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = (o) => b64u(new TextEncoder().encode(JSON.stringify(o)));

async function vapidHeader(m, endpoint) {
  const jwk = JSON.parse(m.vapid_jwk);
  const key = await crypto.subtle.importKey('jwk', { ...jwk, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const aud = new URL(endpoint).origin;
  const body = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: m.site || 'mailto:noreply@example.com' });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(body));
  return 'vapid t=' + body + '.' + b64u(sig) + ', k=' + m.vapid_pub;
}

async function pushAll(env, m, who) {
  const { results } = who ? await env.DB.prepare('SELECT endpoint FROM subs WHERE who = ?1 OR who IS NULL').bind(who).all() : await env.DB.prepare('SELECT endpoint FROM subs').all();
  for (const s of results) {
    try {
      const r = await fetch(s.endpoint, { method: 'POST', headers: { TTL: '3600', Urgency: 'high', Authorization: await vapidHeader(m, s.endpoint), 'Content-Length': '0' } });
      if (r.status === 404 || r.status === 410) await env.DB.prepare('DELETE FROM subs WHERE endpoint = ?1').bind(s.endpoint).run();
    } catch (e) {}
  }
}

async function remind(env, force) {
  const db = env.DB;
  const now = Date.now();
  const soon = await db.prepare('SELECT id FROM tasks WHERE done = 0 AND due IS NOT NULL AND remindedSoon = 0 AND due > ?1 AND due - ?1 <= ?2').bind(now, SOON_MS).all();
  const late = await db.prepare('SELECT id FROM tasks WHERE done = 0 AND due IS NOT NULL AND remindedLate = 0 AND due <= ?1').bind(now).all();
  if (!force && !soon.results.length && !late.results.length) return;
  const stmts = [];
  for (const t of soon.results) stmts.push(db.prepare('UPDATE tasks SET remindedSoon = 1 WHERE id = ?1').bind(t.id));
  for (const t of late.results) stmts.push(db.prepare('UPDATE tasks SET remindedLate = 1, remindedSoon = 1 WHERE id = ?1').bind(t.id));
  if (stmts.length) await db.batch(stmts);
  await pushAll(env, await meta(db));
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(req, env, url.pathname.slice(5)); } catch (e) { return json({ error: String(e && e.message || e) }, 500); }
    }
    return env.ASSETS.fetch(req);
  },
  async scheduled(ev, env, ctx) {
    ctx.waitUntil(remind(env, false));
  },
};
