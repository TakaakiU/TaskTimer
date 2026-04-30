import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import i18n from "../../i18n";
import { useSettingsStore } from "../../stores/settingsStore";
import type { ConcurrencyMode, LanguageSetting } from "../../types/settings";
import type { AggregationMode } from "../../types/summary";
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

  const concurrencyOptions: { value: ConcurrencyMode; label: string }[] = [
    { value: "concurrent", label: t("settings:concurrency.concurrent") },
    { value: "single", label: t("settings:concurrency.single") },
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
        <SettingSelect
          label={t("settings:concurrency.label")}
          description={t("settings:concurrency.description")}
          value={settings.concurrency_mode}
          options={concurrencyOptions}
          onChange={(next) => setSetting("concurrency_mode", next)}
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
    </div>
  );
}
