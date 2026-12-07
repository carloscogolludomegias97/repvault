/** @jest-environment node */
import { createExercise } from '@/db/repositories/exerciseRepository';
import { workoutSessions, workoutSets } from '@/db/schema';
import { createTestDb, type TestDb } from '@/db/testing/createTestDb';
import { createExerciseStore } from '@/store/useExerciseStore';

describe('createExerciseStore', () => {
  let testDb: TestDb;
  let store: ReturnType<typeof createExerciseStore>;
  const state = () => store.getState();
  const names = () => state().exercises.map((e) => e.name);

  beforeEach(() => {
    testDb = createTestDb();
    store = createExerciseStore(testDb.db);
    createExercise({ name: 'Sentadilla', muscleGroup: 'legs', isFromCoach: true }, testDb.db);
    createExercise({ name: 'Zancada', muscleGroup: 'legs', isFromCoach: false }, testDb.db);
    createExercise({ name: 'Press banca', muscleGroup: 'chest', isFromCoach: true }, testDb.db);
  });

  afterEach(() => {
    testDb.close();
  });

  it('arranca vacío y sin filtros', () => {
    expect(state().exercises).toEqual([]);
    expect(state().filters).toEqual({ search: '', muscleGroup: null, onlyCoach: false });
    expect(state().isLoading).toBe(false);
    expect(state().error).toBeNull();
  });

  it('loadExercises carga la biblioteca ordenada', () => {
    state().loadExercises();

    expect(names()).toEqual(['Press banca', 'Sentadilla', 'Zancada']);
    expect(state().isLoading).toBe(false);
    expect(state().error).toBeNull();
  });

  it('setSearch vuelve a consultar con el texto buscado', () => {
    state().loadExercises();
    state().setSearch('SENT');

    expect(state().filters.search).toBe('SENT');
    expect(names()).toEqual(['Sentadilla']);
  });

  it('setMuscleGroup filtra por grupo y admite null para quitarlo', () => {
    state().loadExercises();
    state().setMuscleGroup('legs');
    expect(names()).toEqual(['Sentadilla', 'Zancada']);

    state().setMuscleGroup(null);
    expect(names()).toEqual(['Press banca', 'Sentadilla', 'Zancada']);
  });

  it('toggleOnlyCoach alterna el filtro y vuelve a consultar', () => {
    state().loadExercises();

    state().toggleOnlyCoach();
    expect(state().filters.onlyCoach).toBe(true);
    expect(names()).toEqual(['Press banca', 'Sentadilla']);

    state().toggleOnlyCoach();
    expect(state().filters.onlyCoach).toBe(false);
    expect(names()).toHaveLength(3);
  });

  it('combina filtros al mismo tiempo', () => {
    state().loadExercises();
    state().setMuscleGroup('legs');
    state().toggleOnlyCoach();

    expect(names()).toEqual(['Sentadilla']);
  });

  it('createExercise devuelve el ejercicio y refresca la lista', () => {
    state().loadExercises();

    const created = state().createExercise({ name: 'Dominadas', muscleGroup: 'back' });

    expect(created?.name).toBe('Dominadas');
    expect(names()).toContain('Dominadas');
    expect(state().error).toBeNull();
  });

  it('createExercise con nombre vacío guarda error y no cambia la lista', () => {
    state().loadExercises();

    const created = state().createExercise({ name: '  ', muscleGroup: 'back' });

    expect(created).toBeUndefined();
    expect(state().error).toBe('El nombre es obligatorio.');
    expect(names()).toHaveLength(3);
  });

  it('updateExercise refresca la lista con los cambios', () => {
    state().loadExercises();
    const sentadilla = state().exercises.find((e) => e.name === 'Sentadilla')!;

    const updated = state().updateExercise(sentadilla.id, { name: 'Sentadilla goblet' });

    expect(updated?.name).toBe('Sentadilla goblet');
    expect(names()).toContain('Sentadilla goblet');
    expect(names()).not.toContain('Sentadilla');
  });

  it('updateExercise con nombre vacío guarda error', () => {
    state().loadExercises();
    const sentadilla = state().exercises.find((e) => e.name === 'Sentadilla')!;

    expect(state().updateExercise(sentadilla.id, { name: '' })).toBeUndefined();
    expect(state().error).toBe('El nombre es obligatorio.');
  });

  it('deleteExercise borra, refresca la lista y devuelve true', () => {
    state().loadExercises();
    const zancada = state().exercises.find((e) => e.name === 'Zancada')!;

    expect(state().deleteExercise(zancada.id)).toBe(true);
    expect(names()).toEqual(['Press banca', 'Sentadilla']);
    expect(state().error).toBeNull();
  });

  it('deleteExercise devuelve false si el ejercicio no existe', () => {
    state().loadExercises();

    expect(state().deleteExercise('no-existe')).toBe(false);
    expect(state().error).toBeNull();
  });

  it('deleteExercise con series registradas guarda error y conserva el ejercicio', () => {
    state().loadExercises();
    const sentadilla = state().exercises.find((e) => e.name === 'Sentadilla')!;
    const session = testDb.db.insert(workoutSessions).values({ name: 'Piernas' }).returning().get();
    testDb.db
      .insert(workoutSets)
      .values({ sessionId: session.id, exerciseId: sentadilla.id, setNumber: 1, weightKg: 80, reps: 8 })
      .run();

    expect(state().deleteExercise(sentadilla.id)).toBe(false);
    expect(state().error).toContain('series registradas');
    expect(names()).toContain('Sentadilla');
  });

  it('clearError limpia el error', () => {
    state().createExercise({ name: '', muscleGroup: 'back' });
    expect(state().error).not.toBeNull();

    state().clearError();

    expect(state().error).toBeNull();
  });

  it('reset vuelve al estado inicial', () => {
    state().loadExercises();
    state().setSearch('press');
    state().toggleOnlyCoach();
    state().createExercise({ name: '', muscleGroup: 'back' });

    state().reset();

    expect(state().exercises).toEqual([]);
    expect(state().filters).toEqual({ search: '', muscleGroup: null, onlyCoach: false });
    expect(state().error).toBeNull();
    expect(state().isLoading).toBe(false);
  });
});
