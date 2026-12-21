import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAppSession } from "../lib/session";
import Spinner from "./Spinner";

export default function RequireAuth() {
  const { session, isPending } = useAppSession();
  const location = useLocation();

  if (isPending) return <Spinner />;
  if (!session) {
    return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
