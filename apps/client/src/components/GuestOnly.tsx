import { Navigate, Outlet } from "react-router-dom";
import { useAppSession } from "../lib/session";
import Spinner from "./Spinner";

export default function GuestOnly() {
  const { session, isPending, stale } = useAppSession();

  if (isPending) return <Spinner />;
  if (session && !stale) return <Navigate to="/" replace />;

  return <Outlet />;
}
