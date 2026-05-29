import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import ConfirmDialog from "../components/common/ConfirmDialog";
import AdjustDialog from "../components/timer/AdjustDialog";
import TaskForm from "../components/task/TaskForm";
import TaskList from "../components/task/TaskList";
import {
  useCompleteTask,
  useCreateTask,
  useDeleteTask,
  useReactivateTask,
  useReorderTasks,
  useTasks,
  useUpdateTask,
} from "../hooks/useTasks";
import { useSettingsStore } from "../stores/settingsStore";
import { useTimerStore } from "../stores/timerStore";
import type { Task } from "../types/task";

function asMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

type PendingStop = {
  entryId: string;
  fromTaskName: string;
  rawSeconds: number;
  switchTo: { taskId: string; taskName: string } | null;
};

type TaskView = "active" | "completed";

export default function TasksPage() {
  const { t } = useTranslation(["common", "tasks", "errors"]);
  const [view, setView] = useState<TaskView>("active");
  const { data: tasks = [], isLoading, error } = useTasks(view);
  const createMut = useCreateTask();
  const updateMut = useUpdateTask();
  const completeMut = useCompleteTask();
  const reactivateMut = useReactivateTask();
  const deleteMut = useDeleteTask();
  const reorderMut = useReorderTasks();

  const runningEntries = useTimerStore((s) => s.runningEntries);
  const elapsedByEntry = useTimerStore((s) => s.elapsedByEntry);
  const startTimer = useTimerStore((s) => s.start);
  const stopTimer = useTimerStore((s) => s.stop);

  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Task | null>(null);
  const [pendingStop, setPendingStop] = useState<PendingStop | null>(null);
  const [timerError, setTimerError] = useState<string | null>(null);
  const [timerPending, setTimerPending] = useState(false);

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

  const taskNameOf = (taskId: string): string =>
    tasks.find((task) => task.id === taskId)?.name ?? "—";

  const directStop = async (entryId: string, alsoStartTaskId?: string) => {
    setTimerPending(true);
    try {
      await stopTimer(entryId, 0);
      if (alsoStartTaskId) {
        await startTimer(alsoStartTaskId);
      }
    } catch (e) {
      setTimerError(translateError(asMessage(e)));
    } finally {
      setTimerPending(false);
    }
  };

  const directStart = async (taskId: string) => {
    setTimerPending(true);
    try {
      await startTimer(taskId);
    } catch (e) {
      setTimerError(translateError(asMessage(e)));
    } finally {
      setTimerPending(false);
    }
  };

  const handleTimerToggle = async (task: Task) => {
    setTimerError(null);
    const timerState = useTimerStore.getState();
    const settings = useSettingsStore.getState().settings;
    const currentForTask = timerState.runningEntries.find(
      (e) => e.task_id === task.id,
    );

    if (currentForTask) {
      const rawSeconds =
        timerState.elapsedByEntry[currentForTask.id] ?? 0;
      if (settings.confirm_on_stop) {
        setPendingStop({
          entryId: currentForTask.id,
          fromTaskName: task.name,
          rawSeconds,
          switchTo: null,
        });
      } else {
        await directStop(currentForTask.id);
      }
      return;
    }

    if (settings.concurrency_mode === "single" && timerState.runningEntries.length > 0) {
      const other = timerState.runningEntries[0];
      const rawSeconds = timerState.elapsedByEntry[other.id] ?? 0;
      if (settings.confirm_on_stop) {
        setPendingStop({
          entryId: other.id,
          fromTaskName: taskNameOf(other.task_id),
          rawSeconds,
          switchTo: { taskId: task.id, taskName: task.name },
        });
      } else {
        await directStop(other.id, task.id);
      }
      return;
    }

    await directStart(task.id);
  };

  const handleConfirmStop = async (adjustmentSeconds: number) => {
    if (!pendingStop) return;
    setTimerPending(true);
    setTimerError(null);
    try {
      await stopTimer(pendingStop.entryId, adjustmentSeconds);
      if (pendingStop.switchTo) {
        await startTimer(pendingStop.switchTo.taskId);
      }
      setPendingStop(null);
    } catch (e) {
      setTimerError(translateError(asMessage(e)));
    } finally {
      setTimerPending(false);
    }
  };

  const handleCancelStop = () => {
    if (timerPending) return;
    setPendingStop(null);
    setTimerError(null);
  };

  const isFormPending = createMut.isPending || updateMut.isPending;

  return (
    <section className="flex flex-col gap-2">
      <header className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium">
          {(["active", "completed"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              aria-pressed={view === v}
              className={[
                "rounded px-2.5 py-1 transition-colors",
                view === v
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-700",
              ].join(" ")}
            >
              {t(`tasks:tabs.${v}`)}
            </button>
          ))}
        </div>
        {view === "active" && (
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
        )}
      </header>

      {error && (
        <p className="rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
          {t("common:state.load_error", { message: asMessage(error) })}
        </p>
      )}

      {!pendingStop && timerError && (
        <p className="rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
          {timerError}
        </p>
      )}

      {isLoading ? (
        <p className="text-xs text-slate-500">{t("common:state.loading")}</p>
      ) : view === "completed" ? (
        <TaskList
          tasks={tasks}
          variant="completed"
          onRestore={(task) => reactivateMut.mutate(task.id)}
          onDelete={(task) => setPendingDelete(task)}
        />
      ) : (
        <TaskList
          tasks={tasks}
          runningEntries={runningEntries}
          elapsedByEntry={elapsedByEntry}
          timerPending={timerPending}
          onEdit={(task) => {
            setEditingTask(task);
            setShowForm(true);
          }}
          onComplete={(task) => completeMut.mutate(task.id)}
          onDelete={(task) => setPendingDelete(task)}
          onReorder={(ids) => reorderMut.mutate(ids)}
          onTimerToggle={handleTimerToggle}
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

      {pendingStop && (
        <AdjustDialog
          taskName={pendingStop.fromTaskName}
          rawSeconds={pendingStop.rawSeconds}
          pending={timerPending}
          errorMessage={timerError}
          switchingToTaskName={pendingStop.switchTo?.taskName}
          onConfirm={handleConfirmStop}
          onCancel={handleCancelStop}
        />
      )}
    </section>
  );
}
