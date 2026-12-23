import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL = "all";

/** Keeps a search box in sync with the URL `q` value, debounced. */
export function useDebouncedQ(urlQ: string | undefined, commit: (q: string | undefined) => void) {
  const [q, setQ] = useState(urlQ ?? "");
  useEffect(() => setQ(urlQ ?? ""), [urlQ]);
  useEffect(() => {
    const t = setTimeout(() => {
      const next = q.trim() || undefined;
      if (next !== urlQ) commit(next);
    }, 300);
    return () => clearTimeout(t);
  }, [q, urlQ, commit]);
  return [q, setQ] as const;
}

export function SortTh<K extends string>({ label, k, sort, dir, onSort }: { label: string; k: K; sort: K; dir: string; onSort: (k: K) => void }) {
  const active = sort === k;
  return (
    <th className="px-4 py-3 font-medium" aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <Button type="button" variant="ghost" size="sm" onClick={() => onSort(k)} className="h-auto gap-1 p-0 hover:bg-transparent">
        {label}
        {active ? dir === "asc" ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" /> : null}
      </Button>
    </th>
  );
}

export function FilterSelect({ label, allLabel, value, options, onChange }: { label: string; allLabel: string; value: string | undefined; options: [string, string][]; onChange: (v: string | undefined) => void }) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? undefined : v)}>
      <SelectTrigger aria-label={`Filter by ${label.toLowerCase()}`}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function ActiveFilters({ items, onRemove, onReset }: { items: { key: string; label: string }[]; onRemove: (key: string) => void; onReset: () => void }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {items.map((f) => (
        <Button
          variant="ghost"
          size="sm"
          key={f.key}
          type="button"
          onClick={() => onRemove(f.key)}
          className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1 text-sm text-primary-deep hover:bg-primary-soft/70"
          aria-label={`Remove filter ${f.label}`}
        >
          {f.label}
          <X className="size-3.5" />
        </Button>
      ))}
      <Button variant="ghost" size="sm" onClick={onReset}>Reset filters</Button>
    </div>
  );
}

export function Pager({ total, page, totalPages, noun, onPage }: { total: number; page: number; totalPages: number; noun: [string, string]; onPage: (p: number) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm text-muted-foreground">
      <span>{total} {total === 1 ? noun[0] : noun[1]} · Page {page} of {totalPages}</span>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft />
          Previous
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          Next
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

export function DetailItem({ label, value, wide, children }: { label: string; value?: string | null; wide?: boolean; children?: React.ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-label text-muted-foreground">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap break-words text-body text-foreground">{children ?? (value || "—")}</dd>
    </div>
  );
}
