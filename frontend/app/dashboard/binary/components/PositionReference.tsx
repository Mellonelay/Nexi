import { useId, useState } from "react";
import { ChevronDown, Copy } from "lucide-react";

export default function PositionReference({ id }: { id: string }) {
  const fullId = useId();
  const [expanded, setExpanded] = useState(false);
  const [copy, setCopy] = useState<"idle" | "done" | "failed">("idle");
  const short = id.length > 10 ? id.slice(0, 4) + "…" + id.slice(-4) : id;
  async function copyReference() {
    try {
      await navigator.clipboard.writeText(id);
      setCopy("done");
    } catch {
      setExpanded(true);
      setCopy("failed");
    }
  }
  return (
    <div className="min-w-0">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
        <dt className="text-xs text-[var(--nexi-text-secondary)]">Position ref.</dt>
        <dd className="flex min-w-0 items-center gap-1 text-xs text-white">
          <button type="button" onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded} aria-controls={fullId} aria-label={expanded ? "Hide full position ID" : "Show full position ID"}
            className="inline-flex min-h-11 items-center gap-1 rounded-md px-1 font-mono tabular-nums focus-visible:outline focus-visible:outline-2">
            <bdi>{short}</bdi><ChevronDown size={12} aria-hidden="true" className={expanded ? "rotate-180" : undefined} />
          </button>
          <button type="button" onClick={() => void copyReference()} aria-label="Copy full position ID"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-violet-200 focus-visible:outline focus-visible:outline-2">
            <Copy size={14} aria-hidden="true" /><span className="ml-1">Copy</span>
          </button>
        </dd>
        <dd id={fullId} hidden={!expanded} className="col-span-full select-all break-all pb-1 font-mono text-xs text-white">{id}</dd>
        <dd role="status" className={copy === "failed" ? "col-span-full text-xs text-[var(--nexi-text-secondary)]" : "sr-only"}>{copy === "done" ? "Position ID copied" : copy === "failed" ? "Couldn’t copy. Select the full ID above." : ""}</dd>
      </div>
    </div>
  );
}
