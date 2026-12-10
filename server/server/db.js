import initSqlJs from 'sql.js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// DB path is configurable so the file can live on a persistent volume (e.g. /data)
const dbPath = process.env.DB_PATH || join(__dirname, 'database.sqlite');
try {
  mkdirSync(dirname(dbPath), { recursive: true });
} catch {}

let db = null;
let sqlJsDb = null;

// Wrapper to mimic better-sqlite3 API
function createDbWrapper(sqlDb) {
  return {
    prepare(sql) {
      return {
        run(...params) {
          const sanitized = params.map(p => p === undefined ? null : p);
          sqlDb.run(sql, sanitized);
          let lastId = 0;
          try {
            const result = sqlDb.exec("SELECT last_insert_rowid() as id");
            if (result && result.length > 0 && result[0].values && result[0].values.length > 0) {
              lastId = result[0].values[0][0];
            }
          } catch (e) {
            console.error('last_insert_rowid error:', e);
          }
          const changes = sqlDb.getRowsModified();
          return { lastInsertRowid: lastId, changes };
        },
        get(...params) {
          const sanitized = params.map(p => p === undefined ? null : p);
          const stmt = sqlDb.prepare(sql);
          stmt.bind(sanitized);
          if (stmt.step()) {
            const cols = stmt.getColumnNames();
            const vals = stmt.get();
            const row = {};
            cols.forEach((c, i) => row[c] = vals[i]);
            stmt.free();
            return row;
          }
          stmt.free();
          return undefined;
        },
        all(...params) {
          const sanitized = params.map(p => p === undefined ? null : p);
          const stmt = sqlDb.prepare(sql);
          stmt.bind(sanitized);
          const rows = [];
          while (stmt.step()) {
            const cols = stmt.getColumnNames();
            const vals = stmt.get();
            const row = {};
            cols.forEach((c, i) => row[c] = vals[i]);
            rows.push(row);
          }
          stmt.free();
          return rows;
        }
      };
    },
    exec(sql) {
      sqlDb.run(sql);
    },
    pragma() {},
    backup() {
      const data = sqlDb.export();
      writeFileSync(dbPath, Buffer.from(data));
    }
  };
}

export function getDb() {
  return db;
}

export async function initDatabase() {
  const SQL = await initSqlJs();
  
  // On a fresh volume (deploy), bootstrap from the bundled seed database if present
  const seedPath = join(dirname(dbPath), 'database.seed.sqlite');
  if (!existsSync(dbPath) && existsSync(seedPath)) {
    try {
      writeFileSync(dbPath, readFileSync(seedPath));
      console.log('Seeded database from bundled seed file');
    } catch (e) {
      console.error('Failed to seed database:', e.message);
    }
  }

  if (existsSync(dbPath)) {
    const fileBuffer = readFileSync(dbPath);
    sqlJsDb = new SQL.Database(fileBuffer);
  } else {
    sqlJsDb = new SQL.Database();
  }

  // Enable WAL-like behavior and foreign keys
  sqlJsDb.run("PRAGMA foreign_keys = ON");

  db = createDbWrapper(sqlJsDb);

  // Create tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      avatar_url TEXT,
      role TEXT DEFAULT 'user',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_login DATETIME
    );

    CREATE TABLE IF NOT EXISTS providers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      base_url TEXT,
      docs_url TEXT,
      api_key_url TEXT,
      logo_url TEXT,
      category TEXT DEFAULT 'llm',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider_id INTEGER NOT NULL,
      account_id INTEGER,
      key_value TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      account_email TEXT,
      account_name TEXT,
      notes TEXT,
      status TEXT DEFAULT 'active',
      rate_limit_rpm INTEGER,
      rate_limit_tpm INTEGER,
      created_by INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_used_at DATETIME,
      expires_at DATETIME,
      FOREIGN KEY (provider_id) REFERENCES providers(id),
      FOREIGN KEY (account_id) REFERENCES accounts(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      email TEXT NOT NULL,
      name TEXT,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS key_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      assigned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      is_active BOOLEAN DEFAULT 1,
      last_used_at DATETIME,
      use_count INTEGER DEFAULT 0,
      FOREIGN KEY (key_id) REFERENCES api_keys(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS sharing_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key_id INTEGER NOT NULL,
      token TEXT UNIQUE NOT NULL,
      created_by INTEGER NOT NULL,
      expires_at DATETIME NOT NULL,
      max_uses INTEGER,
      use_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (key_id) REFERENCES api_keys(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key_id INTEGER,
      user_id INTEGER,
      action TEXT NOT NULL,
      details TEXT,
      ip_address TEXT,
      user_agent TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (key_id) REFERENCES api_keys(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  // Save database
  saveDatabase();
  console.log('Database initialized successfully');
}

export function saveDatabase() {
  if (sqlJsDb) {
    const data = sqlJsDb.export();
    writeFileSync(dbPath, Buffer.from(data));
  }
}

// Auto-save every 5 seconds if there are changes
let dirty = false;
setInterval(() => {
  if (dirty && sqlJsDb) {
    saveDatabase();
    dirty = false;
  }
}, 5000);

export function markDirty() {
  dirty = true;
}