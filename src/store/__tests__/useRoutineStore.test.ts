/** @jest-environment node */
import { createExercise } from '@/db/repositories/exerciseRepository';
import { createRoutine, getRoutineById } from '@/db/repositories/routineRepository';
import type { Exercise } from '@/db/schema';
import { createTestDb, type TestDb } from '@/db/testing/createTestDb';
import { createRoutineStore, getOriginFilter } from '@/store/useRoutineStore';
import { RoutineValidationError, type RoutineInput } from '@/types/routine';

type Store = ReturnType<typeof createRoutineStore>;

describe('createRoutineStore', () => {
  let testDb: TestDb;
  let store: Store;
  let press: Exercise;
  let remo: Exercise;

  const state = () => store.getState();

  const input = (overrides: Partial<RoutineInput> = {}): RoutineInput => ({
    name: 'Tren superior',
    exercises: [{ exerciseId: press.id, targetSets: 3, targetReps: '8-10', restSeconds: 90 }],
    ...overrides,
  });

  /** Rutina creada directamente en BD (sin pasar por el store). */
  const seedRoutine = (overrides: Partial<RoutineInput> = {}) =>
    createRoutine(input(overrides), testDb.db);

  const names = () => state().routines.map((r) => r.name);

  beforeEach(() => {
    testDb = createTestDb();
    store = createRoutineStore(testDb.db);
    press = createExercise({ name: 'Press banca', muscleGroup: 'chest' }, testDb.db);
    remo = createExercise({ name: 'Remo con mancuerna', muscleGroup: 'back' }, testDb.db);
  });

  afterEach(() => {
    testDb.close();
  });

  it('arranca vacío, sin filtros y sin errores', () => {
    expect(state()).toMatchObject({
      routines: [],
      isLoading: false,
      error: null,
      lastValidationError: null,
      filters: { search: '', onlyCoach: false, onlyMine: false },
    });
  });

  describe('loadRoutines', () => {
    it('carga las rutinas de la BD ordenadas por nombre', () => {
      seedRoutine({ name: 'Beta' });
      seedRoutine({ name: 'alfa' });

      state().loadRoutines();

      expect(names()).toEqual(['alfa', 'Beta']);
      expect(state().isLoading).toBe(false);
      expect(state().routines[0]?.exerciseCount).toBe(1);
    });

    it('expone el error si la lectura falla y lo limpia en la siguiente carga correcta', () => {
      testDb.sqlite.exec('DROP TABLE routine_exercises');
      state().loadRoutines();
      expect(state().error).toEqual(expect.any(String));
      expect(state().isLoading).toBe(false);

      testDb.sqlite.exec(`
        CREATE TABLE routine_exercises (
          id TEXT PRIMARY KEY NOT NULL, routine_id TEXT NOT NULL, exercise_id TEXT NOT NULL,
          order_index INTEGER NOT NULL, target_sets INTEGER NOT NULL DEFAULT 3,
          target_reps TEXT NOT NULL DEFAULT '10', rest_seconds INTEGER NOT NULL DEFAULT 90, notes TEXT
        );
      `);
      state().loadRoutines();
      expect(state().error).toBeNull();
    });
  });

  describe('filtros', () => {
    beforeEach(() => {
      seedRoutine({ name: 'Tren superior', isFromCoach: true });
      seedRoutine({ name: 'Mi rutina de piernas', isFromCoach: false });
      seedRoutine({ name: 'Espalda', isFromCoach: false });
      state().loadRoutines();
    });

    it('setSearch filtra por nombre sin distinguir mayúsculas y guarda el texto', () => {
      state().setSearch('PIERNAS');
      expect(state().filters.search).toBe('PIERNAS');
      expect(names()).toEqual(['Mi rutina de piernas']);

      state().setSearch('');
      expect(names()).toHaveLength(3);
    });

    it('setOriginFilter("coach") muestra solo rutinas de la entrenadora', () => {
      state().setOriginFilter('coach');
      expect(getOriginFilter(state().filters)).toBe('coach');
      expect(names()).toEqual(['Tren superior']);
    });

    it('setOriginFilter("mine") muestra solo rutinas propias', () => {
      state().setOriginFilter('mine');
      expect(getOriginFilter(state().filters)).toBe('mine');
      expect(names()).toEqual(['Espalda', 'Mi rutina de piernas']);
    });

    it('setOriginFilter("all") quita el filtro de origen', () => {
      state().setOriginFilter('coach');
      state().setOriginFilter('all');
      expect(getOriginFilter(state().filters)).toBe('all');
      expect(names()).toHaveLength(3);
    });

    it('combina búsqueda y origen', () => {
      state().setOriginFilter('mine');
      state().setSearch('rutina');
      expect(names()).toEqual(['Mi rutina de piernas']);
    });
  });

  describe('escrituras', () => {
    it('createRoutine devuelve la rutina y refresca la lista', () => {
      const created = state().createRoutine(input({ name: 'Nueva' }));

      expect(created?.name).toBe('Nueva');
      expect(names()).toEqual(['Nueva']);
      expect(state().error).toBeNull();
    });

    it('updateRoutine refresca la lista con el nuevo nombre', () => {
      const created = seedRoutine({ name: 'Antes' });
      state().loadRoutines();

      const updated = state().updateRoutine(created.id, input({ name: 'Después', exercises: [{ exerciseId: remo.id, targetSets: 4, targetReps: '12', restSeconds: 60 }] }));

      expect(updated?.name).toBe('Después');
      expect(names()).toEqual(['Después']);
      expect(state().routines[0]?.exerciseCount).toBe(1);
    });

    it('duplicateRoutine crea la copia y la lista la incluye', () => {
      const original = seedRoutine({ name: 'Original', isFromCoach: true });

      const copy = state().duplicateRoutine(original.id);

      expect(copy).toMatchObject({ name: 'Original (copia)', isFromCoach: false });
      expect(names()).toEqual(['Original', 'Original (copia)']);
    });

    it('duplicateRoutine acepta nombre propio', () => {
      const original = seedRoutine({ name: 'Original' });
      expect(state().duplicateRoutine(original.id, 'Variante')?.name).toBe('Variante');
    });

    it('deleteRoutine borra, refresca la lista y devuelve true', () => {
      const a = seedRoutine({ name: 'A' });
      seedRoutine({ name: 'B' });
      state().loadRoutines();

      expect(state().deleteRoutine(a.id)).toBe(true);
      expect(names()).toEqual(['B']);
      expect(getRoutineById(a.id, testDb.db)).toBeUndefined();
    });

    it('deleteRoutine devuelve false si no existe', () => {
      expect(state().deleteRoutine('no-existe')).toBe(false);
    });

    it('un error de validación deja error y lastValidationError (y no crea nada)', () => {
      const result = state().createRoutine(input({ name: '   ' }));

      expect(result).toBeUndefined();
      expect(state().error).toBe('El nombre es obligatorio.');
      expect(state().lastValidationError).toBeInstanceOf(RoutineValidationError);
      expect(state().lastValidationError?.field).toBe('name');
      expect(state().routines).toEqual([]);
      expect(testDb.sqlite.prepare('SELECT COUNT(*) AS n FROM routines').get()).toEqual({ n: 0 });
    });

    it('un error de validación con fila conserva exerciseIndex', () => {
      state().createRoutine(
        input({
          exercises: [
            { exerciseId: press.id, targetSets: 3, targetReps: '10', restSeconds: 90 },
            { exerciseId: remo.id, targetSets: 3, targetReps: 'mal', restSeconds: 90 },
          ],
        }),
      );

      expect(state().lastValidationError).toMatchObject({ field: 'targetReps', exerciseIndex: 1 });
    });

    it('una nueva operación limpia el error anterior', () => {
      state().createRoutine(input({ name: '' }));
      expect(state().error).not.toBeNull();

      state().createRoutine(input({ name: 'Válida' }));
      expect(state().error).toBeNull();
      expect(state().lastValidationError).toBeNull();
    });

    it('updateRoutine y duplicateRoutine de una rutina inexistente devuelven undefined con error', () => {
      expect(state().updateRoutine('no-existe', input())).toBeUndefined();
      expect(state().error).toBe('La rutina ya no existe.');

      expect(state().duplicateRoutine('no-existe')).toBeUndefined();
      expect(state().error).toBe('La rutina ya no existe.');
    });

    it('updateRoutine con validación inválida expone lastValidationError', () => {
      const created = seedRoutine({ name: 'Ok' });

      expect(state().updateRoutine(created.id, input({ exercises: [] }))).toBeUndefined();
      expect(state().lastValidationError?.field).toBe('exercises');
      expect(getRoutineById(created.id, testDb.db)?.name).toBe('Ok');
    });
  });

  describe('clearError y reset', () => {
    it('clearError limpia error y lastValidationError sin tocar la lista', () => {
      seedRoutine({ name: 'Visible' });
      state().loadRoutines();
      state().createRoutine(input({ name: '' }));

      state().clearError();

      expect(state().error).toBeNull();
      expect(state().lastValidationError).toBeNull();
      expect(names()).toEqual(['Visible']);
    });

    it('reset vuelve al estado inicial (lista, filtros y errores)', () => {
      seedRoutine({ name: 'Rutina' });
      state().loadRoutines();
      state().setSearch('ru');
      state().setOriginFilter('mine');
      state().createRoutine(input({ name: '' }));

      state().reset();

      expect(state()).toMatchObject({
        routines: [],
        isLoading: false,
        error: null,
        lastValidationError: null,
        filters: { search: '', onlyCoach: false, onlyMine: false },
      });
    });
  });
});
