import { useTranslation } from "react-i18next";
import SettingsView from "../components/settings/SettingsView";

export default function SettingsPage() {
  const { t } = useTranslation("settings");
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">{t("title")}</h2>
      <SettingsView />
    </section>
  );
}
