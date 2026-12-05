// DESTRUCTIVE: drops every table, recreates the schema and loads demo data.
// Use for local development only. Production uses `npm run db:migrate`.
require('dotenv').config();
const db = require('../src/config/database');
const { resetDatabase } = require('../src/db/setup');

if (process.env.NODE_ENV === 'production' && process.env.CONFIRM_RESET !== 'yes') {
    console.error('Refusing to reset a production database. Set CONFIRM_RESET=yes to override.');
    process.exit(1);
}

resetDatabase()
    .then(async () => {
        console.log('✨ Database reset with schema and demo data');
        await db.pool.end();
    })
    .catch(async (error) => {
        console.error('❌ Error setting up database:', error);
        await db.pool.end();
        process.exit(1);
    });
