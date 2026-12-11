import { useRef, useState } from "react";

import { deleteDatalog } from "../api/datalogs";

export function useDeleteDatalog() {
  const [deleting, setDeleting] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const pendingRef = useRef(false);

  async function remove(id: number): Promise<void> {
    if (pendingRef.current) {
      throw new Error("A deletion request is already in progress.");
    }

    pendingRef.current = true;

    setDeleting(true);
    setError(null);

    try {
      await deleteDatalog(id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete datalog.",
      );

      throw err;
    } finally {
      pendingRef.current = false;
      setDeleting(false);
    }
  }

  function clearError() {
    setError(null);
  }

  return {
    remove,
    deleting,
    error,
    clearError,
  };
}
