document.addEventListener('DOMContentLoaded', () => {
  const tabs = document.querySelectorAll('.auth-tab');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');

  // Check if URL has #register
  if (window.location.hash === '#register') {
    tabs[0].classList.remove('active');
    tabs[1].classList.add('active');
    loginForm.classList.remove('active');
    registerForm.classList.add('active');
  }

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      if (tab.dataset.tab === 'login') {
        loginForm.classList.add('active');
        registerForm.classList.remove('active');
      } else {
        loginForm.classList.remove('active');
        registerForm.classList.add('active');
      }
    });
  });

  // Login
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('loginError');
    const btn = loginForm.querySelector('button[type="submit"]');
    errEl.textContent = '';
    btn.disabled = true;
    btn.textContent = 'Logging in...';

    try {
      const body = {
        username: document.getElementById('loginUsername').value.trim(),
        password: document.getElementById('loginPassword').value
      };
      const totpInput = document.getElementById('loginTotp');
      if (totpInput && totpInput.value) body.totpCode = totpInput.value;

      const data = await api('/api/auth/login', { method: 'POST', body });
      if (data.requires2FA) {
        document.getElementById('totpSection').style.display = 'block';
        document.getElementById('loginTotp').focus();
        btn.disabled = false;
        btn.textContent = 'Verify 2FA →';
        return;
      }
      if (data.success) {
        btn.textContent = '✓ Success! Redirecting...';
        setTimeout(() => { window.location.href = '/dashboard'; }, 300);
      }
    } catch (err) {
      errEl.textContent = err.message;
      btn.disabled = false;
      btn.textContent = 'Login →';
    }
  });

  // Register
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('registerError');
    const btn = registerForm.querySelector('button[type="submit"]');
    errEl.textContent = '';
    btn.disabled = true;
    btn.textContent = 'Creating account...';

    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: {
          username: document.getElementById('regUsername').value.trim(),
          email: document.getElementById('regEmail').value.trim(),
          password: document.getElementById('regPassword').value,
          fitnessLevel: document.getElementById('regLevel').value,
          goal: document.getElementById('regGoal').value,
          securityQuestion: document.getElementById('regSecQ').value,
          securityAnswer: document.getElementById('regSecA').value
        }
      });
      if (data.success) {
        btn.textContent = '✓ Account created! Redirecting...';
        setTimeout(() => { window.location.href = '/dashboard'; }, 300);
      }
    } catch (err) {
      errEl.textContent = err.message;
      btn.disabled = false;
      btn.textContent = 'Create Account 🎉';
    }
  });

  // Password strength meter
  const regPass = document.getElementById('regPassword');
  if (regPass) {
    regPass.addEventListener('input', (e) => {
      const val = e.target.value;
      const bar = document.getElementById('regPassStrength');
      if (!bar) return;
      let strength = 0;
      if (val.length >= 8) strength++;
      if (val.length >= 12) strength++;
      if (/[A-Z]/.test(val)) strength++;
      if (/[0-9]/.test(val)) strength++;
      if (/[^A-Za-z0-9]/.test(val)) strength++;
      const labels = ['', 'Weak', 'Fair', 'Good', 'Strong', 'Very Strong'];
      const colors = ['', '#ef4444', '#f59e0b', '#eab308', '#10b981', '#06b6d4'];
      bar.innerHTML = '<div class="strength-bar"><div class="strength-fill" style="width:' + (strength*20) + '%;background:' + colors[strength] + '"></div></div><span style="color:' + colors[strength] + ';font-size:12px">' + labels[strength] + '</span>';
    });
  }

  // Forgot password
  const forgotBtn = document.getElementById('forgotPasswordBtn');
  const backToLoginBtn = document.getElementById('backToLoginBtn');
  const resetForm = document.getElementById('resetForm');
  
  if (forgotBtn) {
    forgotBtn.addEventListener('click', () => {
      loginForm.classList.remove('active');
      registerForm.classList.remove('active');
      resetForm.classList.add('active');
      tabs.forEach(t => t.classList.remove('active'));
    });
  }
  
  if (backToLoginBtn) {
    backToLoginBtn.addEventListener('click', () => {
      resetForm.classList.remove('active');
      loginForm.classList.add('active');
      tabs[0].classList.add('active');
    });
  }

  // Fetch security question
  const fetchQBtn = document.getElementById('fetchQuestionBtn');
  if (fetchQBtn) {
    fetchQBtn.addEventListener('click', async () => {
      const username = document.getElementById('resetUsername').value.trim();
      if (!username) return;
      try {
        const data = await api('/api/auth/security-question/' + encodeURIComponent(username));
        document.getElementById('resetQuestionLabel').textContent = data.question;
        document.getElementById('resetQuestionArea').style.display = 'block';
      } catch (err) {
        document.getElementById('resetError').textContent = err.message;
      }
    });
  }

  // Reset password submit
  if (resetForm) {
    resetForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('resetError');
      errEl.textContent = '';
      try {
        const data = await api('/api/auth/reset-password', {
          method: 'POST',
          body: {
            username: document.getElementById('resetUsername').value.trim(),
            securityAnswer: document.getElementById('resetAnswer').value,
            newPassword: document.getElementById('resetNewPass').value
          }
        });
        errEl.style.color = '#10b981';
        errEl.textContent = '✅ ' + data.message;
        setTimeout(() => {
          resetForm.classList.remove('active');
          loginForm.classList.add('active');
          tabs[0].classList.add('active');
          errEl.textContent = '';
          errEl.style.color = '';
        }, 2000);
      } catch (err) {
        errEl.textContent = err.message;
      }
    });
  }
});
