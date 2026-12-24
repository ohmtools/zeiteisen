export const problemId = (field: string) => `${field}-problem`;

// Ties a field to its message, so that it is read again on the way back to it.
export function brokenField(field: string, broken: boolean) {
  return broken ? { "aria-invalid": true, "aria-describedby": problemId(field) } : {};
}
