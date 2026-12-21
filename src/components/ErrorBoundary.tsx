import { Component, Suspense, type ReactNode } from "react";
import { m } from "@/i18n";
import { lazyDeferred } from "@/components/lazyDeferred";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

const ErrorTools = lazyDeferred((d) => d.ErrorTools);

export class ErrorBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return this.props.fallback === undefined ? <ErrorScreen /> : this.props.fallback;
  }
}

function ErrorScreen() {
  return (
    <Empty className="min-h-dvh px-6">
      <EmptyHeader>
        <EmptyTitle>{m.app_error_title()}</EmptyTitle>
        <EmptyDescription>{m.app_error_text()}</EmptyDescription>
      </EmptyHeader>
      <Button onClick={reloadNewest}>{m.app_error_reload()}</Button>
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <ErrorTools />
        </Suspense>
      </ErrorBoundary>
    </Empty>
  );
}

async function reloadNewest() {
  try {
    const sw = navigator.serviceWorker;
    const waiting = sw?.controller && (await sw.getRegistration())?.waiting;
    if (waiting) {
      sw.addEventListener("controllerchange", () => location.reload(), { once: true });
      setTimeout(() => location.reload(), 3000);
      waiting.postMessage({ type: "SKIP_WAITING" });
      return;
    }
  } catch {
    // No service worker.
  }
  location.reload();
}
