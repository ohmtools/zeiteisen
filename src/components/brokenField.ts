export const problemId = (field: string) => `${field}-problem`;

export function brokenField(field: string, broken: boolean) {
  return broken ? { "aria-invalid": true, "aria-describedby": problemId(field) } : {};
}
