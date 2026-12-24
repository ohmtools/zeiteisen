import { Component, Suspense, type ReactNode } from "react";
import { m } from "@/i18n";
import { lazyDeferred } from "@/components/lazyDeferred";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { reloadNewest } from "@/lib/reload";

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
      {/* A plain reload would start the failed version again while a newer one waits. */}
      <Button onClick={reloadNewest}>{m.app_error_reload()}</Button>
      {/* The settings are out of reach here; without their chunk the reload stays. */}
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <ErrorTools />
        </Suspense>
      </ErrorBoundary>
    </Empty>
  );
}
