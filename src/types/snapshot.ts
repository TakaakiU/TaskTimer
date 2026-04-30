import type { TimeEntry } from "./timeEntry";

export type RecoveryAction = "continue" | "cap" | "delete";

export type Recovery = {
  entry: TimeEntry;
  latest_snapshot_at: string | null;
};
