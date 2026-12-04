const { api, db, IDS, login, auth, resetDatabase } = require('./helpers');

let manager;
let tech1; // IT Support Team
let tech3; // Mechanical + Electrical
let user1; // no team

beforeAll(async () => {
    await resetDatabase();
    [manager, tech1, tech3, user1] = await Promise.all(
        ['manager', 'tech1', 'tech3', 'user1'].map(login)
    );
});
afterAll(() => db.pool.end());

describe('creating requests', () => {
    test('fills team and category from the equipment', async () => {
        const res = await api().post('/api/requests').set(auth(user1)).send({
            subject: 'Monitor flickers',
            request_type: 'Corrective',
            equipment_id: IDS.workstation,
        });
        expect(res.status).toBe(201);
        expect(res.body.data).toMatchObject({
            maintenance_team_id: IDS.itTeam,
            status: 'New',
            priority: 'Medium',
        });
    });

    test('validates the request type', async () => {
        const res = await api().post('/api/requests').set(auth(user1)).send({
            subject: 'Bad type',
            request_type: 'Emergency',
            equipment_id: IDS.workstation,
        });
        expect(res.status).toBe(400);
    });

    test('returns 404 for unknown equipment', async () => {
        const res = await api().post('/api/requests').set(auth(user1)).send({
            subject: 'Ghost machine',
            request_type: 'Corrective',
            equipment_id: '00000000-0000-0000-0000-000000000000',
        });
        expect(res.status).toBe(404);
    });
});

describe('team-scoped visibility', () => {
    test('a manager sees every request', async () => {
        const res = await api().get('/api/requests').set(auth(manager));
        expect(res.status).toBe(200);
        expect(res.body.pagination.total).toBeGreaterThanOrEqual(3);
    });

    test('a technician only sees their own teams’ requests', async () => {
        const res = await api().get('/api/requests').set(auth(tech1));
        expect(res.status).toBe(200);
        expect(res.body.data.length).toBeGreaterThan(0);
        expect(res.body.data.every((r) => r.maintenance_team_id === IDS.itTeam)).toBe(true);
    });

    test('a technician cannot open another team’s request', async () => {
        const res = await api().get(`/api/requests/${IDS.cncRequest}`).set(auth(tech1));
        expect(res.status).toBe(403);
    });

    test('a requester without a team sees exactly the requests they raised', async () => {
        const res = await api().get('/api/requests').set(auth(user1));
        expect(res.status).toBe(200);
        expect(res.body.data.length).toBeGreaterThan(0);
        expect(res.body.data.every((r) => r.created_by_user_id === IDS.user1)).toBe(true);
        const mine = await db.query(
            'SELECT COUNT(*)::int AS n FROM maintenance_requests WHERE created_by_user_id = $1 AND deleted_at IS NULL',
            [IDS.user1]
        );
        expect(res.body.pagination.total).toBe(mine.rows[0].n);
    });

    test('a requester can open their own request handled by another team', async () => {
        const res = await api().get(`/api/requests/${IDS.workstationRequest}`).set(auth(user1));
        expect(res.status).toBe(200);
    });

    test('a requester cannot open a request someone else raised for another team', async () => {
        const res = await api().get(`/api/requests/${IDS.cncRequest}`).set(auth(user1));
        expect(res.status).toBe(403);
    });

    test('the kanban board groups by status and hides other teams', async () => {
        const res = await api().get('/api/requests/kanban').set(auth(tech3));
        expect(res.status).toBe(200);
        expect(Object.keys(res.body.data)).toEqual(['New', 'In Progress', 'Repaired', 'Scrap']);
        const teams = new Set(Object.values(res.body.data).flat().map((r) => r.team_name));
        expect([...teams].sort()).toEqual(['Electrical Team', 'Mechanical Team']);
    });
});

describe('status workflow', () => {
    const id = IDS.workstationRequest; // New, IT Support Team, unassigned

    test('cannot skip straight from New to Repaired', async () => {
        const res = await api()
            .patch(`/api/requests/${id}/status`)
            .set(auth(manager))
            .send({ status: 'Repaired', duration_hours: 1 });
        expect(res.status).toBe(400);
        expect(res.body.allowed_transitions).toEqual(['In Progress']);
    });

    test('cannot start work before a technician is assigned', async () => {
        const res = await api()
            .patch(`/api/requests/${id}/status`)
            .set(auth(tech1))
            .send({ status: 'In Progress' });
        expect(res.status).toBe(400);
    });

    test('cannot assign a technician from another team', async () => {
        const res = await api()
            .patch(`/api/requests/${id}/assign`)
            .set(auth(manager))
            .send({ assigned_technician_id: IDS.tech3 });
        expect(res.status).toBe(400);
    });

    test('outsiders cannot change the request', async () => {
        const res = await api()
            .patch(`/api/requests/${id}/assign`)
            .set(auth(tech3))
            .send({ assigned_technician_id: IDS.tech1 });
        expect(res.status).toBe(403);
    });

    test('assign, start and complete the request; history is recorded', async () => {
        const assigned = await api()
            .patch(`/api/requests/${id}/assign`)
            .set(auth(tech1))
            .send({ assigned_technician_id: IDS.tech1 });
        expect(assigned.status).toBe(200);

        const started = await api()
            .patch(`/api/requests/${id}/status`)
            .set(auth(tech1))
            .send({ status: 'In Progress' });
        expect(started.status).toBe(200);
        expect(started.body.data.started_at).not.toBeNull();

        const noDuration = await api()
            .patch(`/api/requests/${id}/status`)
            .set(auth(tech1))
            .send({ status: 'Repaired' });
        expect(noDuration.status).toBe(400);

        const done = await api()
            .patch(`/api/requests/${id}/status`)
            .set(auth(tech1))
            .send({ status: 'Repaired', duration_hours: 2.5, completion_notes: 'Replaced GPU' });
        expect(done.status).toBe(200);
        expect(done.body.data.completed_at).not.toBeNull();

        const detail = await api().get(`/api/requests/${id}`).set(auth(tech1));
        expect(detail.body.data.status_history.map((h) => h.new_status)).toEqual([
            'Repaired',
            'In Progress',
        ]);
    });

    test('completed requests cannot be edited', async () => {
        const res = await api()
            .put(`/api/requests/${id}`)
            .set(auth(manager))
            .send({ subject: 'Rewrite history' });
        expect(res.status).toBe(400);
    });

    test('scrapping a request marks its equipment as scrapped', async () => {
        const cnc = IDS.cncRequest;
        await api()
            .patch(`/api/requests/${cnc}/assign`)
            .set(auth(manager))
            .send({ assigned_technician_id: IDS.tech3 });
        await api().patch(`/api/requests/${cnc}/status`).set(auth(tech3)).send({ status: 'In Progress' });
        const res = await api()
            .patch(`/api/requests/${cnc}/status`)
            .set(auth(tech3))
            .send({ status: 'Scrap', duration_hours: 1 });
        expect(res.status).toBe(200);

        const eq = await api().get(`/api/equipment/${IDS.cnc}`).set(auth(manager));
        expect(eq.body.data).toMatchObject({ is_scrapped: true, is_usable: false });
    });
});

describe('calendar and deletion', () => {
    test('the calendar returns scheduled preventive requests only', async () => {
        const created = await api().post('/api/requests').set(auth(manager)).send({
            subject: 'Quarterly HVAC service',
            request_type: 'Preventive',
            equipment_id: IDS.workstation,
            scheduled_date: '2030-01-15T09:00:00Z',
        });
        expect(created.status).toBe(201);

        const res = await api()
            .get('/api/requests/calendar?start_date=2030-01-01&end_date=2030-01-31')
            .set(auth(manager));
        expect(res.status).toBe(200);
        expect(res.body.data.map((e) => e.title)).toEqual(['Quarterly HVAC service']);
        // FullCalendar event shape consumed by the calendar page
        expect(res.body.data[0]).toMatchObject({
            start: expect.anything(),
            extendedProps: expect.objectContaining({ team_id: IDS.itTeam, status: 'New' }),
        });
    });

    test('only managers can delete, and deletion is soft', async () => {
        const created = await api().post('/api/requests').set(auth(user1)).send({
            subject: 'Temporary',
            request_type: 'Corrective',
            equipment_id: IDS.workstation,
        });
        const rid = created.body.data.id;

        expect((await api().delete(`/api/requests/${rid}`).set(auth(tech1))).status).toBe(403);
        expect((await api().delete(`/api/requests/${rid}`).set(auth(manager))).status).toBe(200);

        const row = await db.query('SELECT deleted_at FROM maintenance_requests WHERE id = $1', [rid]);
        expect(row.rows[0].deleted_at).not.toBeNull();
    });
});
