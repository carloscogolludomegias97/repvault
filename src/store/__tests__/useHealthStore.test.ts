import { AppState } from 'react-native';

import { workoutSessions } from '@/db/schema';
import { createTestDb, type TestDb } from '@/db/testing/createTestDb';
import { createHealthStore, startHealthAutoSync } from '@/store/useHealthStore';
import { createMemoryStorage, type MemoryStorage } from '@/store/persistStorage';
import { clearWorkoutSavedListenersForTesting, emitWorkoutSaved } from '@/store/workoutEvents';
import type { HealthPermissionStatus, HealthService, HealthSyncResult } from '@/services/health/types';
import { HEALTH_STORE_PERSIST_KEY } from '@/types/health';

/** Fake de `HealthService`: cada método es un jest.fn con valores por defecto neutros. */
type Fake = Record<keyof HealthService, jest.Mock>;

function makeFake(platform: 'apple_health' | 'health_connect' = 'apple_health'): Fake {
  return {
    getPlatform: jest.fn(() => platform),
    isAvailable: jest.fn(async () => true),
    getPermissionStatus: jest.fn(async (): Promise<HealthPermissionStatus> => 'granted'),
    requestPermissions: jest.fn(async (): Promise<HealthPermissionStatus> => 'granted'),
    saveWorkout: jest.fn(async (): Promise<HealthSyncResult> => ({ success: true, externalId: 'ext-1' })),
    getLatestBodyWeightKg: jest.fn(async (): Promise<number | null> => null),
    openSettings: jest.fn(async (): Promise<void> => undefined),
  };
}

const asService = (f: Fake) => f as unknown as HealthService;

/** Espera a que se resuelvan las promesas pendientes (cadenas async del store). */
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Promesa controlable para simular operaciones en vuelo. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const T0 = Date.parse('2026-12-06T10:00:00Z');
const START = Date.parse('2026-12-01T10:00:00Z');
const HOUR = 60 * 60 * 1000;

describe('useHealthStore (createHealthStore)', () => {
  let testDb: TestDb;
  let storage: MemoryStorage;
  let service: Fake;
  let now: number;

  const newStore = (s: MemoryStorage = storage) =>
    createHealthStore({ db: testDb.db, service: asService(service), storage: s, now: () => now });

  let store: ReturnType<typeof newStore>;
  const state = () => store.getState();

  /** Inserta una sesión cruda (fechas controladas). `endedAt` null = en curso. */
  const addSession = (id: string, endedAt: number | null, startedAt = START) => {
    testDb.db
      .insert(workoutSessions)
      .values({
        id,
        name: `Sesión ${id}`,
        startedAt: new Date(startedAt),
        endedAt: endedAt === null ? null : new Date(endedAt),
        durationSeconds: endedAt === null ? null : Math.round((endedAt - startedAt) / 1000),
      })
      .run();
  };

  const syncedFlag = (id: string) =>
    testDb.db.select().from(workoutSessions).all().find((r) => r.id === id)?.syncedToHealth;

  beforeEach(() => {
    testDb = createTestDb();
    storage = createMemoryStorage();
    service = makeFake();
    now = T0;
    store = newStore();
  });

  afterEach(() => {
    testDb.close();
    jest.restoreAllMocks();
  });

  describe('estado inicial', () => {
    it('platform sale del getPlatform() síncrono del servicio, sin esperar a checkStatus', () => {
      expect(state().platform).toBe('apple_health');
      service = makeFake('health_connect');
      expect(newStore().getState().platform).toBe('health_connect');
    });
  });

  describe('openHealthSettings', () => {
    it('delega en service.openSettings', async () => {
      await state().openHealthSettings();
      expect(service.openSettings).toHaveBeenCalledTimes(1);
    });
    it('no lanza si el servicio rechaza', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      service.openSettings.mockRejectedValue(new Error('x'));
      await expect(state().openHealthSettings()).resolves.toBeUndefined();
    });
  });

  describe('checkStatus', () => {
    it('refresca plataforma, permiso y pendientes sin lanzar', async () => {
      addSession('a', START + HOUR);
      addSession('b', START + 2 * HOUR);
      addSession('en-curso', null);

      await state().checkStatus();

      expect(state()).toMatchObject({
        platform: 'apple_health',
        permissionStatus: 'granted',
        unsyncedCount: 2,
      });
    });

    it('lee el peso solo si el permiso está concedido', async () => {
      service.getLatestBodyWeightKg.mockResolvedValue(81.5);
      service.getPermissionStatus.mockResolvedValue('denied');

      await state().checkStatus();
      expect(service.getLatestBodyWeightKg).not.toHaveBeenCalled();
      expect(state().latestWeightKg).toBeNull();

      service.getPermissionStatus.mockResolvedValue('granted');
      await state().checkStatus();
      expect(service.getLatestBodyWeightKg).toHaveBeenCalledTimes(1);
      expect(state().latestWeightKg).toBe(81.5);
    });

    it('si la plataforma no está disponible no consulta el permiso', async () => {
      service.isAvailable.mockResolvedValue(false);

      await state().checkStatus();

      expect(state().permissionStatus).toBe('unavailable');
      expect(service.getPermissionStatus).not.toHaveBeenCalled();
    });

    it('un null del sensor no borra el peso cacheado', async () => {
      store.setState({ latestWeightKg: 70 });
      service.getLatestBodyWeightKg.mockResolvedValue(null);

      await state().checkStatus();

      expect(state().latestWeightKg).toBe(70);
    });

    it('si el servicio lanza, deja unavailable con error y no lanza', async () => {
      service.isAvailable.mockRejectedValue(new Error('sin módulo'));

      await expect(state().checkStatus()).resolves.toBeUndefined();

      expect(state().permissionStatus).toBe('unavailable');
      expect(state().error).toBe('sin módulo');
    });
  });

  describe('connectHealth', () => {
    it('concedido: activa autosync, lee el peso, hace backfill y guarda lastSyncAt', async () => {
      addSession('a', START + HOUR);
      addSession('b', START + 2 * HOUR);
      service.getLatestBodyWeightKg.mockResolvedValue(80);

      const status = await state().connectHealth();

      expect(status).toBe('granted');
      expect(service.requestPermissions).toHaveBeenCalledTimes(1);
      expect(state()).toMatchObject({
        permissionStatus: 'granted',
        autoSyncEnabled: true,
        latestWeightKg: 80,
        unsyncedCount: 0,
        lastSyncAt: T0,
        isSyncing: false,
      });
      expect(service.saveWorkout).toHaveBeenCalledTimes(2);
      expect(syncedFlag('a')).toBe(true);
      expect(syncedFlag('b')).toBe(true);
    });

    it('denegado: no sincroniza y deja status denied', async () => {
      addSession('a', START + HOUR);
      service.requestPermissions.mockResolvedValue('denied');

      const status = await state().connectHealth();

      expect(status).toBe('denied');
      expect(state()).toMatchObject({ permissionStatus: 'denied', error: null, lastSyncAt: null });
      expect(service.saveWorkout).not.toHaveBeenCalled();
      expect(syncedFlag('a')).toBe(false);
    });

    it('si requestPermissions lanza devuelve unavailable sin lanzar', async () => {
      service.requestPermissions.mockRejectedValue(new Error('diálogo roto'));

      await expect(state().connectHealth()).resolves.toBe('unavailable');

      expect(state()).toMatchObject({ permissionStatus: 'unavailable', error: 'diálogo roto' });
    });
  });

  describe('toggleAutoSync', () => {
    it('al activarlo con permiso concedido lanza el backfill', async () => {
      addSession('a', START + HOUR);
      store.setState({ autoSyncEnabled: false, permissionStatus: 'granted' });

      store.getState().toggleAutoSync();
      expect(state().autoSyncEnabled).toBe(true);
      await flush();

      expect(service.saveWorkout).toHaveBeenCalledTimes(1);
      expect(syncedFlag('a')).toBe(true);
    });

    it('al desactivarlo no sincroniza', async () => {
      addSession('a', START + HOUR);
      store.setState({ permissionStatus: 'granted' });

      store.getState().toggleAutoSync();
      await flush();

      expect(state().autoSyncEnabled).toBe(false);
      expect(service.saveWorkout).not.toHaveBeenCalled();
    });

    it('al activarlo sin permiso solo cambia el flag', async () => {
      addSession('a', START + HOUR);
      store.setState({ autoSyncEnabled: false, permissionStatus: 'denied' });

      store.getState().toggleAutoSync();
      await flush();

      expect(state().autoSyncEnabled).toBe(true);
      expect(service.saveWorkout).not.toHaveBeenCalled();
    });
  });

  describe('syncSession', () => {
    beforeEach(() => {
      store.setState({ permissionStatus: 'granted' });
    });

    it('éxito: llama a saveWorkout, marca synced_to_health en BD, lastSyncAt y actualiza pendientes', async () => {
      addSession('s1', START + HOUR);
      addSession('s2', START + 2 * HOUR);
      store.setState({ unsyncedCount: 2 });

      await expect(state().syncSession('s1')).resolves.toBe(true);

      expect(service.saveWorkout).toHaveBeenCalledTimes(1);
      expect(syncedFlag('s1')).toBe(true);
      expect(syncedFlag('s2')).toBe(false);
      expect(state()).toMatchObject({ lastSyncAt: T0, error: null, unsyncedCount: 1 });
    });

    it('fallo de la plataforma: devuelve false, guarda el error y deja la sesión pendiente', async () => {
      addSession('s1', START + HOUR);
      service.saveWorkout.mockResolvedValue({ success: false, error: 'Sin permiso de escritura' });

      await expect(state().syncSession('s1')).resolves.toBe(false);

      expect(state().error).toBe('Sin permiso de escritura');
      expect(syncedFlag('s1')).toBe(false);
      expect(state().lastSyncAt).toBeNull();
      expect(state().unsyncedCount).toBe(1);
    });

    it('fallo sin mensaje: usa un error genérico en español', async () => {
      addSession('s1', START + HOUR);
      service.saveWorkout.mockResolvedValue({ success: false });

      await state().syncSession('s1');

      expect(state().error).toBe('No se pudo sincronizar con Salud.');
    });

    it('si saveWorkout lanza: no lanza, devuelve false y registra el error', async () => {
      addSession('s1', START + HOUR);
      service.saveWorkout.mockRejectedValue(new Error('explota'));

      await expect(state().syncSession('s1')).resolves.toBe(false);

      expect(state().error).toBe('explota');
      expect(syncedFlag('s1')).toBe(false);
    });

    it('sin permiso cacheado: revalida, no exporta y devuelve false sin error', async () => {
      addSession('s1', START + HOUR);
      store.setState({ permissionStatus: 'denied' });
      service.getPermissionStatus.mockResolvedValue('denied');

      await expect(state().syncSession('s1')).resolves.toBe(false);

      expect(service.getPermissionStatus).toHaveBeenCalled();
      expect(service.saveWorkout).not.toHaveBeenCalled();
      expect(state().error).toBeNull();
      expect(syncedFlag('s1')).toBe(false);
    });

    it('permiso cacheado desactualizado: revalida y exporta si el sistema ya lo concedió', async () => {
      addSession('s1', START + HOUR);
      store.setState({ permissionStatus: 'not_determined' });

      await expect(state().syncSession('s1')).resolves.toBe(true);

      expect(state().permissionStatus).toBe('granted');
      expect(service.saveWorkout).toHaveBeenCalledTimes(1);
    });

    it('ya sincronizada: devuelve true sin llamar al servicio', async () => {
      addSession('s1', START + HOUR);
      testDb.db.update(workoutSessions).set({ syncedToHealth: true }).run();

      await expect(state().syncSession('s1')).resolves.toBe(true);
      expect(service.saveWorkout).not.toHaveBeenCalled();
    });

    it('sesión inexistente o en curso: devuelve false sin exportar', async () => {
      addSession('en-curso', null);

      await expect(state().syncSession('no-existe')).resolves.toBe(false);
      await expect(state().syncSession('en-curso')).resolves.toBe(false);

      expect(service.saveWorkout).not.toHaveBeenCalled();
    });

    it('dos llamadas concurrentes a la misma sesión exportan una sola vez', async () => {
      addSession('s1', START + HOUR);
      const gate = deferred<HealthSyncResult>();
      service.saveWorkout.mockReturnValueOnce(gate.promise);

      const first = state().syncSession('s1');
      const second = state().syncSession('s1');
      expect(await second).toBe(false);

      gate.resolve({ success: true });
      expect(await first).toBe(true);

      expect(service.saveWorkout).toHaveBeenCalledTimes(1);
      expect(syncedFlag('s1')).toBe(true);
    });

    it('payload: sessionId, nombre, fechas, duración y kcal estimadas con el peso cacheado', async () => {
      addSession('s1', START + HOUR);
      store.setState({ latestWeightKg: 80 });

      await state().syncSession('s1');

      expect(service.saveWorkout).toHaveBeenCalledWith({
        sessionId: 's1',
        name: 'Sesión s1',
        startedAt: new Date(START),
        endedAt: new Date(START + HOUR),
        durationSeconds: 3600,
        estimatedCaloriesKcal: 400, // MET 5 × 80 kg × 1 h
      });
    });

    it('payload: sin peso conocido estima con 70 kg', async () => {
      addSession('s1', START + HOUR);

      await state().syncSession('s1');

      expect(service.saveWorkout.mock.calls[0][0]).toMatchObject({ estimatedCaloriesKcal: 350 });
    });
  });

  describe('syncAllPending', () => {
    beforeEach(() => {
      store.setState({ permissionStatus: 'granted' });
    });

    it('sincroniza secuencialmente y cuenta synced/failed', async () => {
      addSession('s1', START + HOUR);
      addSession('s2', START + 2 * HOUR);
      addSession('s3', START + 3 * HOUR);
      service.saveWorkout
        .mockResolvedValueOnce({ success: true })
        .mockResolvedValueOnce({ success: false, error: 'falla' })
        .mockResolvedValueOnce({ success: true });

      const summary = await state().syncAllPending();

      expect(summary).toEqual({ synced: 2, failed: 1 });
      expect(service.saveWorkout.mock.calls.map((c) => c[0].sessionId)).toEqual(['s1', 's2', 's3']);
      expect(syncedFlag('s2')).toBe(false);
      expect(state()).toMatchObject({ isSyncing: false, unsyncedCount: 1 });
    });

    it('nunca hay más de una exportación en vuelo', async () => {
      addSession('s1', START + HOUR);
      addSession('s2', START + 2 * HOUR);
      let inFlight = 0;
      let maxInFlight = 0;
      service.saveWorkout.mockImplementation(async () => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await flush();
        inFlight -= 1;
        return { success: true };
      });

      await state().syncAllPending();

      expect(maxInFlight).toBe(1);
    });

    it('reentrada: mientras hay un syncAllPending en curso, la segunda llamada devuelve {0,0}', async () => {
      addSession('s1', START + HOUR);
      const gate = deferred<HealthSyncResult>();
      service.saveWorkout.mockReturnValueOnce(gate.promise);

      const running = state().syncAllPending();
      expect(state().isSyncing).toBe(true);
      expect(await state().syncAllPending()).toEqual({ synced: 0, failed: 0 });

      gate.resolve({ success: true });
      expect(await running).toEqual({ synced: 1, failed: 0 });
      expect(service.saveWorkout).toHaveBeenCalledTimes(1);
      expect(state().isSyncing).toBe(false);
    });

    it('omite las sesiones en vuelo sin contarlas como fallidas', async () => {
      addSession('s1', START + HOUR);
      addSession('s2', START + 2 * HOUR);
      const gate = deferred<HealthSyncResult>();
      service.saveWorkout.mockReturnValueOnce(gate.promise);
      const single = state().syncSession('s1');

      const summary = await state().syncAllPending();

      expect(summary).toEqual({ synced: 1, failed: 0 });
      expect(service.saveWorkout.mock.calls.map((c) => c[0].sessionId)).toEqual(['s1', 's2']);
      gate.resolve({ success: true });
      expect(await single).toBe(true);
      expect(service.saveWorkout).toHaveBeenCalledTimes(2);
    });

    it('sin permiso no hace nada', async () => {
      addSession('s1', START + HOUR);
      store.setState({ permissionStatus: 'not_determined' });

      expect(await state().syncAllPending()).toEqual({ synced: 0, failed: 0 });
      expect(service.saveWorkout).not.toHaveBeenCalled();
    });

    it('libera isSyncing aunque falle un guardado', async () => {
      addSession('s1', START + HOUR);
      service.saveWorkout.mockRejectedValue(new Error('x'));

      await state().syncAllPending();

      expect(state().isSyncing).toBe(false);
    });
  });

  describe('persistencia', () => {
    it('autoSyncEnabled, lastSyncAt y latestWeightKg sobreviven a un nuevo store (y solo esos campos se guardan)', async () => {
      addSession('s1', START + HOUR);
      service.getLatestBodyWeightKg.mockResolvedValue(77);
      await state().connectHealth();
      store.getState().toggleAutoSync(); // → false

      const persisted = JSON.parse(storage.data.get(HEALTH_STORE_PERSIST_KEY) ?? '{}');
      expect(Object.keys(persisted.state).sort()).toEqual(['autoSyncEnabled', 'lastSyncAt', 'latestWeightKg']);

      const reopened = newStore();
      expect(reopened.getState()).toMatchObject({
        autoSyncEnabled: false,
        lastSyncAt: T0,
        latestWeightKg: 77,
        permissionStatus: 'not_determined', // no persistido: se relee del sistema
      });
    });
  });
});

describe('startHealthAutoSync', () => {
  let testDb: TestDb;
  let storage: MemoryStorage;
  let service: Fake;
  let store: ReturnType<typeof createHealthStore>;
  let stop: (() => void) | undefined;

  beforeEach(() => {
    testDb = createTestDb();
    storage = createMemoryStorage();
    service = makeFake();
    store = createHealthStore({ db: testDb.db, service: asService(service), storage, now: () => T0 });
    stop = undefined;
  });

  afterEach(() => {
    stop?.();
    clearWorkoutSavedListenersForTesting();
    testDb.close();
    jest.restoreAllMocks();
  });

  const addSession = (id: string) =>
    testDb.db
      .insert(workoutSessions)
      .values({
        id,
        name: `Sesión ${id}`,
        startedAt: new Date(START),
        endedAt: new Date(START + HOUR),
        durationSeconds: 3600,
      })
      .run();

  it('al arrancar consulta el estado y sincroniza pendientes si está concedido y autosync activo', async () => {
    addSession('s1');

    stop = startHealthAutoSync(store);
    await flush();

    expect(service.getPermissionStatus).toHaveBeenCalled();
    expect(store.getState().permissionStatus).toBe('granted');
    expect(service.saveWorkout).toHaveBeenCalledTimes(1);
  });

  it('al arrancar sin permiso no sincroniza', async () => {
    addSession('s1');
    service.getPermissionStatus.mockResolvedValue('not_determined');

    stop = startHealthAutoSync(store);
    await flush();

    expect(service.saveWorkout).not.toHaveBeenCalled();
  });

  it('emitWorkoutSaved sincroniza esa sesión cuando autosync está activo', async () => {
    stop = startHealthAutoSync(store); // sin pendientes: el arranque no exporta nada
    await flush();
    addSession('s1');

    emitWorkoutSaved('s1');
    await flush();

    expect(service.saveWorkout).toHaveBeenCalledTimes(1);
    expect(service.saveWorkout.mock.calls[0][0]).toMatchObject({ sessionId: 's1' });
  });

  it('emitWorkoutSaved con autosync desactivado no exporta, solo refresca el estado', async () => {
    stop = startHealthAutoSync(store);
    await flush();
    addSession('s1');
    store.setState({ autoSyncEnabled: false });
    service.saveWorkout.mockClear();
    service.getPermissionStatus.mockClear();

    emitWorkoutSaved('s1');
    await flush();

    expect(service.saveWorkout).not.toHaveBeenCalled();
    expect(service.getPermissionStatus).toHaveBeenCalledTimes(1);
  });

  it('al volver a primer plano (active) refresca el estado; otros estados no', async () => {
    let onChange: ((next: string) => void) | undefined;
    const remove = jest.fn();
    const addSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, handler: never) => {
      onChange = handler;
      return { remove };
    }) as unknown as typeof AppState.addEventListener);

    stop = startHealthAutoSync(store);
    await flush();
    expect(addSpy).toHaveBeenCalledWith('change', expect.any(Function));
    const initialCalls = service.getPermissionStatus.mock.calls.length;

    onChange?.('background');
    await flush();
    expect(service.getPermissionStatus).toHaveBeenCalledTimes(initialCalls);

    onChange?.('active');
    await flush();
    expect(service.getPermissionStatus).toHaveBeenCalledTimes(initialCalls + 1);
  });

  it('la función de limpieza deja de escuchar eventos y quita el listener de AppState', async () => {
    const remove = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove } as never);
    addSession('s1');

    stop = startHealthAutoSync(store);
    await flush();
    stop();
    stop = undefined;
    service.saveWorkout.mockClear();
    service.getPermissionStatus.mockClear();

    expect(remove).toHaveBeenCalledTimes(1);
    emitWorkoutSaved('s1');
    await flush();
    expect(service.saveWorkout).not.toHaveBeenCalled();
    expect(service.getPermissionStatus).not.toHaveBeenCalled();
  });
});
