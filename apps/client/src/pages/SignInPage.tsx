import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import FormAlert from "../components/FormAlert";
import FormField from "../components/FormField";
import GoogleButton from "../components/GoogleButton";
import SubmitButton from "../components/SubmitButton";
import { errorText } from "../hooks/useAsync";
import { signIn } from "../lib/auth";

export default function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      // Relative callback so the post-sign-in redirect stays on the current
      // origin: the web app root, or https://localhost inside the native shell.
      const { error } = await signIn.email({ email, password, callbackURL: "/" });

      if (error) {
        // Unverified email: the server has already re-sent the verification link
        if (error.status === 403) {
          navigate(`/verify-email?email=${encodeURIComponent(email)}`);
          return;
        }
        setError(error.message ?? "Could not sign in. Please try again.");
        return;
      }

      navigate(from, { replace: true });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to your account"
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link to="/sign-up" className="link">
            Sign up
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <FormAlert>{error}</FormAlert>}
        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <div>
          <FormField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Link to="/forgot-password" className="link" style={{ display: "inline-block", marginTop: 6, fontSize: "var(--fs-14)" }}>
            Forgot password?
          </Link>
        </div>
        <SubmitButton loading={loading}>Sign in</SubmitButton>
      </form>
      <GoogleButton />
    </AuthLayout>
  );
}
