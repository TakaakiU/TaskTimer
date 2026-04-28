import { useEffect } from "react";
import { useTimerStore } from "../stores/timerStore";

/**
 * Mount once at the app shell level. Hydrates running entries on mount
 * and starts a 1-second tick to keep elapsedByEntry in sync.
 */
export function useTimerLifecycle() {
  const runningCount = useTimerStore((s) => s.runningEntries.length);
  const hydrate = useTimerStore((s) => s.hydrate);
  const recompute = useTimerStore((s) => s.recomputeElapsed);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (runningCount === 0) return;
    recompute();
    const id = window.setInterval(recompute, 1000);
    return () => window.clearInterval(id);
  }, [runningCount, recompute]);
}
