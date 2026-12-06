import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

// `getServerSnapshot` is used during server rendering and hydration, so this
// returns the server value there and the client value once mounted.
export function useClientOnlyValue<S, C>(server: S, client: C): S | C {
  const isClient = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  return isClient ? client : server;
}
