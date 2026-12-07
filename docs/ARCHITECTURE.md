# RepVault — Arquitectura

## 1. Visión general
RepVault es una app móvil nativa (iOS y Android) **offline-first** para que una entrenadora personal guarde su biblioteca de ejercicios y notas técnicas, construya rutinas, registre sesiones en el gimnasio y sincronice los entrenamientos completados con Apple Health y Google Health Connect.

## 2. Stack (Fase 0)

| Área | Elección | Motivo |
|---|---|---|
| Framework | Expo SDK 58 + React Native 0.88 (CNG / Development Builds) | Toolchain nativo gestionado; `ios/` y `android/` se regeneran con `expo prebuild`. No se usa Expo Go (HealthKit y Health Connect requieren código nativo). |
| Lenguaje | TypeScript 6 en modo `strict` | Seguridad de tipos en todo el código. |
| Navegación | Expo Router (`src/app/`) | Rutas basadas en ficheros, deep links con el scheme `repvault://`, rutas tipadas. |
| Base de datos | `expo-sqlite` + `drizzle-orm` (`drizzle-kit` en dev) | SQLite en el dispositivo es la fuente de verdad; Drizzle aporta consultas tipadas y migraciones generadas. |
| Estado global | `zustand` | Store mínimo y sin boilerplate para estado de UI y de la sesión activa. |
| Estilos | `nativewind` v4 + `tailwindcss` v3 (+ `react-native-css-interop`, peer de NativeWind) | Utilidades Tailwind compiladas para React Native. |
| Testing | `jest` + `jest-expo` + `@testing-library/react-native` | Preset oficial de Expo con mocks de módulos nativos. |
| Calidad | `eslint` + `eslint-config-expo` (flat config) | Configuración oficial de Expo, ejecutada con `expo lint`. |

### Dependencias auxiliares
- `babel-plugin-inline-import` (dev): permite importar los ficheros `.sql` de migraciones que genera `drizzle-kit` para que se apliquen en el dispositivo con `useMigrations` de `drizzle-orm/expo-sqlite/migrator`.
- `better-sqlite3` + `@types/better-sqlite3` (dev): `expo-sqlite` es un módulo nativo y no se ejecuta en Jest/Node. better-sqlite3 es SQLite real y síncrono (mismo modelo que `expo-sqlite` en modo sync), con driver oficial de Drizzle, así que los tests de repositorios ejecutan las mismas migraciones y el mismo SQL que la app. Solo se usa en `src/db/testing/` y nunca entra en el bundle.

- `expo-dev-client`: menú de desarrollo y lanzador para los Development Builds (`npm run ios` / `npm run android` ejecutan `expo run:*`). Sustituye a Expo Go, que no puede cargar HealthKit ni Health Connect.
- `expo-file-system` (~58): API moderna `File`/`Paths` para escribir la copia JSON en la caché y leer el archivo elegido al importar. Módulo oficial de Expo, compatible con CNG.
- `expo-sharing`: abre el menú de compartir del sistema (AirDrop, Archivos, Drive...) para sacar la copia JSON del dispositivo sin servidor propio.
- `expo-document-picker`: selector de archivos del sistema para elegir la copia JSON a importar.

Política: no se añade ninguna librería sin justificarla en este documento.

## 3. Estructura de carpetas

```
src/
├── app/                 # Rutas de Expo Router (solo pantallas y layouts)
├── components/          # Componentes UI reutilizables (NativeWind)
├── constants/           # Constantes (colores, temas)
├── db/
│   ├── schema.ts        # Esquema Drizzle (fuente de verdad del modelo de datos)
│   ├── client.ts        # Conexión expo-sqlite, `db`, `AppDatabase`, `useDatabaseMigrations`
│   ├── testing/         # Solo tests: `createTestDb()` (better-sqlite3 en memoria)
│   └── repositories/    # Acceso a datos; la UI nunca consulta SQLite directamente
├── services/
│   └── health/          # Abstracción común HealthKit / Health Connect
├── store/               # Stores de Zustand
├── types/               # Tipos de dominio compartidos (re-exporta los tipos inferidos del esquema)
├── utils/               # Utilidades puras (p. ej. `uuid.ts`)
├── __tests__/           # Tests unitarios
└── global.css           # Directivas de Tailwind
drizzle/                 # Migraciones SQL generadas (npm run db:generate)
docs/                    # Documentación técnica
```

Alias de imports: `@/*` → `./src/*` (en `tsconfig.json` y en `jest.config.js`).

## 4. Estrategia offline-first
1. **SQLite local es la fuente de verdad.** Toda lectura y escritura pasa por `src/db/repositories/`; la app funciona completa sin red.
2. **Migraciones versionadas.** `drizzle-kit generate` produce SQL en `drizzle/`, que se empaqueta con la app y se aplica al arrancar.
3. **Zustand solo guarda estado efímero** (UI, sesión de entrenamiento en curso). Lo que deba sobrevivir a un cierre de la app se persiste en SQLite: los datos de dominio en `repvault.db` (Drizzle) y la sesión activa, que aún no es un registro definitivo, en el kv-store de expo-sqlite (§10.3).
4. **Sincronización con salud unidireccional y diferida.** Al completar una sesión se guarda en local primero; después `src/services/health/` intenta exportarla a HealthKit / Health Connect. Un fallo o un permiso denegado nunca bloquea ni borra el registro local; se marca como pendiente de sincronizar y se reintenta.

## 5. Modelo de datos

```mermaid
erDiagram
    exercises ||--o{ routine_exercises : "aparece en"
    routines ||--o{ routine_exercises : "contiene"
    routines |o--o{ workout_sessions : "origen de"
    workout_sessions ||--o{ workout_sets : "registra"
    exercises ||--o{ workout_sets : "se ejecuta en"

    exercises {
        text id PK
        text name
        text muscle_group "chest|back|legs|shoulders|arms|core|full_body|cardio"
        text equipment "nullable"
        text coach_notes "nullable"
        text video_url "nullable"
        integer is_from_coach "bool, default true"
        integer created_at "timestamp"
        integer updated_at "timestamp"
    }
    routines {
        text id PK
        text name
        text description "nullable"
        integer is_from_coach "bool, default true"
        integer created_at "timestamp"
        integer updated_at "timestamp"
    }
    routine_exercises {
        text id PK
        text routine_id FK "CASCADE"
        text exercise_id FK "CASCADE"
        integer order_index
        integer target_sets "default 3"
        text target_reps "default '10', '12' o '8-10'"
        integer rest_seconds "default 90"
        text notes "nullable"
    }
    workout_sessions {
        text id PK
        text routine_id FK "nullable, SET NULL"
        text name
        integer started_at "timestamp"
        integer ended_at "nullable"
        integer duration_seconds "nullable"
        text notes "nullable"
        integer synced_to_health "bool, default false"
    }
    workout_sets {
        text id PK
        text session_id FK "CASCADE"
        text exercise_id FK "RESTRICT"
        integer exercise_order "default 0, orden del ejercicio en la sesión"
        integer set_number
        real weight_kg "default 0"
        integer reps "default 0"
        real rpe "nullable"
        integer completed "bool, default false"
    }
```

### Decisiones del modelo de datos
- **PK UUID en texto.** Se generan en cliente (`$defaultFn` con `src/utils/uuid.ts`: `crypto.randomUUID` si existe; si no, UUID v4 con `Math.random`). Permiten crear registros offline sin colisiones y facilitan una futura sincronización/exportación. No se añade `expo-crypto`: el fallback basta para una base de datos local de un solo usuario.
- **Timestamps como `integer` (modo `timestamp`).** Segundos Unix en SQL, `Date` en TypeScript. Default `(unixepoch())` en SQL; `updated_at` se refresca con `$onUpdateFn` en cada `update()` de Drizzle. Precisión de segundos: para duraciones exactas se usa `duration_seconds`.
- **Booleanos como `integer` (modo `boolean`).** 0/1 en SQL, `boolean` en TypeScript.
- **Columnas snake_case en SQL, camelCase en TypeScript.**
- **onDelete:**
  - `routine_exercises` → `CASCADE` desde `routines` y `exercises`: es una tabla puente sin valor propio.
  - `workout_sessions.routine_id` → `SET NULL`: borrar una rutina no borra el historial; la sesión conserva su `name`.
  - `workout_sets.session_id` → `CASCADE`: una serie no existe sin su sesión.
  - `workout_sets.exercise_id` → `RESTRICT`: el historial es el dato más valioso de la app y no debe perderse en silencio al borrar un ejercicio de la biblioteca. La capa de repositorio/UI debe comprobar si hay series y avisar (o archivar en lugar de borrar).
- **`PRAGMA foreign_keys = ON`** se activa al abrir cada conexión (SQLite lo trae desactivado por defecto).
- **Índices:** `routine_exercises(routine_id, order_index)`, `routine_exercises(exercise_id)`, `workout_sessions(started_at)`, `workout_sessions(ended_at)`, `workout_sessions(routine_id)`, `workout_sets(session_id, exercise_order, set_number)`, `workout_sets(exercise_id, session_id)`, `exercises(muscle_group)`. (Migración `0001_workout_player`: añade `exercise_order` y rehace los índices de `workout_sets` para el Workout Player; ver §10. Migración `0002_routines_builder`: `routine_exercises.target_reps` pasa a `text`; ver §11.6.)
- **Migraciones al arrancar.** `npm run db:generate` produce `drizzle/*.sql` + `drizzle/migrations.js`; el layout raíz (`src/app/_layout.tsx`) ejecuta `useDatabaseMigrations()` antes de ocultar el splash y muestra un texto de error si fallan. Nunca editar a mano una migración ya publicada; cambiar el esquema y generar una nueva.
- **Inyección de la base de datos.** `AppDatabase = BaseSQLiteDatabase<'sync', unknown, typeof schema>` acepta tanto el `db` de expo-sqlite como uno de better-sqlite3. Los repositorios reciben `db: AppDatabase = db` como parámetro; los tests inyectan `createTestDb().db` (SQLite en memoria con las mismas migraciones). En Jest, `jest.setup.js` sustituye `expo-sqlite` por un stub que lanza un error claro si se usa sin inyectar.

## 6. Configuración nativa
- `app.config.ts`: nombre `RepVault`, scheme `repvault`, `com.repvault.app` en iOS y Android.
- Los cambios nativos se hacen solo con Config Plugins; `ios/` y `android/` están en `.gitignore`.
- Salud (HealthKit / Health Connect): plugins, permisos y dependencias en §12.7.

## 7. Scripts

| Script | Comando |
|---|---|
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `expo lint` |
| `npm test` | `jest` |
| `npm run db:generate` | `drizzle-kit generate` |

## 8. Datos iniciales (seed)
- `src/db/seed.ts` exporta `SEED_EXERCISES` (10 ejercicios de ejemplo en español, con notas técnicas detalladas de la entrenadora) y `seedIfEmpty(db = appDb)`.
- `seedIfEmpty` comprueba si `exercises` está vacía y, solo en ese caso, inserta todos los ejemplos en una única transacción. Devuelve el número insertado (0 si ya había datos), así que es seguro ejecutarlo en cada arranque.
- `src/app/_layout.tsx` lo llama una vez tras `useDatabaseMigrations()` y antes de ocultar el splash. Si falla, avisa con `console.warn` y la app continúa.
- Rutinas de ejemplo (Fase 3): `seedRoutinesIfEmpty(db = appDb)` (ver §11.7) se llama en `_layout.tsx` justo después de `seedIfEmpty()`, dentro del mismo `try/catch`, y solo si la marca de una sola vez `repvault-seed-routines-v1` no existe en el kv-store (`sqliteKvStorage`, `src/store/persistStorage.ts`). La marca se escribe tras intentarlo, aunque no se creara nada: así, si la usuaria borra todas sus rutinas, los ejemplos no vuelven a aparecer. `seedRoutinesIfEmpty` en sí solo mira la tabla (sin estado), para que sea fácil de testear.

## 9. Testing
Tres niveles, todos con Jest (`npm test`):

| Nivel | Ubicación | Entorno | Cómo |
|---|---|---|---|
| Datos (repositorios, seed, esquema) | `src/db/__tests__/` | `@jest-environment node` | `createTestDb()` (SQLite en memoria vía better-sqlite3 con las mismas migraciones). Los repositorios reciben la BD inyectada; nunca usan `expo-sqlite`. |
| Store (Zustand) | `src/store/__tests__/` | `node` | `createExerciseStore(testDb.db)`: se crea una instancia del store por test con la BD de prueba. Se usa `getState()`. |
| Componentes y pantallas | `src/__tests__/` (fuera de `src/app/`) | `jest-expo` (por defecto) | `@testing-library/react-native` v14 (`await render`, `await fireEvent`, `screen`). Se mockea `@/db/client` para que el `db` por defecto sea la BD en memoria, y `expo-router` (`useRouter` con `push` mockeado y `useFocusEffect` como `useEffect`). |

Notas:
- Los tests de pantalla no van dentro de `src/app/` porque Expo Router trata cada fichero de esa carpeta como una ruta.
- `jest.setup.js` sustituye `expo-sqlite` por un stub que falla si se usa sin inyectar la base de datos.
- Librerías nativas de salud (Fase 4): mocks manuales en `__mocks__/` (raíz) para `@kingstinct/react-native-healthkit` y `react-native-health-connect`. `jest.config.js` incluye `<rootDir>/__mocks__` en `roots`, así que Jest los aplica sin `jest.mock` y ningún test toca código nativo. Los tests que necesitan otros valores siguen usando `jest.mock` con factoría (tienen prioridad).
- `jest.config.js` fija `testTimeout: 15000`: el primer render de una pantalla transforma muchos módulos y con la CPU cargada 5 s no bastan.
- Ningún test toca la base de datos real del dispositivo ni la red.

### Cobertura de tests de Rutinas (Fase 3)
- `src/db/__tests__/routineRepository.test.ts`: creación (orden por `orderIndex`, normalización de reps, valores por defecto, validaciones con `field`/`exerciseIndex` y nada persistido si falla), lectura con datos completos del ejercicio, listado (`exerciseCount`, grupos principales top-3, búsqueda por nombre en JS (sin mayúsculas, con acentos), filtros de origen), actualización (reemplazo de ejercicios, `updatedAt`, rollback), duplicado, borrado (CASCADE sobre `routine_exercises`, sesiones con `routine_id = NULL`) y `countRoutinesUsingExercise`.
- `src/db/__tests__/seed.test.ts`: `seedRoutinesIfEmpty` (2 rutinas de la entrenadora, resolución por nombre, idempotencia, omisión de ejercicios inexistentes, no-op si ya hay rutinas, valores dentro de los límites de `ROUTINE_LIMITS`).
- `src/store/__tests__/useRoutineStore.test.ts`: carga, filtros, escrituras con refresco de lista, `lastValidationError`, rutinas inexistentes, `clearError` y `reset`.
- `src/store/__tests__/useWorkoutStore.test.ts` (`startSessionFromRoutine`): orden, series vacías, objetivos, descanso del objetivo (120 s, 0 = sin temporizador, ejercicio libre = 90 s), duplicados, nombre vacío, no-op con sesión activa y `routineId` al terminar.
- `src/__tests__/screens/routines-tab.test.tsx`: listado con badge y nº de ejercicios, filtros, búsqueda, estados vacíos, FAB, detalle, "Entrenar" y el diálogo de sesión activa (Continuar, Descartar y empezar, Cancelar).
- `src/__tests__/screens/routine-form.test.tsx`: `RoutineForm` (selector, reordenar, editar reps, errores de validación por campo y fila, envío con orden final, modo edición).

### Cobertura de tests del Workout Player (Fase 2)
- `src/db/__tests__/workoutRepository.test.ts`: guardado en transacción (rollback completo ante FK inválida, validaciones, idempotencia por `id`), historial (orden, `limit`/`offset`, agregados, exclusión de sesiones sin `endedAt`), detalle agrupado, último rendimiento por ejercicio y borrado con CASCADE.
- `src/utils/__tests__/` (`time`, `workout`, `format`): formateo de duraciones, cálculo de restante/transcurrido, conversión a `SaveWorkoutSessionInput`, resumen de sesión y parseo de entradas decimales.
- `src/store/__tests__/useWorkoutStore.test.ts`: flujo completo (sesión, series, descanso, guardado y descarte) y persistencia entre reinicios con un segundo store sobre el mismo almacenamiento.
- `src/__tests__/screens/workout-tab.test.tsx` y `active-workout.test.tsx`: pestaña Entrenar (inicio, continuar, historial) y pantalla activa (redirección, series, descanso, notas, terminar y descartar). Usan una BD en memoria mediante `jest.mock('@/db/client')`; `expo-router` se mockea.

## 10. Workout Player (Fase 2)

Contratos en `src/types/workout.ts`; utilidades puras en `src/utils/time.ts` y `src/utils/workout.ts`; almacenamiento de persistencia en `src/store/persistStorage.ts`. Implementación: `src/db/repositories/workoutRepository.ts` y `src/store/useWorkoutStore.ts`.

### 10.1 Flujo

```mermaid
sequenceDiagram
    actor U as Entrenadora
    participant UI as Pantallas (player)
    participant S as useWorkoutStore
    participant KV as kv-store (ExpoSQLiteStorage)
    participant R as workoutRepository
    participant DB as repvault.db

    U->>UI: Empezar entrenamiento
    UI->>S: startSession(name?)
    S-->>KV: persist (activeSession)
    U->>UI: Añadir ejercicio
    UI->>S: addExerciseToSession(exercise)
    S->>R: getLastPerformanceByExercise(exerciseId)
    R->>DB: SELECT (índices exercise_id / ended_at)
    S-->>KV: persist
    loop Cada serie
        U->>UI: peso / reps
        UI->>S: updateSet(...)
        U->>UI: ✓ serie
        UI->>S: toggleSetCompleted(...)
        S->>S: startRestTimer(restDurationSeconds)
        S-->>KV: persist (restEndsAt)
    end
    alt Terminar
        UI->>S: finishSession(notes?)
        S->>R: saveWorkoutSession(input)
        R->>DB: BEGIN; INSERT sesión; INSERT series; COMMIT
        S-->>KV: activeSession = null
    else Descartar
        UI->>S: discardSession()
        S-->>KV: activeSession = null
    end
```

### 10.2 Sesión activa en memoria
- `ActiveSession { id, name, routineId, startedAt (epoch ms), exercises: ActiveExercise[] }`. Cada `ActiveExercise` guarda una copia (`name`, `muscleGroup`, `coachNotes`) para que el player no consulte la BD en cada render.
- `ActiveSet` admite `null` en `weightKg`/`reps`/`rpe` (campo vacío). Al completar una serie se exige `reps >= 1` y `weightKg null → 0` (peso corporal).
- No se permiten ejercicios duplicados en la misma sesión (la clave es `exerciseId`).
- `addSet` copia peso/reps de la última serie de ese ejercicio en la sesión.
- El orden de `exercises` es el orden de ejecución y se guarda en `workout_sets.exercise_order`.

### 10.3 Persistencia de la sesión activa
**Decisión:** `zustand/middleware` `persist` + `createJSONStorage(() => sqliteKvStorage)`, donde `sqliteKvStorage` (`src/store/persistStorage.ts`) adapta el kv-store que ya incluye `expo-sqlite` (`import Storage from 'expo-sqlite/kv-store'`). Sin dependencias nuevas.
- Se usan los métodos **síncronos** (`getItemSync`/`setItemSync`/`removeItemSync`): la rehidratación ocurre al crear el store, antes del primer render, así que al reabrir la app tras un cierre forzoso la sesión aparece sin parpadeo ni estado "cargando".
- Vive en un fichero SQLite propio (`ExpoSQLiteStorage`), separado de `repvault.db`: la sesión en curso no contamina el historial ni las migraciones de Drizzle.
- `partialize` persiste solo `PersistedWorkoutState` (`activeSession`, `previousPerformance`, `restDurationSeconds`, `restTimerSeconds`, `restEndsAt`, `isRestTimerRunning`); nunca `error` ni `isSaving`. Clave `repvault-active-workout`, `version: 1` (subir y añadir `migrate` si cambia la forma).
- Todo lo persistido es JSON puro: fechas como epoch ms (de ahí `LastPerformance.performedAt: number`).
- Como el temporizador no hace "tick" dentro del store, solo se escribe en disco ante acciones de usuario (unos pocos KB); `updateSet` escribe en cada pulsación de tecla (escritura síncrona de unos pocos KB en el kv-store). Aceptable a esta escala; si se nota latencia al teclear, coalescer escrituras en `sqliteKvStorage` (debounce + flush en `AppState` background).
- Navegación: al terminar, `router.replace('/workout/[id]')` (atrás vuelve a la pestaña Entrenar); al descartar, `router.dismissTo('/workout')` (vuelve a la instancia existente de `(tabs)`; `replace` apilaría una segunda).
- **Alternativa descartada:** escribir la sesión en `workout_sessions` con `ended_at = NULL` y actualizar en cada serie. Más escrituras, mezcla sesiones a medias con el historial y obliga a filtrar `ended_at IS NOT NULL` en todas partes. Se mantiene el filtro igualmente como defensa.

### 10.4 Guardado al terminar (transacción)
- `toSaveWorkoutSessionInput(session, Date.now(), notes)` (`src/utils/workout.ts`) filtra **solo series completadas** con `reps >= 1`, las **renumera** 1..n por ejercicio y asigna `exerciseOrder` 0..n contando solo ejercicios con series guardadas. Las series no completadas no se guardan: el historial solo contiene trabajo realizado (`completed` queda siempre `true`; la columna se mantiene por compatibilidad y para filtros defensivos).
- `saveWorkoutSession(input, db)` hace `db.transaction(tx => …)` síncrono: inserta la sesión (`duration_seconds = round((endedAt − startedAt)/1000)`) y todas sus series; si algo falla no queda nada a medias.
- **Idempotente por id:** la PK de la sesión es el `id` de cliente de `ActiveSession`. Si ya existe (p. ej. la app murió entre el COMMIT y la limpieza del kv-store) no se inserta de nuevo y se devuelve la existente; el store entonces limpia la sesión activa.
- Sin series completadas → `finishSession` devuelve `undefined`, rellena `error` y conserva la sesión (la UI ofrece descartar).

### 10.5 Último rendimiento ("Anterior: 40 kg × 10")
Dos consultas pequeñas:
1. Sesión: `SELECT s.id, s.ended_at FROM workout_sets w JOIN workout_sessions s ON s.id = w.session_id WHERE w.exercise_id = ? AND w.completed = 1 AND s.ended_at IS NOT NULL ORDER BY s.ended_at DESC LIMIT 1` → plan: `workout_sets_exercise_session_idx (exercise_id=?)` + PK de sesiones; el coste crece con las series de ese ejercicio, no con el historial total.
2. Series: `WHERE session_id = ? AND exercise_id = ? AND completed = 1 ORDER BY set_number` → `workout_sets_exercise_session_idx (exercise_id=?, session_id=?)`.

La sesión activa nunca está en `repvault.db`, así que no hace falta excluirla. El store cachea el resultado en `previousPerformance[exerciseId]` al añadir el ejercicio.

### 10.6 Historial y detalle
- `getWorkoutHistory({ limit?, offset? })`: `workout_sessions LEFT JOIN workout_sets (completed = 1) WHERE ended_at IS NOT NULL GROUP BY s.id ORDER BY started_at DESC` con `count(DISTINCT exercise_id)`, `count(w.id)` y `coalesce(sum(weight_kg * reps), 0)`. Usa `workout_sets_session_idx` por sesión.
- `getWorkoutSessionDetail(id)`: sesión + series `ORDER BY exercise_order, set_number` (índice `workout_sets_session_idx` sin ordenación extra) + nombres de ejercicios; se agrupan en memoria y se calcula `totalVolumeKg`.

### 10.7 Temporizadores
- **Instantes absolutos, nunca contadores.** Cronómetro de sesión = `computeElapsedSeconds(activeSession.startedAt, Date.now())`; descanso = `computeRemainingSeconds(restEndsAt, Date.now())` (`src/utils/time.ts`). Un `setInterval` de JS se congela en segundo plano; un instante absoluto no, y además sobrevive a un cierre de la app vía kv-store.
- Estado del descanso en el store:
  - `restDurationSeconds` (90 por defecto, preferencia): duración usada al completar una serie de un ejercicio **sin objetivo de rutina** (los de rutina usan `target.restSeconds`; ver §11.4).
  - `restTimerSeconds`: duración **total** del descanso en curso (incluidos los `addRestTime`), para la barra de progreso. 0 si no hay descanso.
  - `restEndsAt`: epoch ms de fin, o `null`.
  - `isRestTimerRunning`: `restEndsAt !== null`.
- Acciones: `startRestTimer(seconds = restDurationSeconds)`, `addRestTime(delta)` (mueve `restEndsAt` y `restTimerSeconds`; si queda ≤ 0, detiene), `stopRestTimer()`.
- El valor visible lo calcula la UI con un `setInterval` local (`useNow`, 250–500 ms) que solo fuerza re-render, y solo en el componente que muestra el tiempo (`ActiveSessionHeader`, `RestTimerBanner`), no en toda la pantalla. El store no hace tick.
- Fin del descanso: `RestTimerBanner` llama a `onExpire(restEndsAt)` y la pantalla solo ejecuta `stopRestTimer()` si `restEndsAt` del store sigue siendo ese valor (evita cancelar un descanso recién arrancado si se completa una serie justo cuando el anterior llega a 0). Vibra solo si el fin se observa en vivo (< 3 s de retraso), no al reabrir la app o volver a la pantalla con un descanso ya vencido. Notificación local en segundo plano: pendiente.
- Formato: `formatDuration(s)` → `mm:ss` o `h:mm:ss`.

### 10.8 Testing del Workout Player
- Store: `createWorkoutStore({ db: createTestDb().db, storage: createMemoryStorage(), now: () => t })`. `now` inyectable para probar temporizadores sin fake timers; `storage` en memoria para comprobar qué se persiste y simular un "reinicio" creando un segundo store con el mismo storage.
- `jest.setup.js` sustituye `expo-sqlite/kv-store` por un `Map` en memoria (uno por fichero de test), así el store por defecto (`useWorkoutStore`) también funciona en tests de pantalla.

## 11. Rutinas (Fase 3)

Contratos en `src/types/routine.ts` (tipos, `RoutineRepositoryContract`, `RoutineValidationError`, límites); lógica pura en `src/utils/routine.ts` (`validateRoutineInput`, `normalizeTargetReps`, `parseTargetReps`, `topMuscleGroups`, `copyRoutineName`). Implementación: `src/db/repositories/routineRepository.ts` (repositorio) y `startSessionFromRoutine` en `src/store/useWorkoutStore.ts`.

### 11.1 Modelo
- `routines(id, name, description?, is_from_coach, created_at, updated_at)` + tabla puente `routine_exercises(routine_id, exercise_id, order_index, target_sets, target_reps, rest_seconds, notes?)`.
- `order_index` 0..n-1 sin huecos; lo asigna el repositorio a partir de la posición en `RoutineInput.exercises`. El índice `(routine_id, order_index)` **no es único** a propósito: el repositorio reescribe todas las filas en cada guardado, y un índice único complicaría reordenar con `UPDATE` sin aportar nada a una BD de un solo usuario.
- `target_reps` es **texto** normalizado: `"12"` o `"8-10"` (rango típico de la entrenadora). `rest_seconds` por ejercicio (default 90; 0 = sin descanso automático). `notes`: indicación de la entrenadora para ese ejercicio **en esa rutina** (distinta de `exercises.coach_notes`, que es la técnica general).
- `is_from_coach`: las rutinas del seed son `true`; las creadas o duplicadas en la app, `false` por defecto.
- Lectura: `RoutineSummary` (lista: `exerciseCount`, `muscleGroups` = máximo 3 grupos por frecuencia y, a igualdad, por primera aparición) y `RoutineDetail` (ejercicios con su `Exercise` completo, ordenados por `orderIndex`). `getAllRoutines` hace como máximo 2 consultas (agregado + `routine_id, muscle_group` ordenado), nunca N+1; filtros `search` (nombre, coincidencia literal en JS con `matchesSearch` de `src/utils/search.ts`, sin distinguir mayúsculas ni acentos; se aplica igual en `getAllExercises`) y `onlyCoach` / `onlyMine` (booleanos, como `ExerciseFilters.onlyCoach`; si ambos son `true` no se filtra por origen). Orden `lower(name), id`.

### 11.2 Validación (`validateRoutineInput`, lanza `RoutineValidationError { field, exerciseIndex }`)
| Campo | Regla |
|---|---|
| `name` | Obligatorio (recortado). |
| `exercises` | Al menos 1 (una rutina vacía no sirve para entrenar) y **sin `exerciseId` repetidos** (el Workout Player identifica ejercicios por `exerciseId`, §10.2). |
| `targetSets` | Entero 1..20. |
| `targetReps` | `/^\d{1,3}(\s*-\s*\d{1,3})?$/`, extremos ≥ 1 y `min ≤ max`; se normaliza (`"8 - 10"` → `"8-10"`, `"08"` → `"8"`, `"10-10"` → `"10"`). |
| `restSeconds` | Entero 0..600. |
| `description`, `notes` | Recortados; vacío → `null`. |

El repositorio llama a `validateRoutineInput` y además comprueba dentro de la transacción que todos los `exerciseId` existen (`field: 'exerciseId'`). La UI puede llamar a la misma función antes de guardar para marcar el campo (`field` + `exerciseIndex`).

### 11.3 Escritura
- `createRoutine` y `updateRoutine` son **transaccionales**; `updateRoutine` actualiza la cabecera (`updated_at = now`), borra todas las `routine_exercises` de la rutina y reinserta la lista. Reemplazar es más simple y seguro que calcular un diff, y el volumen (≤ ~20 filas) es irrelevante. Consecuencia: los `id` de `routine_exercises` no son estables entre ediciones (nada los referencia).
- `duplicateRoutine(id, newName?)`: copia cabecera + ejercicios en una transacción con `isFromCoach = false` y nombre `newName` o `"<nombre> (copia)"`. Es la forma de personalizar una rutina de la entrenadora sin perder la original.

### 11.4 Rutina → Workout Player

```mermaid
sequenceDiagram
    actor U as Entrenadora
    participant L as Lista / detalle de rutina
    participant R as routineRepository
    participant S as useWorkoutStore
    participant W as workoutRepository

    U->>L: Empezar rutina
    L->>R: getRoutineById(id)
    alt Ya hay activeSession
        L-->>U: "Ya hay un entrenamiento en curso" (Continuar / Descartar y empezar)
    else Sin sesión activa
        L->>S: startSessionFromRoutine(routineDetail)
        S->>W: getLastPerformanceByExercise(...) por ejercicio
        S-->>L: id de la sesión
        L->>L: router.navigate('/workout/active')
    end
    loop Cada serie
        U->>S: updateSet / toggleSetCompleted
        S->>S: startRestTimer(target.restSeconds ?? restDurationSeconds)
    end
    U->>S: finishSession(notes?)
    S->>W: saveWorkoutSession (routineId comprobado en la transacción)
```

- `startSessionFromRoutine(routine)`: si hay sesión activa **no hace nada** y devuelve su id (mismo criterio que `startSession`); la UI debe comprobar `activeSession` antes y preguntar. Si no, crea la sesión con `name = routine.name`, `routineId = routine.id`, los ejercicios ordenados por `orderIndex` (duplicados descartados por defensa), cada uno con `target { sets, reps, restSeconds, notes }` y `targetSets` series vacías, y carga `previousPerformance` de todos.
- **Sin precarga de peso/reps** (`null`): precargar con el rendimiento anterior o con la meta permitiría marcar series no realizadas con datos ajenos. La UI muestra la meta ("Meta: 3 × 8-10", notas de la rutina) y "Anterior" como guía/placeholder; `addSet` sigue copiando la serie previa de la sesión.
- **Descanso:** `toggleSetCompleted` usa `target.restSeconds` del ejercicio si existe (0 → no arranca descanso) y, si no (ejercicio añadido a mano o sesión libre), `restDurationSeconds`.
- Durante una sesión de rutina se pueden añadir, quitar y reordenar ejercicios y series libremente: la rutina es una plantilla, no se modifica desde el player.
- **Persistencia:** `ActiveExercise.target` es opcional (`undefined`/`null` = sin objetivo), así que un estado persistido en Fase 2 sigue siendo válido: **no se sube** `WORKOUT_STORE_PERSIST_VERSION` (sigue en 1) ni se añade `migrate`.

### 11.5 Reglas de borrado
- **Borrar una rutina:** `routine_exercises` caen por CASCADE; el historial se conserva (`workout_sessions.routine_id → SET NULL`, la sesión mantiene su `name`).
- **Rutina borrada con una sesión activa que la usa:** el `INSERT` de la sesión fallaría por FK y el entrenamiento no podría guardarse. Doble defensa:
  1. UI: el detalle de rutina no permite borrarla si `activeSession?.routineId === routine.id` ("Termina o descarta el entrenamiento en curso").
  2. `saveWorkoutSession` comprueba dentro de la transacción que la rutina existe y, si no, guarda con `routine_id = NULL` (mismo resultado que SET NULL). Nunca se pierde un entrenamiento por esto.
- **Borrar un ejercicio de la biblioteca:** sus `routine_exercises` caen por CASCADE en silencio, así que la UI debe llamar antes a `countRoutinesUsingExercise(exerciseId)` y, si es > 0, confirmar ("Se quitará de N rutinas"). Si el ejercicio tiene series, `deleteExercise` sigue lanzando `ExerciseInUseError` (RESTRICT). La UI tampoco debe permitir borrar un ejercicio presente en la sesión activa (el guardado fallaría por la FK RESTRICT de `workout_sets.exercise_id`).

### 11.6 Migración `0002_routines_builder`
- Cambio: `routine_exercises.target_reps` `integer DEFAULT 10` → `text DEFAULT '10'`. SQLite no permite cambiar el tipo de una columna, así que drizzle-kit genera un **rebuild**: `CREATE TABLE __new_routine_exercises` → `INSERT … SELECT` → `DROP TABLE routine_exercises` → `ALTER TABLE … RENAME` → `CREATE INDEX` ×2.
- Conversión de datos: el `INSERT … SELECT` no lleva `CAST`, pero la columna destino tiene afinidad `TEXT` y SQLite convierte el entero a su forma textual al guardar (`10` → `'10'`). Verificado con `typeof(target_reps) = 'text'`.
- Índices: `DROP TABLE` elimina los antiguos y la migración los recrea con los mismos nombres.
- `PRAGMA foreign_keys=OFF/ON`: el migrador de Drizzle (expo-sqlite y better-sqlite3) ejecuta las migraciones pendientes dentro de `BEGIN … COMMIT`, donde ese PRAGMA **no tiene efecto**, así que la migración corre con las FK activas (el cliente activa `foreign_keys = ON` antes de migrar). Es seguro porque **ninguna tabla referencia `routine_exercises`**: el `DROP` no dispara cascadas ni violaciones, y la tabla nueva solo referencia a `routines`/`exercises`, cuyos datos ya cumplen las FK. Si en el futuro se reconstruye una tabla **padre** (`routines`, `exercises`, `workout_sessions`), el `DROP` implícito sí dispararía `ON DELETE CASCADE/SET NULL` en sus hijas: esa migración debe escribirse a mano (o desactivar FK fuera de la transacción).
- Test: `src/db/__tests__/migrations.test.ts` aplica 0000+0001, inserta datos de Fase 2 (rutina, ejercicios, sesión y series), aplica 0002 en una transacción con FK activas y comprueba filas conservadas, tipo texto, default `'10'`, índices, `foreign_key_check` vacío y cascadas.

### 11.7 Rutinas de ejemplo (seed)
- `SEED_ROUTINES: readonly SeedRoutine[]` y `seedRoutinesIfEmpty(db = appDb): number` en `src/db/seed.ts`: si `routines` está vacía, crea en una transacción 2 rutinas de la entrenadora (`isFromCoach = true`) con ejercicios del seed buscados **por nombre exacto**; los que no existan se omiten (y una rutina sin ningún ejercicio no se crea). Devuelve el número de rutinas creadas.
- Se llama en `src/app/_layout.tsx` justo después de `seedIfEmpty()` (mismo `try/catch` + `console.warn`), guardado por la marca `repvault-seed-routines-v1` en el kv-store.
- Instalaciones existentes (ejercicios ya sembrados, sin rutinas y sin marca) recibirán las rutinas de ejemplo en el siguiente arranque. No duplica nada: solo se inserta si `routines` está vacía.
- Si la usuaria borra todas sus rutinas, los ejemplos **no** reaparecen: la marca ya está escrita. Para volver a sembrar (solo en desarrollo) hay que borrar esa clave o cambiar su versión (`-v2`).

## 12. Integración con Salud (Fase 4)
Exportación **unidireccional** (RepVault → Salud) de los entrenamientos terminados a Apple Health (HealthKit) y Google Health Connect, más lectura best-effort del peso corporal para estimar calorías. SQLite sigue siendo la única fuente de verdad (§4.4).

### 12.1 Arquitectura

```mermaid
flowchart LR
  subgraph UI
    P["Perfil<br/>(tabs)/profile.tsx"]
    D["Detalle<br/>workout/[id].tsx"]
    L["_layout.tsx<br/>startHealthAutoSync"]
  end
  subgraph Stores
    W["useWorkoutStore<br/>finishSession"]
    H["useHealthStore"]
    E(("workoutEvents<br/>emitWorkoutSaved"))
  end
  subgraph Datos
    R["workoutRepository<br/>markSessionSynced / getUnsyncedSessions"]
    DB[("repvault.db")]
    KV[("kv-store<br/>repvault-health")]
  end
  subgraph SH["services/health"]
    REG["registry.getHealthService"]
    PS["platformService.*"]
    HK["healthkit.ios.ts"]
    HC["healthConnect.android.ts"]
    U["unsupported.ts"]
    C["calories.ts"]
  end
  W -- "1. guarda (sync)" --> R --> DB
  W -- "2. onSessionSaved(id)" --> E -- listener --> H
  L --> H
  P --> H
  D --> H
  H --> R
  H --> KV
  H --> C
  H --> REG --> PS
  PS -- iOS --> HK
  PS -- Android --> HC
  PS -- web / Jest --> U
```

Ficheros:

| Fichero | Autor | Contenido |
|---|---|---|
| `src/services/health/types.ts` | architect | `HealthPlatform`, `HealthPermissionStatus`, `HealthWorkoutPayload`, `HealthSyncResult`, `HealthService` (+ reglas del contrato), constantes de idempotencia. |
| `src/services/health/unsupported.ts` | architect | `unsupportedHealthService` (web, Jest, plataformas sin salud). |
| `src/services/health/calories.ts` | architect | `estimateStrengthCaloriesKcal`, `buildHealthWorkoutPayload` (puro). |
| `src/services/health/platformService.ts` | architect | Fallback: `platformHealthService = unsupportedHealthService`. |
| `src/services/health/platformService.ios.ts` | native-health | `export { healthKitService as platformHealthService } from './healthkit.ios'`. |
| `src/services/health/platformService.android.ts` | native-health | `export { healthConnectService as platformHealthService } from './healthConnect.android'`. |
| `src/services/health/healthkit.ios.ts` | native-health | `healthKitService: HealthService` (`@kingstinct/react-native-healthkit`). |
| `src/services/health/healthConnect.android.ts` | native-health | `healthConnectService: HealthService` (`react-native-health-connect`). |
| `src/services/health/registry.ts` | architect | `getHealthService()`, `setHealthServiceForTesting(service \| null)`. |
| `src/services/health/index.ts` | architect | Barril público (`healthService`, registro, tipos, cálculos). |
| `src/store/workoutEvents.ts` | architect | `onWorkoutSaved(listener) → unsubscribe`, `emitWorkoutSaved(id)`. |
| `src/types/health.ts` | architect | `GlobalStats`, `HealthRepositoryContract`, `HealthStoreOptions`, `PersistedHealthState`, `HealthStoreState`, `HealthSyncSummary`, `HealthStoreApi`. |
| `src/store/useHealthStore.ts` | mobile-dev | `createHealthStore(options)`, `useHealthStore`, `startHealthAutoSync(store?)`. |

### 12.2 Resolución por plataforma (Metro, TypeScript y Jest)
**Decisión:** un único punto con sufijo de plataforma, `platformService.{ts,ios.ts,android.ts}`, que exporta siempre `platformHealthService: HealthService`. Las implementaciones se llaman `healthkit.ios.ts` y `healthConnect.android.ts` (decisión de producto) y solo las importa su `platformService.<plataforma>.ts` con el sufijo explícito (`from './healthkit.ios'`).
- **Metro:** al importar `./platformService` elige `.ios.ts` / `.android.ts` / `.ts` (web). Como solo el fichero iOS importa `healthkit.ios.ts`, el bundle Android nunca incluye HealthKit (y viceversa), y web nunca carga módulos nativos.
- **TypeScript:** `tsc` (moduleResolution `bundler`, sin `moduleSuffixes`) resuelve `./platformService` al fallback `.ts`, que define el tipo. Los ficheros `.ios.ts`/`.android.ts` se comprueban igualmente (entran por el `include`), y deben anotar el tipo `HealthService`. Con el sufijo explícito en el import (`./healthkit.ios`) `tsc` resuelve el fichero directamente (verificado: `tsc --noEmit` limpio), y Metro/Jest también.
- **Jest:** el preset `jest-expo` hereda de `@react-native/jest-preset` `haste: { defaultPlatform: 'ios', platforms: ['android', 'ios', 'native'] }`, así que en Jest `./platformService` resolvería a `platformService.ios.ts` (HealthKit nativo, con nitro-modules) y rompería cualquier test que importe un store. `jest.setup.js` mockea globalmente `./src/services/health/platformService` con `unsupportedHealthService` (verificado: con un `.ios.ts` presente, el mock se aplica). Los tests de store inyectan el servicio (`createHealthStore({ service })` o `setHealthServiceForTesting`). Los tests de `healthkit.ios.ts`/`healthConnect.android.ts` los importan directamente con la librería nativa mockeada (`jest.mock('@kingstinct/react-native-healthkit', …)`). Ojo: con `defaultPlatform = 'ios'` el mock global de `platformService` recae sobre `platformService.ios.ts`; su test usa `jest.unmock('../platformService.ios')`.
- Los stores **no** importan el barril `@/services/health` por comodidad de tipos: tipos desde `@/services/health/types` o `@/types/health`, servicio desde `@/services/health/registry`.

### 12.3 Contrato `HealthService` (resumen; detalle en `types.ts`)
- `getPlatform(): HealthPlatform` (síncrono), `isAvailable()`, `getPermissionStatus()` (sin UI), `requestPermissions()` (diálogo), `saveWorkout(payload): HealthSyncResult`, `getLatestBodyWeightKg(): number | null`, `openSettings(): Promise<void>` (abre los ajustes donde se gestiona el acceso; nunca lanza; Android → `openHealthConnectSettings()` de la librería; iOS → `Linking.openURL('x-apple-health://')` (app Salud, donde está "Acceso a datos y dispositivos") y, si iOS lo rechaza, `Linking.openSettings()` (Ajustes de RepVault); `unsupported` → no-op).
- **Nunca lanzan.** Fallos → `false` / `'unavailable'` / `{ success: false, error }` / `null`. Mensajes de error en español.
- **Estado de permisos:** la fuente de verdad es la **escritura de entrenamientos**.
  - iOS: HealthKit no revela el estado de los permisos de lectura (privacidad). Solo `authorizationStatusFor(HKWorkoutTypeIdentifier)`: `sharingAuthorized → granted`, `sharingDenied → denied`, `notDetermined → not_determined`. El peso es best-effort: si no hay permiso de lectura devuelve vacío → `null` → se estima con 70 kg.
  - Android: `granted` si `getGrantedPermissions()` incluye `write ExerciseSession`; si no, `getPermissionStatus` devuelve `not_determined` (Health Connect no distingue "denegado" de "nunca pedido") y `requestPermissions` devuelve `denied` si tras el diálogo sigue sin concederse. Tras 2 rechazos el sistema ya no muestra el diálogo: la UI muestra "Abrir ajustes" (`openSettings()` → `openHealthConnectSettings()`).
  - SDK ausente / no soportado → `unavailable`.
- **Tipo de actividad:** HealthKit `HKWorkoutActivityType.traditionalStrengthTraining`; Health Connect `ExerciseType.STRENGTH_TRAINING` (usar las constantes de la librería, no números mágicos). Título = `payload.name`.
- **Calorías:** si `estimatedCaloriesKcal > 0`: HealthKit `totalEnergyBurned` / muestra `activeEnergyBurned` (kcal) asociada al workout; Health Connect `TotalCaloriesBurned` (ver §12.7: el permiso acordado es `WRITE_TOTAL_CALORIES_BURNED`) con el mismo intervalo. Solo se escribe si además está concedido ese permiso.

### 12.4 Idempotencia
Riesgo: la app muere entre escribir en Salud y `markSessionSynced` → reintento → duplicado. Mitigación por plataforma. La versión de registro es **estrictamente creciente en cada intento de guardado** (`nextHealthSyncVersion()` en `types.ts`: epoch en ms, y +1 si hay dos llamadas en el mismo ms; no depende del payload): tanto HealthKit como Health Connect solo reemplazan un objeto existente si la versión nueva es **mayor** (con una igual o menor la rechazan/ignoran), así que una versión fija (`1`) impediría que un reintento tras un cierre inesperado actualizara el registro:
- **HealthKit:** metadata `HKMetadataKeySyncIdentifier = sessionId` + `HKMetadataKeySyncVersion = nextHealthSyncVersion()` (HealthKit reemplaza el objeto con el mismo identificador de sincronización de la misma fuente si la versión es mayor, no duplica; workout y muestra de energía comparten versión dentro del mismo intento), además de `HKMetadataKeyExternalUUID = sessionId` y `repvault_session_id = sessionId` (`HEALTH_SESSION_METADATA_KEY`). La muestra `ActiveEnergyBurned` asociada lleva la misma metadata pero con su **propio** `HKMetadataKeySyncIdentifier = sessionId + ':active_kcal'` (`HEALTH_CALORIES_RECORD_SUFFIX`): es otro objeto de HealthKit y no debe compartir identificador con el workout (revisión de fin de Fase 4). Si la versión instalada de la librería no admite metadata en el workout, native-health debe consultar antes por `repvault_session_id` y no reescribir si existe.
- **Health Connect:** `metadata.clientRecordId = sessionId` (sesión) y `sessionId + ':total_kcal'` (constante local `HEALTH_CONNECT_TOTAL_CALORIES_SUFFIX` en `healthConnect.android.ts`; `HEALTH_CALORIES_RECORD_SUFFIX = ':active_kcal'` de `types.ts` queda sin uso en Android) para calorías, ambos con `clientRecordVersion = nextHealthSyncVersion()` (la librería la convierte a `Long`; ms epoch cabe): insertar con el mismo `clientRecordId` actualiza en lugar de duplicar solo si la versión es mayor.
- **Local:** `synced_to_health` solo pasa a `true` con `success: true`; un set en memoria de sesiones en vuelo evita dos exportaciones simultáneas de la misma sesión.

### 12.5 Flujo de sincronización
1. `finishSession` (sigue **síncrono**, devuelve el id): guarda en SQLite (transacción, §10.4). Solo si el guardado tuvo éxito llama a `options.onSessionSaved?.(id)` — por defecto `emitWorkoutSaved` — dentro de `try/catch` y **después** del `set()` que limpia la sesión activa. Nunca espera a Salud.
2. `startHealthAutoSync(store = useHealthStore)` (en `useHealthStore.ts`, llamado una vez desde `src/app/_layout.tsx` en un `useEffect` cuando `ready`; devuelve un `cleanup`):
   - `checkStatus()` al arrancar y después `syncAllPending()` si `autoSyncEnabled && permissionStatus === 'granted'`.
   - Se suscribe a `onWorkoutSaved`: si `autoSyncEnabled`, `void syncSession(id)`; siempre refresca `unsyncedCount`.
   - Se suscribe a `AppState` `'change'` → `'active'`: `checkStatus()` y, si procede, `syncAllPending()` (reintento de pendientes al volver al primer plano; la usuaria puede haber concedido permisos en Ajustes).
   - **Sin importación circular:** `useWorkoutStore` no importa nada de salud; `useHealthStore` no importa `useWorkoutStore`. Solo comparten `workoutEvents.ts`.
3. `syncSession(id)`: en vuelo → `false`; lee `getWorkoutSessionById`; ya sincronizada → `true`; no terminada → `false`; si `permissionStatus !== 'granted'` hace `checkStatus()` y, si sigue sin permiso, `false` **sin** `error` (no es un fallo); `buildHealthWorkoutPayload(row, latestWeightKg)` → `saveWorkout` → si `success`, `markSessionSynced` + `lastSyncAt = now()`; si no, `error = result.error`. Siempre refresca `unsyncedCount` y quita el id del set en vuelo (`finally`).
4. `syncAllPending()`: guardado por `isSyncing` (una sola ejecución a la vez), **secuencial** (más antigua primero) sobre `getUnsyncedSessions()`, devuelve `{ synced, failed }`. Las sesiones que ya están en vuelo (otro `syncSession`) se omiten y no cuentan como fallidas.
5. `connectHealth()`: `requestPermissions()`; si `granted` → `autoSyncEnabled = true`, lee peso, `syncAllPending()` (backfill de todo el historial previo).
6. Reintentos: arranque, vuelta a primer plano, `connectHealth`, activar auto-sync y foco de Perfil (`checkStatus()` en `useFocusEffect`). Sin temporizadores ni backoff: el volumen (unas pocas sesiones/día) no lo justifica.
7. Desactivar auto-sync no borra nada de Salud; las sesiones nuevas quedan pendientes (se ve el contador en Perfil y el indicador en el detalle).

`platform` se inicializa con el `getPlatform()` síncrono del servicio (`options.service ?? getHealthService()`), de modo que Perfil y `HealthSyncRow` no parpadean con "Salud no disponible" antes de `checkStatus()`. `openHealthSettings()` (acción del store) delega en `service.openSettings()` y nunca lanza.

**UI:** `HealthCard` con permiso `denied` muestra la ayuda y "Abrir ajustes" (`openHealthSettings`) en ambas plataformas; en iOS oculta "Conectar" (HealthKit solo muestra el diálogo la primera vez, después no hace nada); en Android mantiene "Conectar". El detalle de sesión (`workout/[id].tsx`) se suscribe a `lastSyncAt` del store y relee la sesión cuando cambia, para que `HealthSyncRow` refleje una sincronización automática en segundo plano.

Estado persistido (kv-store, clave `repvault-health`, `version: 1`, `partialize` → `PersistedHealthState`): `autoSyncEnabled` (por defecto `true`, solo actúa con permiso concedido), `lastSyncAt` (epoch ms | null), `latestWeightKg` (caché). `permissionStatus`, `platform`, `unsyncedCount`, `isSyncing`, `error` **no** se persisten (se recalculan con `checkStatus`).

### 12.6 Añadidos al repositorio (`workoutRepository.ts`, firmas en `HealthRepositoryContract`)
- `getWorkoutSessionById(sessionId, db?) → WorkoutSession | undefined`.
- `markSessionSynced(sessionId, db?) → boolean` (`true` si la sesión existe).
- `getUnsyncedSessions(db?) → WorkoutSession[]`: `ended_at IS NOT NULL AND synced_to_health = 0 ORDER BY ended_at ASC`.
- `getGlobalStats(db?) → GlobalStats { totalWorkouts, totalVolumeKg, totalExercises }`: sesiones terminadas, Σ peso×reps de series completadas de sesiones terminadas, y nº de ejercicios de la biblioteca.
- No requiere migración: `synced_to_health` existe desde Fase 1.

### 12.7 Configuración nativa (native-health)
Todo con Config Plugins en `app.config.ts` (CNG; `ios/`/`android/` no se versionan). Verificado con `expo config --type introspect` y `expo prebuild --clean --no-install` (carpetas generadas y borradas después).

**Plugins (`app.config.ts`)**
- `['@kingstinct/react-native-healthkit', { background: false, NSHealthShareUsageDescription, NSHealthUpdateUsageDescription }]`: escribe las dos claves de Info.plist y el entitlement `com.apple.developer.healthkit = true`. `background: false` omite `com.apple.developer.healthkit.background-delivery` (no se usa). No se declara `ios.entitlements` a mano para evitar duplicados. `healthkit.access` (historiales clínicos) no se añade.
- `'react-native-health-connect'` (el plugin de Expo va **dentro** del paquete desde v4; `expo-health-connect` NO se instala): añade a `MainActivity` el `intent-filter` `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE` y el `activity-alias` `ViewPermissionUsageActivity` (`VIEW_PERMISSION_USAGE` + categoría `HEALTH_PERMISSIONS`, permiso `START_VIEW_PERMISSION_USAGE`). El módulo Expo autolinkeado de la librería (`android-expo`) registra un `ReactActivityLifecycleListener` que llama a `HealthConnectPermissionDelegate.setPermissionDelegate(activity)`, así que **no hay que editar `MainActivity.onCreate`** ni escribir un plugin local; el manifiesto de la librería aporta `<queries><package android:name="com.google.android.apps.healthdata"/></queries>` (se fusiona al compilar con Gradle; no aparece en el `AndroidManifest.xml` de prebuild).
- `['expo-build-properties', { android: { minSdkVersion: 26 } }]`: RN 0.88 usa minSdk 24 por defecto (targetSdk 36 / compileSdk 37 ya cumplen). iOS: `ios.deploymentTarget` por defecto de SDK 58 (16.4) ≥ mínimo de la librería (`min_ios_version_supported` de RN = 15.1): no hace falta tocarlo.

**iOS (Info.plist / entitlements)**
- `NSHealthShareUsageDescription`: "RepVault lee tu peso corporal para estimar las calorías de tus entrenamientos."
- `NSHealthUpdateUsageDescription`: "RepVault guarda tus entrenamientos de fuerza y las calorías estimadas en la app Salud."
- La capability HealthKit debe estar activa en el App ID de Apple Developer (cuenta de pago) para builds firmadas en dispositivo/TestFlight.
- Servicio: escribe `HKWorkoutActivityType.traditionalStrengthTraining` (`saveWorkoutSample`) + muestra `ActiveEnergyBurned` (kcal) si `estimatedCaloriesKcal > 0`; lee `BodyMass` (kg) con `getMostRecentQuantitySample`.

**Android**
- `android.permissions`: `android.permission.health.WRITE_EXERCISE`, `READ_EXERCISE`, `WRITE_TOTAL_CALORIES_BURNED`, `READ_WEIGHT`.
- **Decisión TotalCaloriesBurned:** el producto fija `WRITE_TOTAL_CALORIES_BURNED` (en vez de `WRITE_ACTIVE_CALORIES_BURNED` del diseño inicial). Las kcal estimadas se escriben como `TotalCaloriesBurned`; su `clientRecordId` es `${sessionId}:total_kcal`. `requestPermissions` pide los cuatro permisos y el estado `granted` depende solo de `WRITE_EXERCISE`.
- La pantalla de justificación (obligatoria) hoy abre la app. Para publicar en Google Play debe mostrar la política de privacidad (pendiente antes de `main`).
- Si el usuario rechaza el diálogo dos veces, el sistema deja de mostrarlo: la UI sugiere abrir Health Connect (`openHealthConnectSettings()` de la librería, expuesto como `HealthService.openSettings()`).

**Dependencias (Fase 4, justificadas)**
- `@kingstinct/react-native-healthkit@^16.2.0`: acceso tipado a HealthKit (Nitro), plugin de Expo propio, metadata de sincronización en `saveWorkoutSample`.
- `react-native-nitro-modules@^0.37.2`: peer obligatorio de la anterior (`>=0.35`).
- `react-native-health-connect@^5.0.0`: cliente de Health Connect (Jetpack) con plugin Expo y delegado de permisos integrados.
- `expo-build-properties@~58.0.12`: `android.minSdkVersion = 26` sin tocar `android/`.

**Riesgos que requieren build real:** HealthKit no funciona en simulador con datos reales y exige capability/provisioning; Health Connect exige Android 8+ (minSdk 26) con la app Health Connect instalada (Android ≤ 13) y no está en emuladores sin Play Store; el prebuild no se ha compilado con Gradle/Xcode en esta fase.

### 12.8 Testing
- Puro (`node`): `calories.test.ts` (MET, peso por defecto, redondeo, payload), `registry.test.ts` (servicio nulo + override), `workoutEvents.test.ts`.
- Implementaciones nativas (native-health): `healthkit.test.ts` / `healthConnect.test.ts` / `platformServices.test.ts` con `jest.mock` de la librería; verificar mapeo de permisos, metadata de idempotencia (`HKMetadataKeySyncIdentifier`, `clientRecordId`), omisión de calorías si no son > 0 y que **ninguna** función lanza aunque la librería lance.
- Repositorio (mobile-dev): `markSessionSynced`, `getUnsyncedSessions` (excluye no terminadas y sincronizadas, orden ASC), `getGlobalStats`, con `createTestDb()`.
- Store (mobile-dev): `createHealthStore({ db, service: fakeService, storage: createMemoryStorage(), now })` con un `HealthService` falso (`jest.fn`): permisos, `syncSession` (éxito marca, fallo no marca y rellena `error`, sin permiso no exporta, doble llamada concurrente exporta una sola vez), `syncAllPending` secuencial y reentrada, `connectHealth` con backfill, persistencia de `autoSyncEnabled`/`lastSyncAt`, `startHealthAutoSync` con `emitWorkoutSaved`.
- `useWorkoutStore`: `finishSession` llama a `onSessionSaved` con el id solo al guardar con éxito, y un `onSessionSaved` que lanza no cambia el resultado.
- Pantallas: Perfil y detalle con `setHealthServiceForTesting(fake)`.
- Cobertura añadida (Fase 4, QA): `unsupported.test.ts` y `contract.test.ts` (con la librería nativa fallando, ambas implementaciones nunca lanzan), `nativeMocks.test.ts` (verifica los mocks de `__mocks__/`), `useHealthStore.test.ts` (estado, conexión, toggle, `syncSession`/`syncAllPending` incluido dedupe y reentrada, persistencia y `startHealthAutoSync`), `workoutHealthIntegration.test.ts` (`finishSession` → `onSessionSaved`, listener roto y Salud no disponible), `profile-screen.test.tsx` y `workout-detail-sync.test.tsx`.

## 13. Modo oscuro

### 13.1 Dependencia nueva: `expo-system-ui` (~58.0.7)
**Justificación:** en Android, `userInterfaceStyle: 'automatic'` de `app.config.ts` solo surte efecto si
`expo-system-ui` está instalado (su config plugin escribe el estilo en el tema nativo y habilita
`Appearance`). Sin él la app queda fijada en modo claro y las clases `dark:` de NativeWind nunca se
activan. Además aporta `SystemUI.setBackgroundColorAsync`, que pinta la vista raíz nativa con el
fondo del tema y evita destellos blancos (teclado, transiciones) en modo oscuro. Es un módulo
oficial de Expo, sin coste en iOS y compatible con CNG (se declara en `plugins`).

### 13.2 Funcionamiento
- **Estilos:** cada pantalla usa variantes `dark:` de NativeWind (`darkMode: 'media'` del preset), que
  siguen a `Appearance` de React Native.
- **Preferencia del usuario** (`src/store/useThemeStore.ts`): `system | light | dark`, persistida en el
  kv-store. Se aplica con `Appearance.setColorScheme('auto' | 'light' | 'dark')`, lo que actualiza a la vez
  `useColorScheme` y NativeWind. Se rehidrata de forma síncrona al importar el store en `_layout`, antes del
  primer render. Se elige en Perfil → Apariencia (`AppearanceSection`).
- **Navegación:** `navigationThemeFor()` (`src/constants/theme.ts`) adapta `DefaultTheme`/`DarkTheme` a la
  paleta de la app (`APP_COLORS`) para cabeceras, barra de pestañas y fondo entre transiciones.
- **Splash:** `expo-splash-screen` tiene variante `dark` (fondo `#000000`).
- **Tests:** `expo-system-ui` se mockea en `jest.setup.js`; `Appearance.setColorScheme` se espía en los tests
  del store y de `AppearanceSection`.

## 14. Copia de seguridad (JSON)

Módulo: `src/services/backup/backupService.ts`; UI: `src/components/profile/BackupCard.tsx` (Perfil).

### 14.1 Formato (`version: 1`)
```
{ "version": 1, "exportedAt": "<ISO>", "data": {
    "exercises": [], "routines": [], "routineExercises": [], "workoutSessions": [], "workoutSets": [] } }
```
Cada fila replica las columnas del esquema en camelCase. Las fechas (`createdAt`, `updatedAt`, `startedAt`,
`endedAt`, `exportedAt`) se serializan como cadenas ISO 8601 UTC; la BD guarda segundos, por lo que la
ida y vuelta es exacta. Los booleanos son `true/false` y los nulos `null`.

### 14.2 Importación: fusión por upsert
Es un **merge**: nunca borra datos locales ausentes del archivo. Cada fila se inserta con
`INSERT ... ON CONFLICT(id) DO UPDATE` (se sobrescriben todas las columnas salvo `id`), por lotes de 50
filas (límite de variables de SQLite). Todo ocurre en UNA transacción síncrona: cualquier error revierte
la importación completa.

### 14.3 Orden de claves foráneas
`exercises` -> `routines` -> `routine_exercises` -> `workout_sessions` -> `workout_sets`
(los padres siempre antes que los hijos; `PRAGMA foreign_keys = ON`).

### 14.4 Validación (`parseBackup`, sin librerías)
JSON válido, objeto con `version === 1` (versiones más nuevas se rechazan con un mensaje claro), `exportedAt`
y `data` con las cinco listas; tipos de cada campo (ids no vacíos, `muscleGroup` dentro de `MUSCLE_GROUPS`,
números finitos, fechas ISO), ids únicos por tabla e integridad referencial: el padre de cada fila
(ejercicio, rutina, sesión) debe estar en el archivo o ya existir en la BD; `routineId` de una sesión puede ser
`null`. Los errores se devuelven como `{ ok: false, error }` en español.

### 14.5 Flujo de importación en la UI
`pickBackupFile()` (selector + lectura + validación, sin tocar la BD) -> `Alert` de confirmación con el
resumen -> `importBackup(backup)` -> recarga de stores (ejercicios, rutinas, salud) y estadísticas. Las sesiones
importadas conservan su `syncedToHealth`; no se emite nada a Salud. La sesión activa del Workout Player no se modifica.

### 14.6 Tests
- `src/services/backup/__tests__/backupService.test.ts` (`node`): nombre de fichero, `buildBackup`, `parseBackup` (válidos e inválidos), `applyBackup` (round trip, idempotencia, upsert, merge, transacción, lotes de 50).
- `src/services/backup/__tests__/backupExpo.test.ts` (`node`, mocks propios de `expo-file-system`, `expo-sharing` y `expo-document-picker`): envoltorios de exportación e importación.
- `src/__tests__/components/BackupCard.test.tsx` (`jest-expo`): exportar (éxito, error, doble toque), importar (cancelado, alerta, "Cancelar", "Importar" con recarga de stores, archivo inválido).
