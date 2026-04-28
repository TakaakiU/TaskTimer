export type TaskStatus = "active" | "completed" | "archived";

export type Task = {
  id: string;
  name: string;
  description: string;
  status: TaskStatus;
  sort_order: number;
  created_at: string;
  completed_at: string | null;
};

export type TaskInput = {
  name: string;
  description?: string;
};

export type TaskUpdate = {
  name?: string;
  description?: string;
  sort_order?: number;
};
