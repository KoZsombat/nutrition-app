import { useEffect, useState } from "react";
import { nativeWidgetPlatform, pinNativeWidget, type NativePlatform } from "../lib/nativeWidgets";
import {
  readWidgetSizes,
  writeWidgetSize,
  type WidgetKey,
  type WidgetSize,
  type WidgetSizes,
} from "../lib/progress";
import { useToast } from "../lib/toast";

const WIDGET_NAMES: Record<WidgetKey, string> = {
  today: "Today",
  water: "Water",
  streak: "Streak",
  week: "This week",
};

// Widget size choices, launcher pinning and iOS gallery instructions.
export function useWidgetActions(userId: string) {
  const toast = useToast();
  const [sizes, setSizes] = useState<WidgetSizes>(() => readWidgetSizes(userId));
  const [platform, setPlatform] = useState<NativePlatform | null>(null);
  const [nativeHint, setNativeHint] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void nativeWidgetPlatform().then((value) => {
      if (active) setPlatform(value);
    });
    return () => {
      active = false;
    };
  }, []);

  function handleSize(widget: WidgetKey, size: WidgetSize) {
    setSizes(writeWidgetSize(userId, widget, size));
  }

  async function handleAdd(widget: WidgetKey) {
    const name = WIDGET_NAMES[widget];
    if (platform === "ios") {
      setNativeHint(
        `To add the ${name} widget on iPhone: touch and hold the Home Screen, tap + in the top-left corner, search for Nutrition App, then choose ${name}.`,
      );
      return;
    }
    if (platform !== "android") {
      setNativeHint("Home Screen widgets are available in the Android and iOS apps.");
      return;
    }
    const result = await pinNativeWidget(widget);
    if (result.requested) {
      setNativeHint(null);
      toast.show("Confirm the widget prompt on your Home Screen.");
      return;
    }
    setNativeHint(
      result.supported
        ? `Couldn't open the widget prompt. Touch and hold an empty spot on your Home Screen, choose Widgets, then pick Nutrition App → ${name}.`
        : `This launcher doesn't support one-tap pinning. Touch and hold an empty spot on your Home Screen, choose Widgets, then pick Nutrition App → ${name}.`,
    );
  }

  return {
    sizes,
    nativeHint,
    canAdd: platform === "android" || platform === "ios",
    handleSize,
    handleAdd,
  };
}
