let currentQuestions = [];
let currentAnswers = [];
let currentQuestion = 0;

document.addEventListener('DOMContentLoaded', async () => {
  const user = await requireLogin();
  if (!user) return;

  loadTopics();
  loadQuizHistory();

  document.getElementById('prevBtn').addEventListener('click', () => navigateQuestion(-1));
  document.getElementById('nextBtn').addEventListener('click', () => navigateQuestion(1));
  document.getElementById('retryBtn').addEventListener('click', showTopics);
});

async function loadTopics() {
  try {
    const data = await api('/api/quiz/topics');
    const grid = document.getElementById('topicGrid');
    grid.innerHTML = data.topics.map(t => `
      <div class="topic-select-card fade-in-up" data-topic="${t.id}">
        <div class="topic-select-icon">${t.name.split(' ')[0]}</div>
        <h3>${t.name}</h3>
        <p>${t.questions} questions available</p>
        <span class="btn btn-primary btn-sm">Start Quiz →</span>
      </div>
    `).join('');
    grid.querySelectorAll('.topic-select-card').forEach(card => {
      card.addEventListener('click', () => startQuiz(card.dataset.topic));
    });
  } catch (err) {
    console.error('Failed to load topics:', err);
  }
}

async function loadQuizHistory() {
  try {
    const data = await api('/api/quiz/history');
    const container = document.getElementById('quizHistory');
    if (data.quizzes.length === 0) return;

    container.innerHTML = data.quizzes.map(q => `
      <div class="quiz-history-item">
        <span class="quiz-history-topic">${getTopicEmoji(q.topic)} ${q.topic}</span>
        <span class="quiz-history-score ${getScoreClass(q.score, q.total)}">${q.score}/${q.total}</span>
        <span class="quiz-history-pct">${Math.round(q.score / q.total * 100)}%</span>
        <span class="quiz-history-date">${timeAgo(q.date)}</span>
      </div>
    `).join('');
  } catch (err) {
    console.error('Failed to load quiz history:', err);
  }
}

async function startQuiz(topic) {
  try {
    const data = await api(`/api/quiz/start/${topic}`);
    currentQuestions = data.questions;
    currentAnswers = new Array(data.questions.length).fill(-1);
    currentQuestion = 0;

    document.getElementById('quizTopics').style.display = 'none';
    document.getElementById('quizResults').style.display = 'none';
    document.getElementById('quizActive').style.display = 'block';

    renderQuestion();
  } catch (err) {
    console.error('Failed to start quiz:', err);
  }
}

function renderQuestion() {
  const q = currentQuestions[currentQuestion];
  const total = currentQuestions.length;

  document.getElementById('questionNumber').textContent = `Question ${currentQuestion + 1} of ${total}`;
  document.getElementById('questionText').textContent = q.question;
  document.getElementById('quizProgressFill').style.width = ((currentQuestion + 1) / total * 100) + '%';

  const grid = document.getElementById('optionsGrid');
  grid.innerHTML = q.options.map((opt, i) => `
    <button class="option-btn ${currentAnswers[currentQuestion] === i ? 'selected' : ''}"
            data-index="${i}">
      <span class="option-letter">${String.fromCharCode(65 + i)}</span>
      <span class="option-text">${opt}</span>
    </button>
  `).join('');
  grid.querySelectorAll('.option-btn').forEach(btn => {
    btn.addEventListener('click', () => selectOption(parseInt(btn.dataset.index)));
  });

  // Nav buttons
  document.getElementById('prevBtn').disabled = currentQuestion === 0;
  const nextBtn = document.getElementById('nextBtn');
  if (currentQuestion === total - 1) {
    nextBtn.textContent = 'Submit Quiz ✅';
    nextBtn.className = 'btn btn-success';
  } else {
    nextBtn.textContent = 'Next →';
    nextBtn.className = 'btn btn-primary';
  }

  // Animate
  const container = document.getElementById('questionContainer');
  container.classList.remove('fade-in-up');
  void container.offsetWidth;
  container.classList.add('fade-in-up');
}

function selectOption(index) {
  currentAnswers[currentQuestion] = index;
  document.querySelectorAll('.option-btn').forEach((btn, i) => {
    btn.classList.toggle('selected', i === index);
  });
}

function navigateQuestion(direction) {
  if (direction === 1 && currentQuestion === currentQuestions.length - 1) {
    submitQuiz();
    return;
  }

  currentQuestion += direction;
  currentQuestion = Math.max(0, Math.min(currentQuestion, currentQuestions.length - 1));
  renderQuestion();
}

async function submitQuiz() {
  // Check all answered
  if (currentAnswers.includes(-1)) {
    alert('Please answer all questions before submitting!');
    return;
  }

  try {
    const data = await api('/api/quiz/submit', {
      method: 'POST',
      body: { answers: currentAnswers }
    });

    showResults(data);
  } catch (err) {
    console.error('Failed to submit quiz:', err);
  }
}

function showResults(data) {
  document.getElementById('quizActive').style.display = 'none';
  document.getElementById('quizResults').style.display = 'block';

  // Animate score ring
  const ring = document.getElementById('resultsRing');
  const circumference = 2 * Math.PI * 65;
  ring.style.strokeDasharray = circumference;
  ring.style.strokeDashoffset = circumference;
  setTimeout(() => {
    ring.style.strokeDashoffset = circumference - (data.percentage / 100) * circumference;
    ring.style.stroke = getScoreColor(data.percentage);
  }, 300);

  document.getElementById('resultsPercent').textContent = data.percentage + '%';
  document.getElementById('resultsMessage').textContent = data.message;
  document.getElementById('resultsDetail').textContent =
    `You scored ${data.score} out of ${data.total}. Average score: ${data.averageScore}%`;

  // Breakdown
  const breakdown = document.getElementById('resultsBreakdown');
  breakdown.innerHTML = data.results.map((r, i) => `
    <div class="result-item ${r.isCorrect ? 'correct' : 'wrong'}">
      <span class="result-icon">${r.isCorrect ? '✅' : '❌'}</span>
      <span class="result-text">Question ${i + 1}</span>
    </div>
  `).join('');
}

function showTopics() {
  document.getElementById('quizActive').style.display = 'none';
  document.getElementById('quizResults').style.display = 'none';
  document.getElementById('quizTopics').style.display = 'block';
  loadQuizHistory();
}

function getTopicEmoji(topic) {
  const emojis = { nutrition: '🥗', exercise: '🏋️', wellness: '🧘' };
  return emojis[topic] || '📊';
}

function getScoreClass(score, total) {
  const pct = score / total * 100;
  if (pct >= 80) return 'score-high';
  if (pct >= 60) return 'score-mid';
  return 'score-low';
}

function getScoreColor(pct) {
  if (pct >= 80) return '#10b981';
  if (pct >= 60) return '#f59e0b';
  return '#ef4444';
}
