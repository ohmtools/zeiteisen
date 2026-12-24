import { useRef, useState } from "react";
import { m } from "@/i18n";
import { useStorageSync } from "@/hooks/useStorageSync";
import { toast } from "@/lib/ohmtools/toast";
import { setUnsaved } from "@/lib/reload";
import { loadNotes, NOTES_KEY, saveNotes } from "@/lib/primitives/storage";

export function useNotes() {
  const [notes, setNotesState] = useState(loadNotes);
  const refused = useRef(false);
  useStorageSync([NOTES_KEY], () => {
    setNotesState(loadNotes());
    refused.current = false;
    setUnsaved("notes", false);
  });

  const setNotes = (next: string) => {
    setNotesState(next);
    // Without a debounce: a few KB of text.
    const saved = saveNotes(next);
    if (!saved && !refused.current) toast.error(m.notes_error_storage());
    refused.current = !saved;
    setUnsaved("notes", !saved);
  };

  return { notes, setNotes };
}
