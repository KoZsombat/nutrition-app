import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import FormAlert from "../components/FormAlert";
import FormField from "../components/FormField";
import SubmitButton from "../components/SubmitButton";
import { resetPassword } from "../lib/auth";

const MIN_PASSWORD_LENGTH = 8;

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const tokenError = searchParams.get("error");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const signInLink = (
    <Link to="/sign-in" className="font-medium text-emerald-600 hover:underline">
      Back to sign in
    </Link>
  );

  if (!token || tokenError) {
    return (
      <AuthLayout title="Link invalid" footer={signInLink}>
        <div className="space-y-4">
          <FormAlert>This password reset link is invalid or has expired.</FormAlert>
          <Link
            to="/forgot-password"
            className="block text-center text-sm font-medium text-emerald-600 hover:underline"
          >
            Request a new link
          </Link>
        </div>
      </AuthLayout>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    const { error } = await resetPassword({ newPassword: password, token: token! });
    setLoading(false);

    if (error) {
      setError(error.message ?? "Could not reset password. The link may have expired.");
      return;
    }
    setDone(true);
  }

  return (
    <AuthLayout title="Set a new password" footer={signInLink}>
      {done ? (
        <div className="space-y-4">
          <FormAlert variant="success">
            Your password has been reset. You can now sign in with your new password.
          </FormAlert>
          <Link
            to="/sign-in"
            className="block w-full rounded-lg bg-emerald-600 px-4 py-2 text-center font-medium text-white hover:bg-emerald-700"
          >
            Sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <FormAlert>{error}</FormAlert>}
          <FormField
            label="New password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <FormField
            label="Confirm new password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          <SubmitButton loading={loading}>Reset password</SubmitButton>
        </form>
      )}
    </AuthLayout>
  );
}
