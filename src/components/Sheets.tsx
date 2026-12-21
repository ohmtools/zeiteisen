import type { ReactNode } from "react";
import { m } from "@/i18n";
import { PhoneDrawer } from "@/components/ohmtools/phone-drawer";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

export function DetailsSheet({
  open,
  side,
  title = m.details_title(),
  onClose,
  children,
}: {
  open: boolean;
  side: "bottom" | "right";
  title?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const change = (next: boolean) => {
    if (!next) onClose();
  };
  if (side === "right") {
    return (
      <Sheet open={open} onOpenChange={change}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="w-[380px] max-w-[calc(100%-2rem)] overflow-y-auto p-4 pr-[max(1rem,env(safe-area-inset-right))] data-[side=right]:sm:max-w-[380px]"
        >
          <SheetTitle className="sr-only">{title}</SheetTitle>
          {children}
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <PhoneDrawer open={open} onOpenChange={change} dismiss="close" title={title} titleHidden>
      {children}
    </PhoneDrawer>
  );
}
