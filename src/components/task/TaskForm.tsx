import { FormEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Task } from "../../types/task";

type Props = {
  task?: Task;
  pending?: boolean;
  errorMessage?: string | null;
  onSubmit: (data: { name: string; description: string }) => void;
  onClose: () => void;
};

export default function TaskForm({
  task,
  pending,
  errorMessage,
  onSubmit,
  onClose,
}: Props) {
  const { t } = useTranslation(["common", "tasks"]);
  const [name, setName] = useState(task?.name ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSubmit({ name: trimmed, description: description.trim() });
  };

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl"
      >
        <h3 className="mb-3 text-sm font-semibold">
          {task ? t("tasks:form.title_edit") : t("tasks:form.title_create")}
        </h3>

        <label className="mb-3 block">
          <span className="mb-1 block text-xs font-medium text-slate-700">
            {t("tasks:form.name_label")}
          </span>
          <input
            ref={nameRef}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={200}
            required
            className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm focus:border-slate-900 focus:outline-none"
            placeholder={t("tasks:form.name_placeholder")}
          />
        </label>

        <label className="mb-3 block">
          <span className="mb-1 block text-xs font-medium text-slate-700">
            {t("tasks:form.description_label")}
          </span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={1000}
            className="w-full resize-none rounded-md border border-slate-300 px-2 py-1.5 text-sm focus:border-slate-900 focus:outline-none"
          />
        </label>

        {errorMessage && (
          <p className="mb-3 text-xs text-red-600">{errorMessage}</p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-50"
          >
            {t("common:button.cancel")}
          </button>
          <button
            type="submit"
            disabled={pending || !name.trim()}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {pending ? t("common:button.saving") : t("common:button.save")}
          </button>
        </div>
      </form>
    </div>
  );
}
