import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import FormAlert from "../components/FormAlert";
import { CLIENT_URL, sendVerificationEmail } from "../lib/auth";

const RESEND_COOLDOWN_SECONDS = 30;

type Message = { type: "error" | "success"; text: string };

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const email = searchParams.get("email") ?? "";

  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function handleResend() {
    setMessage(null);
    setLoading(true);
    const { error } = await sendVerificationEmail({
      email,
      callbackURL: `${CLIENT_URL}/`,
    });
    setLoading(false);

    if (error) {
      setMessage({ type: "error", text: error.message ?? "Could not resend the email." });
      return;
    }
    setMessage({ type: "success", text: "Verification email sent." });
    setCooldown(RESEND_COOLDOWN_SECONDS);
  }

  return (
    <AuthLayout
      title="Check your inbox"
      subtitle={
        email ? (
          <>
            We sent a verification link to{" "}
            <span className="font-medium text-ink-2">{email}</span>.
          </>
        ) : (
          "We sent you a verification link."
        )
      }
      footer={
        <Link to="/sign-in" className="font-medium text-leaf-600 hover:underline">
          Back to sign in
        </Link>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-ink-2">
          Click the link in the email to verify your account. You&apos;ll be signed in
          automatically.
        </p>
        {message && <FormAlert variant={message.type}>{message.text}</FormAlert>}
        {email && (
          <button
            type="button"
            onClick={handleResend}
            disabled={loading || cooldown > 0}
            className="w-full rounded-lg border border-line bg-surface px-4 py-2 font-medium text-ink-2 transition hover:bg-leaf-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {cooldown > 0 ? `Resend email (${cooldown}s)` : "Resend email"}
          </button>
        )}
      </div>
    </AuthLayout>
  );
}
