import { useEffect, useRef, type RefObject, type SyntheticEvent } from "react";
import { focusAfter } from "@/lib/ohmtools/page-focus";

const BLOCK = "[data-subject-block]";

function blocksOf(grid: HTMLElement | null): HTMLElement[] {
  return [...(grid?.querySelectorAll<HTMLElement>(BLOCK) ?? [])];
}

type Origin = { block: HTMLElement | null; blocksBefore: HTMLElement[] };

// Why the popups cannot give the focus back themselves: NOTES.md.
export function useBlockFocus(grid: RefObject<HTMLElement | null>, open: boolean) {
  const lastPressed = useRef<HTMLElement | null>(null);
  const origin = useRef<Origin | null>(null);

  useEffect(() => {
    if (open || !origin.current) return;
    const { block, blocksBefore } = origin.current;
    origin.current = null;
    // The grid is inert until the shell has rendered without the phones' page.
    const frame = requestAnimationFrame(() => {
      if (grid.current?.closest("[aria-hidden=true], [inert]")) {
        const inPanel = focusAfter({ turned: true, focusBefore: [] })?.();
        if (inPanel instanceof HTMLElement) inPanel.focus({ preventScroll: true });
        return;
      }
      const replacement = () => blocksOf(grid.current).find((one) => !blocksBefore.includes(one));
      const next = block?.isConnected ? block : block && replacement();
      (next ?? grid.current)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, grid]);

  return {
    onPressCapture: (event: SyntheticEvent) => {
      const block = (event.target as Element).closest<HTMLElement>(BLOCK);
      if (block) lastPressed.current = block;
    },
    dialogOpensFromDetails: () => {
      origin.current = { block: lastPressed.current, blocksBefore: blocksOf(grid.current) };
    },
    classDeleted: () => {
      if (origin.current) origin.current.block = null;
    },
  };
}
