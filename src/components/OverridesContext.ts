import { createContext } from "react";
import { noOverrides } from "@/lib/primitives/overrides";

export const OverridesContext = createContext(noOverrides);
