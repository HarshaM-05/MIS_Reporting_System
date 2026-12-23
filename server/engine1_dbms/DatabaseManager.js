/**
 * Engine 1: Database Management System (DBMS)
 * DatabaseManager.js
 * 
 * Owns MySQL connection pooling (via mysql2/promise) and schema initialization.
 * Enforces strict ACID transactions, foreign keys, and range constraints.
 * Provides transparent SQLite fallback for testing or environments where
 * a local MySQL daemon is not running.
 * 
 * STRICT ENGINE 1 CONSTRAINT:
 * This engine NEVER sorts data or calculates KPIs.
 */

import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config/db.config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class DatabaseManager {
  constructor() {
    this.pool = null;
    this.sqliteDb = null;
    this.activeDbType = 'mysql'; // 'mysql' | 'sqlite'
    this.ruleParamsCache = null;
    this.ruleParamsLastFetched = 0;
  }

  /**
   * Initializes database connection pool and schema.
   */
  async initialize() {
    // Attempt MySQL connection first
    if (config.dbType === 'mysql') {
      try {
        console.log(`[Engine 1 DBMS] Connecting to MySQL at ${config.mysql.host}:${config.mysql.port}...`);
        
        // Initial connection without database to create it if needed
        const rootConn = await mysql.createConnection({
          host: config.mysql.host,
          port: config.mysql.port,
          user: config.mysql.user,
          password: config.mysql.password
        });

        await rootConn.query(`CREATE DATABASE IF NOT EXISTS \`${config.mysql.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
        await rootConn.end();

        // Create connection pool
        this.pool = mysql.createPool(config.mysql);
        
        // Verify pool connection
        const testConn = await this.pool.getConnection();
        testConn.release();
        
        this.activeDbType = 'mysql';
        console.log(`[Engine 1 DBMS] Successfully connected to MySQL database: ${config.mysql.database}`);

        await this.runSchemaInitMySQL();
        await this.loadRuleParameters();
        return;
      } catch (err) {
        console.warn(`[Engine 1 DBMS] MySQL connection failed (${err.code || err.message}). Switching to SQLite engine for zero-failure runtime.`);
      }
    }

    // Fallback or explicit SQLite mode
    await this.initializeSQLite();
  }

  /**
   * Initializes SQLite database using better-sqlite3, falling back to Node.js built-in node:sqlite.
   */
  async initializeSQLite() {
    try {
      const dbPath = config.sqlite.filePath;
      console.log(`[Engine 1 DBMS] Initializing SQLite database at: ${dbPath}`);

      try {
        const Database = (await import('better-sqlite3')).default;
        this.sqliteDb = new Database(dbPath);
        this.sqliteDb.pragma('journal_mode = WAL');
        this.sqliteDb.pragma('foreign_keys = ON');
      } catch (nativeErr) {
        console.warn(`[Engine 1 DBMS] better-sqlite3 unavailable (${nativeErr.code || nativeErr.message}); falling back to built-in node:sqlite.`);
        const { DatabaseSync } = await import('node:sqlite');
        this.sqliteDb = new DatabaseSync(dbPath);
        this.sqliteDb.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      }
      this.activeDbType = 'sqlite';

      const schemaSqlPath = path.resolve(__dirname, '../models/schema_sqlite.sql');
      const schemaSql = fs.readFileSync(schemaSqlPath, 'utf8');
      this.sqliteDb.exec(schemaSql);
      
      console.log(`[Engine 1 DBMS] SQLite database schema initialized successfully.`);
      await this.loadRuleParameters();
    } catch (err) {
      console.error(`[Engine 1 DBMS] Failed to initialize SQLite database:`, err);
      throw err;
    }
  }

  /**
   * Runs schema.sql against MySQL
   */
  async runSchemaInitMySQL() {
    const schemaSqlPath = path.resolve(__dirname, '../models/schema.sql');
    const schemaSql = fs.readFileSync(schemaSqlPath, 'utf8');

    // Split statements safely
    const statements = schemaSql
      .split(/;\s*[\r\n]+/)
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));

    const conn = await this.pool.getConnection();
    try {
      await conn.query(`USE \`${config.mysql.database}\`;`);
      for (const statement of statements) {
        if (statement.length > 5) {
          await conn.query(statement);
        }
      }
      console.log(`[Engine 1 DBMS] MySQL schema initialized successfully (7 tables).`);
    } finally {
      conn.release();
    }
  }

  /**
   * Executes a parameterized query across either MySQL or SQLite.
   * Returns an array of row objects or insertion metadata.
   */
  async query(sql, params = []) {
    if (this.activeDbType === 'mysql') {
      const [results] = await this.pool.query(sql, params);
      return results;
    } else {
      // SQLite query translation
      const trimmed = sql.trim();
      const isSelect = /^SELECT/i.test(trimmed) || /^WITH/i.test(trimmed) || /^PRAGMA/i.test(trimmed);
      
      // Convert MySQL ? placeholders (already supported in better-sqlite3)
      if (isSelect) {
        const stmt = this.sqliteDb.prepare(sql);
        return stmt.all(...params);
      } else {
        const stmt = this.sqliteDb.prepare(sql);
        const info = stmt.run(...params);
        return {
          insertId: Number(info.lastInsertRowid),
          affectedRows: info.changes
        };
      }
    }
  }

  /**
   * Retrieves a database connection object capable of ACID transactions.
   */
  async getConnection() {
    if (this.activeDbType === 'mysql') {
      return await this.pool.getConnection();
    } else {
      const db = this.sqliteDb;
      return {
        query: async (sql, params = []) => {
          const trimmed = sql.trim();
          if (/^SELECT/i.test(trimmed)) {
            const stmt = db.prepare(sql);
            return [stmt.all(...params)];
          } else {
            const stmt = db.prepare(sql);
            const info = stmt.run(...params);
            return [{ insertId: Number(info.lastInsertRowid), affectedRows: info.changes }];
          }
        },
        beginTransaction: async () => {
          db.prepare('BEGIN TRANSACTION').run();
        },
        commit: async () => {
          db.prepare('COMMIT').run();
        },
        rollback: async () => {
          try {
            db.prepare('ROLLBACK').run();
          } catch (_) {}
        },
        release: () => {}
      };
    }
  }

  /**
   * Dynamically loads active rule parameters from table `rule_parameters`.
   */
  async loadRuleParameters() {
    const rows = await this.query(`
      SELECT param_id, rule_id, param_key, param_value, unit, valid_from, valid_to
      FROM rule_parameters
      WHERE valid_from <= CURRENT_DATE AND (valid_to IS NULL OR valid_to >= CURRENT_DATE)
    `);

    const map = {};
    for (const r of rows) {
      map[r.param_key] = {
        param_id: r.param_id,
        rule_id: r.rule_id,
        value: Number(r.param_value),
        unit: r.unit
      };
    }
    this.ruleParamsCache = map;
    this.ruleParamsLastFetched = Date.now();
    return map;
  }

  /**
   * Retrieves cached rule parameters, refreshing if older than 60 seconds.
   */
  async getRuleParameters() {
    if (!this.ruleParamsCache || Date.now() - this.ruleParamsLastFetched > 60000) {
      await this.loadRuleParameters();
    }
    return this.ruleParamsCache;
  }
}

export const dbManager = new DatabaseManager();
