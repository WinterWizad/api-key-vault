import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import CryptoJS from 'crypto-js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { initDatabase, saveDatabase, getDb } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'test-key-change-in-prod';

function getCurrentUser(req) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return getDb().prepare('SELECT id, email, name, role FROM users WHERE id = ?').get(decoded.userId);
  } catch { return null; }
}

function isAdmin(user) {
  return user && (user.role === 'owner' || user.role === 'admin');
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());

// ---- AUTH ----
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name } = req.body;
    if (!email || !password || !name) return res.status(400).json({ error: 'All fields required' });
    const db = getDb();
    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      return res.status(400).json({ error: 'Email already registered' });
    }
    const hash = await bcrypt.hash(password, 10);
    // Bootstrap: the first account owns the vault. Every later signup is a regular user
    // until an owner promotes them, otherwise the admin surface is unreachable.
    const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
    const role = userCount === 0 ? 'owner' : 'user';
    const r = db.prepare('INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)').run(email, hash, name, role);
    saveDatabase();
    const token = jwt.sign({ userId: r.lastInsertRowid, email }, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ token, user: { id: r.lastInsertRowid, email, name, role } });
  } catch (e) { console.error(e); res.status(500).json({ error: e.message }); }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'All fields required' });
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  } catch (e) { console.error(e); res.status(500).json({ error: e.message }); }
});

app.get('/api/auth/me', (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token' });
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = getDb().prepare('SELECT id, email, name, role, created_at FROM users WHERE id = ?').get(decoded.userId);
    if (!user) return res.status(404).json({ error: 'Not found' });
    res.json({ user });
  } catch { res.status(401).json({ error: 'Invalid token' }); }
});

// ---- DASHBOARD ----
app.get('/api/dashboard/stats', (req, res) => {
  try {
    const db = getDb();
    const q = (sql) => db.prepare(sql).get().count;
    const stats = {
      total_keys: q('SELECT COUNT(*) as count FROM api_keys'),
      active_keys: q("SELECT COUNT(*) as count FROM api_keys WHERE status = 'active'"),
      inactive_keys: q("SELECT COUNT(*) as count FROM api_keys WHERE status = 'inactive'"),
      shared_keys: q("SELECT COUNT(*) as count FROM api_keys WHERE status = 'shared'"),
      expired_keys: q("SELECT COUNT(*) as count FROM api_keys WHERE status = 'expired'"),
      total_providers: q('SELECT COUNT(*) as count FROM providers'),
      total_users: q('SELECT COUNT(*) as count FROM users'),
      total_shares: q('SELECT COUNT(*) as count FROM sharing_tokens'),
      keys_by_provider: db.prepare('SELECT p.name, COUNT(ak.id) as count FROM providers p LEFT JOIN api_keys ak ON p.id = ak.provider_id GROUP BY p.id ORDER BY count DESC').all(),
      recent_keys: db.prepare(`SELECT ak.id, ak.key_prefix, ak.account_email, ak.account_name, ak.notes, ak.status, ak.created_at,
          p.name as provider_name, u.name as creator_name
        FROM api_keys ak
        LEFT JOIN providers p ON ak.provider_id = p.id
        LEFT JOIN users u ON ak.created_by = u.id
        ORDER BY ak.created_at DESC LIMIT 5`).all()
    };
    res.json({ stats });
  } catch (e) { console.error(e); res.status(500).json({ error: e.message }); }
});

app.get('/api/dashboard/activity', (req, res) => {
  try {
    const activities = getDb().prepare(`
      SELECT al.*, u.name as user_name, ak.key_prefix, p.name as provider_name
      FROM audit_logs al LEFT JOIN users u ON al.user_id = u.id
      LEFT JOIN api_keys ak ON al.key_id = ak.id LEFT JOIN providers p ON ak.provider_id = p.id
      ORDER BY al.created_at DESC LIMIT 50
    `).all();
    res.json({ activities, total: activities.length });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---- PROVIDERS ----
app.get('/api/providers', (req, res) => {
  try {
    const providers = getDb().prepare(`SELECT p.*, COUNT(ak.id) as key_count
      FROM providers p LEFT JOIN api_keys ak ON ak.provider_id = p.id
      GROUP BY p.id ORDER BY p.name`).all();
    res.json({ providers });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/providers', (req, res) => {
  try {
    const { name, base_url, docs_url, api_key_url, category } = req.body;
    if (!name) return res.status(400).json({ error: 'Name required' });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const r = getDb().prepare('INSERT INTO providers (name, slug, base_url, docs_url, api_key_url, category) VALUES (?, ?, ?, ?, ?, ?)').run(name, slug, base_url || '', docs_url || '', api_key_url || '', category || 'llm');
    saveDatabase();
    res.status(201).json({ id: r.lastInsertRowid, name, slug });
  } catch (e) { console.error('Create provider error:', e); res.status(500).json({ error: e.message, stack: e.stack }); }
});

app.put('/api/providers/:id', (req, res) => {
  try {
    const { name, base_url, docs_url, api_key_url, category } = req.body;
    const r = getDb().prepare('UPDATE providers SET name = COALESCE(?, name), base_url = COALESCE(?, base_url), docs_url = COALESCE(?, docs_url), api_key_url = COALESCE(?, api_key_url), category = COALESCE(?, category) WHERE id = ?').run(name, base_url, docs_url, api_key_url, category, req.params.id);
    if (r.changes === 0) return res.status(404).json({ error: 'Not found' });
    saveDatabase();
    res.json({ message: 'Updated' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/providers/:id', (req, res) => {
  try {
    const db = getDb();
    if (db.prepare('SELECT COUNT(*) as count FROM api_keys WHERE provider_id = ?').get(req.params.id).count > 0) {
      return res.status(400).json({ error: 'Cannot delete provider with keys' });
    }
    db.prepare('DELETE FROM providers WHERE id = ?').run(req.params.id);
    saveDatabase();
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---- KEYS ----
app.get('/api/keys', (req, res) => {
  try {
    const user = getCurrentUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    const admin = isAdmin(user);
    const rows = getDb().prepare(`
      SELECT ak.id, ak.account_id, ak.key_prefix, ak.account_email, ak.account_name, ak.status, ak.notes, ak.created_at, ak.last_used_at,
        p.name as provider_name, u.name as creator_name, a.name as account_label
      FROM api_keys ak LEFT JOIN providers p ON ak.provider_id = p.id
      LEFT JOIN users u ON ak.created_by = u.id
      LEFT JOIN accounts a ON ak.account_id = a.id
      ${admin ? '' : 'WHERE ak.created_by = ?'}
      ORDER BY ak.created_at DESC
    `).all(...(admin ? [] : [user.id]));
    res.json({ keys: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/keys/:id', (req, res) => {
  try {
    const user = getCurrentUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    const key = getDb().prepare(`
      SELECT ak.*, p.name as provider_name, u.name as creator_name
      FROM api_keys ak LEFT JOIN providers p ON ak.provider_id = p.id LEFT JOIN users u ON ak.created_by = u.id
      WHERE ak.id = ?
    `).get(req.params.id);
    if (!key) return res.status(404).json({ error: 'Not found' });
    if (!isAdmin(user) && key.created_by !== user.id) return res.status(403).json({ error: 'Not allowed' });
    const decrypted = CryptoJS.AES.decrypt(key.key_value, ENCRYPTION_KEY).toString(CryptoJS.enc.Utf8);
    res.json({ key: { ...key, key_value: decrypted } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/keys', (req, res) => {
  try {
    const user = getCurrentUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    const { provider_id, key_value, account_id, account_name, notes } = req.body;
    if (!provider_id || !key_value || !account_id) return res.status(400).json({ error: 'Provider, key and account are required' });
    const account = getDb().prepare('SELECT * FROM accounts WHERE id = ?').get(account_id);
    if (!account) return res.status(400).json({ error: 'Account not found' });
    if (account.user_id !== user.id && !isAdmin(user)) return res.status(403).json({ error: 'Not allowed to use this account' });
    const encrypted = CryptoJS.AES.encrypt(key_value, ENCRYPTION_KEY).toString();
    const prefix = key_value.substring(0, 8);
    const r = getDb().prepare('INSERT INTO api_keys (provider_id, account_id, key_value, key_prefix, account_email, account_name, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(provider_id, account_id, encrypted, prefix, account.email, account_name || '', notes || '', user.id);
    saveDatabase();
    res.status(201).json({ id: r.lastInsertRowid, message: 'Key created' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/keys/:id/status', (req, res) => {
  try {
    const r = getDb().prepare('UPDATE api_keys SET status = ? WHERE id = ?').run(req.body.status, req.params.id);
    if (r.changes === 0) return res.status(404).json({ error: 'Not found' });
    saveDatabase();
    res.json({ message: 'Updated' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/keys/:id/copy', (req, res) => {
  try {
    const user = getCurrentUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    const key = getDb().prepare('SELECT key_value, created_by FROM api_keys WHERE id = ?').get(req.params.id);
    if (!key) return res.status(404).json({ error: 'Not found' });
    if (!isAdmin(user) && key.created_by !== user.id) return res.status(403).json({ error: 'Not allowed' });
    const decrypted = CryptoJS.AES.decrypt(key.key_value, ENCRYPTION_KEY).toString(CryptoJS.enc.Utf8);
    getDb().prepare('UPDATE api_keys SET last_used_at = datetime("now") WHERE id = ?').run(req.params.id);
    saveDatabase();
    res.json({ key: decrypted });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/keys/:id/assign', (req, res) => {
  try {
    const { user_id } = req.body;
    getDb().prepare('INSERT INTO key_assignments (key_id, user_id) VALUES (?, ?)').run(req.params.id, user_id);
    saveDatabase();
    res.json({ message: 'Assigned' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/keys/:id/assign/:userId', (req, res) => {
  try {
    getDb().prepare('DELETE FROM key_assignments WHERE key_id = ? AND user_id = ?').run(req.params.id, req.params.userId);
    saveDatabase();
    res.json({ message: 'Unassigned' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/keys/:id', (req, res) => {
  try {
    const db = getDb();
    db.prepare('DELETE FROM key_assignments WHERE key_id = ?').run(req.params.id);
    db.prepare('DELETE FROM sharing_tokens WHERE key_id = ?').run(req.params.id);
    db.prepare('DELETE FROM audit_logs WHERE key_id = ?').run(req.params.id);
    db.prepare('DELETE FROM api_keys WHERE id = ?').run(req.params.id);
    saveDatabase();
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---- SHARING ----
app.get('/api/sharing/tokens', (req, res) => {
  try {
    const tokens = getDb().prepare(`
      SELECT st.*, ak.key_prefix, ak.account_email, p.name as provider_name, u.name as creator_name
      FROM sharing_tokens st LEFT JOIN api_keys ak ON st.key_id = ak.id
      LEFT JOIN providers p ON ak.provider_id = p.id LEFT JOIN users u ON st.created_by = u.id
      ORDER BY st.created_at DESC
    `).all();
    res.json({ tokens });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/sharing/generate', (req, res) => {
  try {
    const user = getCurrentUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    const { key_id, expires_in_hours = 24 } = req.body;
    const token = uuidv4();
    const expiresAt = new Date(Date.now() + expires_in_hours * 60 * 60 * 1000).toISOString();
    getDb().prepare('INSERT INTO sharing_tokens (key_id, token, created_by, expires_at) VALUES (?, ?, ?, ?)').run(key_id, token, user.id, expiresAt);
    saveDatabase();
    res.status(201).json({ token, expires_at: expiresAt });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/sharing/redeem/:token', (req, res) => {
  try {
    const shareToken = getDb().prepare(`
      SELECT st.*, ak.key_value, p.name as provider_name
      FROM sharing_tokens st JOIN api_keys ak ON st.key_id = ak.id
      JOIN providers p ON ak.provider_id = p.id WHERE st.token = ?
    `).get(req.params.token);
    if (!shareToken) return res.status(404).json({ error: 'Invalid token' });
    const decrypted = CryptoJS.AES.decrypt(shareToken.key_value, ENCRYPTION_KEY).toString(CryptoJS.enc.Utf8);
    getDb().prepare('UPDATE sharing_tokens SET use_count = use_count + 1 WHERE id = ?').run(shareToken.id);
    saveDatabase();
    res.json({ key: decrypted, provider: shareToken.provider_name, expires_at: shareToken.expires_at });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/sharing/tokens/:id', (req, res) => {
  try {
    getDb().prepare('DELETE FROM sharing_tokens WHERE id = ?').run(req.params.id);
    saveDatabase();
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---- USERS ----
app.get('/api/users', (req, res) => {
  try {
    const users = getDb().prepare('SELECT id, email, name, role, created_at, last_login FROM users ORDER BY created_at DESC').all();
    res.json({ users });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/users/invite', (req, res) => {
  try {
    const { email, name, role = 'user' } = req.body;
    if (!email || !name) return res.status(400).json({ error: 'Email and name required' });
    const tempPassword = Math.random().toString(36).slice(-8);
    const hash = bcrypt.hashSync(tempPassword, 10);
    const r = getDb().prepare('INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)').run(email, hash, name, role);
    saveDatabase();
    res.status(201).json({ id: r.lastInsertRowid, temp_password: tempPassword });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/users/:id/role', (req, res) => {
  try {
    const r = getDb().prepare('UPDATE users SET role = ? WHERE id = ?').run(req.body.role, req.params.id);
    if (r.changes === 0) return res.status(404).json({ error: 'Not found' });
    saveDatabase();
    res.json({ message: 'Updated' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/users/:id', (req, res) => {
  try {
    const db = getDb();
    db.prepare('DELETE FROM key_assignments WHERE user_id = ?').run(req.params.id);
    db.prepare('DELETE FROM sharing_tokens WHERE created_by = ?').run(req.params.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
    saveDatabase();
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---- ACCOUNTS ----
app.get('/api/accounts', (req, res) => {
  try {
    const user = getCurrentUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    const db = getDb();
    const accounts = isAdmin(user)
      ? db.prepare('SELECT * FROM accounts ORDER BY created_at DESC').all()
      : db.prepare('SELECT * FROM accounts WHERE user_id = ? ORDER BY created_at DESC').all(user.id);
    const result = accounts.map(a => {
      const stats = db.prepare(`SELECT COUNT(*) as key_count, COUNT(DISTINCT provider_id) as provider_count FROM api_keys WHERE account_id = ?`).get(a.id);
      const providers = db.prepare(`
        SELECT DISTINCT p.id, p.name, p.category FROM api_keys ak
        JOIN providers p ON ak.provider_id = p.id WHERE ak.account_id = ? ORDER BY p.name
      `).all(a.id);
      return { ...a, key_count: stats.key_count, provider_count: stats.provider_count, providers, last_used_at: db.prepare('SELECT MAX(last_used_at) as last FROM api_keys WHERE account_id = ?').get(a.id).last };
    });
    res.json({ accounts: result });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/accounts', (req, res) => {
  try {
    const user = getCurrentUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    const { email, name, notes } = req.body;
    if (!email) return res.status(400).json({ error: 'Email required' });
    const dup = getDb().prepare('SELECT id FROM accounts WHERE user_id = ? AND email = ?').get(user.id, email.toLowerCase());
    if (dup) return res.status(400).json({ error: 'This account already exists for you' });
    const r = getDb().prepare('INSERT INTO accounts (user_id, email, name, notes) VALUES (?, ?, ?, ?)').run(user.id, email.toLowerCase(), name || '', notes || '');
    saveDatabase();
    res.status(201).json({ id: r.lastInsertRowid, email: email.toLowerCase(), name: name || '' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/accounts/:id', (req, res) => {
  try {
    const user = getCurrentUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    const account = getDb().prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id);
    if (!account) return res.status(404).json({ error: 'Not found' });
    if (account.user_id !== user.id && !isAdmin(user)) return res.status(403).json({ error: 'Not allowed' });
    const { name, notes } = req.body;
    getDb().prepare('UPDATE accounts SET name = COALESCE(?, name), notes = COALESCE(?, notes) WHERE id = ?').run(name, notes, req.params.id);
    saveDatabase();
    res.json({ message: 'Updated' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/accounts/:id', (req, res) => {
  try {
    const user = getCurrentUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    const db = getDb();
    const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id);
    if (!account) return res.status(404).json({ error: 'Not found' });
    if (account.user_id !== user.id && !isAdmin(user)) return res.status(403).json({ error: 'Not allowed' });
    const keyCount = db.prepare('SELECT COUNT(*) as count FROM api_keys WHERE account_id = ?').get(req.params.id).count;
    if (keyCount > 0) return res.status(400).json({ error: `Cannot delete account: ${keyCount} key(s) still reference it` });
    db.prepare('DELETE FROM accounts WHERE id = ?').run(req.params.id);
    saveDatabase();
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/accounts/:id', (req, res) => {
  try {
    const user = getCurrentUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    const db = getDb();
    const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id);
    if (!account) return res.status(404).json({ error: 'Not found' });
    if (account.user_id !== user.id && !isAdmin(user)) return res.status(403).json({ error: 'Not allowed' });
    const keys = db.prepare(`
      SELECT ak.id, ak.provider_id, ak.key_prefix, ak.account_email, ak.account_name, ak.status, ak.notes, ak.created_at, ak.last_used_at,
        p.name as provider_name, p.category as provider_category, p.api_key_url
      FROM api_keys ak JOIN providers p ON ak.provider_id = p.id
      WHERE ak.account_id = ? ORDER BY p.category, p.name
    `).all(account.id);
    const connected = [...new Set(keys.map(k => k.provider_name))];
    res.json({ account, keys, connected_providers: connected, provider_count: connected.length });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---- MY APIS (provider + keys grouped) ----
app.get('/api/my-apis', (req, res) => {
  try {
    const db = getDb();
    const user = getCurrentUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    const admin = isAdmin(user);

    const accountId = req.query.account_id ? Number(req.query.account_id) : null;
    if (accountId) {
      const acct = db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId);
      if (!acct) return res.status(400).json({ error: 'Account not found' });
      if (!admin && acct.user_id !== user.id) return res.status(403).json({ error: 'Not allowed to view this account' });
    }

    const providers = db.prepare('SELECT * FROM providers ORDER BY category, name').all();

    const keyCols = `
      ak.id, ak.account_id, ak.key_prefix, ak.account_email, ak.account_name, ak.status, ak.created_at, ak.last_used_at`;

    const result = providers.map(p => {
      let keys;
      let cond;
      const params = [p.id];

      if (admin && accountId) {
        cond = `WHERE ak.provider_id = ? AND ak.account_id = ?`;
        params.push(accountId);
        keys = db.prepare(`SELECT ${keyCols} FROM api_keys ak ${cond} ORDER BY ak.created_at DESC`).all(...params);
      } else if (admin) {
        cond = `WHERE ak.provider_id = ?`;
        keys = db.prepare(`SELECT ${keyCols}, u.name as creator_name FROM api_keys ak LEFT JOIN users u ON ak.created_by = u.id ${cond} ORDER BY ak.created_at DESC`).all(...params);
      } else if (accountId) {
        cond = `WHERE ak.provider_id = ? AND ak.account_id = ? AND ak.created_by = ?`;
        params.push(accountId, user.id);
        keys = db.prepare(`SELECT ${keyCols} FROM api_keys ak ${cond} ORDER BY ak.created_at DESC`).all(...params);
      } else {
        cond = `WHERE ak.provider_id = ? AND ak.created_by = ?`;
        params.push(user.id);
        keys = db.prepare(`SELECT ${keyCols} FROM api_keys ak ${cond} ORDER BY ak.created_at DESC`).all(...params);
      }

      const accounts = [...new Set(keys.map(k => k.account_email))].filter(Boolean);
      return {
        ...p,
        keys,
        key_count: keys.length,
        accounts,
        account_count: accounts.length
      };
    });

    const connected = result.filter(p => p.key_count > 0);
    const empty = result.filter(p => p.key_count === 0);
    res.json({ connected, empty, total_providers: result.length, total_keys: result.reduce((s, p) => s + p.key_count, 0) });
  } catch (e) { console.error('My APIs error:', e); res.status(500).json({ error: e.message }); }
});

// ---- STATIC / SPA ----
app.use(express.static(join(__dirname, '../dist')));
app.get('/{*splat}', (req, res) => {
  res.sendFile(join(__dirname, '../dist/index.html'));
});

// ---- START ----
async function start() {
  try {
    await initDatabase();
    console.log('Database ready');
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (e) { console.error('Failed to start:', e); process.exit(1); }
}

process.on('SIGINT', () => { saveDatabase(); process.exit(0); });
process.on('SIGTERM', () => { saveDatabase(); process.exit(0); });

start();