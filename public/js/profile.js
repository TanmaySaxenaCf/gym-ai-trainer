document.addEventListener('DOMContentLoaded', async () => {
  const user = await requireLogin();
  if (!user) return;

  // Load profile
  try {
    const data = await api('/api/profile');
    document.getElementById('profileUsername').textContent = data.user.username;
    document.getElementById('profileEmail').textContent = data.user.email;
    document.getElementById('profileMemberSince').textContent = 'Member since ' + new Date(data.user.memberSince).toLocaleDateString();
    document.getElementById('editLevel').value = data.user.fitnessLevel;
    document.getElementById('editGoal').value = data.user.goal;

    document.getElementById('profMessages').textContent = data.activity.messageCount;
    document.getElementById('profQuizzes').textContent = data.activity.quizCount;
    document.getElementById('profMedals').textContent = data.activity.medalCount;
    document.getElementById('profRecords').textContent = data.activity.recordCount;
    document.getElementById('profStreak').textContent = data.streak.current_streak;
  } catch (err) { console.error('Profile load error:', err); }

  // Edit profile
  document.getElementById('editProfileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = document.getElementById('editFeedback');
    try {
      await api('/api/profile', {
        method: 'PUT',
        body: { fitnessLevel: document.getElementById('editLevel').value, goal: document.getElementById('editGoal').value }
      });
      fb.textContent = '✅ Profile updated!';
      fb.className = 'record-feedback success-flash';
    } catch (err) { fb.textContent = '❌ ' + err.message; fb.className = 'record-feedback error-flash'; }
  });

  // Password strength meter
  document.getElementById('newPass').addEventListener('input', (e) => {
    const val = e.target.value;
    const bar = document.getElementById('passStrength');
    let strength = 0;
    if (val.length >= 6) strength++;
    if (val.length >= 10) strength++;
    if (/[A-Z]/.test(val)) strength++;
    if (/[0-9]/.test(val)) strength++;
    if (/[^A-Za-z0-9]/.test(val)) strength++;
    const labels = ['', 'Weak', 'Fair', 'Good', 'Strong', 'Very Strong'];
    const colors = ['', '#ef4444', '#f59e0b', '#eab308', '#10b981', '#06b6d4'];
    bar.innerHTML = `<div class="strength-bar"><div class="strength-fill" style="width:${strength*20}%;background:${colors[strength]}"></div></div><span style="color:${colors[strength]};font-size:12px">${labels[strength]}</span>`;
  });

  // Change password
  document.getElementById('changePasswordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = document.getElementById('passFeedback');
    try {
      await api('/api/profile/change-password', {
        method: 'POST',
        body: { currentPassword: document.getElementById('currentPass').value, newPassword: document.getElementById('newPass').value }
      });
      fb.textContent = '✅ Password changed!';
      fb.className = 'record-feedback success-flash';
      document.getElementById('changePasswordForm').reset();
    } catch (err) { fb.textContent = '❌ ' + err.message; fb.className = 'record-feedback error-flash'; }
  });

  // Delete account
  document.getElementById('deleteAccountBtn').addEventListener('click', async () => {
    if (!confirm('⚠️ This will permanently delete your account and ALL data. This cannot be undone. Are you sure?')) return;
    if (!confirm('FINAL WARNING: All chat history, records, quizzes, and medals will be lost forever. Continue?')) return;
    try {
      await api('/api/profile/account', { method: 'DELETE' });
      alert('Account deleted. Goodbye!');
      window.location.href = '/';
    } catch (err) { alert('Failed to delete: ' + err.message); }
  });
});
