import express from 'express';
import mysql from 'mysql2/promise';
import cors from 'cors';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(join(__dirname, 'public')));

// ── Active connection pool ──────────────────────────────────────
let pool = null;
let currentConfig = null;

// ── Connect ─────────────────────────────────────────────────────
app.post('/api/connect', async (req, res) => {
    try {
        const { host, port, user, password, database } = req.body;
        if (pool) { await pool.end(); pool = null; }

        pool = mysql.createPool({
            host: host || process.env.MYSQL_HOST || 'localhost',
            port: parseInt(port) || parseInt(process.env.MYSQL_PORT) || 3306,
            user: user || process.env.MYSQL_USER || 'root',
            password: password ?? process.env.MYSQL_PASSWORD ?? '',
            database: database || process.env.MYSQL_DATABASE || undefined,
            waitForConnections: true,
            connectionLimit: 5,
            ssl: { rejectUnauthorized: false },
        });

        const conn = await pool.getConnection();
        await conn.ping();
        conn.release();

        currentConfig = { host, port, user, database };
        res.json({ success: true, message: `Connected to ${host}:${port || 3306}` });
    } catch (err) {
        pool = null;
        currentConfig = null;
        res.status(500).json({ success: false, error: err.message });
    }
});

// ── Disconnect ──────────────────────────────────────────────────
app.post('/api/disconnect', async (_req, res) => {
    try {
        if (pool) { await pool.end(); pool = null; currentConfig = null; }
        res.json({ success: true, message: 'Disconnected' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ── Status ──────────────────────────────────────────────────────
app.get('/api/status', (_req, res) => {
    res.json({ connected: pool !== null, config: currentConfig });
});

// ── Execute SQL ─────────────────────────────────────────────────
app.post('/api/query', async (req, res) => {
    if (!pool) return res.status(400).json({ success: false, error: 'Not connected.' });

    const { sql } = req.body;
    if (!sql?.trim()) return res.status(400).json({ success: false, error: 'Empty query.' });

    const start = Date.now();
    try {
        const [rows, fields] = await pool.query(sql);
        const duration = Date.now() - start;

        if (Array.isArray(rows)) {
            res.json({
                success: true, type: 'result',
                columns: fields ? fields.map(f => ({ name: f.name, type: f.type })) : [],
                rows, rowCount: rows.length, duration,
            });
        } else {
            res.json({
                success: true, type: 'status',
                affectedRows: rows.affectedRows, insertId: rows.insertId,
                message: rows.info || `Query OK, ${rows.affectedRows} row(s) affected`,
                duration,
            });
        }
    } catch (err) {
        res.status(400).json({ success: false, error: err.message, errno: err.errno, sqlState: err.sqlState });
    }
});

// ── Schema endpoints ────────────────────────────────────────────
app.get('/api/databases', async (_req, res) => {
    if (!pool) return res.status(400).json({ success: false, error: 'Not connected.' });
    try {
        const [rows] = await pool.query('SHOW DATABASES');
        res.json({ success: true, databases: rows.map(r => Object.values(r)[0]) });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

app.get('/api/databases/:db/tables', async (req, res) => {
    if (!pool) return res.status(400).json({ success: false, error: 'Not connected.' });
    try {
        const [rows] = await pool.query(`SHOW TABLES FROM \`${req.params.db}\``);
        res.json({ success: true, tables: rows.map(r => Object.values(r)[0]) });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

app.get('/api/databases/:db/tables/:table', async (req, res) => {
    if (!pool) return res.status(400).json({ success: false, error: 'Not connected.' });
    try {
        const [columns] = await pool.query(`SHOW COLUMNS FROM \`${req.params.db}\`.\`${req.params.table}\``);
        res.json({ success: true, columns });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

app.post('/api/use/:db', async (req, res) => {
    if (!pool) return res.status(400).json({ success: false, error: 'Not connected.' });
    try {
        await pool.query(`USE \`${req.params.db}\``);
        if (currentConfig) currentConfig.database = req.params.db;
        res.json({ success: true, message: `Using database: ${req.params.db}` });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// ── Fallback ────────────────────────────────────────────────────
app.use((_req, res) => res.sendFile(join(__dirname, 'public', 'index.html')));

// ── Start ───────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`\n  🗄️  SQL Workbench Server`);
    console.log(`  ➜  http://localhost:${PORT}`);
    console.log(`  ➜  Ready to connect to MySQL\n`);
});
