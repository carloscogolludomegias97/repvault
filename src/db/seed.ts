/**
 * Datos iniciales de la biblioteca de ejercicios (ejemplos realistas en español).
 *
 * `seedIfEmpty` solo inserta si la tabla `exercises` está vacía, así que es seguro
 * llamarlo en cada arranque: a partir del primer lanzamiento no duplica nada.
 */
import { count } from 'drizzle-orm';

import { db as appDb, type AppDatabase } from '@/db/client';
import { createExercise, type CreateExerciseInput } from '@/db/repositories/exerciseRepository';
import { createRoutine } from '@/db/repositories/routineRepository';
import { exercises, routines } from '@/db/schema';
import type { SeedRoutine } from '@/types/routine';

const youtubeSearch = (query: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

export const SEED_EXERCISES: readonly CreateExerciseInput[] = [
  {
    name: 'Sentadilla trasera con barra',
    muscleGroup: 'legs',
    equipment: 'Barra olímpica y rack',
    coachNotes:
      'Técnica: barra apoyada en el trapecio superior, agarre algo más ancho que los hombros y pies a la anchura de cadera. ' +
      'Postura: pecho alto, columna neutra y mirada al frente; activa el core antes de bajar. ' +
      'Tempo: 3 segundos de bajada controlada, pausa breve abajo y subida explosiva sin perder la presión abdominal. ' +
      'Respiración: inspira profundo y mantén el aire durante la repetición (maniobra de Valsalva controlada); espira al terminar. ' +
      'Errores comunes: talones que se levantan, rodillas que colapsan hacia dentro y redondear la lumbar al final del recorrido. ' +
      'Profundidad: baja hasta que la cadera quede a la altura de la rodilla o un poco por debajo, según movilidad.',
    videoUrl: youtubeSearch('sentadilla trasera con barra técnica'),
    isFromCoach: true,
  },
  {
    name: 'Press banca',
    muscleGroup: 'chest',
    equipment: 'Banco plano, barra olímpica y rack de seguridad',
    coachNotes:
      'Técnica: escápulas retraídas y deprimidas, pecho levantado y pies firmes en el suelo. ' +
      'Agarre: un poco más ancho que los hombros; los antebrazos deben quedar verticales en la parte baja. ' +
      'Tempo: bajada de 2-3 segundos hasta rozar el esternón o la línea de los pezones, sin rebote. ' +
      'Respiración: inspira en la bajada y espira al empujar la barra hacia arriba. ' +
      'Errores comunes: despegar los glúteos del banco, codos totalmente abiertos a 90 grados y rebotar la barra en el pecho. ' +
      'Seguridad: usa siempre los topes del rack y, con cargas altas, pide un spotter.',
    videoUrl: youtubeSearch('press banca técnica correcta'),
    isFromCoach: true,
  },
  {
    name: 'Peso muerto rumano',
    muscleGroup: 'back',
    equipment: 'Barra olímpica o mancuernas',
    coachNotes:
      'Técnica: la barra baja rozando las piernas en todo el recorrido; el movimiento parte de la cadera, no de la rodilla. ' +
      'Postura: espalda neutra de principio a fin, costillas abajo y cuello alineado con la columna. ' +
      'Tempo: bajada lenta de 3 segundos y subida controlada apretando glúteos al llegar arriba. ' +
      'Respiración: inspira antes de bajar, mantén la tensión abdominal y espira al completar la subida. ' +
      'Errores comunes: convertirlo en sentadilla con rodillas flexionadas, redondear la lumbar y bajar la barra lejos del cuerpo. ' +
      'Rango: baja hasta notar el estiramiento de isquiotibiales, normalmente a mitad de la espinilla.',
    videoUrl: null,
    isFromCoach: true,
  },
  {
    name: 'Dominadas',
    muscleGroup: 'back',
    equipment: 'Barra fija o de dominadas',
    coachNotes:
      'Técnica: agarre prono algo más ancho que los hombros; inicia cada repetición llevando las escápulas hacia abajo. ' +
      'Postura: pecho hacia la barra, core activo y sin balanceo de piernas. ' +
      'Tempo: 2 segundos de subida, pausa arriba y 3 segundos de bajada controlada hasta extensión completa de brazos. ' +
      'Respiración: espira al subir y vuelve a inspirar durante la bajada. ' +
      'Errores comunes: tirar solo con los brazos, media repetición sin estirar abajo y cabeza que se adelanta. ' +
      'Progresión: si no llegas a 5 repeticiones limpias, usa goma elástica o la opción negativa.',
    videoUrl: youtubeSearch('dominadas técnica progresión'),
    isFromCoach: true,
  },
  {
    name: 'Press militar con mancuernas',
    muscleGroup: 'shoulders',
    equipment: 'Mancuernas y banco con respaldo',
    coachNotes:
      'Técnica: mancuernas a la altura de los hombros con palmas al frente y codos ligeramente por delante del cuerpo. ' +
      'Postura: abdomen y glúteos tensos, sin arquear la lumbar para ganar altura. ' +
      'Tempo: empuje explícito hacia arriba y bajada de 2 segundos hasta volver a la altura de las orejas. ' +
      'Respiración: espira al empujar y mantén el aire en la parte baja de cada repetición. ' +
      'Errores comunes: hiperextender la lumbar, empujar con inercia de piernas y bajar las mancuernas más allá de la línea de los hombros. ' +
      'Trayectoria: las mancuernas se acercan levemente al final, sin chocar entre ellas.',
    videoUrl: youtubeSearch('press militar mancuernas sentado'),
    isFromCoach: true,
  },
  {
    name: 'Curl de bíceps en polea',
    muscleGroup: 'arms',
    equipment: 'Polea baja con barra recta',
    coachNotes:
      'Técnica: codos pegados al torso y fijos durante todo el movimiento; solo se mueven los antebrazos. ' +
      'Postura: pecho abierto, sin inclinar el tronco hacia atrás para ayudarte. ' +
      'Tempo: 1-2 segundos para flexionar, pausa de un segundo con el bíceps contraído y 3 segundos de bajada. ' +
      'Respiración: espira al flexionar y inspira al estirar. ' +
      'Errores comunes: balanceo de cadera, codos que se separan del cuerpo y usar peso que obliga a rebotar. ' +
      'Extensión: no bloquees los codos de golpe al final; mantén la tensión en el bíceps.',
    videoUrl: null,
    isFromCoach: true,
  },
  {
    name: 'Plancha frontal',
    muscleGroup: 'core',
    equipment: null,
    coachNotes:
      'Técnica: antebrazos apoyados bajo los hombros, cuerpo en línea recta de talones a coronilla. ' +
      'Postura: aprieta glúteos y abdomen, empuja el suelo con los antebrazos para proteger la zona lumbar. ' +
      'Tempo: mantén la posición de forma estática; progresa por tiempo, no por velocidad. ' +
      'Respiración: respiración nasal continua y lenta; no contengas el aire. ' +
      'Errores comunes: caderas caídas o elevadas en "V", cuello tenso mirando hacia delante y hombros encogidos hacia las orejas. ' +
      'Progresión: si mantienes la forma más de 60 segundos, pasa a variantes con elevación de una pierna.',
    videoUrl: youtubeSearch('plancha frontal forma correcta'),
    isFromCoach: true,
  },
  {
    name: 'Hip thrust',
    muscleGroup: 'legs',
    equipment: 'Banco, barra olímpica y acolchado',
    coachNotes:
      'Técnica: espalda alta apoyada en el banco, pies planos a la anchura de cadera y barra sobre la pelvis con acolchado. ' +
      'Postura: mentón ligeramente metido, costillas abajo y la lumbar neutra durante toda la repetición. ' +
      'Tempo: empuje explícito con glúteos hasta alinear rodillas, cadera y hombros; pausa de un segundo arriba y bajada controlada. ' +
      'Respiración: espira al subir y vuelve a inspirar al bajar. ' +
      'Errores comunes: hiperextender la lumbar arriba en lugar de contraer glúteos, empujar con los dedos de los pies y pies demasiado lejos del cuerpo. ' +
      'Activación: contrae glúteos un segundo antes de empezar el movimiento.',
    videoUrl: youtubeSearch('hip thrust técnica glúteos'),
    isFromCoach: true,
  },
  {
    name: 'Remo con mancuerna a una mano',
    muscleGroup: 'back',
    equipment: 'Mancuerna y banco plano',
    coachNotes:
      'Técnica: una rodilla y una mano apoyadas en el banco; espalda paralela al suelo y columna neutra. ' +
      'Postura: no rotes el tronco al tirar; el movimiento sale del codo y de la escápula. ' +
      'Tempo: 1 segundo para tirar, pausa con el codo pegado al cuerpo y 3 segundos de bajada completa. ' +
      'Respiración: espira al subir la mancuerna hacia la cadera y inspira al estirar. ' +
      'Errores comunes: usar el impulso del tronco para subir el peso, codo que se separa del cuerpo y encoger el hombro. ' +
      'Objetivo: lleva el codo por detrás del tronco, apuntando al techo.',
    videoUrl: null,
    isFromCoach: true,
  },
  {
    name: 'Burpees',
    muscleGroup: 'cardio',
    equipment: null,
    coachNotes:
      'Técnica: de pie, baja a cuclillas con las manos en el suelo, lleva los pies atrás a plancha, vuelve a cuclillas y salta con los brazos arriba. ' +
      'Postura: mantén la espalda neutra en la plancha y las caderas alineadas al saltar. ' +
      'Ritmo: busca un ritmo constante y sostenible; es un ejercicio de intervalos, no una carrera. ' +
      'Respiración: no retengas el aire; marca la respiración con cada fase del movimiento. ' +
      'Errores comunes: hundir la lumbar en la plancha, saltar sin extender por completo y dejar caer los pies de forma brusca. ' +
      'Modificación: quita el salto y da un paso atrás en cada fase si estás empezando.',
    videoUrl: youtubeSearch('burpees técnica correcta'),
    isFromCoach: false,
  },
];

/**
 * Inserta `SEED_EXERCISES` en una sola transacción si la tabla `exercises` está vacía.
 * @returns número de ejercicios insertados (0 si la biblioteca ya tenía datos).
 */
export function seedIfEmpty(db: AppDatabase = appDb): number {
  return db.transaction((tx) => {
    const [row] = tx.select({ n: count() }).from(exercises).all();
    if (row && row.n > 0) return 0;

    for (const exercise of SEED_EXERCISES) {
      createExercise(exercise, tx);
    }
    return SEED_EXERCISES.length;
  });
}

/**
 * Rutinas de ejemplo de la entrenadora. Los ejercicios se referencian por nombre exacto
 * (ver `SEED_EXERCISES`); los que falten en la biblioteca se omiten.
 */
export const SEED_ROUTINES: readonly SeedRoutine[] = [
  {
    name: 'Tren Superior — Entrenadora',
    description: 'Empuje y tirón del tren superior con trabajo de brazos. Ideal para dos sesiones semanales.',
    exercises: [
      {
        exerciseName: 'Press banca',
        targetSets: 4,
        targetReps: '8-10',
        restSeconds: 120,
        notes: 'Series de calentamiento antes de la primera serie de trabajo.',
      },
      {
        exerciseName: 'Remo con mancuerna a una mano',
        targetSets: 3,
        targetReps: '10-12',
        restSeconds: 90,
        notes: 'Pausa de un segundo con el codo pegado al cuerpo.',
      },
      {
        exerciseName: 'Press militar con mancuernas',
        targetSets: 3,
        targetReps: '8-10',
        restSeconds: 90,
        notes: null,
      },
      {
        exerciseName: 'Dominadas',
        targetSets: 3,
        targetReps: '5-8',
        restSeconds: 150,
        notes: 'Si no llegas a 5 limpias, usa goma elástica.',
      },
      {
        exerciseName: 'Curl de bíceps en polea',
        targetSets: 3,
        targetReps: '12-15',
        restSeconds: 60,
        notes: null,
      },
    ],
  },
  {
    name: 'Tren Inferior — Entrenadora',
    description: 'Fuerza en sentadilla y bisagra de cadera, con glúteos y core. Prioriza la técnica sobre la carga.',
    exercises: [
      {
        exerciseName: 'Sentadilla trasera con barra',
        targetSets: 4,
        targetReps: '6-8',
        restSeconds: 180,
        notes: 'Sube de peso solo si la última serie sale con la técnica de siempre.',
      },
      {
        exerciseName: 'Peso muerto rumano',
        targetSets: 3,
        targetReps: '8-10',
        restSeconds: 120,
        notes: 'Espalda neutra en todo el recorrido.',
      },
      {
        exerciseName: 'Hip thrust',
        targetSets: 3,
        targetReps: '10-12',
        restSeconds: 90,
        notes: 'Pausa de un segundo arriba con los glúteos contraídos.',
      },
      {
        exerciseName: 'Plancha frontal',
        targetSets: 3,
        targetReps: '30',
        restSeconds: 60,
        notes: 'Mantén 30 segundos por serie (reps = segundos).',
      },
    ],
  },
];

/**
 * Inserta `SEED_ROUTINES` (con `isFromCoach = true`) en una sola transacción si la tabla
 * `routines` está vacía. Omite ejercicios que no existan por nombre y rutinas sin ejercicios.
 *
 * Pura respecto a la app: no lee ni escribe el kv-store. El control de "una sola vez"
 * (para no re-sembrar tras borrar todas las rutinas) lo hace `runInitialSeed`.
 * `createRoutine` abre su propia transacción: dentro de la nuestra se resuelve como savepoint.
 *
 * @returns número de rutinas insertadas.
 */
export function seedRoutinesIfEmpty(db: AppDatabase = appDb): number {
  return db.transaction((tx) => {
    const [row] = tx.select({ n: count() }).from(routines).all();
    if (row && row.n > 0) return 0;

    const idByName = new Map<string, string>();
    for (const e of tx.select({ id: exercises.id, name: exercises.name }).from(exercises).all()) {
      if (!idByName.has(e.name)) idByName.set(e.name, e.id);
    }

    let created = 0;
    for (const routine of SEED_ROUTINES) {
      const items = routine.exercises.flatMap(({ exerciseName, ...rest }) => {
        const exerciseId = idByName.get(exerciseName);
        return exerciseId ? [{ exerciseId, ...rest }] : [];
      });
      if (items.length === 0) continue;

      createRoutine(
        { name: routine.name, description: routine.description, isFromCoach: true, exercises: items },
        tx,
      );
      created += 1;
    }
    return created;
  });
}

/** Marcas de "ya sembrado" en el kv-store (una por instalación). */
export const SEED_EXERCISES_FLAG_KEY = 'repvault-seed-exercises-v1';
export const SEED_ROUTINES_FLAG_KEY = 'repvault-seed-routines-v1';

/** Almacén clave-valor síncrono para las marcas (en la app, `sqliteKvStorage`). */
export interface SeedFlagStorage {
  getItem: (key: string) => unknown;
  setItem: (key: string, value: string) => unknown;
}

/**
 * Siembra ejercicios y rutinas de ejemplo UNA sola vez por instalación (`_layout.tsx`, tras migrar).
 * Cada tipo se guarda tras su marca: si la usuaria borra todos los ejemplos, no reaparecen en el
 * siguiente arranque. La marca se escribe tras intentarlo aunque no se insertara nada (biblioteca
 * con datos). Instalaciones previas sin marca de ejercicios: `seedIfEmpty` no inserta si ya hay datos.
 * Puede lanzar si falla la BD (el llamador avisa y continúa); la marca de ese paso no se escribe.
 */
export function runInitialSeed(storage: SeedFlagStorage, db: AppDatabase = appDb): void {
  if (storage.getItem(SEED_EXERCISES_FLAG_KEY) === null) {
    seedIfEmpty(db);
    storage.setItem(SEED_EXERCISES_FLAG_KEY, '1');
  }
  if (storage.getItem(SEED_ROUTINES_FLAG_KEY) === null) {
    seedRoutinesIfEmpty(db);
    storage.setItem(SEED_ROUTINES_FLAG_KEY, '1');
  }
}
