const express = require('express');
const { queryAll, queryOne, queryScalar, runStmt, saveDB } = require('../db');

const router = express.Router();

// Admin dashboard stats
router.get('/stats', (req, res) => {
  const totalUsers = queryScalar("SELECT COUNT(*) FROM users") || 0;
  const totalMessages = queryScalar("SELECT COUNT(*) FROM chat_messages") || 0;
  const totalQuizzes = queryScalar("SELECT COUNT(*) FROM quiz_results") || 0;
  const totalRecords = queryScalar("SELECT COUNT(*) FROM personal_records") || 0;
  const totalMedals = queryScalar("SELECT COUNT(*) FROM medals") || 0;
  const activeToday = queryScalar("SELECT COUNT(DISTINCT user_id) FROM chat_messages WHERE created_at >= date('now')") || 0;
  const errors = queryScalar("SELECT COUNT(*) FROM error_log WHERE created_at >= date('now', '-7 days')") || 0;

  res.json({ totalUsers, totalMessages, totalQuizzes, totalRecords, totalMedals, activeToday, recentErrors: errors });
});

// List all users
router.get('/users', (req, res) => {
  const users = queryAll(
    `SELECT u.id, u.username, u.email, u.fitness_level, u.is_admin, u.created_at,
            (SELECT COUNT(*) FROM chat_messages WHERE user_id = u.id AND role = 'user') as messages,
            (SELECT COUNT(*) FROM quiz_results WHERE user_id = u.id) as quizzes,
            (SELECT COUNT(*) FROM medals WHERE user_id = u.id) as medals
     FROM users u ORDER BY u.created_at DESC`
  );
  res.json({ users });
});

// Recent errors
router.get('/errors', (req, res) => {
  const errors = queryAll(
    "SELECT id, level, message, route, user_id, created_at FROM error_log ORDER BY created_at DESC LIMIT 50"
  );
  res.json({ errors });
});

// Toggle admin status
router.post('/toggle-admin/:userId', (req, res) => {
  const targetUser = queryOne("SELECT id, is_admin FROM users WHERE id = $id", { $id: req.params.userId });
  if (!targetUser) return res.status(404).json({ error: 'User not found' });
  
  runStmt("UPDATE users SET is_admin = $a WHERE id = $id", { $a: targetUser.is_admin ? 0 : 1, $id: targetUser.id });
  saveDB();
  res.json({ success: true, isAdmin: !targetUser.is_admin });
});

module.exports = router;
