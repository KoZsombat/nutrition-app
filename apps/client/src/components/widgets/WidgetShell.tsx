import type { ReactNode } from "react";
import type { WidgetKey, WidgetSize } from "../../lib/progress";
import WidgetScene from "./WidgetScene";

type WidgetShellProps = {
  name: string;
  widgetKey: WidgetKey;
  size: WidgetSize;
  onSize: (key: WidgetKey, size: WidgetSize) => void;
  onAdd?: () => void;
  children: ReactNode;
};

export default function WidgetShell({
  name,
  widgetKey,
  size,
  onSize,
  onAdd,
  children,
}: WidgetShellProps) {
  const wide = size === "medium";
  return (
    <div className={`widget-col${wide ? " widget-col--wide" : ""}`}>
      <section
        className={`widget ${wide ? "widget--wide" : "widget--small"}`}
        aria-label={`${name} widget, ${wide ? "medium" : "small"}`}
      >
        <WidgetScene />
        {children}
      </section>
      <div className="widget-controls" role="group" aria-label={`${name} widget size`}>
        {(["small", "medium"] as const).map((option) => (
          <button
            key={option}
            type="button"
            className="chip"
            aria-pressed={size === option}
            onClick={() => onSize(widgetKey, option)}
          >
            {option === "small" ? "Small" : "Medium"}
          </button>
        ))}
      </div>
      {onAdd && (
        <button type="button" className="btn btn-secondary btn-small widget-add" onClick={onAdd}>
          Add to Home Screen
        </button>
      )}
    </div>
  );
}
