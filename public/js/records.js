document.addEventListener('DOMContentLoaded', async () => {
  const user = await requireLogin();
  if (!user) return;

  loadExerciseLibrary();
  loadSummary();
  loadPRs();
  loadWeightHistory();

  document.getElementById('addRecordForm').addEventListener('submit', addRecord);
  document.getElementById('weightForm').addEventListener('submit', logWeight);
  document.getElementById('recordCategory').addEventListener('change', updateExerciseList);
});

async function loadExerciseLibrary() {
  try {
    const data = await api('/api/records/exercises');
    window._exerciseLib = data.exercises;
    updateExerciseList();
  } catch (err) {
    console.error('Failed to load exercises:', err);
  }
}

function updateExerciseList() {
  const cat = document.getElementById('recordCategory').value;
  const datalist = document.getElementById('exerciseList');
  const lib = window._exerciseLib || {};
  const exercises = lib[cat] || [];
  datalist.innerHTML = exercises.map(e => `<option value="${e}">`).join('');
}

async function loadSummary() {
  try {
    const data = await api('/api/records/summary');
    document.getElementById('totalExercises').textContent = data.totalExercises;
    document.getElementById('totalEntries').textContent = data.totalEntries;
    if (data.heaviestLift) {
      document.getElementById('heaviestLift').textContent = data.heaviestLift.weight_kg + 'kg';
    }
  } catch (err) {
    console.error('Summary error:', err);
  }
}

async function addRecord(e) {
  e.preventDefault();
  const feedback = document.getElementById('recordFeedback');
  feedback.textContent = '';
  feedback.className = 'record-feedback';

  try {
    const data = await api('/api/records/add', {
      method: 'POST',
      body: {
        exercise: document.getElementById('exerciseName').value.trim(),
        category: document.getElementById('recordCategory').value,
        weight_kg: parseFloat(document.getElementById('recordWeight').value) || 0,
        reps: parseInt(document.getElementById('recordReps').value) || 1,
        notes: document.getElementById('recordNotes').value.trim()
      }
    });

    if (data.isPR) {
      feedback.textContent = '🎉 NEW PERSONAL RECORD! 🏆';
      feedback.className = 'record-feedback pr-flash';
    } else {
      feedback.textContent = '✅ Record logged!';
      feedback.className = 'record-feedback success-flash';
    }

    // Reset form
    document.getElementById('recordWeight').value = '';
    document.getElementById('recordReps').value = '1';
    document.getElementById('recordNotes').value = '';

    loadSummary();
    loadPRs();
  } catch (err) {
    feedback.textContent = '❌ ' + err.message;
    feedback.className = 'record-feedback error-flash';
  }
}

async function loadPRs() {
  try {
    const data = await api('/api/records/prs');
    const grid = document.getElementById('prGrid');

    if (data.records.length === 0) {
      grid.innerHTML = '<div class="empty-state"><p>No records yet. Start logging your lifts above!</p></div>';
      return;
    }

    grid.innerHTML = data.records.map(r => `
      <div class="pr-card" data-exercise="${encodeURIComponent(r.exercise)}">
        <div class="pr-card-header">
          <span class="pr-category-badge ${r.category}">${getCategoryIcon(r.category)}</span>
          <span class="pr-exercise-name">${r.exercise}</span>
        </div>
        <div class="pr-card-stats">
          <div class="pr-stat">
            <span class="pr-stat-value">${r.best_weight}kg</span>
            <span class="pr-stat-label">Best Weight</span>
          </div>
          <div class="pr-stat">
            <span class="pr-stat-value">${r.best_reps}</span>
            <span class="pr-stat-label">Best Reps</span>
          </div>
          <div class="pr-stat">
            <span class="pr-stat-value">${r.total_entries}</span>
            <span class="pr-stat-label">Entries</span>
          </div>
        </div>
        <div class="pr-card-footer">
          <span class="pr-date">Last: ${timeAgo(r.last_logged)}</span>
          <span class="pr-view-btn">View Progress →</span>
        </div>
      </div>
    `).join('');
    grid.querySelectorAll('.pr-card').forEach(card => {
      card.addEventListener('click', () => showProgression(card.dataset.exercise));
    });
  } catch (err) {
    console.error('PRs error:', err);
  }
}

async function showProgression(exerciseEncoded) {
  const exercise = decodeURIComponent(exerciseEncoded);
  try {
    const data = await api(`/api/records/history/${exerciseEncoded}`);
    const section = document.getElementById('progressionSection');
    section.style.display = 'block';
    document.getElementById('progressionExercise').textContent = exercise;

    const chart = document.getElementById('progressionChart');
    if (data.history.length === 0) {
      chart.innerHTML = '<p class="empty-state">No history for this exercise.</p>';
      return;
    }

    const maxWeight = Math.max(...data.history.map(h => h.weight_kg));
    chart.innerHTML = `
      <div class="progression-bars">
        ${data.history.map((h, i) => {
          const pct = maxWeight > 0 ? (h.weight_kg / maxWeight * 100) : 0;
          const isLast = i === data.history.length - 1;
          return `
            <div class="progression-bar-item ${isLast ? 'latest' : ''}">
              <div class="progression-bar-value">${h.weight_kg}kg × ${h.reps}</div>
              <div class="progression-bar-track">
                <div class="progression-bar-fill" style="height:${pct}%"></div>
              </div>
              <div class="progression-bar-date">${new Date(h.recorded_at).toLocaleDateString('en', {month:'short',day:'numeric'})}</div>
              ${h.notes ? `<div class="progression-bar-note" title="${h.notes}">📝</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;

    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    console.error('Progression error:', err);
  }
}

async function logWeight(e) {
  e.preventDefault();
  try {
    await api('/api/records/weight', {
      method: 'POST',
      body: { weight_kg: parseFloat(document.getElementById('weightInput').value) }
    });
    document.getElementById('weightInput').value = '';
    loadWeightHistory();
  } catch (err) {
    console.error('Weight log error:', err);
  }
}

async function loadWeightHistory() {
  try {
    const data = await api('/api/records/weight-history');
    const chart = document.getElementById('weightChart');

    if (data.history.length === 0) {
      chart.innerHTML = '<p class="empty-state">Log your weight to see your trend here!</p>';
      return;
    }

    const sorted = [...data.history].reverse();
    const maxW = Math.max(...sorted.map(h => h.weight_kg));
    const minW = Math.min(...sorted.map(h => h.weight_kg));
    const range = maxW - minW || 1;

    chart.innerHTML = `
      <div class="weight-trend">
        ${sorted.map((h, i) => {
          const pct = ((h.weight_kg - minW) / range * 60) + 20;
          return `<div class="weight-point" style="--height:${pct}%" title="${h.weight_kg}kg on ${h.recorded_at}">
            <span class="weight-dot"></span>
            <span class="weight-val">${h.weight_kg}</span>
          </div>`;
        }).join('')}
      </div>
      <div class="weight-trend-labels">
        <span>${sorted[0]?.recorded_at || ''}</span>
        <span>${sorted[sorted.length - 1]?.recorded_at || ''}</span>
      </div>
    `;
  } catch (err) {
    console.error('Weight history error:', err);
  }
}

function getCategoryIcon(cat) {
  const icons = { strength: '🏋️', cardio: '🏃', bodyweight: '💪' };
  return icons[cat] || '📊';
}
