# 🗄️ SQL Workbench

**Web-Based Remote MySQL Query Environment**

A browser-based SQL development environment connected to a remote MySQL server. Write SQL queries, execute them, and visualize results — all from your browser, no local installation needed.

---

## ✨ Features

- **Monaco SQL Editor** — VS Code-quality editor with syntax highlighting
- **Query Execution** — Run any MySQL command, see results instantly
- **Schema Explorer** — Browse databases, tables, and columns
- **Results Table** — Clean tabular output with row counts & timing
- **Remote MySQL** — Connect to any MySQL server from anywhere
- **Dark Theme** — Professional, modern UI
- **Keyboard Shortcut** — Ctrl+Enter to execute queries

## 🛠️ Tech Stack

| Component | Technology |
|-----------|-----------|
| Frontend | HTML, CSS, JavaScript |
| Editor | Monaco Editor |
| Backend | Node.js, Express.js |
| Database | MySQL |

## 🚀 Quick Start

### Local Development
```bash
npm install
npm run dev
```
Open http://localhost:3000

### Environment Variables
Create a `.env` file:
```env
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=
PORT=3000
```

## 📁 Project Structure
```
sql-workbench/
├── server.js              # Express + MySQL API
├── package.json
├── .env                   # Config (not committed)
└── public/
    ├── index.html         # Connection modal + IDE layout
    ├── css/styles.css     # Dark theme
    └── js/app.js          # Application logic
```

## 📊 Supported SQL Operations

SELECT, INSERT, UPDATE, DELETE, CREATE TABLE, ALTER TABLE, DROP TABLE, JOIN, GROUP BY, HAVING, UNION, Subqueries, Views, Triggers, Procedures, Transactions, and all other MySQL commands.

## 📄 License

MIT
