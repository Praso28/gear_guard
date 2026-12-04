const { api, db, EMAILS, IDS, login, auth, resetDatabase } = require('./helpers');

beforeAll(() => resetDatabase());
afterAll(() => db.pool.end());

describe('POST /api/auth/login', () => {
    test('returns tokens and the user for valid credentials', async () => {
        const res = await api()
            .post('/api/auth/login')
            .send({ email: EMAILS.manager, password: 'password123' });
        expect(res.status).toBe(200);
        expect(res.body.data.user).toMatchObject({ email: EMAILS.manager, role: 'Manager' });
        expect(res.body.data.accessToken).toEqual(expect.any(String));
        expect(res.body.data.refreshToken).toEqual(expect.any(String));
        expect(res.body.data.user).not.toHaveProperty('password_hash');
    });

    test('rejects a wrong password with 401', async () => {
        const res = await api()
            .post('/api/auth/login')
            .send({ email: EMAILS.manager, password: 'wrong-password' });
        expect(res.status).toBe(401);
    });

    test('rejects an unknown email with the same 401 message', async () => {
        const res = await api()
            .post('/api/auth/login')
            .send({ email: 'nobody@gearguard.com', password: 'password123' });
        expect(res.status).toBe(401);
        expect(res.body.message).toBe('Invalid email or password');
    });

    test('validates input', async () => {
        const res = await api().post('/api/auth/login').send({ email: 'not-an-email' });
        expect(res.status).toBe(400);
        expect(res.body.errors.map((e) => e.field)).toEqual(
            expect.arrayContaining(['email', 'password'])
        );
    });

    test('blocks deactivated accounts with 403', async () => {
        await db.query('UPDATE users SET is_active = false WHERE id = $1', [IDS.tech3]);
        const res = await api()
            .post('/api/auth/login')
            .send({ email: EMAILS.tech3, password: 'password123' });
        expect(res.status).toBe(403);
        await db.query('UPDATE users SET is_active = true WHERE id = $1', [IDS.tech3]);
    });
});

describe('POST /api/auth/register', () => {
    test('creates a User account and returns tokens', async () => {
        const res = await api().post('/api/auth/register').send({
            email: 'new.user@example.com',
            password: 'secret123',
            full_name: 'New User',
        });
        expect(res.status).toBe(201);
        expect(res.body.data.user.role).toBe('User');
        expect(res.body.data.accessToken).toEqual(expect.any(String));
    });

    test('ignores a requested Manager role (no self-escalation)', async () => {
        const res = await api().post('/api/auth/register').send({
            email: 'wannabe.manager@example.com',
            password: 'secret123',
            full_name: 'Wannabe Manager',
            role: 'Manager',
        });
        expect(res.status).toBe(201);
        expect(res.body.data.user.role).toBe('User');
    });

    test('rejects a duplicate email with 409', async () => {
        const res = await api().post('/api/auth/register').send({
            email: EMAILS.manager,
            password: 'secret123',
            full_name: 'Duplicate',
        });
        expect(res.status).toBe(409);
    });

    test('rejects a short password', async () => {
        const res = await api().post('/api/auth/register').send({
            email: 'short@example.com',
            password: '123',
            full_name: 'Short',
        });
        expect(res.status).toBe(400);
    });
});

describe('tokens and profile', () => {
    test('GET /api/auth/me requires a token', async () => {
        expect((await api().get('/api/auth/me')).status).toBe(401);
    });

    test('GET /api/auth/me rejects a forged token', async () => {
        const res = await api().get('/api/auth/me').set(auth('not.a.jwt'));
        expect(res.status).toBe(403);
    });

    test('GET /api/auth/me returns the profile with team memberships', async () => {
        const token = await login('tech2');
        const res = await api().get('/api/auth/me').set(auth(token));
        expect(res.status).toBe(200);
        expect(res.body.data.email).toBe(EMAILS.tech2);
        expect(res.body.data.teams.map((t) => t.team_name).sort()).toEqual([
            'Electrical Team',
            'IT Support Team',
        ]);
    });

    test('POST /api/auth/refresh issues a new access token', async () => {
        const loginRes = await api()
            .post('/api/auth/login')
            .send({ email: EMAILS.user1, password: 'password123' });
        const res = await api()
            .post('/api/auth/refresh')
            .send({ refreshToken: loginRes.body.data.refreshToken });
        expect(res.status).toBe(200);
        const me = await api().get('/api/auth/me').set(auth(res.body.data.accessToken));
        expect(me.status).toBe(200);
    });

    test('POST /api/auth/refresh rejects an access token used as refresh token', async () => {
        const token = await login('user1');
        const res = await api().post('/api/auth/refresh').send({ refreshToken: token });
        expect(res.status).toBe(401);
    });

    test('PUT /api/auth/profile changes the password only with the current one', async () => {
        const token = await login('user1');
        const wrong = await api()
            .put('/api/auth/profile')
            .set(auth(token))
            .send({ current_password: 'nope', new_password: 'newpass123' });
        expect(wrong.status).toBe(401);

        const ok = await api()
            .put('/api/auth/profile')
            .set(auth(token))
            .send({ current_password: 'password123', new_password: 'newpass123' });
        expect(ok.status).toBe(200);

        const relogin = await api()
            .post('/api/auth/login')
            .send({ email: EMAILS.user1, password: 'newpass123' });
        expect(relogin.status).toBe(200);
    });

    test('DEMO_MODE keeps demo account passwords fixed', async () => {
        process.env.DEMO_MODE = 'true';
        try {
            const token = await login('tech1');
            const res = await api()
                .put('/api/auth/profile')
                .set(auth(token))
                .send({ current_password: 'password123', new_password: 'hijacked1' });
            expect(res.status).toBe(403);
        } finally {
            delete process.env.DEMO_MODE;
        }
    });
});
