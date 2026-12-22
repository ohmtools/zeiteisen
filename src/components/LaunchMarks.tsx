import { useEffect } from "react";
import { markFirstRender } from "@/lib/launch";

// A sibling after App: its effect runs once the whole first render is
// committed.
export function LaunchMarks(): null {
  useEffect(markFirstRender, []);
  return null;
}
