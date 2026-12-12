import { useRef, useState } from "react";

import { uploadDatalog } from "../api/datalogs";
import type { Datalog } from "../types/datalog";

export function useUploadDatalog() {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pendingRef = useRef(false);

  async function upload(file: File): Promise<Datalog> {
    if (pendingRef.current) {
      throw new Error("An upload request is already in progress.");
    }

    pendingRef.current = true;

    setUploading(true);
    setError(null);

    try {
      return await uploadDatalog(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload datalog");

      throw err;
    } finally {
      pendingRef.current = false;
      setUploading(false);
    }
  }

  return {
    upload,
    uploading,
    error,
  };
}
