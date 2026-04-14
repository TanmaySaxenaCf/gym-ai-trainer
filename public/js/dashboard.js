document.addEventListener('DOMContentLoaded', async () => {
  const user = await requireLogin();
  if (!user) return;

  loadDashboard();
  loadMedals();
  loadBMI();
  loadRecentPRs();
  loadStreak();
  loadTemplates();

  document.getElementById('bmiForm').addEventListener('submit', submitBMI);
  const updateBmiBtn = document.getElementById('updateBmiBtn');
  if (updateBmiBtn) {
    updateBmiBtn.addEventListener('click', () => {
      document.getElementById('bmiResults').style.display = 'none';
      document.getElementById('bmiFormCard').style.display = 'block';
    });
  }
});

async function loadDashboard() {
  try {
    const data = await api('/api/progress/dashboard');
    const { user, stats, topicScores } = data;

    // Welcome
    document.getElementById('userName').textContent = user.username;
    document.getElementById('welcomeMessage').textContent = getWelcomeMessage(stats);

    // Stats
    animateValue('messageCount', stats.messageCount);
    animateValue('quizCount', stats.quizzesTaken);
    document.getElementById('avgScore').textContent = stats.avgQuizScore + '%';
    animateValue('medalCount', stats.medalCount);
    animateValue('daysActive', stats.daysActive);

    // Progress ring
    const progress = stats.overallProgress;
    document.getElementById('overallPercent').textContent = progress + '%';
    const ring = document.getElementById('progressRing');
    const circumference = 2 * Math.PI * 85;
    ring.style.strokeDasharray = circumference;
    ring.style.strokeDashoffset = circumference;
    setTimeout(() => {
      ring.style.strokeDashoffset = circumference - (progress / 100) * circumference;
    }, 300);

    // Progress bars
    const chatPct = Math.min(stats.messageCount / 100 * 100, 100);
    const quizPct = Math.min(stats.quizzesTaken / 25 * 100, 100);
    const knowledgePct = stats.avgQuizScore;
    const consistencyPct = Math.min(stats.daysActive / 30 * 100, 100);

    animateBar('chatProgressBar', chatPct);
    animateBar('quizProgressBar', quizPct);
    animateBar('knowledgeProgressBar', knowledgePct);
    animateBar('consistencyProgressBar', consistencyPct);

    // Topic scores
    if (topicScores.length > 0) {
      const topicCards = document.getElementById('topicCards');
      topicCards.innerHTML = topicScores.map(t => `
        <div class="topic-score-card">
          <div class="topic-score-header">
            <span class="topic-emoji">${getTopicEmoji(t.topic)}</span>
            <span class="topic-name">${t.topic.charAt(0).toUpperCase() + t.topic.slice(1)}</span>
          </div>
          <div class="topic-score-meter">
            <div class="topic-meter-fill" style="width: ${t.avgScore}%"></div>
          </div>
          <div class="topic-score-detail">
            <span>${t.avgScore}% avg</span>
            <span>${t.attempts} attempts</span>
          </div>
        </div>
      `).join('');
    }
  } catch (err) {
    console.error('Dashboard error:', err);
  }
}

async function loadMedals() {
  try {
    const data = await api('/api/medals');
    const grid = document.getElementById('medalsGrid');

    grid.innerHTML = data.all.map(m => `
      <div class="medal-card ${m.earned ? 'earned' : 'locked'}">
        <span class="medal-icon">${m.earned ? m.title.split(' ')[0] : '🔒'}</span>
        <span class="medal-title">${m.earned ? m.title : m.desc}</span>
        ${m.earned ? `<span class="medal-date">${timeAgo(m.earnedAt)}</span>` : ''}
      </div>
    `).join('');
  } catch (err) {
    console.error('Medals error:', err);
  }
}

function animateValue(id, target) {
  const el = document.getElementById(id);
  let current = 0;
  const step = Math.max(1, Math.ceil(target / 40));
  const timer = setInterval(() => {
    current += step;
    if (current >= target) { el.textContent = target; clearInterval(timer); }
    else el.textContent = current;
  }, 30);
}

function animateBar(id, pct) {
  const bar = document.getElementById(id);
  setTimeout(() => { bar.style.width = pct + '%'; }, 500);
}

function getTopicEmoji(topic) {
  const emojis = { nutrition: '🥗', exercise: '🏋️', wellness: '🧘', anatomy: '🦴', mental_health: '🧠', recovery: '♻️' };
  return emojis[topic] || '📊';
}

function getWelcomeMessage(stats) {
  if (stats.messageCount === 0) return "Start chatting with your AI trainer to begin your journey! 🚀";
  if (stats.overallProgress >= 75) return "You're almost a fitness hero! Keep going! 🏆";
  if (stats.overallProgress >= 50) return "Halfway there! Your dedication is impressive! 💪";
  if (stats.overallProgress >= 25) return "Great progress! You're building strong foundations! 🌟";
  return "Keep chatting and taking quizzes to level up! 🔥";
}

// ===== BMI SECTION =====
async function loadBMI() {
  try {
    const data = await api('/api/bmi');
    if (data.hasData) {
      showBMIResults(data);
    }
  } catch (err) {
    console.error('BMI load error:', err);
  }
}

async function submitBMI(e) {
  e.preventDefault();
  try {
    const data = await api('/api/bmi/update', {
      method: 'POST',
      body: {
        height_cm: parseFloat(document.getElementById('bmiHeight').value),
        weight_kg: parseFloat(document.getElementById('bmiWeight').value),
        age: parseInt(document.getElementById('bmiAge').value) || null,
        gender: document.getElementById('bmiGender').value
      }
    });
    showBMIResults(data);
  } catch (err) {
    console.error('BMI submit error:', err);
  }
}

function showBMIResults(data) {
  document.getElementById('bmiFormCard').style.display = 'none';
  document.getElementById('bmiResults').style.display = 'grid';

  // BMI gauge needle position (BMI range 15-40 mapped to 0-100%)
  const needlePos = Math.min(Math.max((data.bmi - 15) / 25 * 100, 0), 100);
  document.getElementById('bmiNeedle').style.left = needlePos + '%';

  document.getElementById('bmiValue').textContent = data.bmi;
  document.getElementById('bmiValue').style.color = data.color;
  const catEl = document.getElementById('bmiCategory');
  catEl.textContent = data.icon + ' ' + data.category;
  catEl.style.color = data.color;
  document.getElementById('bmiSuggestion').textContent = data.suggestion;

  // Diet Plan
  if (data.dietPlan) {
    document.getElementById('dietTitle').textContent = data.dietPlan.title;
    document.getElementById('dietCalories').textContent = data.dietPlan.calories;
    document.getElementById('dietMeals').innerHTML = data.dietPlan.meals.map(m =>
      `<div class="bmi-meal-item">${m}</div>`
    ).join('');
    document.getElementById('dietTips').innerHTML = data.dietPlan.tips.map(t =>
      `<span class="bmi-tip-tag">💡 ${t}</span>`
    ).join('');
  }

  // Exercise Focus
  if (data.exerciseFocus) {
    const ef = data.exerciseFocus;
    document.getElementById('exerciseFocusIcon').textContent = ef.icon;
    document.getElementById('exerciseFocusTitle').textContent = ef.primary;
    document.getElementById('exerciseFocusDesc').textContent = ef.description;
    document.getElementById('exerciseList2').innerHTML = ef.exercises.map(e =>
      `<span class="exercise-tag">${e}</span>`
    ).join('');
    document.getElementById('exerciseSplit').textContent = ef.split;
    document.getElementById('exerciseCardio').textContent = ef.cardio;
    document.getElementById('exerciseAvoid').textContent = ef.avoid;
  }

  // Pre-fill form for updates
  if (data.height_cm) document.getElementById('bmiHeight').value = data.height_cm;
  if (data.weight_kg) document.getElementById('bmiWeight').value = data.weight_kg;
  if (data.age) document.getElementById('bmiAge').value = data.age;
  if (data.gender) document.getElementById('bmiGender').value = data.gender;
}

// ===== RECENT PRS =====
async function loadRecentPRs() {
  try {
    const data = await api('/api/records/summary');
    const grid = document.getElementById('prQuickGrid');

    if (!data.recentPRs || data.recentPRs.length === 0) return;

    grid.innerHTML = data.recentPRs.map(pr => `
      <div class="pr-quick-card">
        <span class="pr-quick-icon">🏋️</span>
        <div class="pr-quick-info">
          <strong>${pr.exercise}</strong>
          <span>${pr.weight_kg}kg × ${pr.reps} reps</span>
        </div>
        <span class="pr-quick-date">${timeAgo(pr.recorded_at)}</span>
      </div>
    `).join('');
  } catch (err) {
    console.error('PR load error:', err);
  }
}

// ===== STREAK =====
async function loadStreak() {
  try {
    const data = await api('/api/streaks');
    document.getElementById('streakCount').textContent = data.currentStreak;
    if (data.currentStreak >= 7) {
      document.getElementById('streakBadge').style.background = 'linear-gradient(135deg, #ff4500, #ff8c00)';
    }
  } catch (err) {
    console.error('Streak error:', err);
  }
}

// ===== WORKOUT TEMPLATES =====
async function loadTemplates() {
  try {
    const data = await api('/api/templates');
    const grid = document.getElementById('templateGrid');
    const all = [...data.presets.map(t => ({...t, isCustom: false})), ...data.custom];

    grid.innerHTML = all.map(t => {
      const exercises = Array.isArray(t.exercises) ? t.exercises : JSON.parse(t.exercises);
      return `
      <div class="template-card">
        <div class="template-card-header">
          <span class="template-badge ${t.category}">${getCatIcon(t.category)} ${t.category}</span>
          <strong>${t.name}</strong>
          ${t.isCustom ? '<span class="template-custom-tag">Custom</span>' : ''}
        </div>
        <div class="template-exercises">
          ${exercises.slice(0, 4).map(e => `
            <div class="template-exercise-row">
              <span>${e.name}</span>
              <span class="text-muted">${e.sets}×${e.reps} ${e.video ? `<a href="${e.video}" target="_blank" class="video-link" aria-label="Watch form video for ${e.name}">📹</a>` : ''}</span>
            </div>
          `).join('')}
          ${exercises.length > 4 ? `<div class="text-muted" style="font-size:12px;margin-top:4px">+${exercises.length - 4} more exercises</div>` : ''}
        </div>
      </div>
    `;
    }).join('');
  } catch (err) {
    console.error('Templates error:', err);
    document.getElementById('templateGrid').innerHTML = '<p class="empty-state">Failed to load templates</p>';
  }
}

function getCatIcon(cat) {
  const icons = { beginner: '🌱', intermediate: '💪', advanced: '🔥', cardio: '🏃', flexibility: '🧘', general: '📋' };
  return icons[cat] || '📋';
}
