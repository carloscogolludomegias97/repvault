/**
 * Copia de seguridad en JSON (exportar / importar). Ver docs/ARCHITECTURE.md §14.
 *
 * El módulo se divide en piezas PURAS e inyectables (`buildBackup`, `parseBackup`,
 * `applyBackup`, `backupFileName`) y en envoltorios finos sobre módulos de Expo
 * (`exportBackupToJson`, `pickBackupFile`, `importBackup`).
 *
 * Serialización de fechas: cadenas ISO 8601 en UTC (`Date.toISOString()`). Las columnas
 * `timestamp` de SQLite guardan segundos, así que el viaje de ida y vuelta es exacto.
 */
import type * as DocumentPickerModule from 'expo-document-picker';
import type * as FileSystemModule from 'expo-file-system';
import type * as SharingModule from 'expo-sharing';
import { inArray, sql } from 'drizzle-orm';

import { db as appDb, type AppDatabase } from '@/db/client';
import {
  exercises,
  MUSCLE_GROUPS,
  routineExercises,
  routines,
  workoutSessions,
  workoutSets,
  type MuscleGroup,
} from '@/db/schema';

export const BACKUP_FORMAT_VERSION = 1 as const;

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export interface BackupExercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: string | null;
  coachNotes: string | null;
  videoUrl: string | null;
  isFromCoach: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BackupRoutine {
  id: string;
  name: string;
  description: string | null;
  isFromCoach: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BackupRoutineExercise {
  id: string;
  routineId: string;
  exerciseId: string;
  orderIndex: number;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  notes: string | null;
}

export interface BackupWorkoutSession {
  id: string;
  routineId: string | null;
  name: string;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number | null;
  notes: string | null;
  syncedToHealth: boolean;
}

export interface BackupWorkoutSet {
  id: string;
  sessionId: string;
  exerciseId: string;
  exerciseOrder: number;
  setNumber: number;
  weightKg: number;
  reps: number;
  rpe: number | null;
  completed: boolean;
}

export interface BackupFile {
  version: typeof BACKUP_FORMAT_VERSION;
  /** ISO 8601 UTC. */
  exportedAt: string;
  data: {
    exercises: BackupExercise[];
    routines: BackupRoutine[];
    routineExercises: BackupRoutineExercise[];
    workoutSessions: BackupWorkoutSession[];
    workoutSets: BackupWorkoutSet[];
  };
}

export interface BackupSummary {
  exercises: number;
  routines: number;
  routineExercises: number;
  workoutSessions: number;
  workoutSets: number;
}

export type ParseBackupResult = { ok: true; backup: BackupFile } | { ok: false; error: string };

export type ExportBackupResult = { uri: string; fileName: string; counts: BackupSummary };

export type PickBackupResult =
  | { status: 'canceled' }
  | { status: 'picked'; backup: BackupFile; summary: BackupSummary; fileName: string }
  | { status: 'error'; error: string };

export type ImportBackupResult =
  | { status: 'imported'; summary: BackupSummary }
  | { status: 'error'; error: string };

// ---------------------------------------------------------------------------
// Utilidades puras
// ---------------------------------------------------------------------------

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** `repvault-backup-YYYY-MM-DD.json` con la fecha LOCAL. */
export function backupFileName(date: Date = new Date()): string {
  return `repvault-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

/** Recuento de filas de una copia. */
export function summarizeBackup(backup: BackupFile): BackupSummary {
  const d = backup.data;
  return {
    exercises: d.exercises.length,
    routines: d.routines.length,
    routineExercises: d.routineExercises.length,
    workoutSessions: d.workoutSessions.length,
    workoutSets: d.workoutSets.length,
  };
}

// ---------------------------------------------------------------------------
// Exportación (lectura de la BD)
// ---------------------------------------------------------------------------

const iso = (d: Date): string => d.toISOString();

export function buildBackup(db: AppDatabase = appDb, now: Date = new Date()): BackupFile {
  const ex = db.select().from(exercises).all();
  const ro = db.select().from(routines).all();
  const re = db.select().from(routineExercises).all();
  const ws = db.select().from(workoutSessions).all();
  const wt = db.select().from(workoutSets).all();

  return {
    version: BACKUP_FORMAT_VERSION,
    exportedAt: iso(now),
    data: {
      exercises: ex.map((r) => ({ ...r, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt) })),
      routines: ro.map((r) => ({ ...r, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt) })),
      routineExercises: re.map((r) => ({ ...r })),
      workoutSessions: ws.map((r) => ({
        ...r,
        startedAt: iso(r.startedAt),
        endedAt: r.endedAt ? iso(r.endedAt) : null,
      })),
      workoutSets: wt.map((r) => ({ ...r })),
    },
  };
}

// ---------------------------------------------------------------------------
// Validación (a mano, sin librerías)
// ---------------------------------------------------------------------------

/** Filas por INSERT: máx. ~9 columnas x 50 = 450 variables (límite SQLite clásico: 999). */
const CHUNK_SIZE = 50;

class ValidationError extends Error {}

type Row = Record<string, unknown>;

function fail(table: string, index: number, message: string): never {
  throw new ValidationError(`${table} #${index + 1}: ${message}.`);
}

function isRecord(v: unknown): v is Row {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function reqId(row: Row, key: string, table: string, i: number): string {
  const v = row[key];
  if (typeof v !== 'string' || v.trim() === '') fail(table, i, `"${key}" debe ser un texto no vacío`);
  return v;
}

function reqString(row: Row, key: string, table: string, i: number): string {
  const v = row[key];
  if (typeof v !== 'string') fail(table, i, `"${key}" debe ser texto`);
  return v;
}

function optString(row: Row, key: string, table: string, i: number): string | null {
  const v = row[key];
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string') fail(table, i, `"${key}" debe ser texto o null`);
  return v;
}

function reqBool(row: Row, key: string, table: string, i: number): boolean {
  const v = row[key];
  if (typeof v !== 'boolean') fail(table, i, `"${key}" debe ser verdadero o falso`);
  return v;
}

function reqNumber(row: Row, key: string, table: string, i: number): number {
  const v = row[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(table, i, `"${key}" debe ser un número finito`);
  return v;
}

function reqInt(row: Row, key: string, table: string, i: number): number {
  const v = reqNumber(row, key, table, i);
  if (!Number.isInteger(v)) fail(table, i, `"${key}" debe ser un entero`);
  return v;
}

function optNumber(row: Row, key: string, table: string, i: number): number | null {
  const v = row[key];
  if (v === null || v === undefined) return null;
  return reqNumber(row, key, table, i);
}

function optInt(row: Row, key: string, table: string, i: number): number | null {
  const v = row[key];
  if (v === null || v === undefined) return null;
  return reqInt(row, key, table, i);
}

function reqDate(row: Row, key: string, table: string, i: number): string {
  const v = row[key];
  if (typeof v !== 'string' || !Number.isFinite(Date.parse(v))) {
    fail(table, i, `"${key}" debe ser una fecha ISO 8601 válida`);
  }
  return new Date(v).toISOString();
}

function optDate(row: Row, key: string, table: string, i: number): string | null {
  const v = row[key];
  if (v === null || v === undefined) return null;
  return reqDate(row, key, table, i);
}

function rowsOf(data: Row, key: string): Row[] {
  const v = data[key];
  if (!Array.isArray(v)) throw new ValidationError(`Falta la lista "${key}" en la copia.`);
  return v.map((item, i) => {
    if (!isRecord(item)) fail(key, i, 'la fila no es un objeto');
    return item;
  });
}

function assertUniqueIds(table: string, ids: string[]): void {
  const seen = new Set<string>();
  ids.forEach((id, i) => {
    if (seen.has(id)) fail(table, i, `id duplicado "${id}"`);
    seen.add(id);
  });
}

/** Ids existentes en BD de entre `ids` (consulta por lotes). */
function existingIds(
  db: AppDatabase,
  table: typeof exercises | typeof routines | typeof workoutSessions,
  ids: string[],
): Set<string> {
  const found = new Set<string>();
  for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
    const chunk = ids.slice(i, i + CHUNK_SIZE);
    for (const r of db.select({ id: table.id }).from(table).where(inArray(table.id, chunk)).all()) {
      found.add(r.id);
    }
  }
  return found;
}

function validate(raw: unknown, db: AppDatabase): BackupFile {
  if (!isRecord(raw)) throw new ValidationError('El archivo no tiene el formato de una copia de RepVault.');
  const version = raw.version;
  if (typeof version !== 'number') {
    throw new ValidationError('El archivo no es una copia de RepVault (falta la versión).');
  }
  if (version !== BACKUP_FORMAT_VERSION) {
    throw new ValidationError(
      version > BACKUP_FORMAT_VERSION
        ? `La copia es de una versión más reciente (v${version}) y esta app no puede leerla. Actualiza RepVault.`
        : `Versión de copia no soportada (v${version}).`,
    );
  }
  const exportedAtRaw = raw.exportedAt;
  if (typeof exportedAtRaw !== 'string' || !Number.isFinite(Date.parse(exportedAtRaw))) {
    throw new ValidationError('La copia no tiene una fecha de exportación válida.');
  }
  if (!isRecord(raw.data)) throw new ValidationError('La copia no contiene el apartado "data".');
  const data = raw.data;

  const ex: BackupExercise[] = rowsOf(data, 'exercises').map((r, i) => {
    const t = 'Ejercicio';
    const mg = r.muscleGroup;
    if (typeof mg !== 'string' || !(MUSCLE_GROUPS as readonly string[]).includes(mg)) {
      fail(t, i, '"muscleGroup" no es un grupo muscular válido');
    }
    const name = reqString(r, 'name', t, i);
    if (name.trim() === '') fail(t, i, '"name" no puede estar vacío');
    return {
      id: reqId(r, 'id', t, i),
      name,
      muscleGroup: mg as MuscleGroup,
      equipment: optString(r, 'equipment', t, i),
      coachNotes: optString(r, 'coachNotes', t, i),
      videoUrl: optString(r, 'videoUrl', t, i),
      isFromCoach: reqBool(r, 'isFromCoach', t, i),
      createdAt: reqDate(r, 'createdAt', t, i),
      updatedAt: reqDate(r, 'updatedAt', t, i),
    };
  });

  const ro: BackupRoutine[] = rowsOf(data, 'routines').map((r, i) => {
    const t = 'Rutina';
    const name = reqString(r, 'name', t, i);
    if (name.trim() === '') fail(t, i, '"name" no puede estar vacío');
    return {
      id: reqId(r, 'id', t, i),
      name,
      description: optString(r, 'description', t, i),
      isFromCoach: reqBool(r, 'isFromCoach', t, i),
      createdAt: reqDate(r, 'createdAt', t, i),
      updatedAt: reqDate(r, 'updatedAt', t, i),
    };
  });

  const re: BackupRoutineExercise[] = rowsOf(data, 'routineExercises').map((r, i) => {
    const t = 'Ejercicio de rutina';
    return {
      id: reqId(r, 'id', t, i),
      routineId: reqId(r, 'routineId', t, i),
      exerciseId: reqId(r, 'exerciseId', t, i),
      orderIndex: reqInt(r, 'orderIndex', t, i),
      targetSets: reqInt(r, 'targetSets', t, i),
      targetReps: reqString(r, 'targetReps', t, i),
      restSeconds: reqInt(r, 'restSeconds', t, i),
      notes: optString(r, 'notes', t, i),
    };
  });

  const ws: BackupWorkoutSession[] = rowsOf(data, 'workoutSessions').map((r, i) => {
    const t = 'Sesión';
    return {
      id: reqId(r, 'id', t, i),
      routineId: r.routineId === null || r.routineId === undefined ? null : reqId(r, 'routineId', t, i),
      name: reqString(r, 'name', t, i),
      startedAt: reqDate(r, 'startedAt', t, i),
      endedAt: optDate(r, 'endedAt', t, i),
      durationSeconds: optInt(r, 'durationSeconds', t, i),
      notes: optString(r, 'notes', t, i),
      syncedToHealth: reqBool(r, 'syncedToHealth', t, i),
    };
  });

  const wt: BackupWorkoutSet[] = rowsOf(data, 'workoutSets').map((r, i) => {
    const t = 'Serie';
    return {
      id: reqId(r, 'id', t, i),
      sessionId: reqId(r, 'sessionId', t, i),
      exerciseId: reqId(r, 'exerciseId', t, i),
      exerciseOrder: reqInt(r, 'exerciseOrder', t, i),
      setNumber: reqInt(r, 'setNumber', t, i),
      weightKg: reqNumber(r, 'weightKg', t, i),
      reps: reqInt(r, 'reps', t, i),
      rpe: optNumber(r, 'rpe', t, i),
      completed: reqBool(r, 'completed', t, i),
    };
  });

  assertUniqueIds('Ejercicio', ex.map((r) => r.id));
  assertUniqueIds('Rutina', ro.map((r) => r.id));
  assertUniqueIds('Ejercicio de rutina', re.map((r) => r.id));
  assertUniqueIds('Sesión', ws.map((r) => r.id));
  assertUniqueIds('Serie', wt.map((r) => r.id));

  // Integridad referencial: el padre debe estar en el archivo o ya existir en la BD.
  const fileExercises = new Set(ex.map((r) => r.id));
  const fileRoutines = new Set(ro.map((r) => r.id));
  const fileSessions = new Set(ws.map((r) => r.id));
  const missing = (ids: string[], inFile: Set<string>) => ids.filter((id) => !inFile.has(id));

  const needExercises = [...new Set(missing([...re.map((r) => r.exerciseId), ...wt.map((r) => r.exerciseId)], fileExercises))];
  const needRoutines = [
    ...new Set(
      missing(
        [...re.map((r) => r.routineId), ...ws.flatMap((r) => (r.routineId ? [r.routineId] : []))],
        fileRoutines,
      ),
    ),
  ];
  const needSessions = [...new Set(missing(wt.map((r) => r.sessionId), fileSessions))];

  const dbExercises = existingIds(db, exercises, needExercises);
  const dbRoutines = existingIds(db, routines, needRoutines);
  const dbSessions = existingIds(db, workoutSessions, needSessions);

  re.forEach((r, i) => {
    if (!fileRoutines.has(r.routineId) && !dbRoutines.has(r.routineId)) {
      fail('Ejercicio de rutina', i, `la rutina "${r.routineId}" no existe`);
    }
    if (!fileExercises.has(r.exerciseId) && !dbExercises.has(r.exerciseId)) {
      fail('Ejercicio de rutina', i, `el ejercicio "${r.exerciseId}" no existe`);
    }
  });
  ws.forEach((r, i) => {
    if (r.routineId && !fileRoutines.has(r.routineId) && !dbRoutines.has(r.routineId)) {
      fail('Sesión', i, `la rutina "${r.routineId}" no existe`);
    }
  });
  wt.forEach((r, i) => {
    if (!fileSessions.has(r.sessionId) && !dbSessions.has(r.sessionId)) {
      fail('Serie', i, `la sesión "${r.sessionId}" no existe`);
    }
    if (!fileExercises.has(r.exerciseId) && !dbExercises.has(r.exerciseId)) {
      fail('Serie', i, `el ejercicio "${r.exerciseId}" no existe`);
    }
  });

  return {
    version: BACKUP_FORMAT_VERSION,
    exportedAt: new Date(exportedAtRaw).toISOString(),
    data: { exercises: ex, routines: ro, routineExercises: re, workoutSessions: ws, workoutSets: wt },
  };
}

/** Valida una copia (texto JSON u objeto ya parseado). Nunca lanza. */
export function parseBackup(json: string | unknown, db: AppDatabase = appDb): ParseBackupResult {
  try {
    let raw: unknown = json;
    if (typeof json === 'string') {
      try {
        raw = JSON.parse(json);
      } catch {
        return { ok: false, error: 'El archivo no es un JSON válido.' };
      }
    }
    return { ok: true, backup: validate(raw, db) };
  } catch (e) {
    if (e instanceof ValidationError) return { ok: false, error: e.message };
    return { ok: false, error: 'No se pudo validar la copia de seguridad.' };
  }
}

// ---------------------------------------------------------------------------
// Importación (escritura en la BD)
// ---------------------------------------------------------------------------

function chunks<T>(rows: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) out.push(rows.slice(i, i + CHUNK_SIZE));
  return out;
}

/**
 * Combina la copia con la BD (merge): upsert por `id` en orden seguro para FK, en UNA
 * transacción. No borra nada local. Si algo falla se revierte todo y lanza un `Error`
 * con mensaje en español.
 */
export function applyBackup(backup: BackupFile, db: AppDatabase = appDb): BackupSummary {
  const d = backup.data;
  try {
    db.transaction((tx) => {
      for (const part of chunks(d.exercises)) {
        tx.insert(exercises)
          .values(part.map((r) => ({ ...r, createdAt: new Date(r.createdAt), updatedAt: new Date(r.updatedAt) })))
          .onConflictDoUpdate({
            target: exercises.id,
            set: {
              name: sqlExcluded('name'),
              muscleGroup: sqlExcluded('muscle_group'),
              equipment: sqlExcluded('equipment'),
              coachNotes: sqlExcluded('coach_notes'),
              videoUrl: sqlExcluded('video_url'),
              isFromCoach: sqlExcluded('is_from_coach'),
              createdAt: sqlExcluded('created_at'),
              updatedAt: sqlExcluded('updated_at'),
            },
          })
          .run();
      }
      for (const part of chunks(d.routines)) {
        tx.insert(routines)
          .values(part.map((r) => ({ ...r, createdAt: new Date(r.createdAt), updatedAt: new Date(r.updatedAt) })))
          .onConflictDoUpdate({
            target: routines.id,
            set: {
              name: sqlExcluded('name'),
              description: sqlExcluded('description'),
              isFromCoach: sqlExcluded('is_from_coach'),
              createdAt: sqlExcluded('created_at'),
              updatedAt: sqlExcluded('updated_at'),
            },
          })
          .run();
      }
      // La composición de una rutina del archivo se reemplaza entera: `updateRoutine` regenera los
      // ids de `routine_exercises` en cada edición, así que un upsert por id dejaría las filas locales
      // y las del archivo a la vez (ejercicios duplicados en la rutina). Ver ARCHITECTURE.md §14.2.
      for (const part of chunks(d.routines.map((r) => r.id))) {
        tx.delete(routineExercises).where(inArray(routineExercises.routineId, part)).run();
      }
      for (const part of chunks(d.routineExercises)) {
        tx.insert(routineExercises)
          .values(part)
          .onConflictDoUpdate({
            target: routineExercises.id,
            set: {
              routineId: sqlExcluded('routine_id'),
              exerciseId: sqlExcluded('exercise_id'),
              orderIndex: sqlExcluded('order_index'),
              targetSets: sqlExcluded('target_sets'),
              targetReps: sqlExcluded('target_reps'),
              restSeconds: sqlExcluded('rest_seconds'),
              notes: sqlExcluded('notes'),
            },
          })
          .run();
      }
      for (const part of chunks(d.workoutSessions)) {
        tx.insert(workoutSessions)
          .values(
            part.map((r) => ({
              ...r,
              startedAt: new Date(r.startedAt),
              endedAt: r.endedAt ? new Date(r.endedAt) : null,
            })),
          )
          .onConflictDoUpdate({
            target: workoutSessions.id,
            set: {
              routineId: sqlExcluded('routine_id'),
              name: sqlExcluded('name'),
              startedAt: sqlExcluded('started_at'),
              endedAt: sqlExcluded('ended_at'),
              durationSeconds: sqlExcluded('duration_seconds'),
              notes: sqlExcluded('notes'),
              syncedToHealth: sqlExcluded('synced_to_health'),
            },
          })
          .run();
      }
      for (const part of chunks(d.workoutSets)) {
        tx.insert(workoutSets)
          .values(part)
          .onConflictDoUpdate({
            target: workoutSets.id,
            set: {
              sessionId: sqlExcluded('session_id'),
              exerciseId: sqlExcluded('exercise_id'),
              exerciseOrder: sqlExcluded('exercise_order'),
              setNumber: sqlExcluded('set_number'),
              weightKg: sqlExcluded('weight_kg'),
              reps: sqlExcluded('reps'),
              rpe: sqlExcluded('rpe'),
              completed: sqlExcluded('completed'),
            },
          })
          .run();
      }
    });
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    throw new Error(`No se pudo importar la copia; no se ha modificado ningún dato. (${detail})`);
  }
  return summarizeBackup(backup);
}

// `excluded.<col>` referencia el valor que se intentaba insertar (UPSERT de SQLite).
function sqlExcluded(column: string) {
  return sql.raw(`excluded."${column}"`);
}

// ---------------------------------------------------------------------------
// Envoltorios de Expo
// ---------------------------------------------------------------------------

function messageOf(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

interface BackupNativeModules {
  FileSystem: typeof FileSystemModule;
  DocumentPicker: typeof DocumentPickerModule;
  Sharing: typeof SharingModule;
}

/**
 * Carga perezosa de los módulos nativos. Importarlos arriba haría que un binario compilado
 * sin ellos (Development Build desactualizado) rompiera toda la pestaña Perfil al cargarla;
 * así solo falla la acción de copia de seguridad, con un mensaje que indica cómo arreglarlo.
 */
function loadNativeModules(): BackupNativeModules {
  try {
    /* eslint-disable @typescript-eslint/no-require-imports */
    return {
      FileSystem: require('expo-file-system') as typeof FileSystemModule,
      DocumentPicker: require('expo-document-picker') as typeof DocumentPickerModule,
      Sharing: require('expo-sharing') as typeof SharingModule,
    };
    /* eslint-enable @typescript-eslint/no-require-imports */
  } catch {
    throw new Error(
      'La copia de seguridad no está disponible en esta versión de la app. Vuelve a compilarla (npm run ios / npm run android).',
    );
  }
}

/** Genera la copia, la escribe en la caché y abre el menú de compartir del sistema. */
export async function exportBackupToJson(db: AppDatabase = appDb): Promise<ExportBackupResult> {
  const { FileSystem, Sharing } = loadNativeModules();
  const { File, Paths } = FileSystem;
  const now = new Date();
  const backup = buildBackup(db, now);
  const fileName = backupFileName(now);
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(JSON.stringify(backup, null, 2));

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Compartir archivos no está disponible en este dispositivo.');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Exportar copia de seguridad de RepVault',
    UTI: 'public.json',
  });
  return { uri: file.uri, fileName, counts: summarizeBackup(backup) };
}

/** Selecciona un archivo, lo lee y lo valida SIN modificar la BD. Nunca lanza. */
export async function pickBackupFile(db: AppDatabase = appDb): Promise<PickBackupResult> {
  try {
    const { FileSystem, DocumentPicker } = loadNativeModules();
    const { File } = FileSystem;
    const picked = await DocumentPicker.getDocumentAsync({
      // Android suele clasificar los .json como text/plain u octet-stream: se acepta cualquiera
      // y la validación del contenido decide.
      type: ['application/json', 'text/plain', '*/*'],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || picked.assets.length === 0) return { status: 'canceled' };
    const asset = picked.assets[0];
    const text = await new File(asset.uri).text();
    const parsed = parseBackup(text, db);
    if (!parsed.ok) return { status: 'error', error: parsed.error };
    return {
      status: 'picked',
      backup: parsed.backup,
      summary: summarizeBackup(parsed.backup),
      fileName: asset.name,
    };
  } catch (e) {
    return { status: 'error', error: messageOf(e, 'No se pudo leer el archivo seleccionado.') };
  }
}

/** Aplica una copia ya validada. Nunca lanza. */
export function importBackup(backup: BackupFile, db: AppDatabase = appDb): ImportBackupResult {
  try {
    return { status: 'imported', summary: applyBackup(backup, db) };
  } catch (e) {
    return { status: 'error', error: messageOf(e, 'No se pudo importar la copia.') };
  }
}
