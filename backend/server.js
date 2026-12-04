require('dotenv').config();
const app = require('./src/app');
const db = require('./src/config/database');
const { initCronJobs, stopCronJobs } = require('./src/jobs/cronJobs');

const PORT = process.env.PORT || 5000;

// Fail fast on missing or placeholder secrets
const checkEnvironment = () => {
    const missing = ['JWT_SECRET', 'JWT_REFRESH_SECRET'].filter((key) => !process.env[key]);
    if (missing.length > 0) {
        console.error(`❌ Missing required environment variables: ${missing.join(', ')}`);
        process.exit(1);
    }
    if (
        process.env.NODE_ENV === 'production' &&
        ['JWT_SECRET', 'JWT_REFRESH_SECRET'].some((key) =>
            process.env[key].includes('change_this')
        )
    ) {
        console.error('❌ JWT secrets still use the placeholder values from .env.example');
        process.exit(1);
    }
};

// Test database connection
const testDatabase = async () => {
    try {
        const result = await db.query('SELECT NOW()');
        console.log('✅ Database connection successful');
        console.log(`   Server time: ${result.rows[0].now}`);
    } catch (error) {
        console.error('❌ Database connection failed:', error.message);
        process.exit(1);
    }
};

let server;

// Start server
const startServer = async () => {
    try {
        checkEnvironment();

        // Test database connection
        await testDatabase();

        // Initialize cron jobs
        initCronJobs();

        // Start HTTP server
        server = app.listen(PORT, () => {
            console.log('');
            console.log('═══════════════════════════════════════════════════════');
            console.log('   🛠️  GEARGUARD - Maintenance Management System');
            console.log('═══════════════════════════════════════════════════════');
            console.log(`   🚀 Server running on port ${PORT}`);
            console.log(`   🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
            console.log(`   📚 API Docs: /api-docs`);
            console.log(`   🏥 Health Check: /health`);
            console.log('═══════════════════════════════════════════════════════');
            console.log('');
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
};

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
    console.error('Unhandled Promise Rejection:', err);
    process.exit(1);
});

// Graceful shutdown: Ctrl+C locally, SIGTERM from the host on redeploy
const shutdown = (signal) => {
    console.log(`\n⏹️  ${signal} received, shutting down...`);
    stopCronJobs();
    const closePool = () =>
        db.pool.end(() => {
            console.log('✅ Database connections closed');
            process.exit(0);
        });
    if (server) {
        server.close(closePool);
    } else {
        closePool();
    }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// Start the server
startServer();
