/**
 * Stands in the page itself and runs before the first picture: the colours of the device, and `Temporal` where
 * the browser lacks it. Written into the page like this, that file is asked for at once and runs before the
 * app's own script. Safari knows `Temporal` from 27.3 on; once all browsers do, the second half goes, with
 * `data-temporal` in `Document.tsx`, `test/temporal.ts` and the package. `static-web-server.toml` allows
 * exactly these signs by their hash.
 */
export const HEAD_SCRIPT = `document.documentElement.classList.toggle("dark",matchMedia("(prefers-color-scheme:dark)").matches);globalThis.Temporal||document.write('<script defer src="'+document.currentScript.dataset.temporal+'"><\\/script>')`;
