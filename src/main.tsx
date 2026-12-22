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
import { inputAtStake } from "@/lib/reload";

startLaunchLog();

dropRetiredKeys();

document.documentElement.lang = getLocale();
followLocaleOfOtherTabs();

keepFieldsAboveKeyboard();
keepInputMethodKeys();

const RELOADED_KEY = "tt.reloaded";
window.addEventListener("vite:preloadError", (event) => {
  if (inputAtStake()) return;
  try {
    const last = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0);
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
  } catch {
    return;
  }
  event.preventDefault();
  location.reload();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <ErrorBoundary>
        <App />
        <LaunchMarks />
      </ErrorBoundary>
    </ThemeProvider>
  </StrictMode>,
);
