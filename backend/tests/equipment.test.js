const { api, db, IDS, login, auth, resetDatabase } = require('./helpers');

let manager;
let tech1;

beforeAll(async () => {
    await resetDatabase();
    manager = await login('manager');
    tech1 = await login('tech1');
});
afterAll(() => db.pool.end());

describe('equipment API', () => {
    test('requires authentication', async () => {
        expect((await api().get('/api/equipment')).status).toBe(401);
    });

    test('lists seeded equipment with pagination metadata', async () => {
        const res = await api().get('/api/equipment').set(auth(tech1));
        expect(res.status).toBe(200);
        expect(res.body.data).toHaveLength(6);
        expect(res.body.pagination).toMatchObject({ page: 1, total: 6 });
    });

    test('clamps silly pagination values instead of erroring', async () => {
        const res = await api().get('/api/equipment?page=-3&limit=100000').set(auth(tech1));
        expect(res.status).toBe(200);
        expect(res.body.pagination).toMatchObject({ page: 1, limit: 100 });
    });

    test('searches by name or serial number', async () => {
        const res = await api().get('/api/equipment?search=HAAS').set(auth(tech1));
        expect(res.status).toBe(200);
        expect(res.body.data.map((e) => e.equipment_name)).toEqual(['CNC Machine CM-01']);
    });

    // Regression: the seeded ids are not RFC 4122 v1-v5 UUIDs, and the strict
    // validator used to reject them, breaking every detail page on demo data.
    test('opens a seeded equipment record by id', async () => {
        const res = await api().get(`/api/equipment/${IDS.workstation}`).set(auth(tech1));
        expect(res.status).toBe(200);
        expect(res.body.data.equipment_name).toBe('Dell Workstation WS-01');
    });

    test('rejects a malformed id with 400', async () => {
        const res = await api().get('/api/equipment/not-a-uuid').set(auth(tech1));
        expect(res.status).toBe(400);
    });

    test('returns 404 for an unknown id', async () => {
        const res = await api()
            .get('/api/equipment/00000000-0000-0000-0000-000000000000')
            .set(auth(tech1));
        expect(res.status).toBe(404);
    });

    test('smart button lists the maintenance requests of one machine', async () => {
        const res = await api()
            .get(`/api/equipment/${IDS.cnc}/maintenance-requests`)
            .set(auth(manager));
        expect(res.status).toBe(200);
        expect(JSON.stringify(res.body.data)).toContain('CNC Machine noise');
    });

    test('lists categories', async () => {
        const res = await api().get('/api/equipment/categories').set(auth(tech1));
        expect(res.status).toBe(200);
        expect(res.body.data.length).toBe(4);
    });

    test('only managers can create equipment', async () => {
        const body = {
            equipment_name: 'Forklift FL-01',
            serial_number: 'FL-2026-001',
            default_maintenance_team_id: IDS.mechTeam,
        };
        const denied = await api().post('/api/equipment').set(auth(tech1)).send(body);
        expect(denied.status).toBe(403);

        const created = await api().post('/api/equipment').set(auth(manager)).send(body);
        expect(created.status).toBe(201);
        expect(created.body.data.serial_number).toBe('FL-2026-001');

        const duplicate = await api().post('/api/equipment').set(auth(manager)).send(body);
        expect(duplicate.status).toBe(409);
    });

    test('managers can update and soft-delete equipment', async () => {
        const created = await api().post('/api/equipment').set(auth(manager)).send({
            equipment_name: 'Spare Router',
            serial_number: 'RT-2026-009',
            default_maintenance_team_id: IDS.itTeam,
        });
        const id = created.body.data.id;

        const updated = await api()
            .put(`/api/equipment/${id}`)
            .set(auth(manager))
            .send({ physical_location: 'Rack 4' });
        expect(updated.status).toBe(200);
        expect(updated.body.data.physical_location).toBe('Rack 4');

        const deleted = await api().delete(`/api/equipment/${id}`).set(auth(manager));
        expect(deleted.status).toBe(200);
        const gone = await api().get(`/api/equipment/${id}`).set(auth(manager));
        expect(gone.status).toBe(404);
    });
});
