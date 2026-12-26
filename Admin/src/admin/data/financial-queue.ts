import { useState } from "react";
import type { AdminFinancialQueuePage, AdminFinancialQueueQuery } from "./provider";
export function useFinancialQueueControls() {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [trail, setTrail] = useState<Array<string | null>>([null]);
  const active = (key: string): string | undefined =>
    filters[key] && filters[key] !== "__all" ? filters[key] : undefined;
  const query: AdminFinancialQueueQuery = {
    limit: 10,
    cursor: trail.at(-1) ?? undefined,
    status: active("status"),
    asset: active("asset"),
    network: active("network"),
    search: search.trim() || undefined,
  };
  return {
    query,
    filters,
    remote<T>(data: AdminFinancialQueuePage<T> | undefined, loading: boolean) {
      return {
        query: search,
        filterValues: filters,
        onQuery: (v: string) => {
          setSearch(v);
          setTrail([null]);
        },
        onFilter: (key: string, v: string) => {
          setFilters((old) => ({ ...old, [key]: v }));
          setTrail([null]);
        },
        pageIndex: trail.length - 1,
        onPrev: () => setTrail((old) => (old.length > 1 ? old.slice(0, -1) : old)),
        onNext: () => {
          const next = data?.nextCursor;
          if (next) setTrail((old) => (old.at(-1) === next ? old : [...old, next]));
        },
        hasNext: !!data?.nextCursor,
        total: data?.total,
        filteredCount: data?.filteredCount,
        loading,
      };
    },
  };
}
