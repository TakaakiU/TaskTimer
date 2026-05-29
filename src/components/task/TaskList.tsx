import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Task } from "../../types/task";
import type { TimeEntry } from "../../types/timeEntry";
import TaskCard from "./TaskCard";

type Props = {
  tasks: Task[];
  variant?: "active" | "completed";
  runningEntries?: TimeEntry[];
  elapsedByEntry?: Record<string, number>;
  timerPending?: boolean;
  onEdit?: (task: Task) => void;
  onComplete?: (task: Task) => void;
  onRestore?: (task: Task) => void;
  onDelete: (task: Task) => void;
  onReorder?: (orderedIds: string[]) => void;
  onTimerToggle?: (task: Task) => void;
};

export default function TaskList({
  tasks,
  variant = "active",
  runningEntries = [],
  elapsedByEntry = {},
  timerPending,
  onEdit,
  onComplete,
  onRestore,
  onDelete,
  onReorder,
  onTimerToggle,
}: Props) {
  const { t } = useTranslation(["common", "tasks"]);
  const [items, setItems] = useState<Task[]>(tasks);

  useEffect(() => {
    setItems(tasks);
  }, [tasks]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = items.findIndex((t) => t.id === active.id);
    const newIdx = items.findIndex((t) => t.id === over.id);
    if (oldIdx < 0 || newIdx < 0) return;
    const next = arrayMove(items, oldIdx, newIdx);
    setItems(next);
    onReorder?.(next.map((t) => t.id));
  };

  if (items.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
        {variant === "completed"
          ? t("tasks:list.empty_completed")
          : t("tasks:list.empty", { newLabel: t("common:button.new") })}
      </p>
    );
  }

  if (variant === "completed") {
    return (
      <ul className="flex flex-col gap-1.5">
        {items.map((task) => (
          <li key={task.id}>
            <TaskCard
              task={task}
              variant="completed"
              onRestore={() => onRestore?.(task)}
              onDelete={() => onDelete(task)}
            />
          </li>
        ))}
      </ul>
    );
  }

  const runningByTaskId = new Map(
    runningEntries.map((entry) => [entry.task_id, entry] as const),
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={items.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul className="flex flex-col gap-1.5">
          {items.map((task) => {
            const runningEntry = runningByTaskId.get(task.id);
            const elapsed = runningEntry
              ? (elapsedByEntry[runningEntry.id] ?? 0)
              : 0;
            return (
              <SortableRow
                key={task.id}
                task={task}
                isTimerRunning={!!runningEntry}
                elapsedSeconds={elapsed}
                timerPending={timerPending}
                onTimerToggle={() => onTimerToggle?.(task)}
                onEdit={() => onEdit?.(task)}
                onComplete={() => onComplete?.(task)}
                onDelete={() => onDelete(task)}
              />
            );
          })}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

type RowProps = {
  task: Task;
  isTimerRunning: boolean;
  elapsedSeconds: number;
  timerPending?: boolean;
  onTimerToggle: () => void;
  onEdit: () => void;
  onComplete: () => void;
  onDelete: () => void;
};

function SortableRow({
  task,
  isTimerRunning,
  elapsedSeconds,
  timerPending,
  onTimerToggle,
  onEdit,
  onComplete,
  onDelete,
}: RowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <li ref={setNodeRef} style={style} {...attributes}>
      <TaskCard
        task={task}
        isDragging={isDragging}
        isTimerRunning={isTimerRunning}
        elapsedSeconds={elapsedSeconds}
        timerPending={timerPending}
        dragHandleProps={{ ref: setActivatorNodeRef, ...listeners }}
        onTimerToggle={onTimerToggle}
        onEdit={onEdit}
        onComplete={onComplete}
        onDelete={onDelete}
      />
    </li>
  );
}
