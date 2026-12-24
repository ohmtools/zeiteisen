import { useEffect, useState } from "react";
import { toast } from "@/lib/ohmtools/toast";
import { m } from "@/i18n";
import type { SharedTimetable } from "@/lib/primitives/timetable";
import type { useProfiles } from "@/hooks/useProfiles";
import { appRoot } from "@/lib/catalog";
import { openedLink, payloadFromLocation } from "@/lib/share";

export function useOpenedLink({
  profiles,
  activeName,
  select,
}: ReturnType<typeof useProfiles>): SharedTimetable[] | null {
  const [{ toImport, switchTo }] = useState(() =>
    openedLink(payloadFromLocation(), profiles, activeName),
  );
  const [switched, setSwitched] = useState(false);
  // While rendering: the grid never shows the other profile first.
  if (switchTo && !switched) {
    setSwitched(true);
    select(switchTo);
  }
  useEffect(() => {
    if (switchTo) toast.info(m.toast_link_known({ name: switchTo }), { id: "known-link" });
  }, [switchTo]);
  return toImport;
}

// Only once the import dialog is closed: until then a reload keeps the link.
export function useStripSharedUrl(keepUrl: boolean): void {
  useEffect(() => {
    const root = appRoot();
    if (!keepUrl && window.location.href !== root) history.replaceState(null, "", root);
  }, [keepUrl]);
}

// Another link opened in this tab changes the hash alone, which loads nothing.
export function useReloadOnNewLink(): void {
  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash.length > 1) window.location.reload();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
}

export function useCopied(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return [
    copied,
    (text: string) => {
      const failed = () => {
        setCopied(false);
        toast.error(m.toast_link_failed());
      };
      // Missing outside a secure context (plain http).
      if (!navigator.clipboard) {
        failed();
        return;
      }
      void navigator.clipboard.writeText(text).then(() => {
        setCopied(true);
        // On top of the button's own "Copied" (user decision).
        toast.success(m.toast_link_copied());
      }, failed);
    },
  ];
}
