import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import FormAlert from "../components/FormAlert";
import FormField from "../components/FormField";
import SubmitButton from "../components/SubmitButton";
import { CLIENT_URL, requestPasswordReset } from "../lib/auth";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    await requestPasswordReset({
      email,
      redirectTo: `${CLIENT_URL}/reset-password`,
    });
    setLoading(false);
    // Same message either way so we don't reveal which emails have accounts
    setSubmitted(true);
  }

  return (
    <AuthLayout
      title="Forgot password?"
      subtitle="We'll email you a link to reset it."
      footer={
        <Link to="/sign-in" className="font-medium text-emerald-600 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {submitted ? (
        <FormAlert variant="success">
          If an account exists for {email}, you&apos;ll receive a password reset link
          shortly.
        </FormAlert>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <SubmitButton loading={loading}>Send reset link</SubmitButton>
        </form>
      )}
    </AuthLayout>
  );
}
