import {
  LogicalSize,
  getCurrentWindow,
} from "@tauri-apps/api/window";
import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "../../i18n";
import { useSettingsStore } from "../../stores/settingsStore";
import {
  DEFAULT_SETTINGS,
  type LanguageSetting,
  type SettingsKey,
} from "../../types/settings";
import type { AggregationMode } from "../../types/summary";
import ConfirmDialog from "../common/ConfirmDialog";
import SettingNumberInput from "./SettingNumberInput";
import SettingSelect from "./SettingSelect";
import SettingToggle from "./SettingToggle";

function SectionBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </h3>
      <div className="flex flex-col gap-1.5">{children}</div>
    </div>
  );
}

export default function SettingsView() {
  const { t } = useTranslation(["settings", "summary", "timer"]);
  const settings = useSettingsStore((s) => s.settings);
  const isLoaded = useSettingsStore((s) => s.isLoaded);
  const setSetting = useSettingsStore((s) => s.set);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetting, setResetting] = useState(false);

  if (!isLoaded) {
    return (
      <p className="text-xs text-slate-500">
        {t("settings:loading")}
      </p>
    );
  }

  const languageOptions: { value: LanguageSetting; label: string }[] = [
    { value: "auto", label: t("settings:language.auto") },
    { value: "ja", label: t("settings:language.ja") },
    { value: "en", label: t("settings:language.en") },
  ];

  const aggregationOptions: { value: AggregationMode; label: string }[] = [
    { value: "raw_sum", label: t("summary:mode.raw_sum.label") },
    {
      value: "wall_clock_unique",
      label: t("summary:mode.wall_clock_unique.label"),
    },
    { value: "equal_split", label: t("summary:mode.equal_split.label") },
  ];

  const handleLanguageChange = (next: LanguageSetting) => {
    void setSetting("language", next);
    if (next !== "auto") {
      void i18n.changeLanguage(next);
    }
  };

  const applyWindowSize = async (width: number, height: number) => {
    try {
      const win = getCurrentWindow();
      await win.setSize(new LogicalSize(width, height));
    } catch (err) {
      console.error("setSize failed", err);
    }
  };

  const handleResetWindow = async () => {
    setResetting(true);
    try {
      await setSetting("window_width", DEFAULT_SETTINGS.window_width);
      await setSetting("window_height", DEFAULT_SETTINGS.window_height);
      await applyWindowSize(
        DEFAULT_SETTINGS.window_width,
        DEFAULT_SETTINGS.window_height,
      );
    } finally {
      setResetting(false);
    }
  };

  const handleResetAll = async () => {
    setResetting(true);
    try {
      for (const key of Object.keys(DEFAULT_SETTINGS) as SettingsKey[]) {
        await setSetting(key, DEFAULT_SETTINGS[key] as never);
      }
      await applyWindowSize(
        DEFAULT_SETTINGS.window_width,
        DEFAULT_SETTINGS.window_height,
      );
      try {
        const win = getCurrentWindow();
        await win.setAlwaysOnTop(DEFAULT_SETTINGS.always_on_top);
      } catch (err) {
        console.error("setAlwaysOnTop failed", err);
      }
      if (DEFAULT_SETTINGS.language !== "auto") {
        await i18n.changeLanguage(DEFAULT_SETTINGS.language);
      }
    } finally {
      setResetting(false);
      setShowResetConfirm(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <SectionBlock title={t("settings:section.general")}>
        <SettingSelect
          label={t("settings:language.label")}
          description={t("settings:language.description")}
          value={settings.language}
          options={languageOptions}
          onChange={handleLanguageChange}
        />
      </SectionBlock>

      <SectionBlock title={t("settings:section.timer")}>
        <SettingToggle
          label={t("settings:confirm_on_stop.label")}
          description={t("settings:confirm_on_stop.description")}
          value={settings.confirm_on_stop}
          onChange={(next) => setSetting("confirm_on_stop", next)}
        />
        <SettingToggle
          label={t("settings:concurrency.label")}
          description={t("settings:concurrency.description")}
          value={settings.concurrency_mode === "concurrent"}
          onChange={(next) =>
            setSetting("concurrency_mode", next ? "concurrent" : "single")
          }
        />
        <SettingNumberInput
          label={t("settings:snapshot_interval.label")}
          description={t("settings:snapshot_interval.description")}
          value={settings.snapshot_interval_sec}
          min={5}
          max={600}
          step={5}
          unitLabel={t("settings:snapshot_interval.unit")}
          onChange={(next) => setSetting("snapshot_interval_sec", next)}
        />
      </SectionBlock>

      <SectionBlock title={t("settings:section.summary")}>
        <SettingSelect
          label={t("settings:aggregation.label")}
          description={t("settings:aggregation.description")}
          value={settings.aggregation_mode}
          options={aggregationOptions}
          onChange={(next) => setSetting("aggregation_mode", next)}
        />
      </SectionBlock>

      <SectionBlock title={t("settings:section.window")}>
        <SettingToggle
          label={t("settings:always_on_top.label")}
          description={t("settings:always_on_top.description")}
          value={settings.always_on_top}
          onChange={(next) => setSetting("always_on_top", next)}
        />
        <p className="px-1 text-[10px] text-slate-500">
          {t("settings:window_size_hint", {
            width: settings.window_width,
            height: settings.window_height,
          })}
        </p>
      </SectionBlock>

      <SectionBlock title={t("settings:section.reset")}>
        <button
          type="button"
          onClick={handleResetWindow}
          disabled={resetting}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {t("settings:reset.window")}
        </button>
        <button
          type="button"
          onClick={() => setShowResetConfirm(true)}
          disabled={resetting}
          className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 disabled:opacity-50"
        >
          {t("settings:reset.all")}
        </button>
      </SectionBlock>

      {showResetConfirm && (
        <ConfirmDialog
          title={t("settings:reset.confirm_title")}
          message={t("settings:reset.confirm_message")}
          confirmLabel={t("settings:reset.all")}
          variant="danger"
          onConfirm={() => void handleResetAll()}
          onCancel={() => setShowResetConfirm(false)}
        />
      )}
    </div>
  );
}
