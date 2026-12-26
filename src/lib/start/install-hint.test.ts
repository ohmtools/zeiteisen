import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { isInTabOfApple } from "./install-hint";

interface Given {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  standalone?: boolean;
  displayMode: string;
}

it.each(reference<Given, boolean>("start-install-hint").cases)(
  "$name",
  ({ given: { displayMode, ...device }, expected }) => {
    const isInstalled = displayMode === "standalone";
    expect(isInTabOfApple({ ...device, isInstalled })).toBe(expected);
  },
);
