import { useTranslation } from "react-i18next";

type Props = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "default";
  onConfirm: () => void;
  onCancel: () => void;
};

export default function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  variant = "default",
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useTranslation("common");
  const confirmCls =
    variant === "danger"
      ? "bg-red-600 hover:bg-red-700 text-white"
      : "bg-slate-900 hover:bg-slate-800 text-white";

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-xs rounded-lg bg-white p-4 shadow-xl">
        <h3 className="mb-2 text-sm font-semibold">{title}</h3>
        {message && (
          <p className="mb-4 text-xs text-slate-600 whitespace-pre-line">
            {message}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50"
            onClick={onCancel}
          >
            {cancelLabel ?? t("button.cancel")}
          </button>
          <button
            type="button"
            className={`rounded-md px-3 py-1.5 text-xs ${confirmCls}`}
            onClick={onConfirm}
          >
            {confirmLabel ?? t("button.ok")}
          </button>
        </div>
      </div>
    </div>
  );
}
