const { db, IDS, resetDatabase } = require('./helpers');
const { markOverdueRequests, initCronJobs, stopCronJobs } = require('../src/jobs/cronJobs');
const { migrate } = require('../src/db/setup');
const cron = require('node-cron');

beforeAll(() => resetDatabase());
afterAll(() => db.pool.end());

describe('background jobs', () => {
    test('overdue detection flags open requests past their date', async () => {
        await db.query(
            "UPDATE maintenance_requests SET scheduled_date = NOW() - INTERVAL '1 day' WHERE id = $1",
            [IDS.cncRequest]
        );
        const log = jest.spyOn(console, 'log').mockImplementation(() => {});
        await markOverdueRequests();
        log.mockRestore();

        const res = await db.query('SELECT is_overdue FROM maintenance_requests WHERE id = $1', [
            IDS.cncRequest,
        ]);
        expect(res.rows[0].is_overdue).toBe(true);
        const other = await db.query('SELECT is_overdue FROM maintenance_requests WHERE id = $1', [
            IDS.workstationRequest,
        ]);
        expect(other.rows[0].is_overdue).toBe(false);
    });

    test('ENABLE_CRON_JOBS=false schedules nothing', () => {
        const log = jest.spyOn(console, 'log').mockImplementation(() => {});
        const before = cron.getTasks().size;
        initCronJobs();
        expect(cron.getTasks().size).toBe(before);
        log.mockRestore();
    });

    test('enabled jobs are scheduled and can be stopped', () => {
        const log = jest.spyOn(console, 'log').mockImplementation(() => {});
        process.env.ENABLE_CRON_JOBS = 'true';
        try {
            const before = cron.getTasks().size;
            initCronJobs();
            expect(cron.getTasks().size).toBe(before + 3);
        } finally {
            stopCronJobs();
            process.env.ENABLE_CRON_JOBS = 'false';
            log.mockRestore();
        }
    });
});

describe('deploy-time migration', () => {
    test('leaves an initialized database and its data alone', async () => {
        await db.query("UPDATE equipment SET notes = 'keep me' WHERE id = $1", [IDS.workstation]);
        const result = await migrate();
        expect(result.created).toBe(false);
        const row = await db.query('SELECT notes FROM equipment WHERE id = $1', [IDS.workstation]);
        expect(row.rows[0].notes).toBe('keep me');
    });

    test('initializes an empty database with demo data', async () => {
        await db.query('DROP TABLE IF EXISTS users CASCADE');
        const result = await migrate();
        expect(result).toEqual({ created: true, seeded: true });
        const users = await db.query('SELECT COUNT(*)::int AS n FROM users');
        expect(users.rows[0].n).toBe(5);
    });
});
