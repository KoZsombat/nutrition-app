import { createContext, useContext } from "react";

export type ToastOptions = {
  actionLabel?: string;
  onAction?: () => void;
  kind?: "info" | "error";
};

export type ToastItem = {
  id: number;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  kind: "info" | "error";
};

export type ToastApi = { show: (text: string, options?: ToastOptions) => void };

export const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
