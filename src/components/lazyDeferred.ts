import { lazy, type ComponentType, type LazyExoticComponent } from "react";

type Deferred = typeof import("@/components/deferred");

let arrived: Deferred | undefined;

const load = () =>
  import("@/components/deferred").then((module) => {
    arrived = module;
    return module;
  });

// React's `lazy` reads a thenable that answers synchronously before it
// suspends; a promise holds the content back ~300 ms even once the chunk is
// here.
export function lazyDeferred<T extends ComponentType<any>>(
  pick: (module: Deferred) => T,
): LazyExoticComponent<T> {
  return lazy(() => {
    if (arrived) {
      const loaded = { default: pick(arrived) };
      return { then: (resolve: (value: typeof loaded) => void) => resolve(loaded) } as Promise<
        typeof loaded
      >;
    }
    return load().then((module) => ({ default: pick(module) }));
  });
}
