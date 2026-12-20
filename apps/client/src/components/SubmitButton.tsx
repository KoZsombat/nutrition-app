import type { ReactNode } from "react";

type SubmitButtonProps = {
  loading: boolean;
  children: ReactNode;
};

export default function SubmitButton({ loading, children }: SubmitButtonProps) {
  return (
    <button type="submit" disabled={loading} className="btn btn-primary w-full">
      {loading ? "Please wait…" : children}
    </button>
  );
}
