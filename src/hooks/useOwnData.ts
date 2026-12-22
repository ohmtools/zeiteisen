import { useState } from "react";
import { useStorageSync } from "@/hooks/useStorageSync";
import { requestPersistence } from "@/lib/persist";
import { toast } from "@/lib/ohmtools/toast";
import { loadUpload } from "@/lib/uploader";
import { withOwnDegrees } from "@/lib/ownDegrees";
import { m } from "@/i18n";
import { DEGREE_EXTENSION } from "@/lib/primitives/catalog";
import type { Locations } from "@/lib/primitives/meta";
import {
  DEGREES_KEY,
  loadOwnDegrees,
  loadOwnLocations,
  LOCATIONS_KEY,
  saveOwnDegrees,
  saveOwnLocations,
  type OwnDegreeFile,
} from "@/lib/primitives/storage";

export function useOwnData() {
  const [locations, setLocations] = useState<Locations | null>(loadOwnLocations);
  const [degrees, setDegrees] = useState<OwnDegreeFile[]>(loadOwnDegrees);
  useStorageSync([LOCATIONS_KEY, DEGREES_KEY], () => {
    setLocations(loadOwnLocations());
    setDegrees(loadOwnDegrees());
  });

  const saved = (ok: boolean): boolean => {
    if (!ok) toast.error(m.upload_error_storage());
    return ok;
  };

  return {
    locations,
    degrees,

    uploadLocations: async (file: File) => {
      const upload = await loadUpload();
      if (!upload) return;
      const { readLocationsFile, toastUploadError } = upload;
      const result = await readLocationsFile(file);
      if ("error" in result) return toastUploadError(result.error);
      setLocations(result.data);
      if (!saved(saveOwnLocations(result.data))) return;
      requestPersistence();
      toast.success(m.upload_locations_loaded(), { description: m.upload_own_no_updates() });
    },
    readDegrees: async (files: File[]): Promise<OwnDegreeFile[]> => {
      const upload = await loadUpload();
      if (!upload) return [];
      const { readDegreeFile, toastUploadError } = upload;
      const read: OwnDegreeFile[] = [];
      for (const file of files) {
        const result = await readDegreeFile(file);
        if ("error" in result) toastUploadError(result.error);
        else read.push({ name: withoutExtension(file.name), data: result.data });
      }
      return read;
    },
    addDegrees: (files: readonly OwnDegreeFile[]) => {
      if (files.length === 0) return;
      const next = withOwnDegrees(loadOwnDegrees(), files);
      setDegrees(next);
      if (!saved(saveOwnDegrees(next))) return;
      requestPersistence();
      toast.success(m.upload_degrees_loaded({ count: files.length }), {
        description: m.upload_degrees_precedence(),
      });
    },

    switchToCatalogLocations: () => {
      setLocations(null);
      if (saved(saveOwnLocations(null))) toast.success(m.toast_catalog_locations_again());
    },
    removeDegrees: (names: readonly string[]) => {
      const next = loadOwnDegrees().filter((file) => !names.includes(file.name));
      setDegrees(next);
      if (!saved(saveOwnDegrees(next))) return;
      toast.success(
        next.length === 0
          ? m.toast_own_degrees_removed()
          : m.toast_own_degree_removed({ file: names.join(", ") }),
      );
    },
  };
}

function withoutExtension(file: string): string {
  return file.endsWith(DEGREE_EXTENSION) ? file.slice(0, -DEGREE_EXTENSION.length) : file;
}
