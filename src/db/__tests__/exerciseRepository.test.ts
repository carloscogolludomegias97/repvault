/** @jest-environment node */
import {
  createExercise,
  deleteExercise,
  ExerciseInUseError,
  ExerciseValidationError,
  getAllExercises,
  getExerciseById,
  updateExercise,
} from '../repositories/exerciseRepository';
import { exercises, workoutSessions, workoutSets } from '../schema';
import { createTestDb, type TestDb } from '../testing/createTestDb';

describe('exerciseRepository', () => {
  let testDb: TestDb;
  const db = () => testDb.db;

  beforeEach(() => {
    testDb = createTestDb();
  });

  afterEach(() => {
    jest.useRealTimers();
    testDb.close();
  });

  describe('createExercise', () => {
    it('aplica valores por defecto', () => {
      const created = createExercise({ name: 'Sentadilla', muscleGroup: 'legs' }, db());

      expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(created.name).toBe('Sentadilla');
      expect(created.muscleGroup).toBe('legs');
      expect(created.equipment).toBeNull();
      expect(created.coachNotes).toBeNull();
      expect(created.videoUrl).toBeNull();
      expect(created.isFromCoach).toBe(true);
      expect(created.createdAt).toBeInstanceOf(Date);
      expect(created.updatedAt).toBeInstanceOf(Date);
    });

    it('recorta espacios del nombre y de los campos opcionales', () => {
      const created = createExercise(
        {
          name: '  Press banca  ',
          muscleGroup: 'chest',
          equipment: '  Barra  ',
          coachNotes: '  Escápulas retraídas  ',
          videoUrl: '  https://www.youtube.com/watch?v=abc  ',
          isFromCoach: false,
        },
        db(),
      );

      expect(created.name).toBe('Press banca');
      expect(created.equipment).toBe('Barra');
      expect(created.coachNotes).toBe('Escápulas retraídas');
      expect(created.videoUrl).toBe('https://www.youtube.com/watch?v=abc');
      expect(created.isFromCoach).toBe(false);
    });

    it('normaliza campos opcionales vacíos o solo con espacios a null', () => {
      const created = createExercise(
        { name: 'Curl', muscleGroup: 'arms', equipment: '   ', coachNotes: '', videoUrl: null },
        db(),
      );

      expect(created.equipment).toBeNull();
      expect(created.coachNotes).toBeNull();
      expect(created.videoUrl).toBeNull();
    });

    it('rechaza un nombre vacío o solo con espacios', () => {
      expect(() => createExercise({ name: '', muscleGroup: 'core' }, db())).toThrow(
        ExerciseValidationError,
      );
      expect(() => createExercise({ name: '   ', muscleGroup: 'core' }, db())).toThrow(
        ExerciseValidationError,
      );
      expect(db().select().from(exercises).all()).toHaveLength(0);
    });
  });

  describe('getExerciseById', () => {
    it('devuelve el ejercicio existente', () => {
      const created = createExercise({ name: 'Plancha', muscleGroup: 'core' }, db());

      expect(getExerciseById(created.id, db())).toEqual(created);
    });

    it('devuelve undefined si el id no existe', () => {
      expect(getExerciseById('no-existe', db())).toBeUndefined();
    });
  });

  describe('getAllExercises', () => {
    beforeEach(() => {
      createExercise({ name: 'Sentadilla', muscleGroup: 'legs', isFromCoach: true }, db());
      createExercise({ name: 'Zancada', muscleGroup: 'legs', isFromCoach: false }, db());
      createExercise({ name: 'press banca', muscleGroup: 'chest', isFromCoach: true }, db());
      createExercise({ name: 'Remo 100% control', muscleGroup: 'back', isFromCoach: true }, db());
      createExercise({ name: 'Curl_martillo', muscleGroup: 'arms', isFromCoach: false }, db());
    });

    const names = (list: { name: string }[]) => list.map((e) => e.name);

    it('devuelve todos los ejercicios ordenados por nombre sin distinguir mayúsculas', () => {
      expect(names(getAllExercises({}, db()))).toEqual([
        'Curl_martillo',
        'press banca',
        'Remo 100% control',
        'Sentadilla',
        'Zancada',
      ]);
    });

    it('filtra por grupo muscular', () => {
      expect(names(getAllExercises({ muscleGroup: 'legs' }, db()))).toEqual(['Sentadilla', 'Zancada']);
    });

    it('busca por texto sin distinguir mayúsculas', () => {
      expect(names(getAllExercises({ search: 'PRESS' }, db()))).toEqual(['press banca']);
    });

    it('busca sin distinguir acentos ni mayúsculas acentuadas', () => {
      createExercise({ name: 'Élevación lateral', muscleGroup: 'shoulders' }, db());
      createExercise({ name: 'Curl de bíceps', muscleGroup: 'arms' }, db());
      expect(names(getAllExercises({ search: 'élev' }, db()))).toEqual(['Élevación lateral']);
      expect(names(getAllExercises({ search: 'elevacion' }, db()))).toEqual(['Élevación lateral']);
      expect(names(getAllExercises({ search: 'BICEPS' }, db()))).toEqual(['Curl de bíceps']);
    });

    it('trata % como carácter literal en la búsqueda', () => {
      // Sin escapar, "%" sería un comodín y devolvería los 5 ejercicios.
      expect(names(getAllExercises({ search: '%' }, db()))).toEqual(['Remo 100% control']);
      expect(names(getAllExercises({ search: '%ol' }, db()))).toEqual([]);
    });

    it('trata _ como carácter literal en la búsqueda', () => {
      expect(names(getAllExercises({ search: '_' }, db()))).toEqual(['Curl_martillo']);
      expect(names(getAllExercises({ search: 'c_rl' }, db()))).toEqual([]);
    });

    it('ignora la búsqueda si solo contiene espacios', () => {
      expect(getAllExercises({ search: '   ' }, db())).toHaveLength(5);
    });

    it('filtra solo los ejercicios de la entrenadora', () => {
      expect(names(getAllExercises({ onlyCoach: true }, db()))).toEqual([
        'press banca',
        'Remo 100% control',
        'Sentadilla',
      ]);
    });

    it('combina filtros con AND', () => {
      expect(
        names(getAllExercises({ muscleGroup: 'legs', onlyCoach: true, search: 'sent' }, db())),
      ).toEqual(['Sentadilla']);
      expect(names(getAllExercises({ muscleGroup: 'legs', onlyCoach: true, search: 'zanc' }, db()))).toEqual(
        [],
      );
    });
  });

  describe('updateExercise', () => {
    it('actualiza los campos indicados y refresca updatedAt', () => {
      const created = createExercise({ name: 'Dominadas', muscleGroup: 'back' }, db());
      // updatedAt se fija con `new Date()` en la capa JS: adelantamos el reloj un minuto.
      jest.useFakeTimers({ now: Date.now() + 60_000 });

      const updated = updateExercise(
        created.id,
        {
          name: '  Dominadas estrictas  ',
          equipment: ' Barra ',
          coachNotes: 'Bajada de 3 segundos',
          videoUrl: null,
          isFromCoach: false,
        },
        db(),
      );

      expect(updated).toBeDefined();
      expect(updated?.name).toBe('Dominadas estrictas');
      expect(updated?.equipment).toBe('Barra');
      expect(updated?.coachNotes).toBe('Bajada de 3 segundos');
      expect(updated?.isFromCoach).toBe(false);
      expect(updated?.muscleGroup).toBe('back');
      expect(updated?.createdAt).toEqual(created.createdAt);
      expect(updated!.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());
      jest.useRealTimers();
    });

    it('normaliza a null los campos opcionales vacíos', () => {
      const created = createExercise(
        { name: 'Burpees', muscleGroup: 'cardio', equipment: 'Ninguno', coachNotes: 'Ritmo' },
        db(),
      );

      const updated = updateExercise(created.id, { equipment: '  ', coachNotes: '' }, db());

      expect(updated?.equipment).toBeNull();
      expect(updated?.coachNotes).toBeNull();
    });

    it('permite cambiar el grupo muscular', () => {
      const created = createExercise({ name: 'Hip thrust', muscleGroup: 'legs' }, db());

      expect(updateExercise(created.id, { muscleGroup: 'full_body' }, db())?.muscleGroup).toBe(
        'full_body',
      );
    });

    it('devuelve undefined si el ejercicio no existe', () => {
      expect(updateExercise('no-existe', { name: 'Nada' }, db())).toBeUndefined();
    });

    it('rechaza un nombre vacío sin modificar el registro', () => {
      const created = createExercise({ name: 'Remo', muscleGroup: 'back' }, db());

      expect(() => updateExercise(created.id, { name: '  ' }, db())).toThrow(ExerciseValidationError);
      expect(getExerciseById(created.id, db())?.name).toBe('Remo');
    });
  });

  describe('deleteExercise', () => {
    it('devuelve true y borra un ejercicio sin series', () => {
      const created = createExercise({ name: 'Extensión de tríceps', muscleGroup: 'arms' }, db());

      expect(deleteExercise(created.id, db())).toBe(true);
      expect(getExerciseById(created.id, db())).toBeUndefined();
    });

    it('devuelve false si el ejercicio no existe', () => {
      expect(deleteExercise('no-existe', db())).toBe(false);
    });

    it('lanza ExerciseInUseError si el ejercicio tiene series registradas', () => {
      const exercise = createExercise({ name: 'Peso muerto', muscleGroup: 'back' }, db());
      const session = db().insert(workoutSessions).values({ name: 'Espalda' }).returning().get();
      db()
        .insert(workoutSets)
        .values({ sessionId: session.id, exerciseId: exercise.id, setNumber: 1, weightKg: 100, reps: 5 })
        .run();

      expect(() => deleteExercise(exercise.id, db())).toThrow(ExerciseInUseError);
      expect(getExerciseById(exercise.id, db())).toBeDefined();
    });
  });
});
