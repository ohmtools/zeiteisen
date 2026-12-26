/** What the app consists of. `vite/app-files.ts` writes it into the worker, paths as the server knows them. */
export interface AppFiles {
  /** Changes with any of the files */
  version: string;
  /** "/" and "/s/" */
  pages: string[];
  /** The app's script. A page that does not name it belongs to another version. */
  script: string;
  /** The pages and what they name: all that the first picture needs */
  first: string[];
  /** Everything else that the app may ask for */
  rest: string[];
}

/** When the worker did what for the start of a page, in ms since 1970 */
export interface WorkerTimes {
  /** Its script ran. */
  ran: number;
  /** It saw the request for the page. */
  asked: number;
  opened: number;
  found: number;
  answered: number;
}
