/**
 * Phase 3: AI screen-capture analysis sidecar interface stubs.
 *
 * Concrete implementation is a Python sidecar bundled via Tauri (PyInstaller
 * build) that captures the screen on a timer, sends frames to an LLM, and
 * returns a best-guess task attribution. Full implementation is deferred.
 *
 * The sidecar is started/stopped at the user's request from the settings
 * page (also Phase 3); when running it pushes Inference events back to the
 * frontend, where the user can confirm or override before they get written
 * as time_entries with source = 'ai'.
 */

export type ScreenCapture = {
  id: string;
  /** ISO 8601 UTC */
  capturedAt: string;
  /** Local file path managed by the sidecar, cleared after analysis. */
  pngPath: string;
};

export type Inference = {
  captureId: string;
  /** Null when the model declined to attribute (low confidence). */
  inferredTaskId: string | null;
  /** [0, 1] confidence reported by the model. */
  confidence: number;
  /** Optional human-readable rationale ("the screenshot showed a Figma file"). */
  reasoning?: string;
};

export interface SidecarAdapter {
  /**
   * Whether the sidecar binary is installed and able to start. False on
   * unsupported platforms or if the sidecar was excluded from the build.
   */
  isAvailable(): Promise<boolean>;
  /** Start the capture loop with the given interval (seconds). */
  start(intervalSec: number): Promise<void>;
  /** Stop the loop. Pending captures are discarded. */
  stop(): Promise<void>;
  /**
   * Subscribe to inference events. Returns an unsubscribe function. The
   * frontend is expected to surface a confirmation UI before writing the
   * inference as a time_entry.
   */
  subscribeInferences(callback: (inference: Inference) => void): () => void;
}
