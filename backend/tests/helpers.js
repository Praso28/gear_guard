const request = require('supertest');
const app = require('../src/app');
const db = require('../src/config/database');
const { resetDatabase } = require('../src/db/setup');

// Seeded fixtures (database/seed.sql); every seeded user's password is password123
const IDS = {
    manager: 'd7a3e4f0-1234-4567-89ab-111111111111',
    tech1: 'd7a3e4f0-1234-4567-89ab-222222222222', // IT Support lead
    tech2: 'd7a3e4f0-1234-4567-89ab-333333333333', // IT Support + Electrical
    tech3: 'd7a3e4f0-1234-4567-89ab-444444444444', // Mechanical lead + Electrical
    user1: 'd7a3e4f0-1234-4567-89ab-555555555555', // no team
    itTeam: 'b1b1b1b1-1111-1111-1111-111111111111',
    mechTeam: 'b1b1b1b1-2222-2222-2222-222222222222',
    workstation: 'e1e1e1e1-1111-1111-1111-111111111111', // IT team equipment
    cnc: 'e1e1e1e1-4444-4444-4444-444444444444', // Mechanical team equipment
    workstationRequest: 'b1b1b1b1-1111-1111-1111-111111111111', // New, IT team
    cncRequest: 'b1b1b1b1-2222-2222-2222-222222222222', // New, Mechanical team
};

const EMAILS = {
    manager: 'manager@gearguard.com',
    tech1: 'tech1@gearguard.com',
    tech2: 'tech2@gearguard.com',
    tech3: 'tech3@gearguard.com',
    user1: 'user1@gearguard.com',
};

const api = () => request(app);

const login = async (who) => {
    const res = await api()
        .post('/api/auth/login')
        .send({ email: EMAILS[who], password: 'password123' });
    if (res.status !== 200) {
        throw new Error(`Login as ${who} failed: ${res.status} ${JSON.stringify(res.body)}`);
    }
    return res.body.data.accessToken;
};

const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { app, api, db, IDS, EMAILS, login, auth, resetDatabase };
