process.env.NODE_ENV = 'test';

const { initDB, runStmt, saveDB } = require('../db');

beforeAll(async () => {
  await initDB();
});

afterAll(() => {
  try {
    runStmt("DELETE FROM weight_log WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'test_%')");
    runStmt("DELETE FROM user_body_stats WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'test_%')");
    runStmt("DELETE FROM user_preferences WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'test_%')");
    runStmt("DELETE FROM email_verification WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'test_%')");
    runStmt("DELETE FROM streaks WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'test_%')");
    runStmt("DELETE FROM users WHERE username LIKE 'test_%'");
    runStmt("DELETE FROM sessions");
    saveDB();
  } catch (e) {
    // ignore cleanup errors
  }
});

/**
 * Makes a GET request to obtain the XSRF-TOKEN cookie from the session.
 * Must be called before any POST/PUT/DELETE request.
 */
async function getCsrfToken(agent) {
  const res = await agent.get('/health');
  const cookies = res.headers['set-cookie'];
  if (!cookies) return null;
  const cookieArr = Array.isArray(cookies) ? cookies : [cookies];
  for (const cookie of cookieArr) {
    const match = cookie.match(/XSRF-TOKEN=([^;]+)/);
    if (match) return decodeURIComponent(match[1]);
  }
  return null;
}

module.exports = { getCsrfToken };
