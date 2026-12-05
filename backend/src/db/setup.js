const fs = require('fs').promises;
const path = require('path');
const db = require('../config/database');

const DATABASE_DIR = process.env.DATABASE_DIR || path.join(__dirname, '../../../database');

const readSql = (file) => fs.readFile(path.join(DATABASE_DIR, file), 'utf8');

/**
 * True when the schema has already been applied.
 */
const isInitialized = async () => {
    const result = await db.query("SELECT to_regclass('public.users') IS NOT NULL AS ready");
    return result.rows[0].ready;
};

/**
 * Drop and recreate every table, then load the demo data.
 * Destructive: only for local setup, tests and the demo reset job.
 */
const resetDatabase = async ({ seed = true } = {}) => {
    await db.query(await readSql('schema.sql'));
    if (seed) {
        await db.query(await readSql('seed.sql'));
    }
};

/**
 * Safe to run on every deploy: creates the schema (and demo data) only when the
 * database is empty, and leaves existing data alone.
 */
const migrate = async ({ seed = true } = {}) => {
    if (await isInitialized()) {
        return { created: false };
    }
    await resetDatabase({ seed });
    return { created: true, seeded: seed };
};

module.exports = { isInitialized, resetDatabase, migrate };
