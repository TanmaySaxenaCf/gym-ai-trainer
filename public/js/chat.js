let previousMedalCount = 0;

document.addEventListener('DOMContentLoaded', async () => {
  const user = await requireLogin();
  if (!user) return;

  await loadChatHistory();
  await initMedalCount();

  const chatForm = document.getElementById('chatForm');
  const chatInput = document.getElementById('chatInput');

  let isSending = false;

  chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const message = chatInput.value.trim();
    if (!message || isSending) return;

    isSending = true;
    chatInput.value = '';
    addMessage('user', message);
    showTyping(true);

    try {
      // Try streaming first
      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-XSRF-TOKEN': getCsrfToken()
        },
        credentials: 'same-origin',
        body: JSON.stringify({ message })
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/event-stream')) {
        showTyping(false);
        const msgDiv = addMessage('assistant', '', true, true);
        const bubble = msgDiv.querySelector('.message-bubble');
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let fullText = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const text = decoder.decode(value, { stream: true });
          const lines = text.split('\n').filter(l => l.startsWith('data: '));
          for (const line of lines) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.done) continue;
              if (data.content) {
                fullText += data.content;
                bubble.innerHTML = formatMessage(fullText) + '<span class="typing-cursor">▌</span>';
                document.getElementById('chatMessages').scrollTop = document.getElementById('chatMessages').scrollHeight;
              }
            } catch {}
          }
        }
        // Remove cursor after streaming completes
        bubble.innerHTML = formatMessage(fullText || 'Sorry, I could not generate a response. Please try again!');
      } else {
        const data = await res.json();
        showTyping(false);
        addMessage('assistant', data.response);
      }
      checkForNewMedals();
    } catch (err) {
      console.error('Stream error:', err);
      showTyping(false);
      try {
        const data = await api('/api/chat/send', { method: 'POST', body: { message } });
        addMessage('assistant', data.response);
        checkForNewMedals();
      } catch {
        addMessage('assistant', '❌ Sorry, something went wrong. Please try again!');
      }
    } finally {
      isSending = false;
      const sendBtn = document.getElementById('sendBtn');
      sendBtn.disabled = false;
      sendBtn.textContent = 'Send 🚀';
    }
  });

  // Quick topic buttons
  document.querySelectorAll('.topic-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      chatInput.value = btn.dataset.msg;
      chatForm.dispatchEvent(new Event('submit'));
    });
  });
});

async function loadChatHistory() {
  try {
    const data = await api('/api/chat/history');
    const container = document.getElementById('chatMessages');
    if (data.messages && data.messages.length > 0) {
      // Clear the default welcome message and replace with actual history
      container.innerHTML = '';
      data.messages.forEach(msg => {
        addMessage(msg.role, msg.content, false);
      });
    }
    // If no history, the default welcome message stays
  } catch (err) {
    console.error('Failed to load chat history:', err);
  }
}

function addMessage(role, content, animate = true, returnEl = false) {
  const container = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = `message ${role} ${animate ? 'message-animate' : ''}`;
  div.innerHTML = `
    <div class="message-avatar">${role === 'user' ? '👤' : '🏋️'}</div>
    <div class="message-bubble">${content ? formatMessage(content) : '<span class="typing-cursor">▌</span>'}</div>
  `;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  if (returnEl) return div;
}

function showTyping(show) {
  const indicator = document.getElementById('typingIndicator');
  const sendBtn = document.getElementById('sendBtn');
  indicator.style.display = show ? 'flex' : 'none';
  sendBtn.disabled = show;
  sendBtn.textContent = show ? '⏳' : 'Send 🚀';
  if (show) {
    const container = document.getElementById('chatMessages');
    container.scrollTop = container.scrollHeight;
  }
}

async function initMedalCount() {
  try {
    const data = await api('/api/medals');
    previousMedalCount = data.earnedCount;
  } catch { /* ignore */ }
}

async function checkForNewMedals() {
  try {
    const data = await api('/api/medals');
    if (data.earnedCount > previousMedalCount) {
      const newMedal = data.earned[0];
      showMedalNotification(newMedal.title);
      previousMedalCount = data.earnedCount;
    }
  } catch { /* ignore */ }
}

function showMedalNotification(title) {
  const notification = document.getElementById('medalNotification');
  document.getElementById('medalNotifyText').textContent = `New Medal: ${title}`;
  notification.style.display = 'flex';
  notification.classList.add('medal-notify-animate');
  setTimeout(() => {
    notification.style.display = 'none';
    notification.classList.remove('medal-notify-animate');
  }, 4000);
}
