import type { ReactNode } from "react";

export function isTechnicalReference(value: string): boolean {
  return /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(value)
    || /(?:^|:)[0-9a-f]{24,}$/i.test(value);
}

/** Operational references stay exact; reveal only on deliberate inspection. */
export function TechnicalReference({ value, label = "View reference" }: {
  value?: string | null;
  label?: ReactNode;
}) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <details
      className="min-w-0 text-xs text-muted-foreground"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") event.stopPropagation();
      }}
    >
      <summary className="cursor-pointer underline-offset-2 hover:underline">{label}</summary>
      <p className="mt-1 break-all font-mono">{value}</p>
    </details>
  );
}
