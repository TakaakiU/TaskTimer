export type TimeEntrySource = "manual" | "calendar" | "ai";

export type TimeEntry = {
  id: string;
  task_id: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  adjustment_seconds: number;
  note: string;
  date: string;
  source: TimeEntrySource;
};
