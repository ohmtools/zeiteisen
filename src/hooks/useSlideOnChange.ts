import { useLayoutEffect, useRef } from "react";

export function useSlideOnChange(page: number, slide: (direction: -1 | 1) => void): void {
  const previous = useRef(page);
  // So the animation covers the new state from its first frame.
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = page;
    if (from === page) return;
    slide(page > from ? 1 : -1);
  }, [page, slide]);
}
