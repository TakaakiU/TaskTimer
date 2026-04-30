/**
 * Phase 2: Calendar integration interface stubs.
 *
 * Concrete implementations (MicrosoftGraphAdapter, GoogleCalendarAdapter)
 * are deferred. This file fixes the contract that those adapters must
 * satisfy so Phase 1 code can hold references to "an adapter" without
 * knowing which one is plugged in.
 */

export type CalendarSource = "google" | "microsoft";

export type CalendarEvent = {
  id: string;
  title: string;
  /** ISO 8601 UTC */
  start: string;
  /** ISO 8601 UTC */
  end: string;
  source: CalendarSource;
  /** Provider-specific raw payload kept for debugging or richer mapping */
  raw?: unknown;
};

export interface CalendarAdapter {
  readonly source: CalendarSource;
  /** Trigger OAuth or service auth flow; resolves once tokens are stored. */
  authenticate(): Promise<void>;
  isAuthenticated(): boolean;
  /**
   * Fetch events whose interval overlaps the local date range.
   * dateFrom / dateTo are inclusive YYYY-MM-DD strings, same as the
   * summary command.
   */
  getEvents(dateFrom: string, dateTo: string): Promise<CalendarEvent[]>;
  /** Revoke local tokens. */
  signOut(): Promise<void>;
}

/**
 * Mapping rule for promoting a calendar event into a TaskTimer time entry.
 * Phase 2 implementation will let users define rules and apply them to the
 * fetched events.
 */
export type CalendarMappingRule = {
  id: string;
  /** Substring or regex (caller's choice, defined per implementation). */
  match: string;
  taskId: string;
  enabled: boolean;
};
