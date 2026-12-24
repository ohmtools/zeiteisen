export type Suggestion = { value: string; hint?: string };

export function matchesSuggestion({ value, hint = "" }: Suggestion, query: string): boolean {
  const wanted = query.trim().toLowerCase();
  return [value, hint].some((text) => text.toLowerCase().includes(wanted));
}
