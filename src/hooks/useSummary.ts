import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { entryCommands, summaryCommands } from "../lib/tauriCommands";
import type { Summary, SummaryRange } from "../types/summary";

const SUMMARY_KEY = ["summary"] as const;
const ENTRIES_KEY = ["entries"] as const;

export function useSummary(range: SummaryRange) {
  return useQuery<Summary>({
    queryKey: [...SUMMARY_KEY, range.date_from, range.date_to],
    queryFn: () => summaryCommands.get(range.date_from, range.date_to),
  });
}

export function useUpdateEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...fields
    }: {
      id: string;
      duration_seconds?: number;
      note?: string;
    }) => entryCommands.update(id, fields),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: SUMMARY_KEY });
      qc.invalidateQueries({ queryKey: ENTRIES_KEY });
    },
  });
}

export function useDeleteEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => entryCommands.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: SUMMARY_KEY });
      qc.invalidateQueries({ queryKey: ENTRIES_KEY });
    },
  });
}
