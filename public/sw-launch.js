// Imported into the generated service worker (vite.config.ts);
// `src/lib/launch.ts` asks for these times.
const zeiteisenLaunch = {
  created: self.performance?.timeOrigin ?? null,
  started: Date.now(),
  navigations: [],
};

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  zeiteisenLaunch.navigations.push(Date.now());
  if (zeiteisenLaunch.navigations.length > 5) zeiteisenLaunch.navigations.shift();
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "zeiteisen:launch") return;
  event.ports[0]?.postMessage({ ...zeiteisenLaunch, answered: Date.now() });
});
