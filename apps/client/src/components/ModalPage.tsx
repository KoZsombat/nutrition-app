import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { LuX } from "react-icons/lu";
import FormAlert from "./FormAlert";
import OfflineBanner from "./OfflineBanner";
import ScreenSkeleton from "./ScreenSkeleton";
import { useUserId } from "../hooks/useUserId";

type ModalPageProps = {
  title: string;
  closeTo: string;
  actions?: ReactNode;
  error?: string | null;
  loading?: boolean;
  width?: "md" | "lg" | "xl";
  children?: ReactNode;
};

const widths = { md: "720px", lg: "960px", xl: "1120px" };

// Full-screen page with a title bar and close button for forms and deep screens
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
  const userId = useUserId();

  return (
    <div className="page-panel">
      <div className="page-head">
        <h1>{title}</h1>
        <div className="flex items-center gap-2 shrink-0">
          {actions}
          <button
            type="button"
            className="icon-btn"
            onClick={() => navigate(closeTo)}
            aria-label="Close"
          >
            <LuX size={22} aria-hidden="true" />
          </button>
        </div>
      </div>
      <OfflineBanner userId={userId} />
      <div className="page-body" style={{ maxWidth: widths[width] }}>
        {error && <FormAlert>{error}</FormAlert>}
        {loading ? <ScreenSkeleton /> : children}
      </div>
    </div>
  );
}
