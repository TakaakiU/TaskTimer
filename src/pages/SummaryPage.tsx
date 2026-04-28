import { useTranslation } from "react-i18next";

export default function SummaryPage() {
  const { t } = useTranslation("summary");
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">{t("title")}</h2>
      <p className="text-xs text-slate-500">{t("placeholder")}</p>
    </section>
  );
}
