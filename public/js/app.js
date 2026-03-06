/* ══════════════════════════════════════════════════════════════════
   SQL Workbench — Application Logic
   ════════════════════════════════════════════════════════════════ */

const API = '';   // same-origin; change if backend runs on a different port

// ── DOM References ──────────────────────────────────────────────
const $ = (s) => document.querySelector(s);
const connectModal = $('#connectModal');
const connectForm = $('#connectForm');
const connectBtn = $('#connectBtn');
const connectError = $('#connectError');
const appEl = $('#app');
const connectionBadge = $('#connectionBadge');
const connectionInfo = $('#connectionInfo');
const schemaTree = $('#schemaTree');
const resultsContent = $('#resultsContent');
const resultsLabel = $('#resultsLabel');
const resultsMeta = $('#resultsMeta');
const statusLeft = $('#statusLeft');
const statusRight = $('#statusRight');

let editor = null;    // Monaco editor instance
let currentDb = null; // currently selected database

// ── Initialise Monaco ───────────────────────────────────────────
require.config({
    paths: { vs: 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.47.0/min/vs' },
});

require(['vs/editor/editor.main'], () => {
    // Define a dark theme matching our UI
    monaco.editor.defineTheme('sqlDark', {
        base: 'vs-dark',
        inherit: true,
        rules: [
            { token: 'keyword', foreground: '6c5ce7', fontStyle: 'bold' },
            { token: 'string', foreground: '00d68f' },
            { token: 'number', foreground: 'ffc542' },
            { token: 'comment', foreground: '5a5a70', fontStyle: 'italic' },
            { token: 'operator', foreground: 'ff4d6a' },
            { token: 'predefined', foreground: '5b8def' },
        ],
        colors: {
            'editor.background': '#16161c',
            'editor.lineHighlightBackground': '#1c1c26',
            'editorCursor.foreground': '#6c5ce7',
            'editor.selectionBackground': '#32324a',
            'editorLineNumber.foreground': '#3a3a4e',
        },
    });

    editor = monaco.editor.create($('#editor'), {
        value: [
            '-- Welcome to SQL Workbench',
            '-- Write your SQL queries here and press Ctrl+Enter to run',
            '',
            'SHOW DATABASES;',
            '',
        ].join('\n'),
        language: 'sql',
        theme: 'sqlDark',
        fontSize: 14,
        fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
        minimap: { enabled: false },
        lineNumbers: 'on',
        scrollBeyondLastLine: false,
        automaticLayout: true,
        padding: { top: 12 },
        suggestOnTriggerCharacters: true,
        wordWrap: 'on',
        tabSize: 2,
    });

    // Ctrl+Enter to run query
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
        runQuery();
    });
});

// ── Connection ──────────────────────────────────────────────────
connectForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    connectError.style.display = 'none';
    connectBtn.querySelector('.btn-text').style.display = 'none';
    connectBtn.querySelector('.btn-loader').style.display = 'inline';
    connectBtn.disabled = true;

    const payload = {
        host: $('#dbHost').value.trim(),
        port: parseInt($('#dbPort').value) || 3306,
        user: $('#dbUser').value.trim(),
        password: $('#dbPass').value,
        database: $('#dbName').value.trim() || undefined,
    };

    try {
        const res = await fetch(`${API}/api/connect`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await res.json();

        if (!data.success) throw new Error(data.error);

        // Success – switch to app
        connectModal.classList.remove('active');
        appEl.style.display = 'grid';

        connectionBadge.classList.add('connected');
        connectionInfo.textContent = `${payload.user}@${payload.host}`;
        currentDb = payload.database || null;
        statusLeft.textContent = `Connected to ${payload.host}:${payload.port}`;

        loadDatabases();
    } catch (err) {
        connectError.textContent = err.message;
        connectError.style.display = 'block';
    } finally {
        connectBtn.querySelector('.btn-text').style.display = 'inline';
        connectBtn.querySelector('.btn-loader').style.display = 'none';
        connectBtn.disabled = false;
    }
});

// Reconnect button
$('#btnNewConn').addEventListener('click', () => {
    connectModal.classList.add('active');
});

// Disconnect button
$('#btnDisconnect').addEventListener('click', async () => {
    await fetch(`${API}/api/disconnect`, { method: 'POST' });
    connectionBadge.classList.remove('connected');
    connectionInfo.textContent = 'Not connected';
    schemaTree.innerHTML = '<p class="sidebar-empty">Connect to a database to browse schema</p>';
    statusLeft.textContent = 'Disconnected';
    connectModal.classList.add('active');
});

// ── Run Query ───────────────────────────────────────────────────
$('#btnRun').addEventListener('click', runQuery);

async function runQuery() {
    const selection = editor.getSelection();
    let sql = editor.getModel().getValueInRange(selection).trim();
    if (!sql) sql = editor.getValue().trim();
    if (!sql) return;

    statusLeft.textContent = 'Executing query...';
    resultsMeta.textContent = '';
    resultsLabel.textContent = 'Results';

    try {
        const res = await fetch(`${API}/api/query`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sql }),
        });
        const data = await res.json();

        if (!data.success) {
            showError(data.error);
            statusLeft.textContent = `Error: ${data.error}`;
            return;
        }

        if (data.type === 'result') {
            showResultsTable(data.columns, data.rows);
            resultsMeta.textContent = `${data.rowCount} row${data.rowCount !== 1 ? 's' : ''} · ${data.duration}ms`;
            statusLeft.textContent = `Query OK · ${data.rowCount} rows returned · ${data.duration}ms`;
        } else {
            showStatusMessage(data.message, true);
            resultsMeta.textContent = `${data.duration}ms`;
            statusLeft.textContent = data.message;
        }

        // Refresh schema if DDL statement
        const upper = sql.toUpperCase();
        if (upper.startsWith('CREATE') || upper.startsWith('DROP') || upper.startsWith('ALTER') || upper.startsWith('USE')) {
            loadDatabases();
        }
    } catch (err) {
        showError(err.message);
        statusLeft.textContent = `Error: ${err.message}`;
    }
}

// Clear editor
$('#btnClear').addEventListener('click', () => {
    editor.setValue('');
    editor.focus();
});

// ── Results Rendering ───────────────────────────────────────────
function showResultsTable(columns, rows) {
    if (rows.length === 0) {
        resultsContent.innerHTML = `
      <div class="status-result success">
        <span class="status-icon">✅</span>
        <span>Query executed successfully — 0 rows returned</span>
      </div>`;
        return;
    }

    const cols = columns.length > 0
        ? columns.map((c) => c.name)
        : Object.keys(rows[0]);

    let html = '<table class="results-table"><thead><tr>';
    html += '<th>#</th>';
    cols.forEach((c) => { html += `<th>${esc(c)}</th>`; });
    html += '</tr></thead><tbody>';

    rows.forEach((row, i) => {
        html += '<tr>';
        html += `<td style="color:var(--text-muted)">${i + 1}</td>`;
        cols.forEach((c) => {
            const val = row[c];
            if (val === null || val === undefined) {
                html += `<td><span class="null-val">NULL</span></td>`;
            } else {
                html += `<td>${esc(String(val))}</td>`;
            }
        });
        html += '</tr>';
    });

    html += '</tbody></table>';
    resultsContent.innerHTML = html;
}

function showStatusMessage(msg, success) {
    resultsContent.innerHTML = `
    <div class="status-result ${success ? 'success' : 'error'}">
      <span class="status-icon">${success ? '✅' : '❌'}</span>
      <span>${esc(msg)}</span>
    </div>`;
}

function showError(msg) {
    resultsContent.innerHTML = `
    <div class="status-result error">
      <span class="status-icon">❌</span>
      <span>${esc(msg)}</span>
    </div>`;
}

// ── Schema Explorer ─────────────────────────────────────────────
$('#btnRefreshSchema').addEventListener('click', loadDatabases);

async function loadDatabases() {
    try {
        const res = await fetch(`${API}/api/databases`);
        const data = await res.json();
        if (!data.success) return;

        let html = '';
        data.databases.forEach((db) => {
            html += `
        <div class="db-item" data-db="${esc(db)}">
          <div class="db-header" onclick="toggleDb(this, '${esc(db)}')">
            <span class="arrow">▸</span>
            <span class="db-icon">🗃️</span>
            <span>${esc(db)}</span>
          </div>
          <div class="table-list" id="tables-${esc(db)}"></div>
        </div>`;
        });

        schemaTree.innerHTML = html;
    } catch (err) {
        schemaTree.innerHTML = `<p class="sidebar-empty">Failed to load: ${err.message}</p>`;
    }
}

// Toggle database expansion (global so onclick works)
window.toggleDb = async function (el, db) {
    const arrow = el.querySelector('.arrow');
    const tableList = $(`#tables-${db}`);

    if (tableList.classList.contains('open')) {
        tableList.classList.remove('open');
        arrow.classList.remove('open');
        return;
    }

    arrow.classList.add('open');
    tableList.innerHTML = '<div style="padding:0.5rem 2rem;color:var(--text-muted);font-size:0.75rem;">Loading...</div>';
    tableList.classList.add('open');

    try {
        const res = await fetch(`${API}/api/databases/${db}/tables`);
        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        if (data.tables.length === 0) {
            tableList.innerHTML = '<div style="padding:0.3rem 2rem;color:var(--text-muted);font-size:0.75rem;">No tables</div>';
            return;
        }

        let html = '';
        data.tables.forEach((tbl) => {
            html += `
        <div class="table-item" onclick="event.stopPropagation(); selectTable('${esc(db)}', '${esc(tbl)}')">
          <span class="tbl-icon">📋</span>
          <span>${esc(tbl)}</span>
        </div>
        <div class="col-list" id="cols-${esc(db)}-${esc(tbl)}"></div>`;
        });

        tableList.innerHTML = html;
    } catch (err) {
        tableList.innerHTML = `<div style="padding:0.5rem 2rem;color:var(--red);font-size:0.75rem;">${err.message}</div>`;
    }
};

// Click on table – show columns & insert SELECT query
window.selectTable = async function (db, table) {
    const colList = $(`#cols-${db}-${table}`);

    if (colList && colList.classList.contains('open')) {
        colList.classList.remove('open');
        return;
    }

    // Load columns
    if (colList) {
        colList.innerHTML = '<div style="padding:0.2rem 3rem;color:var(--text-muted);font-size:0.7rem;">Loading...</div>';
        colList.classList.add('open');

        try {
            const res = await fetch(`${API}/api/databases/${db}/tables/${table}`);
            const data = await res.json();
            if (!data.success) throw new Error(data.error);

            let html = '';
            data.columns.forEach((col) => {
                const keyBadge = col.Key === 'PRI' ? ' <span class="col-key">🔑</span>' : '';
                html += `
          <div class="col-item">
            <span>${esc(col.Field)}</span>
            <span class="col-type">${esc(col.Type)}</span>
            ${keyBadge}
          </div>`;
            });
            colList.innerHTML = html;
        } catch (err) {
            colList.innerHTML = `<div style="padding:0.2rem 3rem;color:var(--red);font-size:0.7rem;">${err.message}</div>`;
        }
    }

    // Insert SELECT * query
    const query = `SELECT * FROM \`${db}\`.\`${table}\` LIMIT 100;`;
    editor.setValue(query);
    editor.focus();
};

// ── Sidebar Resize ──────────────────────────────────────────────
const sidebar = $('#sidebar');
const handle = $('#resizeHandle');
let isResizing = false;

handle.addEventListener('mousedown', (e) => {
    isResizing = true;
    handle.classList.add('active');
    document.addEventListener('mousemove', onResize);
    document.addEventListener('mouseup', stopResize);
});

function onResize(e) {
    if (!isResizing) return;
    const newW = Math.max(140, Math.min(500, e.clientX));
    sidebar.style.width = newW + 'px';
}

function stopResize() {
    isResizing = false;
    handle.classList.remove('active');
    document.removeEventListener('mousemove', onResize);
    document.removeEventListener('mouseup', stopResize);
}

// ── Helpers ─────────────────────────────────────────────────────
function esc(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
}
