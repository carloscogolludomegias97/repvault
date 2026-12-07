# RepVault

Aplicación móvil nativa (iOS y Android) **offline-first** para una entrenadora personal. Guarda su biblioteca de ejercicios y notas técnicas, crea rutinas, registra las sesiones en el gimnasio y conserva todo el historial en el dispositivo, sin cuentas ni servidor.

Versión actual: **1.0.0** (ver [CHANGELOG.md](CHANGELOG.md)).

## Funcionalidades (v1.0)

- **Biblioteca de ejercicios:** alta, edición y borrado; grupos musculares, búsqueda sin acentos, notas técnicas y vídeo de referencia. Seed inicial de 10 ejercicios.
- **Rutinas:** constructor con orden, series, repeticiones y descanso; duplicar como propia; rutinas de ejemplo de la entrenadora.
- **Workout Player:** sesión activa persistente, rendimiento previo, temporizador de descanso, finalizar o descartar, historial y detalle.
- **Perfil:** estadísticas locales, apariencia Sistema/Claro/Oscuro y copia de seguridad en JSON (exportar e importar con validación).

La integración con Apple Salud y Google Health Connect está pospuesta a la v2.0.

## Stack

- Expo SDK 58 + React Native 0.88 (Development Builds, CNG)
- TypeScript en modo `strict`
- Expo Router (rutas en `src/app/`)
- `expo-sqlite` + Drizzle ORM (esquema en `src/db/schema.ts`, migraciones en `drizzle/`)
- Zustand (estado global)
- NativeWind v4 / Tailwind CSS
- Jest + React Native Testing Library

## Requisitos

- macOS con Apple Silicon.
- **Node 22** mediante nvm:
  ```bash
  export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"
  nvm install 22 && nvm use 22
  ```
- **Xcode** instalado y seleccionado como herramienta activa:
  ```bash
  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
  ```
- **CocoaPods** (para las dependencias nativas de iOS).
- **Android Studio** con el JDK embebido, y la variable de entorno:
  ```bash
  export ANDROID_HOME=$HOME/Library/Android/sdk
  ```

## Instalación

```bash
npm install
```

## Compilación nativa (Development Builds)

RepVault **no funciona en Expo Go**: usa módulos nativos propios, así que hay que compilar un Development Build.

```bash
# Genera (o regenera desde cero) las carpetas ios/ y android/
npx expo prebuild --clean

# iOS (simulador o dispositivo conectado)
npx expo run:ios      # o: npm run ios

# Android (emulador o dispositivo conectado)
npx expo run:android  # o: npm run android

# Arrancar Metro para un Development Build ya instalado
npx expo start --dev-client
```

> **`ios/` y `android/` se generan automáticamente (Continuous Native Generation).** No se editan a mano: los cambios nativos se hacen en `app.config.ts` (y en los config plugins). Ambas carpetas están en `.gitignore`.

### Solución de problemas

- **"Cannot find native module"**: tras añadir una dependencia con código nativo, hay que recompilar la app (`npx expo prebuild --clean` y después `npx expo run:ios` o `npx expo run:android`). Metro no basta.
- **La primera compilación de Android es lenta** (descarga de Gradle y dependencias). Las siguientes son mucho más rápidas.

## Scripts

| Script | Qué hace |
|---|---|
| `npm start` | `expo start` (Metro) |
| `npm run ios` | `expo run:ios` (compila e instala el Development Build) |
| `npm run android` | `expo run:android` (compila e instala el Development Build) |
| `npm run web` | `expo start --web` (vista web de desarrollo; no es el objetivo de v1.0) |
| `npm run lint` | `expo lint` (ESLint con la configuración de Expo) |
| `npm test` | `jest` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:generate` | `drizzle-kit generate` (nueva migración tras cambiar el esquema) |

## Tests y calidad

Antes de dar por terminado un cambio:

```bash
npx tsc --noEmit             # tipos
npm run lint                 # ESLint
npm test                     # tests Jest
npx expo config --type introspect   # configuración de Expo resuelta
```

## Estructura de carpetas

```
src/
├── app/           # Rutas de Expo Router (pestañas, ejercicios, rutinas, sesiones)
├── components/    # Componentes UI reutilizables
├── constants/     # Colores y tema
├── db/            # Esquema Drizzle, cliente, repositorios, seed y BD de pruebas
├── services/      # Copia de seguridad JSON
├── store/         # Stores de Zustand (ejercicios, rutinas, sesión, tema)
├── types/         # Tipos de dominio
├── utils/         # Utilidades puras (tiempo, búsqueda, formato...)
└── __tests__/     # Tests de componentes y pantallas
drizzle/           # Migraciones SQL generadas
docs/              # Documentación técnica
```

Alias de importación: `@/*` apunta a `src/*`.

## Ramas y commits

Flujo de ramas obligatorio:

```
development  →  preproduction  →  main
(desarrollo)    (TestFlight /      (producción)
                 Google Play
                 Internal Testing)
```

- Todo el trabajo diario se hace en `development` o en ramas `feat/*` que se fusionan en `development`.
- Nunca se hacen commits directos en `main`.
- Los mensajes de commit siguen [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/): `feat:`, `fix:`, `chore:`, `test:`, `docs:`.

## Documentación

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): arquitectura, modelo de datos, decisiones técnicas y estrategia de tests.
- [CHANGELOG.md](CHANGELOG.md): historial de versiones.
