"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

type ConfirmFn = (options: ConfirmOptions | string) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

// Lets non-component code (e.g. the global unsaved-changes click listener) show the same
// dialog without needing a hook — set once the provider below mounts, which happens at the
// app root, so it's available by the time anything could call confirmDialog().
let globalConfirm: ConfirmFn | null = null;

export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<ConfirmOptions | null>(null);
  const resolveRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    const normalized = typeof options === "string" ? { message: options } : options;
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
      setPending(normalized);
    });
  }, []);

  useEffect(() => {
    globalConfirm = confirm;
    return () => {
      if (globalConfirm === confirm) globalConfirm = null;
    };
  }, [confirm]);

  const close = useCallback((result: boolean) => {
    resolveRef.current?.(result);
    resolveRef.current = null;
    setPending(null);
  }, []);

  useEffect(() => {
    if (!pending) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") close(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pending, close]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-foreground/40 p-4"
          onClick={() => close(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label={pending.title ?? "Confirm"}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-background p-6 shadow-xl"
          >
            {pending.title && <h2 className="text-base font-semibold text-foreground">{pending.title}</h2>}
            <p className="mt-1 text-sm text-foreground/80">{pending.message}</p>
            <div className="mt-5 flex justify-end gap-3">
              <Button type="button" variant="outline" onClick={() => close(false)}>
                {pending.cancelLabel ?? "Cancel"}
              </Button>
              <Button type="button" variant="danger" onClick={() => close(true)}>
                {pending.confirmLabel ?? "Leave"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used within a ConfirmDialogProvider");
  return ctx;
}

/** For use outside the React tree (e.g. a plain DOM event listener) — the provider is
 * mounted once at the app root, so this is set by the time anything could call it. */
export function confirmDialog(options: ConfirmOptions | string): Promise<boolean> {
  if (!globalConfirm) throw new Error("confirmDialog called before ConfirmDialogProvider mounted");
  return globalConfirm(options);
}
