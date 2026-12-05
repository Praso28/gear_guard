const { api, db, resetDatabase } = require('./helpers');

beforeAll(() => resetDatabase());
afterAll(() => db.pool.end());

describe('service endpoints', () => {
    test('GET /health reports the API and database as up', async () => {
        const res = await api().get('/health');
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ success: true, database: 'up' });
    });

    test('GET /api lists the endpoint groups', async () => {
        const res = await api().get('/api');
        expect(res.status).toBe(200);
        expect(res.body.endpoints).toHaveProperty('requests', '/api/requests');
    });

    test('unknown API route returns a JSON 404', async () => {
        const res = await api().get('/api/does-not-exist');
        expect(res.status).toBe(404);
        expect(res.body.success).toBe(false);
    });

    test('malformed JSON returns 400, not 500', async () => {
        const res = await api()
            .post('/api/auth/login')
            .set('Content-Type', 'application/json')
            .send('{"email":');
        expect(res.status).toBe(400);
    });

    test('security headers are set', async () => {
        const res = await api().get('/health');
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.headers['x-powered-by']).toBeUndefined();
    });

    test('CORS rejects unknown origins with 403', async () => {
        const res = await api().get('/health').set('Origin', 'https://evil.example');
        expect(res.status).toBe(403);
    });
});

describe('CORS', () => {
    test('allows the configured frontend origin', async () => {
        const res = await api().get('/health').set('Origin', 'http://localhost:3000');
        expect(res.status).toBe(200);
        expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    });

    // Regression: browsers send Origin on same-origin POSTs, and the exported
    // frontend served by this app was being blocked at login.
    test('allows same-origin requests from the bundled frontend', async () => {
        const res = await api()
            .post('/api/auth/login')
            .set('Host', 'gearguard.example')
            .set('Origin', 'http://gearguard.example')
            .send({ email: 'manager@gearguard.com', password: 'password123' });
        expect(res.status).toBe(200);
    });
});
