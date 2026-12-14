import { useEffect, useRef, useState } from "react";
import type { DroppedHostFile } from "../bridge";

/**
 * Subscribes to OpenIDEA 1.23+ opt-in WebView file drag-and-drop (`openidea.onFileDrop`
 * and `openidea.onFileDragState`) for files dragged from Project View, Commit Changes,
 * Remote Host, or OS windows. Automatically unsubscribes on unmount.
 */
export function useOpenIdeaFileDrop(onDropFiles: (files: DroppedHostFile[]) => void): boolean {
  const [hostDragActive, setHostDragActive] = useState(false);
  const cbRef = useRef(onDropFiles);
  cbRef.current = onDropFiles;

  useEffect(() => {
    const api = typeof window !== "undefined" ? window.openidea : undefined;
    if (!api?.onFileDrop) return;

    const offDrop = api.onFileDrop((files) => {
      setHostDragActive(false);
      if (Array.isArray(files) && files.length > 0) {
        cbRef.current(files);
      }
    });
    const offDrag = api.onFileDragState?.((state) => {
      setHostDragActive(Boolean(state?.active));
    });

    return () => {
      offDrop?.();
      offDrag?.();
      setHostDragActive(false);
    };
  }, []);

  return hostDragActive;
}
