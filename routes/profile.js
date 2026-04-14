const express = require('express');
const bcrypt = require('bcryptjs');
const { saveDB, queryOne, queryAll, queryScalar, runStmt } = require('../db');

const router = express.Router();

// Get full profile
router.get('/', (req, res) => {
  const userId = req.session.userId;
  const user = queryOne("SELECT id, username, email, fitness_level, goal, created_at FROM users WHERE id = $id", { $id: userId });
  const stats = queryOne("SELECT * FROM user_body_stats WHERE user_id = $uid", { $uid: userId });
  const streak = queryOne("SELECT current_streak, longest_streak FROM streaks WHERE user_id = $uid", { $uid: userId });
  const messageCount = queryScalar("SELECT COUNT(*) FROM chat_messages WHERE user_id = $uid AND role = 'user'", { $uid: userId }) || 0;
  const quizCount = queryScalar("SELECT COUNT(*) FROM quiz_results WHERE user_id = $uid", { $uid: userId }) || 0;
  const medalCount = queryScalar("SELECT COUNT(*) FROM medals WHERE user_id = $uid", { $uid: userId }) || 0;
  const recordCount = queryScalar("SELECT COUNT(*) FROM personal_records WHERE user_id = $uid", { $uid: userId }) || 0;

  res.json({
    user: {
      username: user.username, email: user.email,
      fitnessLevel: user.fitness_level, goal: user.goal,
      memberSince: user.created_at
    },
    bodyStats: stats ? { height: stats.height_cm, weight: stats.weight_kg, bmi: stats.bmi, age: stats.age, gender: stats.gender } : null,
    streak: streak || { current_streak: 0, longest_streak: 0 },
    activity: { messageCount, quizCount, medalCount, recordCount }
  });
});

// Update profile
router.put('/', async (req, res) => {
  try {
    const { fitnessLevel, goal } = req.body;
    const userId = req.session.userId;
    runStmt("UPDATE users SET fitness_level = $f, goal = $g WHERE id = $id",
      { $f: fitnessLevel, $g: goal, $id: userId });
    saveDB();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// Change password
router.post('/change-password', async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'Valid current and new password (6+ chars) required' });
    }
    const user = queryOne("SELECT password_hash FROM users WHERE id = $id", { $id: req.session.userId });
    const valid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Current password is incorrect' });

    const hash = await bcrypt.hash(newPassword, 10);
    runStmt("UPDATE users SET password_hash = $h WHERE id = $id", { $h: hash, $id: req.session.userId });
    saveDB();
    res.json({ success: true, message: 'Password changed successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// P1: Delete account (GDPR)
router.delete('/account', (req, res) => {
  try {
    const userId = req.session.userId;
    runStmt("DELETE FROM chat_messages WHERE user_id = $uid", { $uid: userId });
    runStmt("DELETE FROM quiz_results WHERE user_id = $uid", { $uid: userId });
    runStmt("DELETE FROM medals WHERE user_id = $uid", { $uid: userId });
    runStmt("DELETE FROM personal_records WHERE user_id = $uid", { $uid: userId });
    runStmt("DELETE FROM weight_log WHERE user_id = $uid", { $uid: userId });
    runStmt("DELETE FROM user_body_stats WHERE user_id = $uid", { $uid: userId });
    runStmt("DELETE FROM user_goals WHERE user_id = $uid", { $uid: userId });
    runStmt("DELETE FROM streaks WHERE user_id = $uid", { $uid: userId });
    runStmt("DELETE FROM workout_templates WHERE user_id = $uid", { $uid: userId });
    runStmt("DELETE FROM users WHERE id = $uid", { $uid: userId });
    saveDB();
    req.session.destroy(() => {
      res.json({ success: true, message: 'Account and all data deleted' });
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete account' });
  }
});

module.exports = router;
