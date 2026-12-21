import { LuBookOpen, LuHistory, LuLayoutGrid, LuList, LuSun } from "react-icons/lu";

export const NAV_ITEMS = [
  { to: "/home", label: "Today", Icon: LuSun },
  { to: "/history", label: "History", Icon: LuHistory },
  { to: "/recipes", label: "Recipes", Icon: LuBookOpen },
  { to: "/manage", label: "Manage", Icon: LuList },
  { to: "/widgets", label: "Widgets", Icon: LuLayoutGrid, nativeOnly: true },
] as const;

// The Widgets tab only exists in the native Android/iOS shells; the PWA and
// browser keep the in-app previews out of navigation.
export function visibleNavItems(native: boolean) {
  return NAV_ITEMS.filter((item) => native || !("nativeOnly" in item));
}
