import { useEffect } from "react";
import { useTimerStore } from "../stores/timerStore";

/**
 * Mount once at the app shell level. Hydrates the running entry on mount
 * and starts a 1-second tick to keep elapsedSeconds in sync.
 */
export function useTimerLifecycle() {
  const runningEntry = useTimerStore((s) => s.runningEntry);
  const hydrate = useTimerStore((s) => s.hydrate);
  const recompute = useTimerStore((s) => s.recomputeElapsed);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!runningEntry) return;
    recompute();
    const id = window.setInterval(recompute, 1000);
    return () => window.clearInterval(id);
  }, [runningEntry, recompute]);
}
