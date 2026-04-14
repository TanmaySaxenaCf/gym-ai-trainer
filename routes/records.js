const express = require('express');
const { saveDB, queryAll, queryOne, queryScalar, runStmt } = require('../db');

const router = express.Router();

// Common exercises for autocomplete
const EXERCISE_LIBRARY = {
  strength: ['Bench Press', 'Squat', 'Deadlift', 'Overhead Press', 'Barbell Row', 'Pull-up', 'Dip', 'Bicep Curl', 'Tricep Extension', 'Leg Press', 'Lunges', 'Romanian Deadlift', 'Lat Pulldown', 'Cable Row', 'Incline Bench Press', 'Front Squat'],
  cardio: ['Running (1 mile)', 'Running (5K)', 'Cycling (10K)', 'Swimming (500m)', 'Rowing (2000m)', 'Jump Rope (10 min)', 'Burpees (max)'],
  bodyweight: ['Push-ups (max)', 'Pull-ups (max)', 'Plank (time)', 'Sit-ups (max)', 'Dips (max)', 'Pistol Squats (max)', 'Handstand Hold (time)']
};

// Get exercise library
router.get('/exercises', (req, res) => {
  res.json({ exercises: EXERCISE_LIBRARY });
});

// Add a personal record
router.post('/add', (req, res) => {
  try {
    const { exercise, category, weight_kg, reps, notes } = req.body;
    const userId = req.session.userId;

    if (!exercise) {
      return res.status(400).json({ error: 'Exercise name is required' });
    }

    runStmt(
      "INSERT INTO personal_records (user_id, exercise, category, weight_kg, reps, notes) VALUES ($uid, $ex, $cat, $w, $r, $n)",
      { $uid: userId, $ex: exercise.trim(), $cat: category || 'strength', $w: weight_kg || 0, $r: reps || 1, $n: notes || '' }
    );
    saveDB();

    // Check if this is a new PR
    const allForExercise = queryAll(
      "SELECT weight_kg, reps FROM personal_records WHERE user_id = $uid AND exercise = $ex ORDER BY weight_kg DESC, reps DESC",
      { $uid: userId, $ex: exercise.trim() }
    );

    const isPR = allForExercise.length <= 1 || (weight_kg >= allForExercise[0].weight_kg);

    res.json({ success: true, isPR, totalEntries: allForExercise.length });
  } catch (err) {
    console.error('Add record error:', err);
    res.status(500).json({ error: 'Failed to add record' });
  }
});

// Get all personal records grouped by exercise (best per exercise)
router.get('/prs', (req, res) => {
  const userId = req.session.userId;

  const records = queryAll(
    `SELECT exercise, category, MAX(weight_kg) as best_weight, MAX(reps) as best_reps,
            COUNT(*) as total_entries, MIN(recorded_at) as first_logged, MAX(recorded_at) as last_logged
     FROM personal_records WHERE user_id = $uid GROUP BY exercise ORDER BY last_logged DESC`,
    { $uid: userId }
  );

  res.json({ records });
});

// Get progression history for a specific exercise
router.get('/history/:exercise', (req, res) => {
  const userId = req.session.userId;
  const exercise = decodeURIComponent(req.params.exercise);

  const history = queryAll(
    "SELECT weight_kg, reps, notes, recorded_at FROM personal_records WHERE user_id = $uid AND exercise = $ex ORDER BY recorded_at ASC",
    { $uid: userId, $ex: exercise }
  );

  res.json({ exercise, history });
});

// Delete a record
router.delete('/:id', (req, res) => {
  try {
    const userId = req.session.userId;
    const recordId = req.params.id;

    const record = queryOne("SELECT id FROM personal_records WHERE id = $id AND user_id = $uid", { $id: recordId, $uid: userId });
    if (!record) {
      return res.status(404).json({ error: 'Record not found' });
    }

    runStmt("DELETE FROM personal_records WHERE id = $id AND user_id = $uid", { $id: recordId, $uid: userId });
    saveDB();
    res.json({ success: true });
  } catch (err) {
    console.error('Delete record error:', err);
    res.status(500).json({ error: 'Failed to delete record' });
  }
});

// Log bodyweight
router.post('/weight', (req, res) => {
  try {
    const { weight_kg } = req.body;
    const userId = req.session.userId;

    if (weight_kg === undefined || weight_kg === null || isNaN(weight_kg)) return res.status(400).json({ error: 'Weight is required' });

    // Check if already logged today
    const today = queryOne("SELECT id FROM weight_log WHERE user_id = $uid AND recorded_at = date('now')", { $uid: userId });
    if (today) {
      runStmt("UPDATE weight_log SET weight_kg = $w WHERE id = $id", { $w: weight_kg, $id: today.id });
    } else {
      runStmt("INSERT INTO weight_log (user_id, weight_kg) VALUES ($uid, $w)", { $uid: userId, $w: weight_kg });
    }
    saveDB();
    res.json({ success: true });
  } catch (err) {
    console.error('Weight log error:', err);
    res.status(500).json({ error: 'Failed to log weight' });
  }
});

// Get weight history
router.get('/weight-history', (req, res) => {
  const userId = req.session.userId;
  const history = queryAll(
    "SELECT weight_kg, recorded_at FROM weight_log WHERE user_id = $uid ORDER BY recorded_at DESC LIMIT 30",
    { $uid: userId }
  );
  res.json({ history });
});

// Get summary stats
router.get('/summary', (req, res) => {
  const userId = req.session.userId;

  const totalExercises = queryScalar("SELECT COUNT(DISTINCT exercise) FROM personal_records WHERE user_id = $uid", { $uid: userId }) || 0;
  const totalEntries = queryScalar("SELECT COUNT(*) FROM personal_records WHERE user_id = $uid", { $uid: userId }) || 0;
  const heaviestLift = queryOne(
    "SELECT exercise, weight_kg, reps FROM personal_records WHERE user_id = $uid ORDER BY weight_kg DESC LIMIT 1",
    { $uid: userId }
  );

  const recentPRs = queryAll(
    `SELECT p.exercise, p.weight_kg, p.reps, p.recorded_at
     FROM personal_records p
     INNER JOIN (SELECT exercise, MAX(weight_kg) as max_w FROM personal_records WHERE user_id = $uid GROUP BY exercise) m
     ON p.exercise = m.exercise AND p.weight_kg = m.max_w AND p.user_id = $uid
     ORDER BY p.recorded_at DESC LIMIT 5`,
    { $uid: userId }
  );

  res.json({ totalExercises, totalEntries, heaviestLift, recentPRs });
});

module.exports = router;
