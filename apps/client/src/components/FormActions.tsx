import { Link } from "react-router-dom";

type FormActionsProps = {
  submitLabel: string;
  saving: boolean;
  cancelTo: string;
};

export default function FormActions({ submitLabel, saving, cancelTo }: FormActionsProps) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <button
        type="submit"
        disabled={saving}
        className="btn btn-primary flex-1"
      >
        {saving ? "Saving…" : submitLabel}
      </button>
      <Link to={cancelTo} className="btn btn-secondary flex-1">
        Cancel
      </Link>
    </div>
  );
}
