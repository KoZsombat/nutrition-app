import type { ReactNode } from "react";

type FormAlertProps = {
  variant?: "error" | "success";
  children: ReactNode;
};

export default function FormAlert({ variant = "error", children }: FormAlertProps) {
  const styles =
    variant === "error"
      ? "border-danger-border bg-danger-bg text-danger-fg"
      : "border-leaf-200 bg-leaf-50 text-leaf-700";

  return (
    <div role="alert" className={`rounded-xl border px-3 py-2 text-sm ${styles}`}>
      {children}
    </div>
  );
}
