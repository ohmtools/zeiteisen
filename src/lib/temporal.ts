// Safari knows it from 27.3 on. When all do, this file, its import in `days.ts` and the preload in
// `Document.tsx` go. The await holds back whoever imports `days.ts`, and nobody else.
if (!globalThis.Temporal) await import("temporal-polyfill/global");

export {};
