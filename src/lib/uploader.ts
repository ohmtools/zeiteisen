import { m } from "@/i18n";
import { toast } from "@/lib/ohmtools/toast";

// `null` when the chunk is gone, as after a deploy.
export async function loadUpload(): Promise<typeof import("@/lib/upload") | null> {
  try {
    return await import("@/lib/upload");
  } catch {
    toast.error(m.app_error_text());
    return null;
  }
}
