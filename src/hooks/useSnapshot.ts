import { useEffect, useState } from "react";
import { snapshotCommands } from "../lib/tauriCommands";
import { useTimerStore } from "../stores/timerStore";
import type { Recovery } from "../types/snapshot";

const SNAPSHOT_INTERVAL_SEC = 30;
const STALE_THRESHOLD_SEC = SNAPSHOT_INTERVAL_SEC * 2;

/**
 * While timers are running, save a periodic snapshot per entry so that an
 * abnormal shutdown leaves a "last seen" marker. Mount once at the app shell.
 */
export function useSnapshotPersistence() {
  const runningEntries = useTimerStore((s) => s.runningEntries);
  const ids = runningEntries.map((e) => e.id).join(",");

  useEffect(() => {
    if (runningEntries.length === 0) return;
    const saveAll = () => {
      runningEntries.forEach((entry) => {
        void snapshotCommands.save(entry.id).catch((err) => {
          console.error("snapshot save failed", entry.id, err);
        });
      });
    };
    saveAll();
    const id = window.setInterval(saveAll, SNAPSHOT_INTERVAL_SEC * 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
}

export function ageSeconds(recovery: Recovery): number {
  const referenceIso =
    recovery.latest_snapshot_at ?? recovery.entry.started_at;
  const refMs = new Date(referenceIso).getTime();
  if (Number.isNaN(refMs)) return 0;
  return Math.max(0, Math.floor((Date.now() - refMs) / 1000));
}

/**
 * Fetches recoveries on mount and exposes only those that look stale.
 * `resolved` re-runs the lookup after the user resolves one.
 */
export function useRecoveryCheck() {
  const [pending, setPending] = useState<Recovery[] | null>(null);

  const refresh = async () => {
    try {
      const recoveries = await snapshotCommands.getRecoveries();
      const stale = recoveries.filter(
        (r) => ageSeconds(r) > STALE_THRESHOLD_SEC,
      );
      setPending(stale);
    } catch (err) {
      console.error("recovery check failed", err);
      setPending([]);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  return {
    pending: pending ?? [],
    isChecking: pending === null,
    refresh,
  };
}
