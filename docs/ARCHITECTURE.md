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

Política: no se añade ninguna librería sin justificarla en este documento.

## 3. Estructura de carpetas

```
src/
├── app/                 # Rutas de Expo Router (solo pantallas y layouts)
├── components/          # Componentes UI reutilizables (NativeWind)
├── constants/           # Constantes (colores, temas)
├── db/
│   ├── schema.ts        # Esquema Drizzle (fuente de verdad del modelo de datos)
│   └── repositories/    # Acceso a datos; la UI nunca consulta SQLite directamente
├── services/
│   └── health/          # Abstracción común HealthKit / Health Connect
├── store/               # Stores de Zustand
├── types/               # Tipos de dominio compartidos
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

## 5. Configuración nativa
- `app.config.ts`: nombre `RepVault`, scheme `repvault`, `com.repvault.app` en iOS y Android.
- Los cambios nativos se hacen solo con Config Plugins; `ios/` y `android/` están en `.gitignore`.

## 6. Scripts

| Script | Comando |
|---|---|
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `expo lint` |
| `npm test` | `jest` |
| `npm run db:generate` | `drizzle-kit generate` |
