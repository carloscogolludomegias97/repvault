# Changelog

Todos los cambios notables de RepVault se documentan en este fichero.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto sigue [Versionado Semántico](https://semver.org/lang/es/).

## [1.0.0] - 2026-12-07

Primera versión (MVP 1): aplicación offline-first para registrar la biblioteca de ejercicios, crear rutinas y entrenar en el gimnasio.

### Añadido

#### Biblioteca de ejercicios
- Alta, edición, consulta y borrado de ejercicios.
- Grupos musculares (pecho, espalda, piernas, hombros, brazos, core, cuerpo completo y cardio) con filtros.
- Búsqueda insensible a mayúsculas y a acentos (p. ej. "elite" encuentra "Élite").
- Notas técnicas de la entrenadora por ejercicio y enlace opcional a vídeo (http/https validado).
- Protecciones de borrado: un ejercicio con series registradas no se puede borrar (se conserva el historial) y la UI avisa de las rutinas que lo usan antes de quitarlo.
- Seed inicial de 10 ejercicios de ejemplo con notas técnicas, cargado una sola vez.

#### Rutinas
- Constructor de rutinas: añadir ejercicios, reordenarlos y definir series, repeticiones (p. ej. `10` o `8-10`) y descanso por ejercicio.
- Duplicar cualquier rutina como rutina propia para personalizarla sin perder la original.
- Rutinas de la entrenadora sembradas en el primer arranque (no se vuelven a crear si se borran).
- Lanzar una rutina al Workout Player; sus objetivos (series, repeticiones, descanso) se muestran como guía, sin precargar pesos.

#### Workout Player
- Sesión activa persistente: sobrevive a cierres de la app y se retoma desde la pestaña Entrenar.
- Rendimiento previo ("Anterior: 40 kg × 10") por ejercicio, calculado con consultas indexadas.
- Temporizador de descanso basado en instantes absolutos (funciona en segundo plano), con ajuste de +/- tiempo.
- Finalizar el entrenamiento (guardado atómico en una transacción) o descartarlo.
- Historial de sesiones y detalle por sesión con volumen total.
- Borrado de sesiones del historial.

#### Perfil
- Estadísticas locales (sesiones, volumen y actividad).
- Apariencia: Sistema, Claro u Oscuro, con modo oscuro también en Android.
- Copia de seguridad en JSON: exportar y compartir el fichero, e importar con validación previa completa y fusión (upsert) dentro de una única transacción.

#### Técnico
- Arquitectura offline-first: SQLite (`expo-sqlite`) como fuente de verdad con Drizzle ORM y migraciones versionadas que se aplican al arrancar.
- Expo SDK 58 con Development Builds (CNG); sin dependencia de Expo Go.
- Estado con Zustand y persistencia de la sesión activa en el kv-store de expo-sqlite.
- Estilos con NativeWind (Tailwind CSS).
- Tests con Jest y React Native Testing Library sobre SQLite en memoria (better-sqlite3).

### Pospuesto a v2.0
- Integración con Apple Salud (HealthKit) y Google Health Connect. La columna `workout_sessions.synced_to_health` queda reservada y siempre vale `false` en v1.0; el campo `syncedToHealth` se mantiene en el formato de copia de seguridad para compatibilidad.

### Limitaciones conocidas
- El historial muestra las últimas 20 sesiones.
- Restaurar una copia de seguridad en una instalación nueva puede duplicar los ejercicios y rutinas de ejemplo del seed (los UUID son distintos y no se deduplica por nombre). Los duplicados no tienen series y se pueden borrar a mano.
