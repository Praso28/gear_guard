const { Pool } = require('pg');
require('dotenv').config();

// Production uses DATABASE_URL (Render provides this automatically)
// Development can use individual DB_* environment variables
// Hosted Postgres (Render, Neon) needs TLS; set DATABASE_SSL=false for a
// local or CI database reached through DATABASE_URL.
const useSsl = process.env.DATABASE_SSL !== 'false';

const poolConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      max: parseInt(process.env.DB_POOL_MAX, 10) || 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    }
  : {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT, 10) || 5432,
      database: process.env.DB_NAME || 'gearguard_db',
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || '',
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    };

const pool = new Pool(poolConfig);

// An idle client can be dropped by the server (serverless Postgres such as
// Neon does this). pg removes the broken client from the pool, so log it and
// keep serving instead of crashing the process.
pool.on('error', (err) => {
  console.error('⚠️  Idle database client error:', err.message);
});

// Helper function for transactions
const transaction = async (callback) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
  transaction,
};
