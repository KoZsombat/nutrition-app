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

const manualSteps = (name: string) =>
  `Touch and hold an empty spot on your Home Screen, choose Widgets, then pick Nutrition App → ${name}.`;

// Widget size choices, launcher pinning and iOS gallery instructions.
export function useWidgetActions(userId: string) {
  const toast = useToast();
  const [sizes, setSizes] = useState<WidgetSizes>(() => readWidgetSizes(userId));
  const [platform, setPlatform] = useState<NativePlatform | null>(null);
  const [nativeHint, setNativeHint] = useState<string | null>(null);
  const [guide, setGuide] = useState<{ title: string; body: string } | null>(null);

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
    const manual = manualSteps(name);
    if (result.alreadyAdded) {
      const hint = `${name} is already on your Home Screen.`;
      setNativeHint(hint);
      toast.show(hint);
      return;
    }
    const guideBody = `1. Go to your Home screen and touch and hold an empty spot. 2. Tap Widgets. 3. Find Nutrition App, then drag ${name} onto the Home screen.`;
    if (result.requested && !result.showGuide && !result.error) {
      setNativeHint(`Confirm the Add widget prompt for ${name}. If no prompt appeared: ${manual}`);
      toast.show(
        `If no Add widget prompt appeared: long-press Home → Widgets → Nutrition App → ${name}.`,
      );
      return;
    }
    const hint = result.error
      ? `Couldn't open the widget prompt (${result.error}). ${manual}`
      : result.showGuide
        ? `Samsung One UI Home doesn't show the one-tap prompt. ${manual}`
        : result.supported
          ? `Couldn't open the widget prompt. ${manual}`
          : `This launcher doesn't support one-tap adding. ${manual}`;
    setNativeHint(hint);
    setGuide({
      title: `Add the ${name} widget`,
      body: guideBody,
    });
  }

  return {
    sizes,
    nativeHint,
    guide,
    canAdd: platform === "android" || platform === "ios",
    handleSize,
    handleAdd,
    dismissGuide: () => setGuide(null),
  };
}
