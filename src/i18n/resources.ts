import jaCommon from "./locales/ja/common.json";
import jaErrors from "./locales/ja/errors.json";
import jaRecovery from "./locales/ja/recovery.json";
import jaSettings from "./locales/ja/settings.json";
import jaSummary from "./locales/ja/summary.json";
import jaTasks from "./locales/ja/tasks.json";
import jaTimer from "./locales/ja/timer.json";

import enCommon from "./locales/en/common.json";
import enErrors from "./locales/en/errors.json";
import enRecovery from "./locales/en/recovery.json";
import enSettings from "./locales/en/settings.json";
import enSummary from "./locales/en/summary.json";
import enTasks from "./locales/en/tasks.json";
import enTimer from "./locales/en/timer.json";

export const resources = {
  ja: {
    common: jaCommon,
    tasks: jaTasks,
    timer: jaTimer,
    summary: jaSummary,
    settings: jaSettings,
    recovery: jaRecovery,
    errors: jaErrors,
  },
  en: {
    common: enCommon,
    tasks: enTasks,
    timer: enTimer,
    summary: enSummary,
    settings: enSettings,
    recovery: enRecovery,
    errors: enErrors,
  },
} as const;

export const supportedLngs = ["ja", "en"] as const;
export type SupportedLng = (typeof supportedLngs)[number];

export const namespaces = [
  "common",
  "tasks",
  "timer",
  "summary",
  "settings",
  "recovery",
  "errors",
] as const;
export const defaultNS = "common";
