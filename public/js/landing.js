// Counter animation
function animateCounters() {
  document.querySelectorAll('.counter').forEach(counter => {
    const target = +counter.getAttribute('data-target');
    const increment = target / 60;
    let current = 0;
    const timer = setInterval(() => {
      current += increment;
      if (current >= target) { counter.textContent = target; clearInterval(timer); }
      else counter.textContent = Math.ceil(current);
    }, 30);
  });
}

// Intersection observer for animations
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      if (entry.target.querySelector('.counter')) animateCounters();
    }
  });
}, { threshold: 0.1 });

document.querySelectorAll('.fade-in-up, .fade-in-left, .fade-in-right').forEach(el => observer.observe(el));

// Floating particles
const particlesContainer = document.getElementById('particles');
if (particlesContainer) {
  for (let i = 0; i < 30; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.left = Math.random() * 100 + '%';
    p.style.animationDelay = Math.random() * 5 + 's';
    p.style.animationDuration = (5 + Math.random() * 10) + 's';
    particlesContainer.appendChild(p);
  }
}
