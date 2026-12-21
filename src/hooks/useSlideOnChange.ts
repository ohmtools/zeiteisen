import { useLayoutEffect, useRef } from "react";

export function useSlideOnChange(page: number, slide: (direction: -1 | 1) => void): void {
  const previous = useRef(page);
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = page;
    if (from === page) return;
    slide(page > from ? 1 : -1);
  }, [page, slide]);
}
