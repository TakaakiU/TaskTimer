import {
  LogicalSize,
  getCurrentWindow,
} from "@tauri-apps/api/window";
import { useEffect, useRef } from "react";
import i18n from "../i18n";
import { useSettingsStore } from "../stores/settingsStore";

/**
 * Mount once at the app shell. Loads settings on mount and reactively
 * applies side effects:
 *   - initial: window size (only on first load)
 *   - reactive: always_on_top -> setAlwaysOnTop on every change
 *   - reactive: language -> i18n.changeLanguage on every change (skipped for 'auto')
 *   - debounced resize listener that persists window_width / window_height
 */
export function useSettingsApply() {
  const isLoaded = useSettingsStore((s) => s.isLoaded);
  const load = useSettingsStore((s) => s.load);
  const setSetting = useSettingsStore((s) => s.set);
  const alwaysOnTop = useSettingsStore((s) => s.settings.always_on_top);
  const language = useSettingsStore((s) => s.settings.language);
  const windowWidth = useSettingsStore((s) => s.settings.window_width);
  const windowHeight = useSettingsStore((s) => s.settings.window_height);
  const initialSizeAppliedRef = useRef(false);

  useEffect(() => {
    void load();
  }, [load]);

  // Initial-only: apply persisted window size on first load. Reapplying on
  // every change would fight the user's ongoing resize gestures.
  useEffect(() => {
    if (!isLoaded || initialSizeAppliedRef.current) return;
    initialSizeAppliedRef.current = true;
    void (async () => {
      try {
        const win = getCurrentWindow();
        await win.setSize(new LogicalSize(windowWidth, windowHeight));
      } catch (err) {
        console.error("initial setSize failed", err);
      }
    })();
  }, [isLoaded, windowWidth, windowHeight]);

  // Reactive: always_on_top toggles in real time so the user sees an
  // immediate effect from the settings UI.
  useEffect(() => {
    if (!isLoaded) return;
    void (async () => {
      try {
        const win = getCurrentWindow();
        await win.setAlwaysOnTop(alwaysOnTop);
      } catch (err) {
        console.error("setAlwaysOnTop failed", err);
      }
    })();
  }, [isLoaded, alwaysOnTop]);

  // Reactive: language changes flip the i18n locale. 'auto' leaves the
  // current detected/explicit value alone (a full re-detection happens on
  // the next reload).
  useEffect(() => {
    if (!isLoaded) return;
    if (language !== "auto" && i18n.language !== language) {
      void i18n.changeLanguage(language);
    }
  }, [isLoaded, language]);

  // Debounced resize listener: persist any user-driven window resize.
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
