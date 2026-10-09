import { IoSettingsOutline } from "react-icons/io5";
import { LuLogOut } from "react-icons/lu";

type HeaderProps = {
  name?: string;
  onOpenSettings: () => void;
  onLogout: () => void;
};

const iconButton =
  "flex h-11 w-11 items-center justify-center rounded-full bg-leaf-100 text-leaf-700 border border-leaf-200 hover:bg-leaf-200 transition-colors cursor-pointer";

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default function Header({ name, onOpenSettings, onLogout }: HeaderProps) {
  const now = new Date();
  const dateLine = now.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const greet = greeting(now.getHours());
  const firstName = name?.trim().split(" ")[0];

  return (
    <div className="flex flex-row justify-between items-start gap-3 px-4 pt-[max(1.75rem,env(safe-area-inset-top))] pb-4 sm:px-6 sm:pt-9">
      <div className="min-w-0">
        <p className="num text-xs uppercase tracking-wider text-muted">{dateLine}</p>
        <h1 className="mt-1 text-3xl sm:text-4xl font-bold text-ink truncate">
          {firstName ? `${greet}, ${firstName}` : greet}
        </h1>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button type="button" className={iconButton} onClick={onLogout} aria-label="Log out">
          <LuLogOut size={20} />
        </button>
        <button type="button" className={iconButton} onClick={onOpenSettings} aria-label="Settings">
          <IoSettingsOutline size={20} />
        </button>
      </div>
    </div>
  );
}
