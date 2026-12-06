import { RoutineValidationError, type RoutineInput } from '@/types/routine';
import {
  copyRoutineName,
  normalizeTargetReps,
  parseTargetReps,
  topMuscleGroups,
  validateRoutineInput,
} from '@/utils/routine';

describe('normalizeTargetReps / parseTargetReps', () => {
  it.each([
    ['12', '12'],
    [' 8-10 ', '8-10'],
    ['8 - 10', '8-10'],
    ['08', '8'],
    ['10-10', '10'],
    ['1-999', '1-999'],
  ])('%p -> %p', (raw, expected) => {
    expect(normalizeTargetReps(raw)).toBe(expected);
  });

  it.each(['', '0', '10-8', 'abc', '8-', '-8', '1000', '8-10-12', '8.5', '0-5'])('%p es inválido', (raw) => {
    expect(normalizeTargetReps(raw)).toBeNull();
  });

  it('devuelve el rango numérico', () => {
    expect(parseTargetReps('8-10')).toEqual({ min: 8, max: 10 });
    expect(parseTargetReps('12')).toEqual({ min: 12, max: 12 });
  });
});

describe('topMuscleGroups', () => {
  it('ordena por frecuencia y, a igualdad, por primera aparición; máximo 3', () => {
    expect(topMuscleGroups(['chest', 'legs', 'legs', 'arms', 'back', 'back'])).toEqual([
      'legs',
      'back',
      'chest',
    ]);
    expect(topMuscleGroups([])).toEqual([]);
    expect(topMuscleGroups(['core', 'core'], 1)).toEqual(['core']);
  });
});

describe('copyRoutineName', () => {
  it('añade el sufijo', () => {
    expect(copyRoutineName(' Pierna ')).toBe('Pierna (copia)');
  });
});

describe('validateRoutineInput', () => {
  const base = (): RoutineInput => ({
    name: '  Pierna ',
    description: '  ',
    exercises: [
      { exerciseId: 'a', targetSets: 4, targetReps: '8 - 10', restSeconds: 120, notes: ' lento ' },
      { exerciseId: 'b', targetSets: 3, targetReps: '12', restSeconds: 0 },
    ],
  });

  it('normaliza textos, orden y valores por defecto', () => {
    expect(validateRoutineInput(base())).toEqual({
      name: 'Pierna',
      description: null,
      isFromCoach: false,
      exercises: [
        { exerciseId: 'a', orderIndex: 0, targetSets: 4, targetReps: '8-10', restSeconds: 120, notes: 'lento' },
        { exerciseId: 'b', orderIndex: 1, targetSets: 3, targetReps: '12', restSeconds: 0, notes: null },
      ],
    });
  });

  const expectError = (input: RoutineInput, field: string, index: number | null) => {
    try {
      validateRoutineInput(input);
      throw new Error('no lanzó');
    } catch (e) {
      expect(e).toBeInstanceOf(RoutineValidationError);
      expect(e).toMatchObject({ field, exerciseIndex: index });
    }
  };

  it('rechaza entradas inválidas indicando campo y fila', () => {
    expectError({ ...base(), name: ' ' }, 'name', null);
    expectError({ ...base(), exercises: [] }, 'exercises', null);
    const dup = base();
    dup.exercises[1]!.exerciseId = 'a';
    expectError(dup, 'exerciseId', 1);
    for (const targetSets of [0, 21, 2.5]) {
      const b = base();
      b.exercises[0]!.targetSets = targetSets;
      expectError(b, 'targetSets', 0);
    }
    const reps = base();
    reps.exercises[1]!.targetReps = '10-8';
    expectError(reps, 'targetReps', 1);
    for (const restSeconds of [-1, 601, 30.5]) {
      const b = base();
      b.exercises[1]!.restSeconds = restSeconds;
      expectError(b, 'restSeconds', 1);
    }
  });
});
