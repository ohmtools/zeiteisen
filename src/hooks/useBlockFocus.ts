import { useEffect, useRef, type RefObject, type SyntheticEvent } from "react";

// A block of the grid (`SubjectBlock`).
const BLOCK = "[data-subject-block]";

function blocksOf(grid: HTMLElement | null): HTMLElement[] {
  return [...(grid?.querySelectorAll<HTMLElement>(BLOCK) ?? [])];
}

// Gives the focus back to the block a dialog came from: the editor, "Copy
// class" and the module description, opened from its details. The popup
// itself cannot: what had the focus before it was in the details, which are
// gone by then, a tap or click never focuses the block, and a dialog that is a
// page on phones gives nothing back.
export function useBlockFocus(grid: RefObject<HTMLElement | null>, open: boolean) {
  // The block pressed last: the details on screen are its own.
  const pressed = useRef<HTMLElement | null>(null);
  // Where the open dialog came from: the block (`null` once its class is
  // deleted) and every block there was.
  const from = useRef<{ block: HTMLElement | null; blocks: HTMLElement[] } | null>(null);

  useEffect(() => {
    if (open || !from.current) return;
    const { block, blocks } = from.current;
    from.current = null;
    // A frame later: the grid is inert until the shell has rendered without
    // the phones' page.
    const frame = requestAnimationFrame(() => {
      // A class saved with another day, or out of a collected block, is a new
      // block; one no longer on screen leaves the focus to the grid.
      const next = block?.isConnected
        ? block
        : block && blocksOf(grid.current).find((one) => !blocks.includes(one));
      (next ?? grid.current)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, grid]);

  return {
    // On the grid, for every click and key in it (captured).
    onPress: (event: SyntheticEvent) => {
      const block = (event.target as Element).closest<HTMLElement>(BLOCK);
      if (block) pressed.current = block;
    },
    // Right before the details open a dialog.
    leave: () => {
      from.current = { block: pressed.current, blocks: blocksOf(grid.current) };
    },
    // The class was deleted: its element may stand for the next one by now.
    drop: () => {
      if (from.current) from.current.block = null;
    },
  };
}
