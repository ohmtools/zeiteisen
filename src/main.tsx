import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { keepInputMethodKeys } from "@/lib/ime";
import { startLaunchLog } from "@/lib/launch";
import { dropRetiredKeys } from "@/lib/retired";
import "./index.css";
import App from "./App.tsx";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LaunchMarks } from "@/components/LaunchMarks";
import { ThemeProvider } from "@/components/ohmtools/theme-provider";
import { followLocaleOfOtherTabs, getLocale } from "@/i18n";
import { keepFieldsAboveKeyboard } from "@/lib/ohmtools/keyboard";
import { reloadForMissingPart } from "@/lib/reload";

startLaunchLog();

dropRetiredKeys();

document.documentElement.lang = getLocale();
followLocaleOfOtherTabs();

keepFieldsAboveKeyboard();
keepInputMethodKeys();

window.addEventListener("vite:preloadError", () => void reloadForMissingPart());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* `AppShell` has its own; the error screen stands outside of it. */}
    <ThemeProvider>
      <ErrorBoundary>
        <App />
        <LaunchMarks />
      </ErrorBoundary>
    </ThemeProvider>
  </StrictMode>,
);
