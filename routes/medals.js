const express = require('express');
const { queryAll, queryScalar } = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const userId = req.session.userId;

  const medals = queryAll(
    "SELECT id, medal_type, title, description, earned_at FROM medals WHERE user_id = $uid ORDER BY earned_at DESC",
    { $uid: userId }
  );

  const allMedals = [
    { type: 'chat_starter', title: '🗣️ Conversation Starter', desc: 'Send 5 messages' },
    { type: 'active_learner', title: '📚 Active Learner', desc: 'Send 25 messages' },
    { type: 'dedicated_student', title: '🎓 Dedicated Student', desc: 'Send 50 messages' },
    { type: 'fitness_scholar', title: '🏆 Fitness Scholar', desc: 'Send 100 messages' },
    { type: 'first_quiz', title: '📝 First Quiz', desc: 'Complete your first quiz' },
    { type: 'quiz_enthusiast', title: '🧪 Quiz Enthusiast', desc: 'Complete 5 quizzes' },
    { type: 'quiz_warrior', title: '⚔️ Quiz Warrior', desc: 'Complete 10 quizzes' },
    { type: 'quiz_master', title: '👑 Quiz Master', desc: 'Complete 25 quizzes' },
    { type: 'perfect_nutrition', title: '🎯 Nutrition Master', desc: 'Perfect score on nutrition quiz' },
    { type: 'perfect_exercise', title: '🎯 Exercise Master', desc: 'Perfect score on exercise quiz' },
    { type: 'perfect_wellness', title: '🎯 Wellness Master', desc: 'Perfect score on wellness quiz' },
    { type: 'progress_25', title: '🥉 Getting Started', desc: '25% overall progress' },
    { type: 'progress_50', title: '🥈 Halfway Hero', desc: '50% overall progress' },
    { type: 'progress_75', title: '🥇 Almost There', desc: '75% overall progress' },
    { type: 'progress_100', title: '🏆 Zero to Hero', desc: '100% overall progress' },
    { type: 'streak_3', title: '🔥 3-Day Streak', desc: '3 days in a row!' },
    { type: 'streak_7', title: '🔥 Week Warrior', desc: '7-day streak!' },
    { type: 'streak_14', title: '🔥 Two-Week Titan', desc: '14-day streak!' },
    { type: 'streak_30', title: '🔥 Monthly Master', desc: '30-day streak!' }
  ];

  const earnedTypes = new Set(medals.map(m => m.medal_type));
  const available = allMedals.map(m => ({
    ...m,
    earned: earnedTypes.has(m.type),
    earnedAt: medals.find(e => e.medal_type === m.type)?.earned_at
  }));

  res.json({ earned: medals, all: available, total: allMedals.length, earnedCount: medals.length });
});

module.exports = router;
