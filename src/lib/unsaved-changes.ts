"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { confirmDialog } from "@/components/ui/ConfirmDialogProvider";

const dirtyIds = new Set<string>();

const LEAVE_MESSAGE = "You have unsaved changes. Leave this page and discard them?";

export function useMarkUnsaved(isDirty: boolean) {
  const id = useId();

  useEffect(() => {
    if (!isDirty) return;
    dirtyIds.add(id);
    return () => {
      dirtyIds.delete(id);
    };
  }, [id, isDirty]);
}

export function hasUnsavedChanges() {
  return dirtyIds.size > 0;
}

export function confirmDiscardUnsaved(): Promise<boolean> {
  if (!hasUnsavedChanges()) return Promise.resolve(true);
  return confirmDialog(LEAVE_MESSAGE);
}

export function useIsDirty(current: unknown) {
  const [initial] = useState(() => JSON.stringify(current));
  return JSON.stringify(current) !== initial;
}

export function useUnsavedChangesGuard() {
  const router = useRouter();

  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      // Tab close / hard reload — the browser's own un-customizable prompt is the only
      // option here (no custom UI can run synchronously enough to block unload).
      if (dirtyIds.size === 0) return;
      e.preventDefault();
      e.returnValue = "";
    }

    function onClickCapture(e: MouseEvent) {
      if (dirtyIds.size === 0) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const anchor = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const next = new URL(anchor.href);
      const here = new URL(window.location.href);
      if (next.origin !== here.origin) return;
      if (next.pathname === here.pathname && next.search === here.search) return;

      // Always stop the click here — our confirmation is async, so there's no way to
      // decide in time to let a synchronous default action (or Next's Link handler) proceed.
      e.preventDefault();
      e.stopPropagation();

      confirmDialog(LEAVE_MESSAGE).then((ok) => {
        if (ok) router.push(`${next.pathname}${next.search}`);
      });
    }

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClickCapture, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClickCapture, true);
    };
  }, [router]);
}
