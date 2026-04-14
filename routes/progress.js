const express = require('express');
const { saveDB, queryAll, queryOne, queryScalar, runStmt } = require('../db');

const router = express.Router();

router.get('/dashboard', (req, res) => {
  const userId = req.session.userId;

  const user = queryOne("SELECT username, fitness_level, goal, created_at FROM users WHERE id = $id", { $id: userId });

  const messageCount = queryScalar("SELECT COUNT(*) FROM chat_messages WHERE user_id = $uid AND role = 'user'", { $uid: userId }) || 0;

  const quizStats = queryOne(
    "SELECT COUNT(*) as cnt, AVG(score * 100.0 / total) as avg_score, MAX(score * 100.0 / total) as best FROM quiz_results WHERE user_id = $uid",
    { $uid: userId }
  ) || { cnt: 0, avg_score: 0, best: 0 };

  const topicScores = queryAll(
    "SELECT topic, COUNT(*) as attempts, AVG(score * 100.0 / total) as avg_score FROM quiz_results WHERE user_id = $uid GROUP BY topic",
    { $uid: userId }
  ).map(r => ({ topic: r.topic, attempts: r.attempts, avgScore: Math.round(r.avg_score) }));

  const medalCount = queryScalar("SELECT COUNT(*) FROM medals WHERE user_id = $uid", { $uid: userId }) || 0;

  const daysActive = queryScalar(
    "SELECT COUNT(DISTINCT date(created_at)) FROM chat_messages WHERE user_id = $uid",
    { $uid: userId }
  ) || 0;

  const chatProgress = Math.min(messageCount / 100 * 25, 25);
  const quizProgress = Math.min((quizStats.cnt || 0) / 25 * 25, 25);
  const knowledgeProgress = Math.min((quizStats.avg_score || 0) / 100 * 25, 25);
  const consistencyProgress = Math.min(daysActive / 30 * 25, 25);
  const overallProgress = Math.round(chatProgress + quizProgress + knowledgeProgress + consistencyProgress);

  checkProgressMedals(userId, overallProgress);
  saveDB();

  res.json({
    user: {
      username: user?.username || 'User',
      fitnessLevel: user?.fitness_level || 'beginner',
      goal: user?.goal || '',
      memberSince: user?.created_at || ''
    },
    stats: {
      messageCount,
      quizzesTaken: quizStats.cnt || 0,
      avgQuizScore: Math.round(quizStats.avg_score || 0),
      bestQuizScore: Math.round(quizStats.best || 0),
      medalCount,
      daysActive,
      overallProgress
    },
    topicScores
  });
});

router.get('/activity', (req, res) => {
  const userId = req.session.userId;

  const activity = queryAll(
    `SELECT date(created_at) as day, COUNT(*) as count
     FROM chat_messages WHERE user_id = $uid AND created_at >= date('now', '-7 days')
     GROUP BY date(created_at) ORDER BY day`,
    { $uid: userId }
  ).map(r => ({ date: r.day, messages: r.count }));

  const quizzes = queryAll(
    "SELECT topic, score, total, created_at FROM quiz_results WHERE user_id = $uid ORDER BY created_at DESC LIMIT 5",
    { $uid: userId }
  ).map(r => ({ topic: r.topic, score: r.score, total: r.total, date: r.created_at }));

  res.json({ activity, recentQuizzes: quizzes });
});

router.post('/goal', (req, res) => {
  try {
    const { goal, target, category } = req.body;
    if (!goal) return res.status(400).json({ error: 'Goal is required' });
    runStmt("INSERT INTO user_goals (user_id, goal, target, category) VALUES ($uid, $g, $t, $c)",
      { $uid: req.session.userId, $g: goal, $t: target || '', $c: category || 'general' });
    saveDB();
    res.json({ success: true });
  } catch (err) {
    console.error('Goal save error:', err);
    res.status(500).json({ error: 'Failed to save goal' });
  }
});

router.get('/goals', (req, res) => {
  const goals = queryAll(
    "SELECT id, goal, target, current, category, status, created_at FROM user_goals WHERE user_id = $uid ORDER BY created_at DESC",
    { $uid: req.session.userId }
  );
  res.json({ goals });
});

function checkProgressMedals(userId, progress) {
  const milestones = [
    { pct: 25, type: 'progress_25', title: '🥉 Getting Started', desc: '25% overall progress — you\'re on your way!' },
    { pct: 50, type: 'progress_50', title: '🥈 Halfway Hero', desc: '50% progress! The halfway point is just the beginning!' },
    { pct: 75, type: 'progress_75', title: '🥇 Almost There', desc: '75% progress! You can see the finish line!' },
    { pct: 100, type: 'progress_100', title: '🏆 Zero to Hero', desc: '100% progress! You\'ve completed the journey!' }
  ];

  for (const m of milestones) {
    if (progress >= m.pct) {
      const existing = queryScalar("SELECT id FROM medals WHERE user_id = $uid AND medal_type = $mt", { $uid: userId, $mt: m.type });
      if (!existing) {
        runStmt("INSERT INTO medals (user_id, medal_type, title, description) VALUES ($uid, $mt, $t, $d)",
          { $uid: userId, $mt: m.type, $t: m.title, $d: m.desc });
      }
    }
  }
}

module.exports = router;
