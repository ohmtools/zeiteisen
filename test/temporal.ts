// WebKit under Playwright lacks it, as Safari before 27.3 does.
if (!globalThis.Temporal) await import("temporal-polyfill/global");

export {};
