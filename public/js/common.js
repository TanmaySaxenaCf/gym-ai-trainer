// ===== CSRF HELPER =====
function getCsrfToken() {
  const match = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

// ===== API HELPER (with CSRF + DOMPurify) =====
async function api(url, options = {}) {
  const fetchOpts = {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin'
  };
  if (options.method && options.method !== 'GET') {
    fetchOpts.headers['X-XSRF-TOKEN'] = getCsrfToken();
  }
  if (options.body) {
    fetchOpts.body = JSON.stringify(options.body);
  }
  const res = await fetch(url, fetchOpts);
  if (options.raw) return res; // for streaming
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

async function checkAuth() {
  try { return (await api('/api/auth/me')).user; } catch { return null; }
}

async function requireLogin() {
  const user = await checkAuth();
  if (!user) { window.location.href = '/login'; return null; }
  return user;
}

// ===== SANITIZE HTML (DOMPurify fallback) =====
function sanitizeHTML(html) {
  if (typeof DOMPurify !== 'undefined') return DOMPurify.sanitize(html);
  const div = document.createElement('div');
  div.textContent = html;
  return div.innerHTML;
}

// ===== FORMAT MESSAGE =====
function formatMessage(text) {
  let html = text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/^### (.+)$/gm, '<strong style="font-size:1.05em;display:block;margin-top:8px">$1</strong>')
    .replace(/^## (.+)$/gm, '<strong style="font-size:1.1em;display:block;margin-top:10px">$1</strong>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n- /g, '\n• ')
    .replace(/\n(\d+)\. /g, '\n$1. ')
    .replace(/\n/g, '<br>');
  return typeof DOMPurify !== 'undefined' ? DOMPurify.sanitize(html) : html;
}

function timeAgo(dateStr) {
  const diff = Math.floor((new Date() - new Date(dateStr)) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
  return Math.floor(diff / 86400) + 'd ago';
}

// ===== THEME TOGGLE =====
function getTheme() {
  return localStorage.getItem('fc-theme') || 'dark';
}

function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('fc-theme', theme);
  const btn = document.getElementById('themeToggle');
  if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
}

// ===== TOAST NOTIFICATIONS =====
function showToast(msg, type = 'info', duration = 3000) {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = msg;
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 300); }, duration);
}

// ===== COOKIE CONSENT =====
function showCookieConsent() {
  if (localStorage.getItem('fc-cookie-consent')) return;
  const banner = document.createElement('div');
  banner.className = 'cookie-banner';
  banner.innerHTML = `
    <div class="cookie-content">
      <p>🍪 We use cookies to enhance your experience. By continuing, you agree to our 
        <a href="/privacy" style="color:var(--primary-light)">Privacy Policy</a> and 
        <a href="/terms" style="color:var(--primary-light)">Terms of Service</a>.</p>
      <div class="cookie-actions">
        <button class="btn btn-primary btn-sm" id="cookieAccept">Accept All</button>
        <button class="btn btn-outline btn-sm" id="cookieDecline">Essential Only</button>
      </div>
    </div>
  `;
  document.body.appendChild(banner);
  requestAnimationFrame(() => banner.classList.add('show'));

  document.getElementById('cookieAccept').addEventListener('click', () => {
    localStorage.setItem('fc-cookie-consent', 'all');
    banner.classList.remove('show');
    setTimeout(() => banner.remove(), 300);
  });
  document.getElementById('cookieDecline').addEventListener('click', () => {
    localStorage.setItem('fc-cookie-consent', 'essential');
    banner.classList.remove('show');
    setTimeout(() => banner.remove(), 300);
  });
}

// ===== ONBOARDING TOUR =====
async function checkOnboarding() {
  if (localStorage.getItem('fc-onboarding-done')) return;
  const steps = [
    { target: null, title: '👋 Welcome to FitCoach AI!', text: 'Let me show you around. This quick tour will help you get started on your fitness journey.' },
    { target: '.quick-actions', title: '💬 Chat with Your Trainer', text: 'Talk to your AI personal trainer anytime. Ask about workouts, nutrition, or any fitness question!' },
    { target: '.stats-section', title: '📊 Track Your Progress', text: 'Your stats update as you learn. Complete quizzes and chat to see your knowledge grow!' },
    { target: '.bmi-section', title: '⚖️ BMI Health Center', text: 'Enter your body stats to get personalized diet and exercise recommendations.' },
    { target: '.medals-grid', title: '🏆 Earn Medals', text: 'Complete milestones to earn medals — chat, quiz, and stay consistent to collect them all!' },
    { target: null, title: '🚀 You\'re All Set!', text: 'Start chatting with your trainer or take a quiz. Your journey from zero to hero begins now! 💪' }
  ];

  const overlay = document.createElement('div');
  overlay.className = 'onboarding-overlay';
  overlay.innerHTML = `
    <div class="onboarding-card">
      <div class="onboarding-progress"><div class="onboarding-progress-fill" id="obProgress"></div></div>
      <h3 id="obTitle"></h3>
      <p id="obText"></p>
      <div class="onboarding-actions">
        <button class="btn btn-outline btn-sm" id="obSkip">Skip Tour</button>
        <button class="btn btn-primary btn-sm" id="obNext">Next →</button>
      </div>
      <span class="onboarding-step" id="obStep"></span>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('show'));

  let step = 0;
  function showStep() {
    const s = steps[step];
    document.getElementById('obTitle').textContent = s.title;
    document.getElementById('obText').textContent = s.text;
    document.getElementById('obStep').textContent = `${step + 1} / ${steps.length}`;
    document.getElementById('obProgress').style.width = `${((step + 1) / steps.length) * 100}%`;
    document.getElementById('obNext').textContent = step === steps.length - 1 ? 'Get Started! 🚀' : 'Next →';
    
    // Highlight target element
    document.querySelectorAll('.onboarding-highlight').forEach(el => el.classList.remove('onboarding-highlight'));
    if (s.target) {
      const el = document.querySelector(s.target);
      if (el) { el.classList.add('onboarding-highlight'); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    }
  }
  showStep();

  function finish() {
    localStorage.setItem('fc-onboarding-done', '1');
    overlay.classList.remove('show');
    setTimeout(() => overlay.remove(), 300);
    document.querySelectorAll('.onboarding-highlight').forEach(el => el.classList.remove('onboarding-highlight'));
    try { api('/api/auth/preferences', { method: 'PUT', body: { onboarding_complete: true } }); } catch {}
  }

  document.getElementById('obNext').addEventListener('click', () => {
    step++;
    if (step >= steps.length) return finish();
    showStep();
  });
  document.getElementById('obSkip').addEventListener('click', finish);
}

// ===== INIT ON EVERY PAGE =====
document.addEventListener('DOMContentLoaded', () => {
  // Apply saved theme
  setTheme(getTheme());

  // Theme toggle button
  const themeBtn = document.getElementById('themeToggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      setTheme(getTheme() === 'dark' ? 'light' : 'dark');
    });
  }

  // Logout handler
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await api('/api/auth/logout', { method: 'POST' });
      window.location.href = '/';
    });
  }

  // Hamburger menu toggle
  const hamburger = document.getElementById('hamburger');
  const navMenu = document.getElementById('navLinksMenu');
  if (hamburger && navMenu) {
    hamburger.addEventListener('click', () => {
      hamburger.classList.toggle('active');
      navMenu.classList.toggle('mobile-open');
    });
    navMenu.querySelectorAll('.nav-link').forEach(link => {
      link.addEventListener('click', () => {
        hamburger.classList.remove('active');
        navMenu.classList.remove('mobile-open');
      });
    });
  }

  // Cookie consent
  showCookieConsent();

  // Onboarding on dashboard
  if (window.location.pathname === '/dashboard') {
    setTimeout(checkOnboarding, 1000);
  }
});

// ===== SERVICE WORKER REGISTRATION =====
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/service-worker.js').catch(() => {});
}
document.addEventListener('DOMContentLoaded', () => {
  const isAppPage = document.body.classList.contains('app-page');
  if (!isAppPage) return;

  const avatarTips = {
    '/dashboard': [
      "👋 Welcome to your dashboard! Check your progress and BMI here.",
      "💡 Enter your body stats in the BMI section to get personalized plans!",
      "🏋️ Log your personal records in Records to track gains!",
      "📝 Take quizzes regularly to boost your knowledge score!",
      "🏆 Earn medals by chatting, quizzes, and staying consistent!"
    ],
    '/chat': [
      "💬 Ask me anything about fitness, nutrition, or workouts!",
      "🏠 Try the quick topics for common questions.",
      "📚 I'm your teacher — ask me to explain anything!",
      "🥗 Ask about meal plans tailored to your goals!",
      "💪 Request a custom workout routine!"
    ],
    '/quiz': [
      "📝 Quizzes test your fitness knowledge across 3 topics!",
      "🎯 Score 100% to earn a topic mastery medal!",
      "📊 Your quiz scores contribute to your overall progress.",
      "💡 Got answers wrong? Ask the AI trainer to explain!"
    ],
    '/records': [
      "🏋️ Log your lifts to track progressive overload!",
      "📈 Watch your progression over time!",
      "⚖️ Log bodyweight daily for trend tracking!",
      "🏆 Beat your previous records to keep progressing!"
    ]
  };

  const path = window.location.pathname;
  const tips = avatarTips[path] || avatarTips['/dashboard'];
  let tipIndex = 0, isOpen = false;

  const avatar = document.createElement('div');
  avatar.className = 'avatar-guide';
  avatar.setAttribute('role', 'complementary');
  avatar.setAttribute('aria-label', 'Fitness guide tips');
  avatar.innerHTML = `
    <div class="avatar-bubble" id="avatarBubble">
      <div class="avatar-bubble-text" id="avatarText">${tips[0]}</div>
      <div class="avatar-bubble-nav">
        <button class="avatar-nav-btn" id="avatarPrev" aria-label="Previous tip">◀</button>
        <span class="avatar-nav-dots" id="avatarDots"></span>
        <button class="avatar-nav-btn" id="avatarNext" aria-label="Next tip">▶</button>
      </div>
      <button class="avatar-close" id="avatarClose" aria-label="Close tips">✕</button>
    </div>
    <div class="avatar-character" id="avatarChar" role="button" aria-label="Toggle fitness guide">
      <div class="avatar-body">🤖</div>
      <div class="avatar-pulse"></div>
    </div>
  `;
  document.body.appendChild(avatar);

  const bubble = document.getElementById('avatarBubble');
  const avatarChar = document.getElementById('avatarChar');
  const textEl = document.getElementById('avatarText');
  const dotsEl = document.getElementById('avatarDots');

  function updateDots() {
    dotsEl.innerHTML = tips.map((_, i) =>
      `<span class="avatar-dot ${i === tipIndex ? 'active' : ''}"></span>`
    ).join('');
  }
  updateDots();

  setTimeout(() => { bubble.classList.add('show'); isOpen = true; }, 1500);
  setTimeout(() => { if (isOpen) { bubble.classList.remove('show'); isOpen = false; } }, 9500);

  avatarChar.addEventListener('click', () => {
    isOpen = !isOpen;
    bubble.classList.toggle('show', isOpen);
    if (isOpen) { tipIndex = (tipIndex + 1) % tips.length; textEl.textContent = tips[tipIndex]; updateDots(); }
  });
  document.getElementById('avatarClose').addEventListener('click', (e) => { e.stopPropagation(); bubble.classList.remove('show'); isOpen = false; });
  document.getElementById('avatarNext').addEventListener('click', (e) => { e.stopPropagation(); tipIndex = (tipIndex + 1) % tips.length; textEl.textContent = tips[tipIndex]; updateDots(); });
  document.getElementById('avatarPrev').addEventListener('click', (e) => { e.stopPropagation(); tipIndex = (tipIndex - 1 + tips.length) % tips.length; textEl.textContent = tips[tipIndex]; updateDots(); });
});
