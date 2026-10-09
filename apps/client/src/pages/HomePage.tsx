import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { signOut, useSession } from "../lib/auth";

export default function HomePage() {
  const navigate = useNavigate();
  const { data: session } = useSession();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    await signOut();
    navigate("/sign-in", { replace: true });
  }

  const user = session?.user;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <span className="font-semibold text-slate-900">Nutrition App</span>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-10">
        <div className="flex items-center gap-4">
          {user?.image ? (
            <img src={user.image} alt="" className="h-14 w-14 rounded-full" />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-xl font-semibold text-emerald-700">
              {user?.name?.charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Hi, {user?.name}!</h1>
            <p className="text-sm text-slate-500">{user?.email}</p>
          </div>
        </div>
      </main>
    </div>
  );
}
