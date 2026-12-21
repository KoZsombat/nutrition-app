import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { IoCloseOutline } from "react-icons/io5";
import FormAlert from "./FormAlert";

type ModalPageProps = {
  title: string;
  closeTo: string;
  actions?: ReactNode;
  error?: string | null;
  loading?: boolean;
  width?: "md" | "lg" | "xl";
  children?: ReactNode;
};

const widths = { md: "max-w-2xl", lg: "max-w-4xl", xl: "max-w-6xl" };

// Full-screen panel with a title bar and close button, as in the old app
export default function ModalPage({
  title,
  closeTo,
  actions,
  error,
  loading,
  width = "md",
  children,
}: ModalPageProps) {
  const navigate = useNavigate();

  return (
    <div className="modal-panel fixed inset-0 z-30 flex flex-col overflow-hidden pt-[max(1.25rem,env(safe-area-inset-top))]">
      <div className="flex flex-row justify-between items-center gap-2 px-3 sm:px-6 py-2 sm:py-4 border-b border-line bg-paper shrink-0">
        <h1 className="text-3xl sm:text-4xl font-bold text-ink truncate">{title}</h1>
        <div className="flex flex-row items-center gap-2 shrink-0">
          {actions}
          <button
            type="button"
            className="hover:bg-leaf-50 text-ink rounded-full p-2 transition-colors cursor-pointer"
            onClick={() => navigate(closeTo)}
            aria-label="Close"
          >
            <IoCloseOutline size={28} />
          </button>
        </div>
      </div>
      <div className={`overflow-y-auto flex-1 px-3 pt-3 sm:px-6 sm:pt-6 pb-[calc(7rem+env(safe-area-inset-bottom))] mx-auto w-full ${widths[width]}`}>
        {error && (
          <div className="mb-4">
            <FormAlert>{error}</FormAlert>
          </div>
        )}
        {loading ? <p className="py-12 text-center text-muted">Loading…</p> : children}
      </div>
    </div>
  );
}
