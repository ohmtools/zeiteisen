import { expect, it, vi } from "vitest";

import { toast } from "~/lib/ohmtools/toasts";

import { undoAction } from "./undo";

vi.mock("~/lib/ohmtools/toasts", () => ({ toast: { warning: vi.fn() } }));

it("a second press does nothing more, and does not say that it could not", () => {
  const undo = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
  const { onAction } = undoAction(undo);
  onAction();
  onAction();
  expect(undo).toHaveBeenCalledOnce();
  expect(toast.warning).not.toHaveBeenCalled();
});

it("says so when it no longer can", () => {
  undoAction(() => false).onAction();
  expect(toast.warning).toHaveBeenCalledOnce();
});
