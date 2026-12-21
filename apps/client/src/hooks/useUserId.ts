import { useSession } from "../lib/auth";

// Only use below <RequireAuth>, where the session is guaranteed
export function useUserId() {
  const { data } = useSession();
  if (!data) throw new Error("useUserId used outside of RequireAuth");
  return data.user.id;
}
