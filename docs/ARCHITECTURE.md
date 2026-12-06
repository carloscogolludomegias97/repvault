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
        integer target_reps "default 10"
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
- **Índices:** `routine_exercises(routine_id, order_index)`, `routine_exercises(exercise_id)`, `workout_sessions(started_at)`, `workout_sessions(ended_at)`, `workout_sessions(routine_id)`, `workout_sets(session_id, exercise_order, set_number)`, `workout_sets(exercise_id, session_id)`, `exercises(muscle_group)`. (Migración `0001_workout_player`: añade `exercise_order` y rehace los índices de `workout_sets` para el Workout Player; ver §10.)
- **Migraciones al arrancar.** `npm run db:generate` produce `drizzle/*.sql` + `drizzle/migrations.js`; el layout raíz (`src/app/_layout.tsx`) ejecuta `useDatabaseMigrations()` antes de ocultar el splash y muestra un texto de error si fallan. Nunca editar a mano una migración ya publicada; cambiar el esquema y generar una nueva.
- **Inyección de la base de datos.** `AppDatabase = BaseSQLiteDatabase<'sync', unknown, typeof schema>` acepta tanto el `db` de expo-sqlite como uno de better-sqlite3. Los repositorios reciben `db: AppDatabase = db` como parámetro; los tests inyectan `createTestDb().db` (SQLite en memoria con las mismas migraciones). En Jest, `jest.setup.js` sustituye `expo-sqlite` por un stub que lanza un error claro si se usa sin inyectar.

## 6. Configuración nativa
- `app.config.ts`: nombre `RepVault`, scheme `repvault`, `com.repvault.app` en iOS y Android.
- Los cambios nativos se hacen solo con Config Plugins; `ios/` y `android/` están en `.gitignore`.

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
- Ningún test toca la base de datos real del dispositivo ni la red.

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
  - `restDurationSeconds` (90 por defecto, preferencia): duración usada al completar una serie.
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
