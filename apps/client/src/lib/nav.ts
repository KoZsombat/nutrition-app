import { LuBookOpen, LuHistory, LuLayoutGrid, LuList, LuSun } from "react-icons/lu";

export const NAV_ITEMS = [
  { to: "/home", label: "Today", Icon: LuSun },
  { to: "/history", label: "History", Icon: LuHistory },
  { to: "/recipes", label: "Recipes", Icon: LuBookOpen },
  { to: "/manage", label: "Manage", Icon: LuList },
  { to: "/widgets", label: "Widgets", Icon: LuLayoutGrid },
] as const;
