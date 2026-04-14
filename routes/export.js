const express = require('express');
const { queryAll, queryOne, queryScalar } = require('../db');

const router = express.Router();

// P1: Export all user data as JSON (GDPR data export)
router.get('/data', (req, res) => {
  const userId = req.session.userId;
  
  const user = queryOne("SELECT username, email, fitness_level, goal, created_at FROM users WHERE id = $id", { $id: userId });
  const messages = queryAll("SELECT role, content, created_at FROM chat_messages WHERE user_id = $uid ORDER BY created_at ASC", { $uid: userId });
  const quizzes = queryAll("SELECT topic, score, total, created_at FROM quiz_results WHERE user_id = $uid ORDER BY created_at DESC", { $uid: userId });
  const medals = queryAll("SELECT medal_type, title, description, earned_at FROM medals WHERE user_id = $uid ORDER BY earned_at DESC", { $uid: userId });
  const records = queryAll("SELECT exercise, category, weight_kg, reps, notes, recorded_at FROM personal_records WHERE user_id = $uid ORDER BY recorded_at DESC", { $uid: userId });
  const weightHistory = queryAll("SELECT weight_kg, recorded_at FROM weight_log WHERE user_id = $uid ORDER BY recorded_at DESC", { $uid: userId });
  const bodyStats = queryOne("SELECT height_cm, weight_kg, age, gender, bmi FROM user_body_stats WHERE user_id = $uid", { $uid: userId });
  const goals = queryAll("SELECT goal, target, current, category, status, created_at FROM user_goals WHERE user_id = $uid", { $uid: userId });

  res.json({
    exportDate: new Date().toISOString(),
    user, bodyStats, messages, quizzes, medals, records, weightHistory, goals
  });
});

// P3: Export records as CSV
router.get('/records-csv', (req, res) => {
  const userId = req.session.userId;
  const records = queryAll(
    "SELECT exercise, category, weight_kg, reps, notes, recorded_at FROM personal_records WHERE user_id = $uid ORDER BY recorded_at DESC",
    { $uid: userId }
  );

  const csv = ['Exercise,Category,Weight (kg),Reps,Notes,Date'];
  records.forEach(r => {
    csv.push(`"${r.exercise}","${r.category}",${r.weight_kg},${r.reps},"${(r.notes || '').replace(/"/g, '""')}","${r.recorded_at}"`);
  });

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=fitcoach-records.csv');
  res.send(csv.join('\n'));
});

// Export chat history as text
router.get('/chat-txt', (req, res) => {
  const userId = req.session.userId;
  const messages = queryAll("SELECT role, content, created_at FROM chat_messages WHERE user_id = $uid ORDER BY created_at ASC", { $uid: userId });
  
  const lines = messages.map(m => `[${m.created_at}] ${m.role === 'user' ? 'You' : 'FitCoach AI'}: ${m.content}`);
  
  res.setHeader('Content-Type', 'text/plain');
  res.setHeader('Content-Disposition', 'attachment; filename=fitcoach-chat-history.txt');
  res.send(lines.join('\n\n'));
});

module.exports = router;
