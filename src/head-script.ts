/** The colours of the device, before anything is painted */
const COLOURS = `document.documentElement.classList.toggle("dark",matchMedia("(prefers-color-scheme:dark)").matches)`;

declare global {
  /** Loads the page anew, as the version that waits if there is one: else the one in use would only come again. */
  const loadAnew: () => Promise<void>;
}
/** Also for the page itself, so that it needs nothing that may not have come */
const LOAD_ANEW = `const letIn=async()=>{
const next=(await navigator.serviceWorker?.getRegistration().catch(()=>{}))?.waiting;
return next&&new Promise((go)=>{next.onstatechange=()=>next.state=="activated"&&go();setTimeout(go,3000);next.postMessage({type:"SKIP_WAITING"})})
};
const loadAnew=async()=>{await letIn();location.reload()}`;

/** Without its style sheet the app starts, but cannot be used. A link asks only once: a new one has to. */
const STYLES = `addEventListener("error",({target})=>target.rel=="stylesheet"&&setTimeout(()=>target.replaceWith(target.cloneNode()),2000),true)`;

/** Where the app's own script does not come or breaks, only the page itself can say so. */
const BROKEN = `addEventListener("error",({target})=>target.rel||addEventListener("load",()=>{
if(document.querySelector("main"))return;
document.body.insertAdjacentHTML("beforeend",'<main class="flex min-h-dvh flex-col items-center justify-center gap-4 p-4 text-center"><p>Zeiteisen startet nicht.<br><span lang="en">Zeiteisen does not start.</span></p><button class="min-h-9 rounded-md border px-4 py-1.5">Neu laden · <span lang="en">Reload</span></button></main>');
document.querySelector("main button").onclick=loadAnew;
letIn()
}),true)`;

/**
 * `Temporal` where the browser lacks it. Written into the page like this, the file is asked for at once and runs
 * before the app's own script. Safari knows `Temporal` from 27.3 on; once all browsers do, this goes, with
 * `data-temporal` in `Document.tsx`, `test/temporal.ts` and the package.
 */
const TEMPORAL = `globalThis.Temporal||document.write('<script defer src="'+document.currentScript.dataset.temporal+'"><\\/script>')`;

/** Stands in the page itself. `static-web-server.toml` allows exactly these signs by their hash. */
export const HEAD_SCRIPT = [COLOURS, LOAD_ANEW, STYLES, BROKEN, TEMPORAL].join(
  ";\n",
);
