const express = require('express');
const session = require('express-session');
const path = require('path');
const bcrypt = require('bcryptjs');
const { getDb, run, get, all } = require('./db/database');

const app = express();
const PORT = 3000;

// Body parsing
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Sessions
app.use(session({
  secret: 'dashboard_secret_2026',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 } // 24h
}));

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// ─── Auth Middleware ───────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Não autenticado' });
  return res.redirect('/login.html');
}

// ─── Page Routes ──────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  if (req.session && req.session.userId) {
    return res.redirect('/dashboard.html');
  }
  return res.redirect('/login.html');
});

// Protect dashboard.html
app.get('/dashboard.html', requireAuth, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// ─── Auth Routes ──────────────────────────────────────────────────────────────
app.post('/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username e senha são obrigatórios.' });
  }
  if (username.length < 3) {
    return res.status(400).json({ error: 'Username deve ter pelo menos 3 caracteres.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Senha deve ter pelo menos 6 caracteres.' });
  }

  const existing = get('SELECT id FROM users WHERE username = ?', [username]);
  if (existing) {
    return res.status(409).json({ error: 'Username já está em uso.' });
  }

  const hash = await bcrypt.hash(password, 10);
  run('INSERT INTO users (username, password) VALUES (?, ?)', [username, hash]);

  const user = get('SELECT id, username FROM users WHERE username = ?', [username]);
  req.session.userId = user.id;
  req.session.username = user.username;
  req.session.loginTime = Date.now();
  req.session.accessCount = (req.session.accessCount || 0) + 1;

  return res.json({ success: true, redirect: '/dashboard.html' });
});

app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username e senha são obrigatórios.' });
  }

  const user = get('SELECT * FROM users WHERE username = ?', [username]);
  if (!user) {
    return res.status(401).json({ error: 'Credenciais inválidas.' });
  }

  const match = await bcrypt.compare(password, user.password);
  if (!match) {
    return res.status(401).json({ error: 'Credenciais inválidas.' });
  }

  req.session.userId = user.id;
  req.session.username = user.username;
  req.session.loginTime = Date.now();
  req.session.accessCount = (req.session.accessCount || 0) + 1;

  return res.json({ success: true, redirect: '/dashboard.html' });
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ success: true, redirect: '/login.html' });
  });
});

// ─── API Routes ───────────────────────────────────────────────────────────────
app.get('/api/sales', requireAuth, (req, res) => {
  const rows = all('SELECT * FROM sales ORDER BY data ASC');
  if (rows.length === 0) {
    // Return safe empty structure
    return res.json({ labels: [], values: [], quantities: [], rows: [] });
  }
  const labels = rows.map(r => {
    const d = new Date(r.data);
    return d.toLocaleString('pt-BR', { month: 'short', year: 'numeric' });
  });
  const values = rows.map(r => parseFloat(r.valor));
  const quantities = rows.map(r => parseInt(r.quantidade));
  return res.json({ labels, values, quantities, rows });
});

app.get('/api/activity', requireAuth, (req, res) => {
  const totalUsers = get('SELECT COUNT(*) as count FROM users');
  const loginTime = req.session.loginTime || Date.now();
  const timeOnSite = Math.floor((Date.now() - loginTime) / 1000); // seconds

  return res.json({
    username: req.session.username,
    accessCount: req.session.accessCount || 1,
    timeOnSite,
    totalUsers: totalUsers ? totalUsers.count : 0,
    loginTime: new Date(loginTime).toLocaleString('pt-BR')
  });
});

app.get('/api/me', requireAuth, (req, res) => {
  return res.json({ username: req.session.username, userId: req.session.userId });
});

// ─── Start ────────────────────────────────────────────────────────────────────
getDb().then(() => {
  app.listen(PORT, () => {
    console.log(`✅ Servidor rodando em http://localhost:${PORT}`);
  });
}).catch(err => {
  console.error('Erro ao inicializar banco de dados:', err);
  process.exit(1);
});
