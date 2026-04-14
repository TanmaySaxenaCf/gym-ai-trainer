const request = require('supertest');
const app = require('../server');
const { getCsrfToken } = require('./setup');

const testId = Date.now().toString(36);

describe('BMI Routes', () => {
  let agent, csrf;

  beforeAll(async () => {
    agent = request.agent(app);
    csrf = await getCsrfToken(agent);
    await agent
      .post('/api/auth/register')
      .set('X-XSRF-TOKEN', csrf)
      .send({
        username: `test_bmi_${testId}`,
        email: `bmi_${testId}@test.com`,
        password: 'ValidPass1',
      });
    // Refresh CSRF token after session regeneration
    csrf = await getCsrfToken(agent);
  });

  describe('POST /api/bmi/update', () => {
    it('should calculate BMI correctly (70kg, 175cm = 22.9)', async () => {
      const res = await agent
        .post('/api/bmi/update')
        .set('X-XSRF-TOKEN', csrf)
        .send({ height_cm: 175, weight_kg: 70 });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.bmi).toBe(22.9);
    });

    it('should reject height < 50 or > 300', async () => {
      const resTooLow = await agent
        .post('/api/bmi/update')
        .set('X-XSRF-TOKEN', csrf)
        .send({ height_cm: 30, weight_kg: 70 });
      expect(resTooLow.status).toBe(400);
      expect(resTooLow.body.error).toMatch(/height/i);

      const resTooHigh = await agent
        .post('/api/bmi/update')
        .set('X-XSRF-TOKEN', csrf)
        .send({ height_cm: 350, weight_kg: 70 });
      expect(resTooHigh.status).toBe(400);
      expect(resTooHigh.body.error).toMatch(/height/i);
    });

    it('should reject weight < 10 or > 500', async () => {
      const resTooLow = await agent
        .post('/api/bmi/update')
        .set('X-XSRF-TOKEN', csrf)
        .send({ height_cm: 175, weight_kg: 5 });
      expect(resTooLow.status).toBe(400);
      expect(resTooLow.body.error).toMatch(/weight/i);

      const resTooHigh = await agent
        .post('/api/bmi/update')
        .set('X-XSRF-TOKEN', csrf)
        .send({ height_cm: 175, weight_kg: 600 });
      expect(resTooHigh.status).toBe(400);
      expect(resTooHigh.body.error).toMatch(/weight/i);
    });
  });

  describe('GET /api/bmi', () => {
    it('should return BMI data after update', async () => {
      const res = await agent.get('/api/bmi');
      expect(res.status).toBe(200);
      expect(res.body.hasData).toBe(true);
      expect(res.body.bmi).toBe(22.9);
      expect(res.body.height_cm).toBe(175);
      expect(res.body.weight_kg).toBe(70);
      expect(res.body.category).toBeDefined();
    });
  });
});
