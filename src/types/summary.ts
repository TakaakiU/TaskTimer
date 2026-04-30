import type { TimeEntry } from "./timeEntry";

export type AggregationMode =
  | "raw_sum"
  | "wall_clock_unique"
  | "equal_split";

export type TaskTotals = {
  task_id: string;
  task_name: string;
  total_seconds: number;
  wall_clock_seconds: number;
  equal_split_seconds: number;
  entry_count: number;
};

export type DailyTotals = {
  date: string;
  total_seconds: number;
  wall_clock_seconds: number;
  equal_split_seconds: number;
  entries: TimeEntry[];
};

export type Summary = {
  date_from: string;
  date_to: string;
  total_seconds: number;
  wall_clock_seconds: number;
  equal_split_seconds: number;
  by_task: TaskTotals[];
  by_date: DailyTotals[];
};

export type SummaryRange = {
  date_from: string;
  date_to: string;
};
