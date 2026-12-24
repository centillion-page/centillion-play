// Centillion Play accounts API — Cloudflare Worker + D1
// Routes: /api/auth/signup, /api/auth/login, /api/auth/logout,
//         /api/me, /api/me/profile, /api/users/:username
// Everything else falls through to static assets.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const enc = new TextEncoder();

async function hashPassword(password, saltHex) {
  const salt = saltHex
    ? Uint8Array.from(saltHex.match(/../g).map((h) => parseInt(h, 16)))
    : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return { salt: hex(salt), hash: hex(bits) };
}

const randomToken = () => {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
};

async function sessionUser(request, env) {
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.created_at, u.profile
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > ?`
  ).bind(token, Date.now()).first();
  return row || null;
}

const publicUser = (u) => ({
  id: u.id, username: u.username,
  displayName: u.display_name || u.username, createdAt: u.created_at,
});

async function createSession(env, userId) {
  const token = randomToken();
  const now = Date.now();
  await env.DB.prepare(
    'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
  ).bind(token, userId, now, now + 1000 * 60 * 60 * 24 * 30).run();
  return token;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (!env.DB) return json({ error: 'Accounts database not set up yet' }, 503);

    try {
      if (request.method === 'POST' && url.pathname === '/api/auth/signup') {
        const { username, password, displayName } = await request.json().catch(() => ({}));
        if (!/^[A-Za-z0-9_]{3,20}$/.test(username || ''))
          return json({ error: 'Username must be 3-20 letters, numbers or _' }, 400);
        if (!password || password.length < 8)
          return json({ error: 'Password must be at least 8 characters' }, 400);
        const existing = await env.DB.prepare(
          'SELECT id FROM users WHERE username = ? COLLATE NOCASE').bind(username).first();
        if (existing) return json({ error: 'That username is taken' }, 409);
        const { salt, hash } = await hashPassword(password);
        const id = crypto.randomUUID();
        const now = Date.now();
        await env.DB.prepare(
          `INSERT INTO users (id, username, display_name, password_salt, password_hash, profile, created_at)
           VALUES (?, ?, ?, ?, ?, '{}', ?)`
        ).bind(id, username, (displayName || username).slice(0, 40), salt, hash, now).run();
        const token = await createSession(env, id);
        return json({ token, user: { id, username, displayName: displayName || username, createdAt: now } });
      }

      if (request.method === 'POST' && url.pathname === '/api/auth/login') {
        const { username, password } = await request.json().catch(() => ({}));
        const u = await env.DB.prepare(
          'SELECT * FROM users WHERE username = ? COLLATE NOCASE').bind(username || '').first();
        if (!u) return json({ error: 'Wrong username or password' }, 401);
        const { hash } = await hashPassword(password || '', u.password_salt);
        if (hash !== u.password_hash) return json({ error: 'Wrong username or password' }, 401);
        const token = await createSession(env, u.id);
        return json({ token, user: publicUser(u) });
      }

      if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
        const auth = request.headers.get('authorization') || '';
        const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
        if (token) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
        return json({ ok: true });
      }

      if (request.method === 'GET' && url.pathname === '/api/me') {
        const u = await sessionUser(request, env);
        if (!u) return json({ error: 'Not logged in' }, 401);
        return json({ user: publicUser(u), profile: JSON.parse(u.profile || '{}') });
      }

      if (request.method === 'PUT' && url.pathname === '/api/me/profile') {
        const u = await sessionUser(request, env);
        if (!u) return json({ error: 'Not logged in' }, 401);
        const { profile } = await request.json().catch(() => ({}));
        const text = JSON.stringify(profile || {});
        if (text.length > 512 * 1024) return json({ error: 'Profile too big' }, 413);
        await env.DB.prepare('UPDATE users SET profile = ? WHERE id = ?').bind(text, u.id).run();
        return json({ ok: true });
      }

      const userMatch = url.pathname.match(/^\/api\/users\/([A-Za-z0-9_]{3,20})$/);
      if (request.method === 'GET' && userMatch) {
        const u = await env.DB.prepare(
          'SELECT * FROM users WHERE username = ? COLLATE NOCASE').bind(userMatch[1]).first();
        if (!u) return json({ error: 'No such user' }, 404);
        const p = JSON.parse(u.profile || '{}');
        return json({
          username: u.username, displayName: u.display_name || u.username,
          createdAt: u.created_at, avatar: p.avatar || null,
          badges: p.badges || [], worlds: p.worlds || [],
        });
      }

      // ---- Chat + moderation ----
      const BAD = ['fuck','shit','bitch','bastard','dick','pussy','nigger','nigga','faggot','retard','whore','slut','cunt'];
      const clean = (t) => {
        let out = String(t || '').slice(0, 300);
        for (const w of BAD) out = out.replace(new RegExp(w, 'gi'), '#'.repeat(w.length));
        out = out.replace(/https?:\/\/\S+/gi, '[link removed]');
        return out.trim();
      };
      const chatIdentity = async () => {
        const u = await sessionUser(request, env);
        if (u) return { username: u.username, displayName: u.display_name || u.username };
        return null;
      };

      if (request.method === 'GET' && url.pathname === '/api/chat') {
        const room = (url.searchParams.get('room') || 'global').slice(0, 40);
        const after = parseInt(url.searchParams.get('after') || '0', 10) || 0;
        const { results } = await env.DB.prepare(
          `SELECT id, room, username, display_name, text, created_at FROM chat_messages
           WHERE room = ? AND id > ? AND deleted = 0 ORDER BY id ASC LIMIT 100`
        ).bind(room, after).all();
        return json({ messages: results.map((m) => ({
          id: m.id, room: m.room, username: m.username,
          displayName: m.display_name || m.username, text: m.text, createdAt: m.created_at })) });
      }

      if (request.method === 'POST' && url.pathname === '/api/chat') {
        const body = await request.json().catch(() => ({}));
        const room = String(body.room || 'global').slice(0, 40);
        const text = clean(body.text);
        if (!text) return json({ error: 'Message is empty' }, 400);
        let who = await chatIdentity();
        if (!who) {
          const g = String(body.guestName || '').replace(/[^A-Za-z0-9_ ]/g, '').slice(0, 20).trim();
          if (!g) return json({ error: 'Sign in or pick a guest name to chat' }, 401);
          who = { username: 'guest:' + g, displayName: g + ' (guest)' };
        }
        const mod = await env.DB.prepare(
          'SELECT * FROM chat_moderation WHERE username = ? COLLATE NOCASE').bind(who.username).first();
        if (mod?.banned) return json({ error: 'You are banned from chat' }, 403);
        if (mod?.muted_until > Date.now())
          return json({ error: 'You are muted', mutedUntil: mod.muted_until }, 403);
        const recent = await env.DB.prepare(
          'SELECT COUNT(*) AS n FROM chat_messages WHERE username = ? AND created_at > ?'
        ).bind(who.username, Date.now() - 10000).first();
        if (recent.n >= 5) return json({ error: 'Slow down — rate limit' }, 429);
        const now = Date.now();
        const r = await env.DB.prepare(
          'INSERT INTO chat_messages (room, username, display_name, text, created_at) VALUES (?, ?, ?, ?, ?)'
        ).bind(room, who.username, who.displayName, text, now).run();
        return json({ message: { id: r.meta.last_row_id, room, username: who.username,
          displayName: who.displayName, text, createdAt: now } });
      }

      if (request.method === 'POST' && url.pathname === '/api/chat/report') {
        const body = await request.json().catch(() => ({}));
        const who = await chatIdentity();
        await env.DB.prepare(
          'INSERT INTO chat_reports (message_id, reporter, reason, created_at) VALUES (?, ?, ?, ?)'
        ).bind(body.messageId || 0, who?.username || 'guest', String(body.reason || '').slice(0, 200), Date.now()).run();
        return json({ ok: true });
      }

      const isMod = async () => {
        const who = await chatIdentity();
        if (!who) return false;
        const admins = (env.ADMIN_USERNAMES || '').split(',').map((s) => s.trim().toLowerCase());
        if (admins.includes(who.username.toLowerCase())) return true;
        const mod = await env.DB.prepare(
          'SELECT is_mod FROM chat_moderation WHERE username = ? COLLATE NOCASE').bind(who.username).first();
        return !!mod?.is_mod;
      };

      if (request.method === 'GET' && url.pathname === '/api/mod/reports') {
        if (!(await isMod())) return json({ error: 'Mods only' }, 403);
        const { results } = await env.DB.prepare(
          `SELECT r.*, m.username AS msg_user, m.text AS msg_text FROM chat_reports r
           LEFT JOIN chat_messages m ON m.id = r.message_id
           WHERE r.resolved = 0 ORDER BY r.id DESC LIMIT 100`).all();
        return json({ reports: results });
      }

      if (request.method === 'POST' && url.pathname === '/api/mod/action') {
        if (!(await isMod())) return json({ error: 'Mods only' }, 403);
        const body = await request.json().catch(() => ({}));
        const target = String(body.username || '');
        if (body.action === 'delete' && body.messageId)
          await env.DB.prepare('UPDATE chat_messages SET deleted = 1 WHERE id = ?').bind(body.messageId).run();
        else if (body.action === 'mute' && target)
          await env.DB.prepare(
            `INSERT INTO chat_moderation (username, muted_until) VALUES (?, ?)
             ON CONFLICT(username) DO UPDATE SET muted_until = excluded.muted_until`
          ).bind(target, Date.now() + (body.minutes || 10) * 60000).run();
        else if (body.action === 'ban' && target)
          await env.DB.prepare(
            `INSERT INTO chat_moderation (username, banned) VALUES (?, 1)
             ON CONFLICT(username) DO UPDATE SET banned = 1`).bind(target).run();
        else if (body.action === 'unmute' && target)
          await env.DB.prepare('UPDATE chat_moderation SET muted_until = 0 WHERE username = ?').bind(target).run();
        else if (body.action === 'unban' && target)
          await env.DB.prepare('UPDATE chat_moderation SET banned = 0 WHERE username = ?').bind(target).run();
        else return json({ error: 'Unknown action' }, 400);
        return json({ ok: true });
      }

      return json({ error: 'Not found' }, 404);
    } catch (e) {
      return json({ error: 'Server error' }, 500);
    }
  },
};
