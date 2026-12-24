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

      return json({ error: 'Not found' }, 404);
    } catch (e) {
      return json({ error: 'Server error' }, 500);
    }
  },
};
