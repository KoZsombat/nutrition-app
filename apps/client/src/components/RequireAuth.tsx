import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useSession } from "../lib/auth";
import Spinner from "./Spinner";

export default function RequireAuth() {
  const { data: session, isPending } = useSession();
  const location = useLocation();

  if (isPending) return <Spinner />;
  if (!session) {
    return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
