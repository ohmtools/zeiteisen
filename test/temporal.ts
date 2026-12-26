// WebKit under Playwright lacks it, as Safari before 27.3 and Node before 26 do.
if (!globalThis.Temporal) await import("temporal-polyfill/global");

export {};
