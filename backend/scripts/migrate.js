// Idempotent: initializes an empty database and never touches existing data.
// Runs before every production start (see render.yaml).
require('dotenv').config();
const db = require('../src/config/database');
const { migrate } = require('../src/db/setup');

migrate({ seed: process.env.SEED_DEMO_DATA !== 'false' })
    .then(async (result) => {
        console.log(
            result.created
                ? `✅ Database initialized${result.seeded ? ' with demo data' : ''}`
                : '✅ Database already initialized, nothing to do'
        );
        await db.pool.end();
    })
    .catch(async (error) => {
        console.error('❌ Migration failed:', error.message);
        await db.pool.end();
        process.exit(1);
    });
