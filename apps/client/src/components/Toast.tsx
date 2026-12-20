import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { ToastContext, type ToastItem, type ToastOptions } from "../lib/toast";

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timerRef = useRef<number | null>(null);
  const nextId = useRef(1);

  const dismiss = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    setToast(null);
  }, []);

  const show = useCallback(
    (text: string, options?: ToastOptions) => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      const item: ToastItem = {
        id: nextId.current++,
        text,
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
        kind: options?.kind ?? "info",
      };
      setToast(item);
      timerRef.current = window.setTimeout(dismiss, item.kind === "error" ? 7000 : 5000);
    },
    [dismiss],
  );

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && (
          <div key={toast.id} className={`toast${toast.kind === "error" ? " toast--error" : ""}`}>
            <span className="toast-text">{toast.text}</span>
            {toast.actionLabel && (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  toast.onAction?.();
                  dismiss();
                }}
              >
                {toast.actionLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
