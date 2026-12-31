import { useEffect, useState } from "react";
import { errorText } from "../hooks/useAsync";
import * as api from "../lib/api";
import { CLIENT_URL, signIn } from "../lib/auth";
import { nativeGoogleSignIn } from "../lib/nativeAuth";
import { nativeWidgetPlatform } from "../lib/nativeWidgets";

export default function GoogleButton() {
  // Hidden entirely when the server has no Google client configured
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .getConfig()
      .then((config) => {
        if (alive) setEnabled(config.googleEnabled);
      })
      .catch(() => {
        if (alive) setEnabled(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function handleClick() {
    setError(null);
    setLoading(true);
    try {
      const platform = await nativeWidgetPlatform();
      if (platform === "android" || platform === "ios") {
        await nativeGoogleSignIn();
        return;
      }
      const { error } = await signIn.social({
        provider: "google",
        callbackURL: `${CLIENT_URL}/`,
      });
      if (error) {
        setError(error.message ?? "Could not start Google sign-in.");
        setLoading(false);
      }
    } catch (e) {
      setError(errorText(e));
      setLoading(false);
    }
  }

  if (!enabled) return null;

  return (
    <>
      <div className="flex items-center gap-3">
        <span className="helper" style={{ height: 1, flex: 1, background: "var(--border)" }} />
        <span className="helper">or</span>
        <span className="helper" style={{ height: 1, flex: 1, background: "var(--border)" }} />
      </div>
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="btn btn-secondary w-full"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
          <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.7-4.9H1.3v3.1A12 12 0 0 0 12 24z" />
          <path fill="#FBBC05" d="M5.3 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.8l4-3z" />
          <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z" />
        </svg>
        Continue with Google
      </button>
      {error && <p className="field-error">{error}</p>}
    </>
  );
}
