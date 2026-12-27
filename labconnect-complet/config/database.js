/* ============================================================
   LabConnect – Accès base de données
   Production : MySQL / MariaDB (base « labconnect », via mysql2)
   Tests      : DB_DRIVER=sqlite (SQLite intégré à Node ≥ 22.5)
   Le reste de l'application n'utilise que : query / exec / tx
   avec des requêtes préparées (?) – aucune concaténation de valeurs.
   ============================================================ */
'use strict';

require('./env');   /* charge .env : les scripts (reset-admin, demo, migrate-json) utilisent la même base que le serveur */

const DRIVER = (process.env.DB_DRIVER || 'mysql').toLowerCase() === 'sqlite' ? 'sqlite' : 'mysql';
let impl = null;

async function initSqlite() {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(process.env.DB_FILE || ':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  let chain = Promise.resolve();
  const clean = (p) => (p || []).map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
  const runner = {
    query: async (sql, p) => db.prepare(sql).all(...clean(p)).map((r) => ({ ...r })),
    exec: async (sql, p) => { const r = db.prepare(sql).run(...clean(p)); return { insertId: Number(r.lastInsertRowid), affectedRows: Number(r.changes) }; }
  };
  return {
    ...runner,
    /* une seule connexion : les transactions sont exécutées l'une après l'autre (file d'attente) */
    tx: (fn) => {
      const run = chain.then(async () => { db.exec('BEGIN'); try { const r = await fn(runner); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } });
      chain = run.catch(() => {});
      return run;
    },
    columnExists: async (table, col) => (await runner.query(`PRAGMA table_info(${table})`)).some((c) => c.name === col),
    close: async () => db.close()
  };
}

async function initMysql() {
  const mysql = require('mysql2/promise');
  const name = process.env.DB_NAME || 'labconnect';
  if (!/^[A-Za-z0-9_]+$/.test(name)) throw new Error('DB_NAME invalide');
  const cfg = {
    host: process.env.DB_HOST || 'localhost', port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || ''
  };
  const boot = await mysql.createConnection(cfg);
  await boot.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await boot.end();
  const pool = mysql.createPool({
    ...cfg, database: name, waitForConnections: true, connectionLimit: 10, charset: 'utf8mb4',
    dateStrings: true,      /* DATE / DATETIME renvoyés en chaînes « YYYY-MM-DD [HH:MM:SS] » */
    decimalNumbers: true    /* DECIMAL renvoyés en nombres */
  });
  const wrap = (conn) => ({
    query: async (sql, p) => (await conn.query(sql, p || []))[0],
    exec: async (sql, p) => { const [r] = await conn.query(sql, p || []); return { insertId: r.insertId, affectedRows: r.affectedRows }; }
  });
  const base = wrap(pool);
  return {
    ...base,
    tx: async (fn) => {
      const conn = await pool.getConnection();
      try { await conn.beginTransaction(); const r = await fn(wrap(conn)); await conn.commit(); return r; }
      catch (e) { await conn.rollback(); throw e; }
      finally { conn.release(); }
    },
    columnExists: async (table, col) => (await base.query(
      'SELECT COUNT(*) AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?', [table, col]))[0].c > 0,
    close: async () => pool.end()
  };
}

const db = {
  dialect: DRIVER,
  async init() { if (!impl) impl = DRIVER === 'sqlite' ? await initSqlite() : await initMysql(); return db; },
  query: (sql, p) => impl.query(sql, p),
  exec: (sql, p) => impl.exec(sql, p),
  tx: (fn) => impl.tx(fn),
  columnExists: (t, c) => impl.columnExists(t, c),
  close: async () => { if (impl) { await impl.close(); impl = null; } },
  /* Variante de verrouillage de ligne (MySQL uniquement) pour éviter la sur-réservation */
  forUpdate: DRIVER === 'mysql' ? ' FOR UPDATE' : '',
  isDuplicate: (e) => !!e && (e.errno === 1062 || e.code === 'ER_DUP_ENTRY' || /UNIQUE constraint failed/i.test(e.message || '')),
  isFkError: (e) => !!e && (e.errno === 1451 || e.errno === 1452 || /FOREIGN KEY constraint failed/i.test(e.message || ''))
};
module.exports = db;
