import { Plus } from "lucide-react";
import { useState } from "react";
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

export default function TasksPage() {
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

  const handleSubmit = ({
    name,
    description,
  }: {
    name: string;
    description: string;
  }) => {
    setFormError(null);
    const onError = (e: unknown) =>
      setFormError(e instanceof Error ? e.message : String(e));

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
        <h2 className="text-base font-semibold">タスク</h2>
        <button
          type="button"
          onClick={() => {
            setEditingTask(null);
            setShowForm(true);
          }}
          className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-1 text-xs text-white hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          新規
        </button>
      </header>

      {error && (
        <p className="rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
          読み込みエラー: {error instanceof Error ? error.message : String(error)}
        </p>
      )}

      {isLoading ? (
        <p className="text-xs text-slate-500">読み込み中…</p>
      ) : (
        <TaskList
          tasks={tasks}
          onEdit={(t) => {
            setEditingTask(t);
            setShowForm(true);
          }}
          onComplete={(t) => completeMut.mutate(t.id)}
          onDelete={(t) => setPendingDelete(t)}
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
          title="タスクを削除しますか？"
          message={`「${pendingDelete.name}」と関連する工数記録もすべて削除されます。\nこの操作は取り消せません。`}
          confirmLabel="削除"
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
