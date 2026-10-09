import { Outlet } from "react-router-dom";
import Navbar from "./Navbar";

export default function Layout() {
  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden pb-[calc(6rem+env(safe-area-inset-bottom))] flex flex-col items-center">
      <Outlet />
      <Navbar />
    </div>
  );
}
