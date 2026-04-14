const express = require('express');
const { saveDB, queryOne, runStmt } = require('../db');

const router = express.Router();

// Save/update body stats and calculate BMI
router.post('/update', (req, res) => {
  try {
    const { height_cm, weight_kg, age, gender } = req.body;
    const userId = req.session.userId;

    if (!height_cm || !weight_kg) {
      return res.status(400).json({ error: 'Height and weight are required' });
    }
    // P0: Input validation
    if (height_cm < 50 || height_cm > 300) return res.status(400).json({ error: 'Height must be between 50-300 cm' });
    if (weight_kg < 10 || weight_kg > 500) return res.status(400).json({ error: 'Weight must be between 10-500 kg' });
    if (age && (age < 5 || age > 120)) return res.status(400).json({ error: 'Age must be between 5-120' });

    const heightM = height_cm / 100;
    const bmi = +(weight_kg / (heightM * heightM)).toFixed(1);

    const existing = queryOne("SELECT id FROM user_body_stats WHERE user_id = $uid", { $uid: userId });
    if (existing) {
      runStmt("UPDATE user_body_stats SET height_cm=$h, weight_kg=$w, age=$a, gender=$g, bmi=$b, updated_at=CURRENT_TIMESTAMP WHERE user_id=$uid",
        { $uid: userId, $h: height_cm, $w: weight_kg, $a: age || null, $g: gender || 'other', $b: bmi });
    } else {
      runStmt("INSERT INTO user_body_stats (user_id, height_cm, weight_kg, age, gender, bmi) VALUES ($uid,$h,$w,$a,$g,$b)",
        { $uid: userId, $h: height_cm, $w: weight_kg, $a: age || null, $g: gender || 'other', $b: bmi });
    }

    // Also log weight
    runStmt("INSERT INTO weight_log (user_id, weight_kg) VALUES ($uid, $w)", { $uid: userId, $w: weight_kg });
    saveDB();

    const analysis = analyzeBMI(bmi, gender, age);
    res.json({ success: true, bmi, ...analysis });
  } catch (err) {
    console.error('BMI update error:', err);
    res.status(500).json({ error: 'Failed to update body stats' });
  }
});

// Get current BMI data and recommendations
router.get('/', (req, res) => {
  const userId = req.session.userId;
  const stats = queryOne("SELECT * FROM user_body_stats WHERE user_id = $uid", { $uid: userId });

  if (!stats) {
    return res.json({ hasData: false });
  }

  const analysis = analyzeBMI(stats.bmi, stats.gender, stats.age);
  res.json({
    hasData: true,
    height_cm: stats.height_cm,
    weight_kg: stats.weight_kg,
    age: stats.age,
    gender: stats.gender,
    bmi: stats.bmi,
    ...analysis
  });
});

function analyzeBMI(bmi, gender, age) {
  let category, color, icon, focusArea, dietPlan, exerciseFocus, suggestion;

  if (bmi < 18.5) {
    category = 'Underweight';
    color = '#3b82f6';
    icon = '🔵';
    focusArea = 'weight_gain';
    suggestion = 'You need to focus on gaining healthy weight through proper nutrition and strength training.';
    dietPlan = {
      title: '🍽️ Weight Gain Diet Plan',
      calories: 'Eat 300-500 calories above your maintenance level',
      meals: [
        '🌅 Breakfast: Oatmeal with banana, peanut butter, and a protein shake',
        '🍎 Snack: Trail mix with nuts, dried fruits, and dark chocolate',
        '🍽️ Lunch: Brown rice, grilled chicken breast, avocado, and vegetables',
        '🍌 Snack: Greek yogurt with granola and honey',
        '🌙 Dinner: Salmon, sweet potato, quinoa salad with olive oil dressing',
        '🥛 Before bed: Casein protein shake or cottage cheese'
      ],
      tips: ['Eat every 3 hours', 'Add healthy fats (nuts, olive oil, avocado)', 'Increase protein to 1.2-1.5g per lb bodyweight', 'Drink smoothies for extra calories']
    };
    exerciseFocus = {
      primary: 'Strength Training',
      icon: '🏋️',
      description: 'Focus on compound movements to build muscle mass',
      exercises: ['Bench Press', 'Squats', 'Deadlifts', 'Overhead Press', 'Rows'],
      split: 'Push/Pull/Legs — 4-5 days/week',
      cardio: 'Limit cardio to 2 light sessions per week (walking, cycling)',
      avoid: 'Excessive cardio that burns too many calories'
    };
  } else if (bmi < 25) {
    category = 'Normal';
    color = '#10b981';
    icon = '🟢';
    focusArea = 'maintenance';
    suggestion = 'Great BMI! Focus on maintaining your fitness and building strength or endurance based on your goals.';
    dietPlan = {
      title: '🥗 Balanced Maintenance Diet',
      calories: 'Eat at maintenance calories for your activity level',
      meals: [
        '🌅 Breakfast: Eggs, whole wheat toast, fruit, and green tea',
        '🍎 Snack: Apple with almond butter',
        '🍽️ Lunch: Grilled chicken wrap with vegetables and hummus',
        '🍌 Snack: Protein bar or handful of mixed nuts',
        '🌙 Dinner: Lean steak or fish, roasted vegetables, brown rice',
        '🥛 Optional: Casein shake if building muscle'
      ],
      tips: ['Maintain balanced macros (40% carbs, 30% protein, 30% fat)', 'Stay hydrated with 3+ liters water daily', 'Eat whole foods 80% of the time', 'Track your intake weekly']
    };
    exerciseFocus = {
      primary: 'Mixed Training',
      icon: '💪',
      description: 'Balanced approach — strength, cardio, and flexibility',
      exercises: ['Compound lifts', 'HIIT sessions', 'Yoga/Stretching', 'Sports activities'],
      split: 'Upper/Lower or Full Body — 4-5 days/week',
      cardio: '3 sessions per week (mix HIIT and steady-state)',
      avoid: 'Overtraining — listen to your body and rest'
    };
  } else if (bmi < 30) {
    category = 'Overweight';
    color = '#f59e0b';
    icon = '🟡';
    focusArea = 'fat_loss';
    suggestion = 'Focus on creating a caloric deficit through diet and increasing your activity levels. Prioritize cardio and circuit training.';
    dietPlan = {
      title: '🏃 Fat Loss Diet Plan',
      calories: 'Eat 400-600 calories below your maintenance level',
      meals: [
        '🌅 Breakfast: Egg whites, spinach, whole wheat toast',
        '🍎 Snack: Celery with hummus or a small apple',
        '🍽️ Lunch: Large salad with grilled chicken, beans, light dressing',
        '🍌 Snack: Protein shake with water (not milk)',
        '🌙 Dinner: Baked fish, steamed broccoli, small portion of rice',
        '🍵 Evening: Green tea or herbal tea'
      ],
      tips: ['Cut processed foods and sugary drinks', 'High protein (1g per lb bodyweight) to preserve muscle', 'Eat more vegetables for volume and fiber', 'Drink water before meals to feel full']
    };
    exerciseFocus = {
      primary: 'Cardio & Circuit Training',
      icon: '🏃',
      description: 'Focus on burning calories with a mix of cardio and resistance training',
      exercises: ['Brisk Walking/Jogging', 'Cycling', 'Swimming', 'Circuit Training', 'Jump Rope'],
      split: 'Cardio 4x/week + Strength 3x/week',
      cardio: '4-5 sessions per week, 30-45 minutes each',
      avoid: 'Crash diets — sustainable caloric deficit is key'
    };
  } else {
    category = 'Obese';
    color = '#ef4444';
    icon = '🔴';
    focusArea = 'health_priority';
    suggestion = 'Health should be the top priority. Start with low-impact exercises and consult a healthcare professional. Small consistent changes make big differences!';
    dietPlan = {
      title: '❤️ Health-First Diet Plan',
      calories: 'Aim for a 500-750 calorie deficit — no extreme diets',
      meals: [
        '🌅 Breakfast: Oatmeal with berries and a boiled egg',
        '🍎 Snack: Carrot sticks or cucumber slices',
        '🍽️ Lunch: Grilled chicken salad with olive oil and lemon',
        '🍌 Snack: Small handful of almonds',
        '🌙 Dinner: Baked chicken, steamed vegetables, small sweet potato',
        '🍵 Evening: Chamomile tea'
      ],
      tips: ['Start by eliminating sugary drinks and fast food', 'Walk 30 minutes daily — start small', 'Focus on whole, unprocessed foods', 'Track what you eat — awareness is step one', 'Consider consulting a doctor before intense exercise']
    };
    exerciseFocus = {
      primary: 'Low-Impact Cardio',
      icon: '🚶',
      description: 'Start gentle and build up gradually. Consistency beats intensity!',
      exercises: ['Walking', 'Swimming', 'Stationary Bike', 'Chair Exercises', 'Gentle Yoga'],
      split: 'Daily walking + 3x low-impact exercise per week',
      cardio: 'Start with 15-20 min walks, increase weekly',
      avoid: 'High-impact exercises (jumping, running) until weight reduces — protect your joints'
    };
  }

  const idealWeightRange = { min: 18.5, max: 24.9 };

  return { category, color, icon, focusArea, suggestion, dietPlan, exerciseFocus, idealBmiRange: idealWeightRange };
}

module.exports = router;
