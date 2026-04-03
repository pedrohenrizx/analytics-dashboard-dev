const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, '..', 'db', 'dashboard.sqlite');

let _db = null;

async function getDb() {
  if (_db) return _db;

  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    _db = new SQL.Database(fileBuffer);
  } else {
    _db = new SQL.Database();
    createTables();
    seedData();
    persist();
  }

  return _db;
}

function createTables() {
  _db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  _db.run(`
    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      data DATE NOT NULL,
      valor DECIMAL(10,2) NOT NULL,
      quantidade INTEGER NOT NULL
    )
  `);
}

function seedData() {
  const stmt = _db.prepare(
    'INSERT INTO sales (data, valor, quantidade) VALUES (?, ?, ?)'
  );

  const now = new Date(2026, 3, 2); // April 2, 2026
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const dateStr = d.toISOString().split('T')[0];
    const valor = (Math.random() * 45000 + 5000).toFixed(2);
    const quantidade = Math.floor(Math.random() * 450 + 50);
    stmt.run([dateStr, valor, quantidade]);
  }
  stmt.free();
}

function persist() {
  if (!_db) return;
  const data = _db.export();
  const buffer = Buffer.from(data);
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, buffer);
}

// Helper: run a statement and persist
function run(sql, params = []) {
  const db = _db;
  if (!db) throw new Error('DB not initialized');
  db.run(sql, params);
  persist();
}

// Helper: get all rows from a query
function all(sql, params = []) {
  const db = _db;
  if (!db) throw new Error('DB not initialized');
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

// Helper: get a single row
function get(sql, params = []) {
  const rows = all(sql, params);
  return rows[0] || null;
}

module.exports = { getDb, run, get, all, persist };
