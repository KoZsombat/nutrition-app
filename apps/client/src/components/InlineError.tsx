import { LuTriangleAlert } from "react-icons/lu";

type InlineErrorProps = {
  title: string;
  copy?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
};

export default function InlineError({
  title,
  copy,
  actionLabel,
  onAction,
  actionDisabled,
}: InlineErrorProps) {
  return (
    <div className="inline-error" role="alert">
      <p className="inline-error-title">
        <LuTriangleAlert size={16} aria-hidden="true" />
        {title}
      </p>
      {copy && <p className="inline-error-copy">{copy}</p>}
      {actionLabel && onAction && (
        <button
          type="button"
          className="btn btn-soft"
          onClick={onAction}
          disabled={actionDisabled}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
