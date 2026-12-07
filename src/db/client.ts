/**
 * Cliente SQLite de la app (expo-sqlite + Drizzle).
 *
 * Los repositorios deben recibir `db: AppDatabase` como parámetro (por defecto `db`)
 * para que los tests puedan inyectar una base de datos en memoria (ver
 * `src/db/testing/createTestDb.ts`).
 */
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { openDatabaseSync } from 'expo-sqlite';

import migrations from '../../drizzle/migrations';
import * as schema from './schema';

export const DATABASE_NAME = 'repvault.db';

/**
 * Tipo de base de datos agnóstico del driver: cualquier Drizzle SQLite síncrono
 * (expo-sqlite en la app, better-sqlite3 en los tests) con el esquema de RepVault.
 */
export type AppDatabase = BaseSQLiteDatabase<'sync', unknown, typeof schema>;

const expoDb = openDatabaseSync(DATABASE_NAME, { enableChangeListener: true });
expoDb.execSync('PRAGMA foreign_keys = ON;');

export const db = drizzle(expoDb, { schema });

/** Aplica las migraciones pendientes de `drizzle/` al arrancar la app. */
export function useDatabaseMigrations(): { success: boolean; error?: Error } {
  return useMigrations(db, migrations);
}
