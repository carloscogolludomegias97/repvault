/**
 * SOLO PARA TESTS (Jest / Node). No importar desde código de la app:
 * depende de better-sqlite3 (módulo nativo de Node) y de `path`.
 *
 * Crea una base de datos SQLite en memoria con el mismo esquema y las mismas
 * migraciones generadas que usa la app.
 */
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'node:path';

import type { AppDatabase } from '../client';
import * as schema from '../schema';

const MIGRATIONS_FOLDER = path.resolve(__dirname, '../../../drizzle');

export interface TestDb {
  db: AppDatabase;
  /** Conexión subyacente, para SQL crudo en aserciones. */
  sqlite: Database.Database;
  close: () => void;
}

export function createTestDb(): TestDb {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');

  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

  return { db, sqlite, close: () => sqlite.close() };
}
