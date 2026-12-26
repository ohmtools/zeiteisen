/** The app's own points of a start, for `startOf`: in the first load, so on their own */
export const MARKS = { ran: "scripts ran", drawn: "first picture" } as const;
export const mark = (name: keyof typeof MARKS) => performance.mark(MARKS[name]);
