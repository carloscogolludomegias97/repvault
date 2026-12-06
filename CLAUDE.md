# RepVault — Guía Maestra de Desarrollo

## Propósito del Proyecto
Aplicación móvil nativa (iOS y Android) 100% offline-first para:
1. Registrar y conservar los entrenamientos, ejercicios y notas técnicas de una entrenadora personal.
2. Crear rutinas personalizadas combinando esos ejercicios.
3. Registrar sesiones activas en el gimnasio (series, repeticiones, peso, descansos).
4. Sincronizar entrenamientos completados con **Apple Health (HealthKit)** y **Google Health Connect**.

## Stack Tecnológico
- **Framework:** React Native + Expo (Continuous Native Generation / Development Builds). Prohibido depender de Expo Go.
- **Lenguaje:** TypeScript en modo `strict`.
- **Navegación:** Expo Router (file-based routing en `src/app/`).
- **Base de datos local:** `expo-sqlite` + Drizzle ORM (esquema en `src/db/schema.ts`).
- **Estado global:** Zustand (`src/store/`).
- **UI / Estilos:** NativeWind (Tailwind CSS para React Native).
- **Salud Nativa:** `@kingstinct/react-native-healthkit` (iOS) y `react-native-health-connect` (Android).
- **Testing:** Jest + React Native Testing Library.
- **Entorno local:** macOS Apple Silicon con Xcode y Android Studio disponibles.

## Flujo de Git (Estrictamente Obligatorio)
- `main`: Versión final de producción. **Nunca hacer commits directos aquí.**
- `preproduction`: Rama de pruebas y builds para TestFlight / Google Play Internal Testing.
- `development`: **Rama principal de trabajo.** Todo el desarrollo diario ocurre aquí o en ramas `feat/*` que se fusionan a `development`.
- Formato de commits: Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).

## Estrategia de Delegación Multi-Agente
- **Opus (`architect`):** Diseño de arquitectura, esquemas de base de datos, resolución de bloqueos nativos complejos y revisión de código antes de cerrar una fase.
- **Sonnet (`mobile-dev`):** Implementación de pantallas, componentes, lógica de negocio, estado y consultas SQLite.
- **Sonnet (`native-health`):** Config plugins de Expo, permisos (`Info.plist`, `AndroidManifest.xml`) e integración con HealthKit y Health Connect.
- **Haiku (`qa-docs`):** Tests unitarios, tipos TypeScript, datos de prueba (mocks/seeds), linting y actualización de documentación.

## Reglas de Ejecución Autónoma
1. Antes de dar por terminada cualquier tarea o fase, ejecuta siempre:
   - `npx tsc --noEmit` (sin errores de tipos)
   - `npm run lint` (sin errores de linter)
   - `npm test` (todos los tests en verde)
2. Si un test o compilación falla, corrígelo automáticamente sin pedir intervención al usuario hasta que pase.
3. Haz commits atómicos en `development` al completar cada hito lógico.
4. No instales librerías nuevas sin justificarlo en `docs/ARCHITECTURE.md`.