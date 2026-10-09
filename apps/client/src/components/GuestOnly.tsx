import { Navigate, Outlet } from "react-router-dom";
import { useSession } from "../lib/auth";
import Spinner from "./Spinner";

export default function GuestOnly() {
  const { data: session, isPending } = useSession();

  if (isPending) return <Spinner />;
  if (session) return <Navigate to="/" replace />;

  return <Outlet />;
}
