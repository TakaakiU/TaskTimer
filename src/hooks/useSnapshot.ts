import { useEffect, useState } from "react";
import { snapshotCommands } from "../lib/tauriCommands";
import { useSettingsStore } from "../stores/settingsStore";
import { useTimerStore } from "../stores/timerStore";
import type { Recovery } from "../types/snapshot";

const FALLBACK_SNAPSHOT_INTERVAL_SEC = 30;
const STALE_THRESHOLD_SEC = 60;

/**
 * While timers are running, save a periodic snapshot per entry so that an
 * abnormal shutdown leaves a "last seen" marker. Mount once at the app shell.
 */
export function useSnapshotPersistence() {
  const runningEntries = useTimerStore((s) => s.runningEntries);
  const intervalSec = useSettingsStore((s) => s.settings.snapshot_interval_sec);
  const ids = runningEntries.map((e) => e.id).join(",");
  const safeInterval =
    intervalSec > 0 ? intervalSec : FALLBACK_SNAPSHOT_INTERVAL_SEC;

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
    const id = window.setInterval(saveAll, safeInterval * 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, safeInterval]);
}

export function ageSeconds(recovery: Recovery): number {
  const referenceIso =
    recovery.latest_snapshot_at ?? recovery.entry.started_at;
  const refMs = new Date(referenceIso).getTime();
  if (Number.isNaN(refMs)) return 0;
  return Math.max(0, Math.floor((Date.now() - refMs) / 1000));
}

/**
 * Builds a fixed queue of stale recoveries on mount. Decisions are tracked
 * locally via dequeue() rather than re-querying the backend, because
 * useSnapshotPersistence runs in parallel and refreshes every running entry's
 * snapshot timestamp - that would mask remaining stale entries on a refetch
 * and silently skip the rest of the queue.
 */
export function useRecoveryQueue() {
  const [queue, setQueue] = useState<Recovery[] | null>(null);

  useEffect(() => {
    let active = true;
    void snapshotCommands
      .getRecoveries()
      .then((all) => {
        if (!active) return;
        const stale = all.filter(
          (r) => ageSeconds(r) > STALE_THRESHOLD_SEC,
        );
        setQueue(stale);
      })
      .catch((err) => {
        if (!active) return;
        console.error("recovery check failed", err);
        setQueue([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const dequeue = (entryId: string) => {
    setQueue((q) => (q ? q.filter((r) => r.entry.id !== entryId) : []));
  };

  return {
    queue: queue ?? [],
    isChecking: queue === null,
    dequeue,
  };
}
