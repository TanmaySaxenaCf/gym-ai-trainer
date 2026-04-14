require('dotenv').config();
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { initDB, runStmt, saveDB, queryOne, queryAll } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// ===== SECURITY: Helmet with strict CSP =====
app.use((req, res, next) => {
  res.locals.cspNonce = crypto.randomBytes(16).toString('base64');
  next();
});

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", (req, res) => `'nonce-${res.locals.cspNonce}'`, "https://cdn.jsdelivr.net"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "blob:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"]
    }
  },
  crossOriginEmbedderPolicy: false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));

// ===== RATE LIMITERS =====
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 20,
  message: { error: 'Too many attempts. Please try again in 15 minutes.' },
  standardHeaders: true, legacyHeaders: false
});
const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, max: 100,
  message: { error: 'Too many requests. Please slow down.' }
});

// ===== BODY PARSING =====
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// ===== SESSION (with SQLite store) =====
class SQLiteStore extends session.Store {
  constructor() { super(); }
  get(sid, cb) {
    try {
      const row = queryOne("SELECT sess FROM sessions WHERE sid=$s AND expired > datetime('now')", { $s: sid });
      cb(null, row ? JSON.parse(row.sess) : null);
    } catch (e) { cb(e); }
  }
  set(sid, sess, cb) {
    try {
      const maxAge = sess.cookie?.maxAge || 86400000;
      const expired = new Date(Date.now() + maxAge).toISOString();
      const existing = queryOne("SELECT sid FROM sessions WHERE sid=$s", { $s: sid });
      if (existing) {
        runStmt("UPDATE sessions SET sess=$sess, expired=$exp WHERE sid=$s", { $s: sid, $sess: JSON.stringify(sess), $exp: expired });
      } else {
        runStmt("INSERT INTO sessions (sid, sess, expired) VALUES ($s, $sess, $exp)", { $s: sid, $sess: JSON.stringify(sess), $exp: expired });
      }
      saveDB();
      cb(null);
    } catch (e) { cb(e); }
  }
  destroy(sid, cb) {
    try {
      runStmt("DELETE FROM sessions WHERE sid=$s", { $s: sid });
      saveDB();
      cb(null);
    } catch (e) { cb(e); }
  }
  touch(sid, sess, cb) { this.set(sid, sess, cb); }
}

app.use(session({
  store: new SQLiteStore(),
  secret: process.env.SESSION_SECRET || 'gym-ai-trainer-secret-2024',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 7 * 24 * 60 * 60 * 1000,
    sameSite: 'lax',
    httpOnly: true,
    secure: IS_PROD
  }
}));

// ===== CSRF PROTECTION (double-submit cookie) =====
app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    // Generate CSRF token on safe requests
    if (!req.session.csrfToken) {
      req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    }
    res.cookie('XSRF-TOKEN', req.session.csrfToken, {
      httpOnly: false, sameSite: 'lax', secure: IS_PROD
    });
    return next();
  }
  // Verify CSRF token on state-changing requests
  const headerToken = req.headers['x-xsrf-token'] || req.headers['x-csrf-token'];
  if (!headerToken || headerToken !== req.session.csrfToken) {
    return res.status(403).json({ error: 'Invalid CSRF token' });
  }
  next();
});

// ===== CACHE CONTROL =====
app.use((req, res, next) => {
  if (req.path.match(/\.(css|js|png|jpg|svg|ico|webmanifest)$/)) {
    res.set('Cache-Control', 'public, max-age=86400');
  } else {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  }
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

// ===== ERROR LOGGING =====
const LOG_DIR = path.join(__dirname, 'logs');
if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR);

function logError(err, route, userId) {
  const safeMsg = (err.message || '').replace(/gho_[a-zA-Z0-9]+/g, '[REDACTED]');
  const safeStack = (err.stack || '').replace(/gho_[a-zA-Z0-9]+/g, '[REDACTED]');
  const entry = `[${new Date().toISOString()}] ${route} | user:${userId || 'anon'} | ${safeMsg}\n${safeStack}\n---\n`;
  fs.appendFileSync(path.join(LOG_DIR, 'error.log'), entry);
  try {
    runStmt("INSERT INTO error_log (level, message, stack, route, user_id) VALUES ($l,$m,$s,$r,$u)",
      { $l: 'error', $m: safeMsg, $s: safeStack, $r: route, $u: userId || null });
    saveDB();
  } catch {}
}

// ===== AUTH MIDDLEWARES =====
function requireAuth(req, res, next) {
  if (req.session?.userId) return next();
  res.status(401).json({ error: 'Please login first' });
}
function requireAdmin(req, res, next) {
  if (req.session?.isAdmin) return next();
  res.status(403).json({ error: 'Admin access required' });
}

// ===== STREAK TRACKING MIDDLEWARE =====
function trackStreak(req, res, next) {
  if (!req.session?.userId) return next();
  try {
    const today = new Date().toISOString().split('T')[0];
    const streak = queryOne("SELECT * FROM streaks WHERE user_id = $uid", { $uid: req.session.userId });
    if (!streak) {
      runStmt("INSERT INTO streaks (user_id, current_streak, longest_streak, last_active_date) VALUES ($uid, 1, 1, $d)",
        { $uid: req.session.userId, $d: today });
      saveDB();
    } else if (streak.last_active_date !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
      let ns = streak.last_active_date === yesterday ? streak.current_streak + 1 : 1;
      let ls = Math.max(streak.longest_streak, ns);
      runStmt("UPDATE streaks SET current_streak=$s, longest_streak=$l, last_active_date=$d WHERE user_id=$uid",
        { $s: ns, $l: ls, $d: today, $uid: req.session.userId });
      saveDB();
    }
  } catch {}
  next();
}

// ===== HEALTH CHECK =====
app.get('/health', (req, res) => {
  try {
    queryOne("SELECT 1 as ok");
    res.json({
      status: 'healthy',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      memory: process.memoryUsage(),
      version: require('./package.json').version || '1.0.0'
    });
  } catch {
    res.status(503).json({ status: 'unhealthy' });
  }
});

// ===== ROUTES =====
const authRoutes = require('./routes/auth');
const chatRoutes = require('./routes/chat');
const quizRoutes = require('./routes/quiz');
const progressRoutes = require('./routes/progress');
const medalRoutes = require('./routes/medals');
const bmiRoutes = require('./routes/bmi');
const recordsRoutes = require('./routes/records');
const streakRoutes = require('./routes/streaks');
const templateRoutes = require('./routes/templates');
const profileRoutes = require('./routes/profile');
const exportRoutes = require('./routes/export');
const adminRoutes = require('./routes/admin');

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/chat', apiLimiter, requireAuth, trackStreak, chatRoutes);
app.use('/api/quiz', apiLimiter, requireAuth, trackStreak, quizRoutes);
app.use('/api/progress', requireAuth, trackStreak, progressRoutes);
app.use('/api/medals', requireAuth, medalRoutes);
app.use('/api/bmi', requireAuth, bmiRoutes);
app.use('/api/records', apiLimiter, requireAuth, recordsRoutes);
app.use('/api/streaks', requireAuth, streakRoutes);
app.use('/api/templates', requireAuth, templateRoutes);
app.use('/api/profile', requireAuth, profileRoutes);
app.use('/api/export', requireAuth, exportRoutes);
app.use('/api/admin', requireAuth, requireAdmin, adminRoutes);

// ===== PAGE ROUTES =====
const pages = {
  '/': 'index.html', '/login': 'login.html', '/dashboard': 'dashboard.html',
  '/chat': 'chat.html', '/quiz': 'quiz.html', '/records': 'records.html',
  '/profile': 'profile.html', '/admin': 'admin.html',
  '/privacy': 'privacy.html', '/terms': 'terms.html', '/disclaimer': 'disclaimer.html'
};
for (const [route, file] of Object.entries(pages)) {
  app.get(route, (req, res) => res.sendFile(path.join(__dirname, 'public', file)));
}

// ===== GLOBAL ERROR HANDLER =====
app.use((err, req, res, next) => {
  logError(err, req.originalUrl, req.session?.userId);
  res.status(500).json({ error: 'Internal server error' });
});
app.locals.logError = logError;

// ===== SESSION CLEANUP (every hour) =====
function cleanExpiredSessions() {
  try { runStmt("DELETE FROM sessions WHERE expired < datetime('now')"); saveDB(); } catch {}
}

// ===== START =====
async function start() {
  await initDB();
  setInterval(cleanExpiredSessions, 60 * 60 * 1000);
  app.listen(PORT, () => {
    console.log(`🏋️ Gym AI Trainer running at http://localhost:${PORT}`);
  });
}

if (process.env.NODE_ENV !== 'test') {
  start().catch(console.error);
}

module.exports = app; // for testing
