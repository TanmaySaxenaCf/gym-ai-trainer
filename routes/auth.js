const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { OTPAuth } = (() => { try { return { OTPAuth: require('otpauth') }; } catch { return { OTPAuth: null }; } })();
const QRCode = (() => { try { return require('qrcode'); } catch { return null; } })();
const { saveDB, queryOne, queryScalar, runStmt } = require('../db');

const router = express.Router();

// ===== INPUT VALIDATION =====
function validateUsername(u) {
  if (!u || u.length < 3 || u.length > 30) return 'Username must be 3-30 characters';
  if (!/^[a-zA-Z0-9_]+$/.test(u)) return 'Username can only contain letters, numbers, and underscores';
  return null;
}
function validateEmail(e) {
  if (!e || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return 'Valid email is required';
  if (e.length > 254) return 'Email too long';
  return null;
}
function validatePassword(p) {
  if (!p || p.length < 8) return 'Password must be at least 8 characters';
  if (!/[A-Z]/.test(p)) return 'Password must contain an uppercase letter';
  if (!/[a-z]/.test(p)) return 'Password must contain a lowercase letter';
  if (!/[0-9]/.test(p)) return 'Password must contain a number';
  return null;
}

const COMMON_PASSWORDS = ['password', '12345678', 'qwerty12', 'letmein12', 'welcome1'];
function isCommonPassword(p) {
  return COMMON_PASSWORDS.some(cp => p.toLowerCase().includes(cp));
}

// ===== ACCOUNT LOCKOUT =====
const MAX_FAILED = 5;
const LOCKOUT_MINUTES = 15;

function checkLockout(user) {
  if (!user.locked_until) return false;
  if (new Date(user.locked_until) > new Date()) return true;
  // Lockout expired — reset
  runStmt("UPDATE users SET failed_login_attempts=0, locked_until=NULL WHERE id=$id", { $id: user.id });
  saveDB();
  return false;
}

// ===== REGISTER =====
router.post('/register', async (req, res) => {
  try {
    const { username, email, password, fitnessLevel, goal, securityQuestion, securityAnswer } = req.body;
    
    const uErr = validateUsername(username);
    if (uErr) return res.status(400).json({ error: uErr });
    const eErr = validateEmail(email);
    if (eErr) return res.status(400).json({ error: eErr });
    const pErr = validatePassword(password);
    if (pErr) return res.status(400).json({ error: pErr });
    if (isCommonPassword(password)) return res.status(400).json({ error: 'Password is too common' });

    const existing = queryOne("SELECT id FROM users WHERE username = $u OR email = $e", { $u: username, $e: email });
    if (existing) return res.status(400).json({ error: 'Username or email already exists' });

    const hash = await bcrypt.hash(password, 12);
    const sqHash = securityAnswer ? await bcrypt.hash(securityAnswer.toLowerCase().trim(), 12) : '';
    
    runStmt(`INSERT INTO users (username, email, password_hash, fitness_level, goal, security_question, security_answer_hash) 
             VALUES ($u, $e, $h, $f, $g, $sq, $sa)`,
      { $u: username.trim(), $e: email.trim(), $h: hash, $f: fitnessLevel || 'beginner', $g: goal || '', 
        $sq: securityQuestion || '', $sa: sqHash });
    
    const user = queryOne("SELECT id, username, email, fitness_level, goal FROM users WHERE username = $u", { $u: username.trim() });

    // Generate email verification token
    const verifyToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    runStmt("INSERT INTO email_verification (user_id, token, expires_at) VALUES ($uid, $t, $exp)",
      { $uid: user.id, $t: verifyToken, $exp: expiresAt });

    // Initialize preferences
    runStmt("INSERT INTO user_preferences (user_id) VALUES ($uid)", { $uid: user.id });
    saveDB();

    // Session regeneration for security
    req.session.regenerate((err) => {
      if (err) return res.status(500).json({ error: 'Session error' });
      req.session.userId = user.id;
      req.session.username = user.username;
      req.session.isAdmin = false;
      req.session.save(() => {
        res.json({
          success: true,
          user: { id: user.id, username: user.username, email: user.email, fitnessLevel: user.fitness_level, goal: user.goal },
          verificationToken: verifyToken // In prod, send via email instead
        });
      });
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// ===== EMAIL VERIFICATION =====
router.get('/verify-email/:token', (req, res) => {
  const row = queryOne("SELECT * FROM email_verification WHERE token=$t AND verified=0 AND expires_at > datetime('now')", { $t: req.params.token });
  if (!row) return res.status(400).json({ error: 'Invalid or expired verification token' });
  
  runStmt("UPDATE email_verification SET verified=1 WHERE id=$id", { $id: row.id });
  runStmt("UPDATE users SET email_verified=1 WHERE id=$uid", { $uid: row.user_id });
  saveDB();
  res.json({ success: true, message: 'Email verified successfully!' });
});

// ===== LOGIN (with lockout + 2FA) =====
router.post('/login', async (req, res) => {
  try {
    const { username, password, totpCode } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

    const user = queryOne("SELECT id, username, email, password_hash, fitness_level, goal, is_admin, totp_enabled, failed_login_attempts, locked_until FROM users WHERE username = $u", { $u: username });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    // Check lockout
    if (checkLockout(user)) {
      return res.status(429).json({ error: `Account locked. Try again in ${LOCKOUT_MINUTES} minutes.` });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      const attempts = (user.failed_login_attempts || 0) + 1;
      const lockUntil = attempts >= MAX_FAILED ? new Date(Date.now() + LOCKOUT_MINUTES * 60000).toISOString() : null;
      runStmt("UPDATE users SET failed_login_attempts=$a, locked_until=$l WHERE id=$id",
        { $a: attempts, $l: lockUntil, $id: user.id });
      saveDB();
      const remaining = MAX_FAILED - attempts;
      return res.status(401).json({ error: remaining > 0 ? `Invalid credentials. ${remaining} attempts remaining.` : `Account locked for ${LOCKOUT_MINUTES} minutes.` });
    }

    // Check 2FA if enabled
    if (user.totp_enabled && OTPAuth) {
      if (!totpCode) return res.json({ requires2FA: true, message: 'Please enter your 2FA code' });
      const totpRow = queryOne("SELECT secret FROM totp_secrets WHERE user_id=$uid AND enabled=1", { $uid: user.id });
      if (totpRow) {
        const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(totpRow.secret), algorithm: 'SHA1', digits: 6, period: 30 });
        const delta = totp.validate({ token: totpCode, window: 1 });
        if (delta === null) return res.status(401).json({ error: 'Invalid 2FA code' });
      }
    }

    // Reset failed attempts
    runStmt("UPDATE users SET failed_login_attempts=0, locked_until=NULL WHERE id=$id", { $id: user.id });
    saveDB();

    // Session regeneration
    req.session.regenerate((err) => {
      if (err) return res.status(500).json({ error: 'Session error' });
      req.session.userId = user.id;
      req.session.username = user.username;
      req.session.isAdmin = !!user.is_admin;
      req.session.save(() => {
        res.json({
          success: true,
          user: { id: user.id, username: user.username, email: user.email, fitnessLevel: user.fitness_level, goal: user.goal, isAdmin: !!user.is_admin }
        });
      });
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// ===== 2FA SETUP =====
router.post('/2fa/setup', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  if (!OTPAuth) return res.status(501).json({ error: '2FA not available' });

  const user = queryOne("SELECT username, email FROM users WHERE id=$id", { $id: req.session.userId });
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: 'FitCoach AI', label: user.username,
    algorithm: 'SHA1', digits: 6, period: 30, secret
  });

  // Generate backup codes
  const backupCodes = Array.from({ length: 8 }, () => crypto.randomBytes(4).toString('hex'));
  const backupHashes = JSON.stringify(await Promise.all(backupCodes.map(c => bcrypt.hash(c, 10))));

  const existing = queryOne("SELECT id FROM totp_secrets WHERE user_id=$uid", { $uid: req.session.userId });
  if (existing) {
    runStmt("UPDATE totp_secrets SET secret=$s, enabled=0, backup_codes=$bc WHERE user_id=$uid",
      { $s: secret.base32, $uid: req.session.userId, $bc: backupHashes });
  } else {
    runStmt("INSERT INTO totp_secrets (user_id, secret, enabled, backup_codes) VALUES ($uid, $s, 0, $bc)",
      { $uid: req.session.userId, $s: secret.base32, $bc: backupHashes });
  }
  saveDB();

  const otpauth = totp.toString();
  let qrDataUrl = null;
  if (QRCode) {
    qrDataUrl = await QRCode.toDataURL(otpauth);
  }

  res.json({ secret: secret.base32, qrCode: qrDataUrl, backupCodes, otpauth });
});

router.post('/2fa/verify', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  if (!OTPAuth) return res.status(501).json({ error: '2FA not available' });

  const { code } = req.body;
  const totpRow = queryOne("SELECT secret FROM totp_secrets WHERE user_id=$uid", { $uid: req.session.userId });
  if (!totpRow) return res.status(400).json({ error: 'Setup 2FA first' });

  const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(totpRow.secret), algorithm: 'SHA1', digits: 6, period: 30 });
  const delta = totp.validate({ token: code, window: 1 });
  if (delta === null) return res.status(401).json({ error: 'Invalid code' });

  runStmt("UPDATE totp_secrets SET enabled=1 WHERE user_id=$uid", { $uid: req.session.userId });
  runStmt("UPDATE users SET totp_enabled=1 WHERE id=$uid", { $uid: req.session.userId });
  saveDB();

  res.json({ success: true, message: '2FA enabled successfully' });
});

router.post('/2fa/disable', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { password } = req.body;
  const user = queryOne("SELECT password_hash FROM users WHERE id=$id", { $id: req.session.userId });
  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) return res.status(401).json({ error: 'Invalid password' });

  runStmt("UPDATE totp_secrets SET enabled=0 WHERE user_id=$uid", { $uid: req.session.userId });
  runStmt("UPDATE users SET totp_enabled=0 WHERE id=$uid", { $uid: req.session.userId });
  saveDB();
  res.json({ success: true, message: '2FA disabled' });
});

// ===== PASSWORD RESET =====
router.post('/reset-password', async (req, res) => {
  try {
    const { username, securityAnswer, newPassword } = req.body;
    if (!username || !securityAnswer || !newPassword) return res.status(400).json({ error: 'All fields are required' });
    const pErr = validatePassword(newPassword);
    if (pErr) return res.status(400).json({ error: pErr });
    if (isCommonPassword(newPassword)) return res.status(400).json({ error: 'Password is too common' });

    const user = queryOne("SELECT id, security_question, security_answer_hash FROM users WHERE username = $u", { $u: username });
    if (!user || !user.security_answer_hash) return res.status(404).json({ error: 'User not found or no security question set' });

    const valid = await bcrypt.compare(securityAnswer.toLowerCase().trim(), user.security_answer_hash);
    if (!valid) return res.status(401).json({ error: 'Incorrect security answer' });

    const newHash = await bcrypt.hash(newPassword, 12);
    runStmt("UPDATE users SET password_hash = $h WHERE id = $id", { $h: newHash, $id: user.id });
    saveDB();
    res.json({ success: true, message: 'Password reset successfully. You can now login.' });
  } catch (err) {
    console.error('Reset error:', err);
    res.status(500).json({ error: 'Password reset failed' });
  }
});

router.get('/security-question/:username', (req, res) => {
  const user = queryOne("SELECT security_question FROM users WHERE username = $u", { $u: req.params.username });
  if (!user || !user.security_question) return res.status(404).json({ error: 'No security question found' });
  res.json({ question: user.security_question });
});

// ===== PREFERENCES =====
router.get('/preferences', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const prefs = queryOne("SELECT theme, onboarding_complete, cookie_consent FROM user_preferences WHERE user_id=$uid", { $uid: req.session.userId });
  res.json(prefs || { theme: 'dark', onboarding_complete: 0, cookie_consent: 0 });
});

router.put('/preferences', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { theme, onboarding_complete, cookie_consent } = req.body;
  const existing = queryOne("SELECT user_id FROM user_preferences WHERE user_id=$uid", { $uid: req.session.userId });
  if (existing) {
    if (theme !== undefined) runStmt("UPDATE user_preferences SET theme=$t WHERE user_id=$uid", { $t: theme, $uid: req.session.userId });
    if (onboarding_complete !== undefined) runStmt("UPDATE user_preferences SET onboarding_complete=$o WHERE user_id=$uid", { $o: onboarding_complete ? 1 : 0, $uid: req.session.userId });
    if (cookie_consent !== undefined) runStmt("UPDATE user_preferences SET cookie_consent=$c WHERE user_id=$uid", { $c: cookie_consent ? 1 : 0, $uid: req.session.userId });
  } else {
    runStmt("INSERT INTO user_preferences (user_id, theme, onboarding_complete, cookie_consent) VALUES ($uid, $t, $o, $c)",
      { $uid: req.session.userId, $t: theme || 'dark', $o: onboarding_complete ? 1 : 0, $c: cookie_consent ? 1 : 0 });
  }
  saveDB();
  res.json({ success: true });
});

router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: 'Logout failed' });
    res.json({ success: true });
  });
});

router.get('/me', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const user = queryOne("SELECT id, username, email, fitness_level, goal, is_admin, email_verified, totp_enabled, created_at FROM users WHERE id = $id", { $id: req.session.userId });
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({
    user: { id: user.id, username: user.username, email: user.email, fitnessLevel: user.fitness_level, 
            goal: user.goal, isAdmin: !!user.is_admin, emailVerified: !!user.email_verified,
            totpEnabled: !!user.totp_enabled, createdAt: user.created_at }
  });
});

module.exports = router;
