import { useEffect, useState } from "react";

const BROWSER_BARS_MAX_PX = 60;

export function useKeyboardInset(active: boolean): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const update = () => {
      // Browsers scroll the page to reveal the caret, which hides its top.
      if (window.scrollY !== 0) window.scrollTo({ top: 0, behavior: "instant" });
      // Pinch zoom moves the visual viewport too.
      const covered =
        viewport.scale === 1 ? window.innerHeight - viewport.offsetTop - viewport.height : 0;
      setInset(covered > BROWSER_BARS_MAX_PX ? Math.ceil(covered) : 0);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    // Chrome may resize the layout viewport after the visual one settled.
    window.addEventListener("resize", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [active]);

  return active ? inset : 0;
}
