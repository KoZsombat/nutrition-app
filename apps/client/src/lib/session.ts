import { useEffect } from "react";
import { useSession } from "./auth";
import {
  clearCachedSession,
  readCachedSession,
  writeCachedSession,
  type AppSession,
} from "./session-cache";

// Better Auth's session needs the network. Keep the last verified session on
// device so an offline reload still opens the cached app instead of redirecting
// to sign-in; a real 401/expired session still falls through to sign-in.
export function useAppSession() {
  const { data, isPending, error, refetch } = useSession();
  const online = typeof navigator === "undefined" ? true : navigator.onLine !== false;
  const cached = readCachedSession();

  useEffect(() => {
    if (data?.user) writeCachedSession(data);
  }, [data]);

  useEffect(() => {
    if (!isPending && !data && !error && online) clearCachedSession();
  }, [isPending, data, error, online]);

  useEffect(() => {
    const refresh = () => void refetch();
    window.addEventListener("online", refresh);
    return () => window.removeEventListener("online", refresh);
  }, [refetch]);

  if (data?.user) {
    const user: AppSession["user"] = {
      id: data.user.id,
      ...(data.user.name ? { name: data.user.name } : {}),
      ...(data.user.email ? { email: data.user.email } : {}),
      ...(data.user.image !== undefined ? { image: data.user.image } : {}),
    };
    return { session: { user } satisfies AppSession, isPending: false, stale: false, refetch };
  }
  if (cached && (!online || error)) {
    return { session: cached, isPending: false, stale: true, refetch };
  }
  if (!online) {
    return { session: null, isPending: false, stale: false, refetch };
  }
  return { session: null, isPending: Boolean(isPending), stale: false, refetch };
}
