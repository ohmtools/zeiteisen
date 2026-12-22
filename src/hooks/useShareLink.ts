import { useEffect, useState } from "react";
import { toast } from "@/lib/ohmtools/toast";
import { m } from "@/i18n";
import type { Profile } from "@/lib/primitives/profile";
import { appRoot } from "@/lib/catalog";
import { encodeShare, MAX_SHARE_LENGTH, shareUrl } from "@/lib/share";

export function useStripSharedUrl(keepUrl: boolean): void {
  useEffect(() => {
    const root = appRoot();
    if (!keepUrl && window.location.href !== root) history.replaceState(null, "", root);
  }, [keepUrl]);
}

export function useReloadOnNewLink(): void {
  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash.length > 1) window.location.reload();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
}

export type ShareLink = { query: string; url: string; tooLong: boolean };

export function shareLinkOf(profile: Profile | undefined): ShareLink | null {
  if (!profile || profile.timetables.length === 0) return null;
  const query = encodeShare(profile);
  return { query, url: shareUrl(query), tooLong: query.length > MAX_SHARE_LENGTH };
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
        toast.success(m.toast_link_copied());
      }, failed);
    },
  ];
}
