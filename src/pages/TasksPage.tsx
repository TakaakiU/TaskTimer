import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import ConfirmDialog from "../components/common/ConfirmDialog";
import TaskForm from "../components/task/TaskForm";
import TaskList from "../components/task/TaskList";
import {
  useCompleteTask,
  useCreateTask,
  useDeleteTask,
  useReorderTasks,
  useTasks,
  useUpdateTask,
} from "../hooks/useTasks";
import type { Task } from "../types/task";

function asMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export default function TasksPage() {
  const { t } = useTranslation(["common", "tasks", "errors"]);
  const { data: tasks = [], isLoading, error } = useTasks("active");
  const createMut = useCreateTask();
  const updateMut = useUpdateTask();
  const completeMut = useCompleteTask();
  const deleteMut = useDeleteTask();
  const reorderMut = useReorderTasks();

  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Task | null>(null);

  const closeForm = () => {
    setShowForm(false);
    setEditingTask(null);
    setFormError(null);
  };

  const translateError = (raw: string): string =>
    t(raw, { ns: "errors", defaultValue: t("errors:unknown") });

  const handleSubmit = ({
    name,
    description,
  }: {
    name: string;
    description: string;
  }) => {
    setFormError(null);
    const onError = (e: unknown) => setFormError(translateError(asMessage(e)));

    if (editingTask) {
      updateMut.mutate(
        { id: editingTask.id, name, description },
        { onSuccess: closeForm, onError },
      );
    } else {
      createMut.mutate(
        { name, description },
        { onSuccess: closeForm, onError },
      );
    }
  };

  const isFormPending = createMut.isPending || updateMut.isPending;

  return (
    <section className="flex flex-col gap-2">
      <header className="flex items-center justify-between">
        <h2 className="text-base font-semibold">{t("tasks:title")}</h2>
        <button
          type="button"
          onClick={() => {
            setEditingTask(null);
            setShowForm(true);
          }}
          className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-1 text-xs text-white hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          {t("common:button.new")}
        </button>
      </header>

      {error && (
        <p className="rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
          {t("common:state.load_error", { message: asMessage(error) })}
        </p>
      )}

      {isLoading ? (
        <p className="text-xs text-slate-500">{t("common:state.loading")}</p>
      ) : (
        <TaskList
          tasks={tasks}
          onEdit={(task) => {
            setEditingTask(task);
            setShowForm(true);
          }}
          onComplete={(task) => completeMut.mutate(task.id)}
          onDelete={(task) => setPendingDelete(task)}
          onReorder={(ids) => reorderMut.mutate(ids)}
        />
      )}

      {showForm && (
        <TaskForm
          task={editingTask ?? undefined}
          pending={isFormPending}
          errorMessage={formError}
          onSubmit={handleSubmit}
          onClose={closeForm}
        />
      )}

      {pendingDelete && (
        <ConfirmDialog
          title={t("tasks:delete_dialog.title")}
          message={t("tasks:delete_dialog.message", {
            name: pendingDelete.name,
          })}
          confirmLabel={t("common:button.delete")}
          variant="danger"
          onConfirm={() => {
            const id = pendingDelete.id;
            setPendingDelete(null);
            deleteMut.mutate(id);
          }}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </section>
  );
}
