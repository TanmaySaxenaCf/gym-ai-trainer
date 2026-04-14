const request = require('supertest');
const app = require('../server');
const { getCsrfToken } = require('./setup');

const testId = Date.now().toString(36);

describe('Auth Routes', () => {
  const loginUsername = `test_login_${testId}`;
  const lockoutUsername = `test_lock_${testId}`;
  const testPassword = 'TestPass123';

  beforeAll(async () => {
    // Register user for login tests
    const agent1 = request.agent(app);
    const csrf1 = await getCsrfToken(agent1);
    await agent1
      .post('/api/auth/register')
      .set('X-XSRF-TOKEN', csrf1)
      .send({
        username: loginUsername,
        email: `login_${testId}@test.com`,
        password: testPassword,
      });

    // Register user for lockout tests
    const agent2 = request.agent(app);
    const csrf2 = await getCsrfToken(agent2);
    await agent2
      .post('/api/auth/register')
      .set('X-XSRF-TOKEN', csrf2)
      .send({
        username: lockoutUsername,
        email: `lock_${testId}@test.com`,
        password: testPassword,
      });
  });

  describe('POST /api/auth/register', () => {
    it('should register with valid data', async () => {
      const agent = request.agent(app);
      const csrf = await getCsrfToken(agent);
      const res = await agent
        .post('/api/auth/register')
        .set('X-XSRF-TOKEN', csrf)
        .send({
          username: `test_reg_${testId}`,
          email: `reg_${testId}@test.com`,
          password: 'ValidPass1',
        });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user).toBeDefined();
      expect(res.body.user.username).toBe(`test_reg_${testId}`);
    });

    it('should fail with short username', async () => {
      const agent = request.agent(app);
      const csrf = await getCsrfToken(agent);
      const res = await agent
        .post('/api/auth/register')
        .set('X-XSRF-TOKEN', csrf)
        .send({
          username: 'ab',
          email: `short_${testId}@test.com`,
          password: 'ValidPass1',
        });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/username/i);
    });

    it('should fail with weak password (missing uppercase, lowercase, number, or too short)', async () => {
      const agent = request.agent(app);
      const csrf = await getCsrfToken(agent);
      const res = await agent
        .post('/api/auth/register')
        .set('X-XSRF-TOKEN', csrf)
        .send({
          username: `test_weak_${testId}`,
          email: `weak_${testId}@test.com`,
          password: 'weak',
        });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/password/i);
    });

    it('should fail with duplicate username', async () => {
      const agent = request.agent(app);
      const csrf = await getCsrfToken(agent);
      const res = await agent
        .post('/api/auth/register')
        .set('X-XSRF-TOKEN', csrf)
        .send({
          username: loginUsername,
          email: `dup_${testId}@test.com`,
          password: 'ValidPass1',
        });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/already exists/i);
    });
  });

  describe('POST /api/auth/login', () => {
    it('should login with valid credentials', async () => {
      const agent = request.agent(app);
      const csrf = await getCsrfToken(agent);
      const res = await agent
        .post('/api/auth/login')
        .set('X-XSRF-TOKEN', csrf)
        .send({ username: loginUsername, password: testPassword });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.username).toBe(loginUsername);
    });

    it('should fail with wrong password', async () => {
      const agent = request.agent(app);
      const csrf = await getCsrfToken(agent);
      const res = await agent
        .post('/api/auth/login')
        .set('X-XSRF-TOKEN', csrf)
        .send({ username: loginUsername, password: 'WrongPass999' });
      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/invalid/i);
    });

    it('should lockout account after 5 failed attempts', async () => {
      const agent = request.agent(app);
      const csrf = await getCsrfToken(agent);

      // Send 5 failed login attempts
      for (let i = 0; i < 5; i++) {
        await agent
          .post('/api/auth/login')
          .set('X-XSRF-TOKEN', csrf)
          .send({ username: lockoutUsername, password: 'WrongPass999' });
      }

      // 6th attempt should be locked out
      const res = await agent
        .post('/api/auth/login')
        .set('X-XSRF-TOKEN', csrf)
        .send({ username: lockoutUsername, password: 'WrongPass999' });
      expect(res.status).toBe(429);
      expect(res.body.error).toMatch(/locked/i);
    });
  });

  describe('GET /api/auth/me', () => {
    it('should return user when authenticated', async () => {
      const agent = request.agent(app);
      const csrf = await getCsrfToken(agent);
      await agent
        .post('/api/auth/register')
        .set('X-XSRF-TOKEN', csrf)
        .send({
          username: `test_me_${testId}`,
          email: `me_${testId}@test.com`,
          password: 'ValidPass1',
        });

      const res = await agent.get('/api/auth/me');
      expect(res.status).toBe(200);
      expect(res.body.user).toBeDefined();
      expect(res.body.user.username).toBe(`test_me_${testId}`);
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.status).toBe(401);
    });
  });
});
