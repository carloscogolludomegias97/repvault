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
3. **Zustand solo guarda estado efímero** (UI, sesión de entrenamiento en curso). Lo que deba sobrevivir a un cierre de la app se persiste en SQLite.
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
- **Índices:** `routine_exercises(routine_id, order_index)`, `routine_exercises(exercise_id)`, `workout_sessions(started_at)`, `workout_sessions(routine_id)`, `workout_sets(session_id, exercise_id, set_number)`, `workout_sets(exercise_id)`, `exercises(muscle_group)`.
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
