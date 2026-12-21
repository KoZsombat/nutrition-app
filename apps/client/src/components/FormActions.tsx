import { Link } from "react-router-dom";

type FormActionsProps = {
  submitLabel: string;
  saving: boolean;
  cancelTo: string;
};

// Primary submit + cancel pill buttons at the bottom of the old forms
export default function FormActions({ submitLabel, saving, cancelTo }: FormActionsProps) {
  return (
    <div className="flex gap-2 sm:gap-3">
      <button
        type="submit"
        disabled={saving}
        className="flex-1 px-4 py-3 rounded-full bg-leaf-500 hover:bg-leaf-600 text-white font-semibold transition-all active:scale-95 cursor-pointer disabled:opacity-60"
      >
        {saving ? "Saving…" : submitLabel}
      </button>
      <Link
        to={cancelTo}
        className="flex-1 px-4 py-3 rounded-full border border-line text-center text-ink-2 font-semibold bg-surface hover:bg-leaf-50 transition-all"
      >
        Cancel
      </Link>
    </div>
  );
}
