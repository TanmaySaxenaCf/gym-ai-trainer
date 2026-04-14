document.addEventListener('DOMContentLoaded', async () => {
  const user = await requireLogin();
  if (!user || !user.isAdmin) {
    document.querySelector('main').innerHTML = '<div style="text-align:center;padding:60px"><h2>🔒 Admin Access Required</h2><p>You do not have admin privileges.</p><a href="/dashboard" class="btn btn-primary">Back to Dashboard</a></div>';
    return;
  }

  // Load stats
  try {
    const s = await api('/api/admin/stats');
    document.getElementById('aUsers').textContent = s.totalUsers;
    document.getElementById('aMsgs').textContent = s.totalMessages;
    document.getElementById('aQuiz').textContent = s.totalQuizzes;
    document.getElementById('aMedals').textContent = s.totalMedals;
    document.getElementById('aActive').textContent = s.activeToday;
    document.getElementById('aErrors').textContent = s.recentErrors;
  } catch {}

  // Load users
  try {
    const d = await api('/api/admin/users');
    document.getElementById('usersBody').innerHTML = d.users.map(u => `
      <tr>
        <td>${u.id}</td><td>${u.username}</td><td>${u.email}</td><td>${u.fitness_level}</td>
        <td>${u.messages}</td><td>${u.quizzes}</td><td>${u.medals}</td>
        <td><button class="btn btn-outline btn-sm admin-toggle-btn" data-uid="${u.id}">${u.is_admin ? '✅ Admin' : '—'}</button></td>
        <td>${new Date(u.created_at).toLocaleDateString()}</td>
      </tr>
    `).join('');
    document.querySelectorAll('.admin-toggle-btn').forEach(btn => {
      btn.addEventListener('click', () => toggleAdmin(btn.dataset.uid));
    });
  } catch {}

  // Load errors
  try {
    const e = await api('/api/admin/errors');
    document.getElementById('errorsBody').innerHTML = e.errors.length === 0
      ? '<tr><td colspan="4" style="text-align:center">No errors 🎉</td></tr>'
      : e.errors.map(er => `
      <tr>
        <td>${new Date(er.created_at).toLocaleString()}</td>
        <td>${er.route || '—'}</td>
        <td>${er.user_id || '—'}</td>
        <td>${er.message}</td>
      </tr>
    `).join('');
  } catch {}
});

async function toggleAdmin(userId) {
  try {
    await api(`/api/admin/toggle-admin/${userId}`, { method: 'POST' });
    location.reload();
  } catch (err) { alert(err.message); }
}
