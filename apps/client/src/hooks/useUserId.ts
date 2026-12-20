import { useAppSession } from "../lib/session";

// Only use below <RequireAuth>, where the session is guaranteed
export function useUserId() {
  const { session } = useAppSession();
  if (!session) throw new Error("useUserId used outside of RequireAuth");
  return session.user.id;
}
