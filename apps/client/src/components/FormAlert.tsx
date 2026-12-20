import type { ReactNode } from "react";

type FormAlertProps = {
  variant?: "error" | "success";
  children: ReactNode;
};

export default function FormAlert({ variant = "error", children }: FormAlertProps) {
  return (
    <div role="alert" className={`form-alert form-alert--${variant}`}>
      {children}
    </div>
  );
}
