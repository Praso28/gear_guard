const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const db = require('./config/database');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');
const { errorHandler, notFound } = require('./middleware/errorHandler');

// Import routes
const authRoutes = require('./routes/auth');
const equipmentRoutes = require('./routes/equipment');
const teamRoutes = require('./routes/teams');
const requestRoutes = require('./routes/requests');

const app = express();

// Render (and most PaaS hosts) sit behind one proxy hop
app.set('trust proxy', 1);
app.disable('x-powered-by');

// ============================================================================
// MIDDLEWARE
// ============================================================================

// Security headers. CSP is off because Swagger UI and the exported Next.js
// pages rely on inline scripts.
app.use(helmet({ contentSecurityPolicy: false }));

// CORS configuration - support multiple origins for production
const corsOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean)
    : ['http://localhost:3000'];

const isAllowedOrigin = (origin, req) => {
    // No Origin header: curl, server-to-server, same-origin GET
    if (!origin) return true;
    // Same origin: the exported frontend served by this app
    if (origin === `${req.protocol}://${req.get('host')}`) return true;
    return corsOrigins.includes(origin) || corsOrigins.includes('*');
};

app.use(
    cors((req, callback) => {
        const origin = req.header('Origin');
        if (isAllowedOrigin(origin, req)) {
            return callback(null, { origin: true, credentials: true });
        }
        const error = new Error('Not allowed by CORS');
        error.statusCode = 403;
        return callback(error);
    })
);

// Body parser
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging (quiet under tests)
if (process.env.NODE_ENV !== 'test') {
    app.use((req, res, next) => {
        console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
        next();
    });
}

// Brute-force protection for login/register/refresh
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: parseInt(process.env.AUTH_RATE_LIMIT, 10) || 100,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many attempts, please try again later.' },
});

// ============================================================================
// ROUTES
// ============================================================================

// Health check (also verifies the database is reachable)
app.get('/health', async (req, res) => {
    try {
        await db.query('SELECT 1');
        res.json({
            success: true,
            message: 'GearGuard API is running',
            database: 'up',
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        res.status(503).json({
            success: false,
            message: 'Database unavailable',
            database: 'down',
            timestamp: new Date().toISOString(),
        });
    }
});

// API routes
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/equipment', equipmentRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/requests', requestRoutes);

// API Documentation
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// API index
app.get('/api', (req, res) => {
    res.json({
        message: 'Welcome to GearGuard API',
        version: '1.0.0',
        documentation: '/api-docs',
        endpoints: {
            authentication: '/api/auth',
            equipment: '/api/equipment',
            teams: '/api/teams',
            requests: '/api/requests',
        },
    });
});

// ============================================================================
// FRONTEND (single-service deploy)
// ============================================================================

// When the Next.js app has been exported to frontend/out, serve it from the
// same origin as the API so production needs one service and no CORS setup.
const frontendDir = process.env.FRONTEND_DIR || path.join(__dirname, '../../frontend/out');

if (fs.existsSync(path.join(frontendDir, 'index.html'))) {
    app.use(express.static(frontendDir, { extensions: ['html'] }));

    // Dynamic route exported as a single page; the client router reads the id
    app.get(['/equipment/:id', '/equipment/:id/'], (req, res) => {
        res.sendFile(path.join(frontendDir, 'equipment', '[id]', 'index.html'));
    });

    // Unknown page (not API) -> the exported 404 page
    app.use((req, res, next) => {
        if (req.method === 'GET' && !req.path.startsWith('/api') && req.accepts('html')) {
            return res.status(404).sendFile(path.join(frontendDir, '404.html'));
        }
        return next();
    });
} else {
    app.get('/', (req, res) => res.redirect('/api'));
}

// ============================================================================
// ERROR HANDLING
// ============================================================================

// 404 handler
app.use(notFound);

// Global error handler
app.use(errorHandler);

module.exports = app;
