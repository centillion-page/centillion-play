# Centillion Play accounts — one-time setup (2 minutes)

Accounts run on the same Cloudflare Worker as play.centillion.page,
with a D1 database. The code is already in the repo (`src/worker.js`).
You just create the database and bind it:

1. Cloudflare Dashboard → **Storage & Databases → D1 SQL Database → Create**
   - Name: `centillion-play`
2. Open the new database → **Console** → paste all of `schema.sql` → Execute.
   (Creates `users` + `sessions` tables.)
3. Workers & Pages → **centillion-play** → Settings → **Bindings → Add → D1 database**
   - Variable name: `DB`
   - Database: `centillion-play`
   - Save, then **Deploy** (or push any commit — push = deploy).
4. Open https://play.centillion.page/ → **Sign up** → make your account.

Passwords are PBKDF2-hashed (100k iterations) with per-user salts —
never stored or sent back in plain text. Sessions last 30 days.

Until step 3 is done, the site keeps working in guest mode and the
accounts API returns "database not set up yet".
