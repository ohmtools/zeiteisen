import { useRef, type ReactNode } from "react";
import { m } from "@/i18n";
import { PhoneDrawer } from "@/components/ohmtools/phone-drawer";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { closingPopupMayMoveFocus } from "@/lib/focus";

export function DetailsSheet({
  open,
  side,
  title = m.details_title(),
  finalFocus,
  onClose,
  children,
}: {
  open: boolean;
  side: "bottom" | "right";
  title?: string;
  finalFocus?: () => HTMLElement | boolean | null;
  onClose: () => void;
  children: ReactNode;
}) {
  const popup = useRef<HTMLDivElement>(null);
  const change = (next: boolean) => {
    if (!next) onClose();
  };
  if (side === "right") {
    return (
      <Sheet open={open} onOpenChange={change}>
        <SheetContent
          ref={popup}
          side="right"
          showCloseButton={false}
          finalFocus={() => closingPopupMayMoveFocus(popup.current) && (finalFocus?.() ?? true)}
          className="w-[380px] max-w-[calc(100%-2rem)] overflow-y-auto p-4 pr-[max(1rem,env(safe-area-inset-right))] data-[side=right]:sm:max-w-[380px]"
        >
          <SheetTitle className="sr-only">{title}</SheetTitle>
          {children}
        </SheetContent>
      </Sheet>
    );
  }
  // `true` takes the focus back even from a dialog opened out of the details.
  const drawer = () => popup.current?.closest<HTMLElement>('[data-slot="drawer-popup"]') ?? null;
  return (
    <PhoneDrawer
      open={open}
      onOpenChange={change}
      dismiss="close"
      title={title}
      titleHidden
      finalFocus={finalFocus && (() => closingPopupMayMoveFocus(drawer()) && finalFocus())}
    >
      <div ref={popup} className="contents">
        {children}
      </div>
    </PhoneDrawer>
  );
}
