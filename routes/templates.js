const express = require('express');
const { saveDB, queryAll, queryOne, runStmt } = require('../db');

const router = express.Router();

// Pre-built workout templates
const PRESET_TEMPLATES = [
  {
    name: 'Beginner Full Body',
    category: 'beginner',
    exercises: [
      { name: 'Bodyweight Squats', sets: 3, reps: 12, rest: '60s', video: 'https://www.youtube.com/results?search_query=bodyweight+squat+form' },
      { name: 'Push-ups (or Knee Push-ups)', sets: 3, reps: 10, rest: '60s', video: 'https://www.youtube.com/results?search_query=push+up+proper+form' },
      { name: 'Dumbbell Rows', sets: 3, reps: 10, rest: '60s', video: 'https://www.youtube.com/results?search_query=dumbbell+row+form' },
      { name: 'Plank', sets: 3, reps: '30s hold', rest: '45s', video: 'https://www.youtube.com/results?search_query=plank+proper+form' },
      { name: 'Lunges', sets: 3, reps: 10, rest: '60s', video: 'https://www.youtube.com/results?search_query=lunge+proper+form' }
    ]
  },
  {
    name: 'Push Day',
    category: 'intermediate',
    exercises: [
      { name: 'Bench Press', sets: 4, reps: 8, rest: '90s', video: 'https://www.youtube.com/results?search_query=bench+press+form' },
      { name: 'Overhead Press', sets: 3, reps: 10, rest: '90s', video: 'https://www.youtube.com/results?search_query=overhead+press+form' },
      { name: 'Incline Dumbbell Press', sets: 3, reps: 10, rest: '60s', video: 'https://www.youtube.com/results?search_query=incline+dumbbell+press' },
      { name: 'Lateral Raises', sets: 3, reps: 15, rest: '45s', video: 'https://www.youtube.com/results?search_query=lateral+raise+form' },
      { name: 'Tricep Pushdowns', sets: 3, reps: 12, rest: '45s', video: 'https://www.youtube.com/results?search_query=tricep+pushdown+form' },
      { name: 'Dips', sets: 3, reps: 10, rest: '60s', video: 'https://www.youtube.com/results?search_query=dip+exercise+form' }
    ]
  },
  {
    name: 'Pull Day',
    category: 'intermediate',
    exercises: [
      { name: 'Deadlift', sets: 4, reps: 6, rest: '120s', video: 'https://www.youtube.com/results?search_query=deadlift+proper+form' },
      { name: 'Barbell Rows', sets: 4, reps: 8, rest: '90s', video: 'https://www.youtube.com/results?search_query=barbell+row+form' },
      { name: 'Pull-ups', sets: 3, reps: 8, rest: '90s', video: 'https://www.youtube.com/results?search_query=pull+up+form' },
      { name: 'Face Pulls', sets: 3, reps: 15, rest: '45s', video: 'https://www.youtube.com/results?search_query=face+pull+form' },
      { name: 'Bicep Curls', sets: 3, reps: 12, rest: '45s', video: 'https://www.youtube.com/results?search_query=bicep+curl+form' },
      { name: 'Hammer Curls', sets: 3, reps: 12, rest: '45s', video: 'https://www.youtube.com/results?search_query=hammer+curl+form' }
    ]
  },
  {
    name: 'Leg Day',
    category: 'intermediate',
    exercises: [
      { name: 'Barbell Squats', sets: 4, reps: 8, rest: '120s', video: 'https://www.youtube.com/results?search_query=barbell+squat+form' },
      { name: 'Romanian Deadlift', sets: 3, reps: 10, rest: '90s', video: 'https://www.youtube.com/results?search_query=romanian+deadlift+form' },
      { name: 'Leg Press', sets: 3, reps: 12, rest: '90s', video: 'https://www.youtube.com/results?search_query=leg+press+form' },
      { name: 'Walking Lunges', sets: 3, reps: 12, rest: '60s', video: 'https://www.youtube.com/results?search_query=walking+lunge+form' },
      { name: 'Calf Raises', sets: 4, reps: 15, rest: '45s', video: 'https://www.youtube.com/results?search_query=calf+raise+form' },
      { name: 'Leg Curls', sets: 3, reps: 12, rest: '60s', video: 'https://www.youtube.com/results?search_query=leg+curl+form' }
    ]
  },
  {
    name: 'Home HIIT (No Equipment)',
    category: 'cardio',
    exercises: [
      { name: 'Jumping Jacks', sets: 3, reps: '30s', rest: '15s', video: 'https://www.youtube.com/results?search_query=jumping+jacks' },
      { name: 'Burpees', sets: 3, reps: 10, rest: '30s', video: 'https://www.youtube.com/results?search_query=burpee+form' },
      { name: 'Mountain Climbers', sets: 3, reps: '30s', rest: '15s', video: 'https://www.youtube.com/results?search_query=mountain+climbers' },
      { name: 'High Knees', sets: 3, reps: '30s', rest: '15s', video: 'https://www.youtube.com/results?search_query=high+knees+exercise' },
      { name: 'Squat Jumps', sets: 3, reps: 12, rest: '30s', video: 'https://www.youtube.com/results?search_query=squat+jump+form' },
      { name: 'Plank to Push-up', sets: 3, reps: 8, rest: '30s', video: 'https://www.youtube.com/results?search_query=plank+to+pushup' }
    ]
  },
  {
    name: 'Yoga & Flexibility',
    category: 'flexibility',
    exercises: [
      { name: 'Downward Dog', sets: 1, reps: '45s hold', rest: '15s', video: 'https://www.youtube.com/results?search_query=downward+dog+yoga' },
      { name: 'Warrior I', sets: 1, reps: '30s each side', rest: '10s', video: 'https://www.youtube.com/results?search_query=warrior+1+pose' },
      { name: 'Pigeon Pose', sets: 1, reps: '45s each side', rest: '10s', video: 'https://www.youtube.com/results?search_query=pigeon+pose+yoga' },
      { name: 'Cat-Cow Stretch', sets: 1, reps: '10 cycles', rest: '10s', video: 'https://www.youtube.com/results?search_query=cat+cow+stretch' },
      { name: 'Seated Forward Fold', sets: 1, reps: '45s hold', rest: '10s', video: 'https://www.youtube.com/results?search_query=seated+forward+fold' },
      { name: 'Child\'s Pose', sets: 1, reps: '60s hold', rest: '—', video: 'https://www.youtube.com/results?search_query=child+pose+yoga' }
    ]
  }
];

// Get all preset + user templates
router.get('/', (req, res) => {
  const userId = req.session.userId;
  const userTemplates = queryAll(
    "SELECT id, name, category, exercises, created_at FROM workout_templates WHERE user_id = $uid ORDER BY created_at DESC",
    { $uid: userId }
  ).map(t => ({ ...t, exercises: JSON.parse(t.exercises), isCustom: true }));

  res.json({ presets: PRESET_TEMPLATES, custom: userTemplates });
});

// Save a custom template
router.post('/', (req, res) => {
  try {
    const { name, category, exercises } = req.body;
    if (!name || !exercises || !exercises.length) {
      return res.status(400).json({ error: 'Template name and exercises are required' });
    }
    if (name.length > 50) return res.status(400).json({ error: 'Template name too long (max 50 chars)' });

    runStmt("INSERT INTO workout_templates (user_id, name, category, exercises) VALUES ($uid, $n, $c, $e)",
      { $uid: req.session.userId, $n: name.trim(), $c: category || 'general', $e: JSON.stringify(exercises) });
    saveDB();
    res.json({ success: true });
  } catch (err) {
    console.error('Save template error:', err);
    res.status(500).json({ error: 'Failed to save template' });
  }
});

// Delete a custom template
router.delete('/:id', (req, res) => {
  try {
    const template = queryOne("SELECT id FROM workout_templates WHERE id = $id AND user_id = $uid",
      { $id: req.params.id, $uid: req.session.userId });
    if (!template) return res.status(404).json({ error: 'Template not found' });

    runStmt("DELETE FROM workout_templates WHERE id = $id AND user_id = $uid",
      { $id: req.params.id, $uid: req.session.userId });
    saveDB();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete template' });
  }
});

module.exports = router;
