const { api, db, IDS, login, auth, resetDatabase } = require('./helpers');

let manager;
let tech1;

beforeAll(async () => {
    await resetDatabase();
    manager = await login('manager');
    tech1 = await login('tech1');
});
afterAll(() => db.pool.end());

describe('teams API', () => {
    test('lists teams with members', async () => {
        const res = await api().get('/api/teams').set(auth(tech1));
        expect(res.status).toBe(200);
        const it = res.body.data.find((t) => t.id === IDS.itTeam);
        expect(it.members.map((m) => m.email).sort()).toEqual([
            'tech1@gearguard.com',
            'tech2@gearguard.com',
        ]);
    });

    test('opens a seeded team by id', async () => {
        const res = await api().get(`/api/teams/${IDS.mechTeam}`).set(auth(tech1));
        expect(res.status).toBe(200);
        expect(res.body.data.name).toBe('Mechanical Team');
    });

    test('non-managers cannot create teams', async () => {
        const res = await api().post('/api/teams').set(auth(tech1)).send({ name: 'Rogue Team' });
        expect(res.status).toBe(403);
    });

    test('a manager can create a team and add and remove a member', async () => {
        const created = await api()
            .post('/api/teams')
            .set(auth(manager))
            .send({ name: 'Plumbing Team', team_type: 'Plumbing' });
        expect(created.status).toBe(201);
        const teamId = created.body.data.id;

        const added = await api()
            .post(`/api/teams/${teamId}/members`)
            .set(auth(manager))
            .send({ user_id: IDS.tech1, is_lead: true });
        expect(added.status).toBe(201);

        // Adding again updates the membership instead of duplicating it
        const again = await api()
            .post(`/api/teams/${teamId}/members`)
            .set(auth(manager))
            .send({ user_id: IDS.tech1, is_lead: false });
        expect(again.status).toBe(201);
        expect(again.body.data.is_lead).toBe(false);

        // Plain users cannot join maintenance teams
        const ineligible = await api()
            .post(`/api/teams/${teamId}/members`)
            .set(auth(manager))
            .send({ user_id: IDS.user1 });
        expect(ineligible.status).toBe(400);

        const removed = await api()
            .delete(`/api/teams/${teamId}/members/${IDS.tech1}`)
            .set(auth(manager));
        expect(removed.status).toBe(200);
    });
});
