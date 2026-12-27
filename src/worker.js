// Centillion Play API — Cloudflare Worker + Durable Object storage (no D1).
// Auth is Clerk (frontend). This Worker stores chat, moderation and
// cloud profiles in a single Durable Object with built-in SQLite.
import { GAMES, GAMES_BY_ID } from './games.js';
export const API_VERSION = '1.0.0';
export const APP_VERSION = '2026.12.27';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const BAD = ['fuck','shit','bitch','bastard','dick','pussy','nigger','nigga','faggot','retard','whore','slut','cunt'];
const clean = (t) => {
  let out = String(t || '').slice(0, 300);
  for (const w of BAD) out = out.replace(new RegExp(w, 'gi'), '#'.repeat(w.length));
  out = out.replace(/https?:\/\/\S+/gi, '[link removed]');
  out = out.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[hidden]');
  return out.trim();
};

// Clerk session JWT verification: RS256 signature checked against Clerk's
// public JWKS (no secret needed), plus iss/exp/sub. Cached 1h per isolate.
const CLERK_ISSUER = 'https://clerk.auth.centillion.page';
let jwksCache = { at: 0, keys: new Map() };
const b64url = (t) => Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')
  .padEnd(Math.ceil(t.length/4)*4,'=')), (c) => c.charCodeAt(0));
async function clerkKey(kid) {
  if (Date.now() - jwksCache.at > 3600000 || !jwksCache.keys.has(kid)) {
    const r = await fetch(CLERK_ISSUER + '/.well-known/jwks.json');
    if (!r.ok) return null;
    const { keys } = await r.json();
    jwksCache = { at: Date.now(), keys: new Map() };
    for (const k of keys) if (k.kty === 'RSA') {
      jwksCache.keys.set(k.kid, await crypto.subtle.importKey('jwk', k,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
    }
  }
  return jwksCache.keys.get(kid) || null;
}
async function clerkIdentity(request) {
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(b64url(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(b64url(parts[1])));
    if (header.alg !== 'RS256' || !payload.sub) return null;
    if (payload.iss !== CLERK_ISSUER) return null;
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;
    const key = await clerkKey(header.kid);
    if (!key) return null;
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key,
      b64url(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
    if (!ok) return null;
    const username = payload.username || payload.email || payload.sub;
    return { id: payload.sub, username, displayName: payload.name || username };
  } catch { return null; }
}

export class CentillionStore {
  constructor(state, env) {
    this.env = env;
    this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT NOT NULL DEFAULT 'global',
      username TEXT NOT NULL, display_name TEXT, text TEXT NOT NULL,
      created_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS chat_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT, message_id INTEGER NOT NULL,
      reporter TEXT NOT NULL, reason TEXT, created_at INTEGER NOT NULL,
      resolved INTEGER NOT NULL DEFAULT 0)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS chat_moderation (
      username TEXT PRIMARY KEY, muted_until INTEGER NOT NULL DEFAULT 0,
      banned INTEGER NOT NULL DEFAULT 0, is_mod INTEGER NOT NULL DEFAULT 0)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT, game_id TEXT NOT NULL,
      user_id TEXT, username TEXT NOT NULL, score INTEGER NOT NULL,
      created_at INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS profiles (
      user_id TEXT PRIMARY KEY, username TEXT, profile TEXT NOT NULL DEFAULT '{}',
      updated_at INTEGER NOT NULL)`);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    const method = body._get ? 'GET' : request.method;
    const who = body._who || null;
    const isMod = () => {
      if (!who) return false;
      const admins = (this.env.ADMIN_USERNAMES || 'akirainlife,akira').split(',')
        .map((s) => s.trim().toLowerCase());
      if (admins.includes(String(who.username).toLowerCase())) return true;
      const rows = [...this.sql.exec(
        'SELECT is_mod FROM chat_moderation WHERE lower(username) = lower(?)', who.username)];
      return !!rows[0]?.is_mod;
    };

    if (method === 'GET' && url.pathname === '/api/chat') {
      const room = (url.searchParams.get('room') || 'global').slice(0, 40);
      const after = parseInt(url.searchParams.get('after') || '0', 10) || 0;
      const rows = [...this.sql.exec(
        `SELECT * FROM chat_messages WHERE room = ? AND id > ? AND deleted = 0
         ORDER BY id ASC LIMIT 100`, room, after)];
      return json({ messages: rows.map((m) => ({
        id: m.id, room: m.room, username: m.username,
        displayName: m.display_name || m.username, text: m.text, createdAt: m.created_at })) });
    }

    if (method === 'POST' && url.pathname === '/api/chat') {
      const room = String(body.room || 'global').slice(0, 40);
      const text = clean(body.text);
      if (!text) return json({ error: 'Message is empty' }, 400);
      let sender = who;
      if (!sender) {
        const g = String(body.guestName || '').replace(/[^A-Za-z0-9_ ]/g, '').slice(0, 20).trim();
        if (!g) return json({ error: 'Sign in or pick a guest name to chat' }, 401);
        sender = { username: 'guest:' + g, displayName: g + ' (guest)' };
      }
      const mod = [...this.sql.exec(
        'SELECT * FROM chat_moderation WHERE lower(username) = lower(?)', sender.username)][0];
      if (mod?.banned) return json({ error: 'You are banned from chat' }, 403);
      if (mod?.muted_until > Date.now())
        return json({ error: 'You are muted', mutedUntil: mod.muted_until }, 403);
      const recent = [...this.sql.exec(
        'SELECT COUNT(*) AS n FROM chat_messages WHERE username = ? AND created_at > ?',
        sender.username, Date.now() - 10000)][0];
      if (recent.n >= 5) return json({ error: 'Slow down — rate limit' }, 429);
      const now = Date.now();
      this.sql.exec(
        'INSERT INTO chat_messages (room, username, display_name, text, created_at) VALUES (?, ?, ?, ?, ?)',
        room, sender.username, sender.displayName, text, now);
      const id = [...this.sql.exec('SELECT last_insert_rowid() AS id')][0].id;
      return json({ message: { id, room, username: sender.username,
        displayName: sender.displayName, text, createdAt: now } });
    }

    if (method === 'POST' && url.pathname === '/api/chat/report') {
      this.sql.exec(
        'INSERT INTO chat_reports (message_id, reporter, reason, created_at) VALUES (?, ?, ?, ?)',
        body.messageId || 0, who?.username || 'guest',
        String(body.reason || '').slice(0, 200), Date.now());
      return json({ ok: true });
    }

    if (method === 'GET' && url.pathname === '/api/mod/reports') {
      if (!isMod()) return json({ error: 'Mods only' }, 403);
      const rows = [...this.sql.exec(
        `SELECT r.*, m.username AS msg_user, m.text AS msg_text FROM chat_reports r
         LEFT JOIN chat_messages m ON m.id = r.message_id
         WHERE r.resolved = 0 ORDER BY r.id DESC LIMIT 100`)];
      return json({ reports: rows });
    }

    if (method === 'POST' && url.pathname === '/api/mod/action') {
      if (!isMod()) return json({ error: 'Mods only' }, 403);
      const target = String(body.username || '');
      if (body.action === 'delete' && body.messageId)
        this.sql.exec('UPDATE chat_messages SET deleted = 1 WHERE id = ?', body.messageId);
      else if (body.action === 'mute' && target)
        this.sql.exec(
          `INSERT INTO chat_moderation (username, muted_until) VALUES (?, ?)
           ON CONFLICT(username) DO UPDATE SET muted_until = excluded.muted_until`,
          target, Date.now() + (body.minutes || 10) * 60000);
      else if (body.action === 'ban' && target)
        this.sql.exec(
          `INSERT INTO chat_moderation (username, banned) VALUES (?, 1)
           ON CONFLICT(username) DO UPDATE SET banned = 1`, target);
      else if (body.action === 'unmute' && target)
        this.sql.exec('UPDATE chat_moderation SET muted_until = 0 WHERE username = ?', target);
      else if (body.action === 'unban' && target)
        this.sql.exec('UPDATE chat_moderation SET banned = 0 WHERE username = ?', target);
      else return json({ error: 'Unknown action' }, 400);
      return json({ ok: true });
    }

    if (method === 'GET' && url.pathname === '/api/me') {
      if (!who) return json({ error: 'Not logged in' }, 401);
      const row = [...this.sql.exec('SELECT * FROM profiles WHERE user_id = ?', who.id)][0];
      return json({ user: who, profile: row ? JSON.parse(row.profile) : {},
        role: isMod() ? 'mod' : 'user' });
    }

    if (method === 'PUT' && url.pathname === '/api/me/profile') {
      if (!who) return json({ error: 'Not logged in' }, 401);
      const text = JSON.stringify(body.profile || {});
      if (text.length > 512 * 1024) return json({ error: 'Profile too big' }, 413);
      this.sql.exec(
        `INSERT INTO profiles (user_id, username, profile, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET username = excluded.username,
           profile = excluded.profile, updated_at = excluded.updated_at`,
        who.id, who.username, text, Date.now());
      return json({ ok: true });
    }

    if (method === 'POST' && url.pathname === '/api/scores') {
      const game = GAMES_BY_ID[String(body.gameId || '')];
      const score = Math.floor(Number(body.score));
      if (!game) return json({ error: 'Unknown gameId' }, 400);
      if (!Number.isFinite(score) || score < 0 || score > 100000000)
        return json({ error: 'Invalid score' }, 400);
      let username = who?.username;
      if (!username) {
        const g = String(body.guestName || '').replace(/[^A-Za-z0-9_ ]/g, '').slice(0, 20).trim();
        if (!g) return json({ error: 'Sign in or pick a guest name' }, 401);
        username = 'guest:' + g;
      }
      const recent = [...this.sql.exec(
        'SELECT COUNT(*) AS n FROM scores WHERE username = ? AND created_at > ?',
        username, Date.now() - 10000)][0];
      if (recent.n >= 10) return json({ error: 'Slow down — rate limit' }, 429);
      this.sql.exec('INSERT INTO scores (game_id, user_id, username, score, created_at) VALUES (?,?,?,?,?)',
        game.id, who?.id || null, username, score, Date.now());
      const best = [...this.sql.exec(
        'SELECT MAX(score) AS best FROM scores WHERE game_id = ? AND username = ?',
        game.id, username)][0];
      return json({ ok: true, gameId: game.id, score, best: best.best, verified: !!who });
    }

    const lbMatch = url.pathname.match(/^\/api\/leaderboard\/([a-z0-9-]{2,60})$/);
    if (method === 'GET' && lbMatch) {
      const game = GAMES_BY_ID[lbMatch[1]];
      if (!game) return json({ error: 'Unknown gameId' }, 404);
      const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10) || 20));
      const rows = [...this.sql.exec(
        `SELECT username, MAX(score) AS score, MAX(created_at) AS created_at
         FROM scores WHERE game_id = ? GROUP BY username ORDER BY score DESC LIMIT ?`,
        game.id, limit)];
      return json({ gameId: game.id, leaderboard: rows.map((r, i) => ({
        rank: i + 1, username: r.username, score: r.score, createdAt: r.created_at })) });
    }

    const userMatch = url.pathname.match(/^\/api\/users\/([A-Za-z0-9_]{3,20})$/);
    if (method === 'GET' && userMatch) {
      const row = [...this.sql.exec(
        'SELECT * FROM profiles WHERE lower(username) = lower(?)', userMatch[1])][0];
      if (!row) return json({ error: 'No such user' }, 404);
      const p = JSON.parse(row.profile || '{}');
      return json({ username: row.username, displayName: row.username,
        avatar: p.avatar || null, badges: p.badges || [], worlds: p.worlds || [] });
    }

    return json({ error: 'Not found' }, 404);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (request.method === 'GET' && url.pathname === '/api/version')
      return json({ apiVersion: API_VERSION, appVersion: APP_VERSION,
        games: GAMES.length, minAndroidVersion: '1.0.0',
        playUrl: 'https://play.centillion.page/' });
    if (request.method === 'GET' && url.pathname === '/api/games') {
      const topic = url.searchParams.get('topic'), source = url.searchParams.get('source');
      const q = (url.searchParams.get('q') || '').toLowerCase();
      let list = GAMES;
      if (topic) list = list.filter((g) => g.topic === topic);
      if (source) list = list.filter((g) => g.source === source);
      if (q) list = list.filter((g) => g.name.toLowerCase().includes(q));
      return json({ count: list.length, total: GAMES.length, games: list });
    }
    const gameMatch = url.pathname.match(/^\/api\/games\/([a-z0-9-]{2,60})$/);
    if (request.method === 'GET' && gameMatch) {
      const game = GAMES_BY_ID[gameMatch[1]];
      return game ? json({ game }) : json({ error: 'Unknown gameId' }, 404);
    }
    const stub = env.STORE.get(env.STORE.idFromName('global'));
    if (request.method === 'GET') {
      // Identity for /api/me and mod checks travels in a header for GETs.
      const who = await clerkIdentity(request);
      const headers = new Headers(request.headers);
      if (who) headers.set('x-centillion-who', JSON.stringify(who));
      // DO reads _who from body only; for GET, rewrite to POST internally.
      return stub.fetch(new Request(request.url, {
        method: 'POST', headers,
        body: JSON.stringify({ _who: who, _get: true }),
      }));
    }
    const body = await request.json().catch(() => ({}));
    body._who = await clerkIdentity(request);
    return stub.fetch(new Request(request.url, {
      method: request.method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }));
  },
};
