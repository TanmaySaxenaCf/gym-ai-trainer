const express = require('express');
const { queryOne, queryScalar, runStmt, saveDB } = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const userId = req.session.userId;
  const streak = queryOne("SELECT current_streak, longest_streak, last_active_date FROM streaks WHERE user_id = $uid", { $uid: userId });
  
  if (!streak) {
    return res.json({ currentStreak: 0, longestStreak: 0, lastActive: null });
  }

  // Check streak medals
  checkStreakMedals(userId, streak.current_streak);

  res.json({
    currentStreak: streak.current_streak,
    longestStreak: streak.longest_streak,
    lastActive: streak.last_active_date
  });
});

function checkStreakMedals(userId, streak) {
  const milestones = [
    { days: 3, type: 'streak_3', title: '🔥 3-Day Streak', desc: '3 days in a row! Building habits!' },
    { days: 7, type: 'streak_7', title: '🔥 Week Warrior', desc: '7-day streak! One full week of dedication!' },
    { days: 14, type: 'streak_14', title: '🔥 Two-Week Titan', desc: '14-day streak! Unstoppable momentum!' },
    { days: 30, type: 'streak_30', title: '🔥 Monthly Master', desc: '30-day streak! True commitment!' }
  ];

  for (const m of milestones) {
    if (streak >= m.days) {
      const existing = queryScalar("SELECT id FROM medals WHERE user_id = $uid AND medal_type = $mt", { $uid: userId, $mt: m.type });
      if (!existing) {
        runStmt("INSERT INTO medals (user_id, medal_type, title, description) VALUES ($uid, $mt, $t, $d)",
          { $uid: userId, $mt: m.type, $t: m.title, $d: m.desc });
        saveDB();
      }
    }
  }
}

module.exports = router;
