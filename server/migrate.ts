import { migrate, pool } from './db.js';
await migrate(); console.log('Database migration complete'); await pool?.end();
