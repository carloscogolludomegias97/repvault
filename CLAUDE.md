# RepVault — Guía Maestra de Desarrollo

## Propósito del Proyecto
Aplicación móvil nativa (iOS y Android) 100% offline-first para:
1. Registrar y conservar los ejercicios y notas técnicas de una entrenadora personal.
2. Crear rutinas personalizadas combinando esos ejercicios.
3. Registrar sesiones activas en el gimnasio (series, repeticiones, peso, descansos).
4. Consultar estadísticas locales y hacer copias de seguridad en JSON (exportar / importar).

## Estado del Proyecto
- **v1.0.0 (MVP 1) — publicada en `preproduction`, PR abierto hacia `main`.** Funcionalidades y limitaciones en `CHANGELOG.md`.
- **Pospuesto a v2.0:** sincronización con **Apple Health (HealthKit)** y **Google Health Connect**. Se eliminó todo el código, plugins, permisos y librerías de salud. Lo único que permanece es la columna `workout_sessions.synced_to_health` (siempre `false` en v1.0) y el campo `syncedToHealth` del formato de copia de seguridad; no los borres. El diseño de referencia está en `docs/ARCHITECTURE.md` §12.
- La app no hace peticiones de red: los datos viven solo en el dispositivo.

## Stack Tecnológico
- **Framework:** React Native + Expo SDK 58 (Continuous Native Generation / Development Builds con `expo-dev-client`). Prohibido depender de Expo Go.
- **Lenguaje:** TypeScript en modo `strict`.
- **Navegación:** Expo Router (file-based routing en `src/app/`).
- **Base de datos local:** `expo-sqlite` + Drizzle ORM (esquema en `src/db/schema.ts`, migraciones en `drizzle/`, repositorios síncronos en `src/db/repositories/`).
- **Estado global:** Zustand (`src/store/`), con persistencia en el kv-store de `expo-sqlite`.
- **UI / Estilos:** NativeWind (Tailwind CSS para React Native), con variantes `dark:` en todas las pantallas (modo oscuro vía `expo-system-ui`).
- **Copia de seguridad:** `expo-file-system`, `expo-sharing` y `expo-document-picker` (`src/services/backup/`).
- **Testing:** Jest + React Native Testing Library; SQLite en memoria con better-sqlite3 (`src/db/testing/createTestDb.ts`).
- **Entorno local:** macOS Apple Silicon con Xcode y Android Studio disponibles. Instrucciones de compilación en `README.md`.

## Flujo de Git (Estrictamente Obligatorio)
- `main`: Versión final de producción. **Nunca hacer commits ni push directos aquí; solo se actualiza mediante PR desde `preproduction`.**
- `preproduction`: Rama de pruebas y builds para TestFlight / Google Play Internal Testing. Se actualiza con `git merge --no-ff development`.
- `development`: **Rama principal de trabajo.** Todo el desarrollo diario ocurre aquí o en ramas `feat/*` que se fusionan a `development`.
- Formato de commits: Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).
- Cada release se documenta en `CHANGELOG.md` y sube `version` (y `ios.buildNumber` / `android.versionCode`) en `app.config.ts` y `package.json`.

## Estrategia de Delegación Multi-Agente
- **Opus (`architect`):** Diseño de arquitectura, esquemas de base de datos, resolución de bloqueos nativos complejos y revisión de código antes de cerrar una fase o release.
- **Sonnet (`mobile-dev`):** Implementación de pantallas, componentes, lógica de negocio, estado, consultas SQLite y copia de seguridad.
- **Sonnet (`native-health`):** Configuración nativa: `app.config.ts`, Config Plugins de Expo, permisos (`Info.plist`, `AndroidManifest.xml`), módulos nativos de Expo y diagnóstico de builds iOS/Android. En v2.0 retomará HealthKit y Health Connect.
- **Haiku (`qa-docs`):** Tests unitarios, tipos TypeScript, datos de prueba (mocks/seeds), linting y actualización de documentación (`README.md`, `CHANGELOG.md`, `docs/ARCHITECTURE.md`).

## Reglas de Ejecución Autónoma
1. Antes de dar por terminada cualquier tarea o fase, ejecuta siempre:
   - `npx tsc --noEmit` (sin errores de tipos)
   - `npm run lint` (sin errores de linter)
   - `npm test` (todos los tests en verde)
   - `npx expo config --type introspect` si cambias `app.config.ts` o dependencias nativas.
2. Si un test o compilación falla, corrígelo automáticamente sin pedir intervención al usuario hasta que pase.
3. Haz commits atómicos en `development` al completar cada hito lógico.
4. No instales librerías nuevas sin justificarlo en `docs/ARCHITECTURE.md`.
5. Las carpetas `ios/` y `android/` son generadas (CNG, ignoradas por git): cualquier cambio nativo va por `app.config.ts` o Config Plugins. Tras añadir o quitar una dependencia nativa hay que recompilar (`npx expo prebuild --clean` + `npm run ios` / `npm run android`); si no, la app falla con "Cannot find native module".
