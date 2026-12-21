import type { ReactNode } from "react";

type SubmitButtonProps = {
  loading: boolean;
  children: ReactNode;
};

export default function SubmitButton({ loading, children }: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="w-full rounded-full bg-leaf-500 px-4 py-3 font-semibold text-white transition hover:bg-leaf-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? "Please wait…" : children}
    </button>
  );
}
