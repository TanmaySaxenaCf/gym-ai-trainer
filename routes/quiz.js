const express = require('express');
const { saveDB, queryAll, queryScalar, runStmt } = require('../db');

const router = express.Router();

const QUIZ_BANK = {
  nutrition: [
    { q: "How much protein should you aim for per pound of bodyweight for muscle building?", options: ["0.3-0.5g", "0.7-1g", "2-3g", "0.1g"], answer: 1 },
    { q: "Which macronutrient is the primary energy source during high-intensity exercise?", options: ["Fat", "Protein", "Carbohydrates", "Vitamins"], answer: 2 },
    { q: "How many glasses of water should you drink daily as a minimum?", options: ["2-3", "4-5", "8+", "1"], answer: 2 },
    { q: "What is a caloric deficit?", options: ["Eating more than you burn", "Eating fewer calories than you burn", "Eating only protein", "Skipping meals"], answer: 1 },
    { q: "Which food is the best source of lean protein?", options: ["White bread", "Chicken breast", "Candy bar", "Soda"], answer: 1 },
    { q: "What role does fiber play in nutrition?", options: ["Builds muscle", "Aids digestion and keeps you full", "Increases fat storage", "Has no benefit"], answer: 1 },
    { q: "When is the best time to eat after a workout?", options: ["Never", "Within 30-60 minutes", "After 5 hours", "Before sleeping only"], answer: 1 },
    { q: "Which vitamin is produced when your skin is exposed to sunlight?", options: ["Vitamin A", "Vitamin B12", "Vitamin C", "Vitamin D"], answer: 3 }
  ],
  exercise: [
    { q: "What is progressive overload?", options: ["Doing less each week", "Gradually increasing difficulty over time", "Only doing cardio", "Resting more"], answer: 1 },
    { q: "How many rest days per week are recommended for beginners?", options: ["0", "1", "2-3", "6"], answer: 2 },
    { q: "Which exercise primarily targets the chest muscles?", options: ["Squats", "Deadlifts", "Push-ups/Bench press", "Bicep curls"], answer: 2 },
    { q: "What does HIIT stand for?", options: ["Heavy Intense Interval Training", "High Intensity Interval Training", "High Impact Indoor Training", "Home Interval Indoor Training"], answer: 1 },
    { q: "Which muscle group do squats primarily target?", options: ["Biceps", "Chest", "Quadriceps & Glutes", "Shoulders"], answer: 2 },
    { q: "What should you always do before a workout?", options: ["Eat a large meal", "Warm up", "Take a nap", "Skip stretching"], answer: 1 },
    { q: "How long should a beginner's workout session typically last?", options: ["10 minutes", "30-45 minutes", "2 hours", "4 hours"], answer: 1 },
    { q: "What is a compound exercise?", options: ["An exercise targeting one muscle", "An exercise using multiple joints and muscles", "An exercise done twice", "A stretching exercise"], answer: 1 }
  ],
  wellness: [
    { q: "How many hours of sleep are recommended for adults?", options: ["3-4", "5-6", "7-9", "12+"], answer: 2 },
    { q: "What is the benefit of stretching after a workout?", options: ["Burns more calories", "Reduces muscle soreness and improves flexibility", "Builds muscle faster", "No benefit"], answer: 1 },
    { q: "Which of these helps reduce stress?", options: ["Skipping meals", "Regular exercise", "Staying up late", "Avoiding water"], answer: 1 },
    { q: "What is BMI?", options: ["Body Mass Index", "Body Muscle Indicator", "Basic Metabolism Intake", "Body Movement Index"], answer: 0 },
    { q: "Why is rest important in a fitness program?", options: ["It's not important", "Muscles repair and grow during rest", "To watch TV", "To eat more"], answer: 1 },
    { q: "What is the benefit of foam rolling?", options: ["It replaces exercise", "It helps with muscle recovery and reduces tightness", "It builds strength", "No benefit"], answer: 1 },
    { q: "How does dehydration affect performance?", options: ["No effect", "Improves performance", "Decreases energy, focus, and endurance", "Only affects taste"], answer: 2 },
    { q: "What is mindful eating?", options: ["Eating while studying", "Paying full attention to the experience of eating", "Eating only organic food", "Counting every calorie"], answer: 1 }
  ],
  anatomy: [
    { q: "What is the largest muscle in the human body?", options: ["Biceps", "Gluteus Maximus", "Quadriceps", "Latissimus Dorsi"], answer: 1 },
    { q: "Which muscle group is located on the back of the upper arm?", options: ["Biceps", "Triceps", "Deltoids", "Forearms"], answer: 1 },
    { q: "What does the 'core' primarily consist of?", options: ["Only abs", "Abs, obliques, lower back, and pelvic floor", "Just the six-pack muscle", "Chest and shoulders"], answer: 1 },
    { q: "Which muscle is primarily worked during a deadlift?", options: ["Biceps", "Posterior chain (hamstrings, glutes, back)", "Chest", "Calves"], answer: 1 },
    { q: "What are the rotator cuff muscles responsible for?", options: ["Knee stability", "Shoulder stability and rotation", "Hip flexion", "Ankle movement"], answer: 1 },
    { q: "Which type of muscle fiber is best for endurance activities?", options: ["Type I (slow-twitch)", "Type II (fast-twitch)", "Type III", "Smooth muscle"], answer: 0 },
    { q: "Where is the trapezius muscle located?", options: ["Legs", "Upper back and neck", "Forearms", "Chest"], answer: 1 },
    { q: "What is the function of tendons?", options: ["Connect muscle to bone", "Connect bone to bone", "Store fat", "Produce blood cells"], answer: 0 }
  ],
  mental_health: [
    { q: "How does exercise affect mental health?", options: ["No effect", "Releases endorphins that improve mood", "Makes you more stressed", "Only affects physical health"], answer: 1 },
    { q: "What is the recommended minimum exercise for mental health benefits?", options: ["5 min/week", "30 min most days", "3 hours daily", "Only on weekends"], answer: 1 },
    { q: "Which hormone released during exercise is known as the 'feel-good' hormone?", options: ["Cortisol", "Insulin", "Endorphin", "Adrenaline"], answer: 2 },
    { q: "How does sleep deprivation affect fitness goals?", options: ["No effect", "Impairs recovery, increases cravings, reduces performance", "Helps burn fat", "Builds muscle faster"], answer: 1 },
    { q: "What is exercise-induced anxiety reduction?", options: ["A myth", "Exercise can reduce anxiety symptoms by lowering stress hormones", "Only works with medication", "Only applies to running"], answer: 1 },
    { q: "Which practice combines physical movement with mindfulness?", options: ["HIIT", "Yoga", "Powerlifting", "Sprinting"], answer: 1 },
    { q: "How does setting fitness goals affect motivation?", options: ["Decreases motivation", "Provides direction and sense of accomplishment", "Has no effect", "Only works for athletes"], answer: 1 },
    { q: "What is the mind-muscle connection?", options: ["A myth", "Focusing attention on the muscle being worked to improve activation", "Thinking about exercise instead of doing it", "Only for bodybuilders"], answer: 1 }
  ],
  recovery: [
    { q: "What is the optimal rest period between strength training the same muscle group?", options: ["No rest needed", "24 hours", "48-72 hours", "One week"], answer: 2 },
    { q: "What is DOMS?", options: ["A workout technique", "Delayed Onset Muscle Soreness", "A type of supplement", "A stretching method"], answer: 1 },
    { q: "Which nutrient is most important for muscle recovery?", options: ["Vitamin C", "Protein", "Sugar", "Caffeine"], answer: 1 },
    { q: "What is active recovery?", options: ["Complete rest", "Light exercise on rest days to promote blood flow", "Intense training every day", "Sleeping extra hours"], answer: 1 },
    { q: "How does cold therapy (ice bath) help recovery?", options: ["It doesn't help", "Reduces inflammation and muscle soreness", "Builds muscle", "Increases flexibility"], answer: 1 },
    { q: "What role does hydration play in recovery?", options: ["No role", "Helps transport nutrients and remove waste from muscles", "Only matters during exercise", "Slows recovery"], answer: 1 },
    { q: "What is overtraining syndrome?", options: ["Training too little", "Physical and mental fatigue from excessive training without adequate rest", "A type of workout", "Training only one muscle"], answer: 1 },
    { q: "When should you use static stretching?", options: ["Before intense exercise", "After exercise when muscles are warm", "Never", "Only in the morning"], answer: 1 }
  ]
};

router.get('/topics', (req, res) => {
  res.json({
    topics: [
      { id: 'nutrition', name: '🥗 Nutrition & Diet', questions: QUIZ_BANK.nutrition.length },
      { id: 'exercise', name: '🏋️ Exercise & Training', questions: QUIZ_BANK.exercise.length },
      { id: 'wellness', name: '🧘 Health & Wellness', questions: QUIZ_BANK.wellness.length },
      { id: 'anatomy', name: '🦴 Anatomy & Muscles', questions: QUIZ_BANK.anatomy.length },
      { id: 'mental_health', name: '🧠 Mental Health & Fitness', questions: QUIZ_BANK.mental_health.length },
      { id: 'recovery', name: '♻️ Recovery & Rest', questions: QUIZ_BANK.recovery.length }
    ]
  });
});

router.get('/start/:topic', (req, res) => {
  const { topic } = req.params;
  const questions = QUIZ_BANK[topic];
  if (!questions) {
    return res.status(404).json({ error: 'Topic not found' });
  }

  const shuffled = [...questions].sort(() => Math.random() - 0.5);
  const selected = shuffled.slice(0, 5).map((q, i) => ({
    id: i,
    question: q.q,
    options: q.options,
    _answer: q.answer
  }));

  req.session.quizAnswers = selected.map(q => q._answer);
  req.session.quizTopic = topic;

  const clientQuestions = selected.map(({ _answer, ...rest }) => rest);
  res.json({ topic, questions: clientQuestions });
});

router.post('/submit', (req, res) => {
  try {
    const { answers } = req.body;
    const correctAnswers = req.session.quizAnswers;
    const topic = req.session.quizTopic;
    const userId = req.session.userId;

    if (!correctAnswers || !topic) {
      return res.status(400).json({ error: 'No active quiz. Start a quiz first.' });
    }

    let score = 0;
    const results = answers.map((a, i) => {
      const correct = a === correctAnswers[i];
      if (correct) score++;
      return { question: i, selected: a, correct: correctAnswers[i], isCorrect: correct };
    });

    const total = correctAnswers.length;
    const percentage = Math.round((score / total) * 100);

    runStmt("INSERT INTO quiz_results (user_id, topic, score, total) VALUES ($uid, $t, $s, $total)",
      { $uid: userId, $t: topic, $s: score, $total: total });

    const avgScore = queryScalar(
      "SELECT AVG(score * 100.0 / total) FROM quiz_results WHERE user_id = $uid AND topic = $t",
      { $uid: userId, $t: topic }
    ) || 0;

    checkQuizMedals(userId, percentage, topic);
    saveDB();

    delete req.session.quizAnswers;
    delete req.session.quizTopic;

    res.json({
      score, total, percentage, results,
      averageScore: Math.round(avgScore),
      message: getScoreMessage(percentage)
    });
  } catch (err) {
    console.error('Quiz submit error:', err);
    res.status(500).json({ error: 'Failed to submit quiz' });
  }
});

router.get('/history', (req, res) => {
  const quizzes = queryAll(
    "SELECT topic, score, total, created_at FROM quiz_results WHERE user_id = $uid ORDER BY created_at DESC LIMIT 20",
    { $uid: req.session.userId }
  );
  res.json({ quizzes: quizzes.map(q => ({ topic: q.topic, score: q.score, total: q.total, date: q.created_at })) });
});

function getScoreMessage(percentage) {
  if (percentage === 100) return "🏆 PERFECT SCORE! You're a fitness genius! Keep it up, champion!";
  if (percentage >= 80) return "🌟 Excellent work! You really know your stuff! A true student of fitness!";
  if (percentage >= 60) return "💪 Good job! You're learning well. Keep chatting with me to learn more!";
  if (percentage >= 40) return "📚 Not bad! There's room for improvement. Let's review these topics together!";
  return "🔥 Don't worry! Every expert was once a beginner. Let's learn together — ask me about the topics you missed!";
}

function checkQuizMedals(userId, percentage, topic) {
  if (percentage === 100) {
    const type = `perfect_${topic}`;
    const existing = queryScalar("SELECT id FROM medals WHERE user_id = $uid AND medal_type = $mt", { $uid: userId, $mt: type });
    if (!existing) {
      runStmt("INSERT INTO medals (user_id, medal_type, title, description) VALUES ($uid, $mt, $t, $d)",
        { $uid: userId, $mt: type, $t: `🎯 ${topic.charAt(0).toUpperCase() + topic.slice(1)} Master`, $d: `Perfect score on ${topic} quiz!` });
    }
  }

  const count = queryScalar("SELECT COUNT(*) FROM quiz_results WHERE user_id = $uid", { $uid: userId }) || 0;

  const milestones = [
    { count: 1, type: 'first_quiz', title: '📝 First Quiz', desc: 'Completed your first assessment!' },
    { count: 5, type: 'quiz_enthusiast', title: '🧪 Quiz Enthusiast', desc: 'Completed 5 quizzes!' },
    { count: 10, type: 'quiz_warrior', title: '⚔️ Quiz Warrior', desc: '10 quizzes conquered!' },
    { count: 25, type: 'quiz_master', title: '👑 Quiz Master', desc: '25 quizzes! Unstoppable learner!' }
  ];

  for (const m of milestones) {
    if (count >= m.count) {
      const existing = queryScalar("SELECT id FROM medals WHERE user_id = $uid AND medal_type = $mt", { $uid: userId, $mt: m.type });
      if (!existing) {
        runStmt("INSERT INTO medals (user_id, medal_type, title, description) VALUES ($uid, $mt, $t, $d)",
          { $uid: userId, $mt: m.type, $t: m.title, $d: m.desc });
      }
    }
  }
}

module.exports = router;
