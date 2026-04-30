import {
  LogicalSize,
  getCurrentWindow,
} from "@tauri-apps/api/window";
import { useEffect, useRef } from "react";
import i18n from "../i18n";
import { useSettingsStore } from "../stores/settingsStore";

/**
 * Mount once at the app shell. On first load, fetches settings from the DB
 * and applies side effects:
 *   - sets the window size
 *   - sets always_on_top
 *   - switches i18n language if not 'auto'
 *   - listens for window resize and persists the size (debounced)
 */
export function useSettingsApply() {
  const isLoaded = useSettingsStore((s) => s.isLoaded);
  const settings = useSettingsStore((s) => s.settings);
  const load = useSettingsStore((s) => s.load);
  const setSetting = useSettingsStore((s) => s.set);
  const initialAppliedRef = useRef(false);

  useEffect(() => {
    void load();
  }, [load]);

  // Apply on first load
  useEffect(() => {
    if (!isLoaded || initialAppliedRef.current) return;
    initialAppliedRef.current = true;
    void (async () => {
      try {
        const win = getCurrentWindow();
        await win.setSize(
          new LogicalSize(settings.window_width, settings.window_height),
        );
        await win.setAlwaysOnTop(settings.always_on_top);
      } catch (err) {
        console.error("window settings apply failed", err);
      }
      if (settings.language !== "auto" && i18n.language !== settings.language) {
        await i18n.changeLanguage(settings.language);
      }
    })();
  }, [
    isLoaded,
    settings.window_width,
    settings.window_height,
    settings.always_on_top,
    settings.language,
  ]);

  // Persist resize (debounced)
  useEffect(() => {
    if (!isLoaded) return;
    let timer: number | null = null;
    let unlisten: (() => void) | null = null;

    const win = getCurrentWindow();
    void win
      .onResized(async ({ payload }) => {
        if (timer) window.clearTimeout(timer);
        const factor = await win.scaleFactor();
        const logical = payload.toLogical(factor);
        timer = window.setTimeout(() => {
          void setSetting("window_width", Math.round(logical.width));
          void setSetting("window_height", Math.round(logical.height));
        }, 500);
      })
      .then((u) => {
        unlisten = u;
      });

    return () => {
      if (timer) window.clearTimeout(timer);
      unlisten?.();
    };
  }, [isLoaded, setSetting]);
}
