import { useState } from "react";
import { Copy } from "lucide-react";

export default function PositionReference({ id }: { id: string }) {
  const [copy, setCopy] = useState<"idle" | "done" | "failed">("idle");
  const short = id.length > 14 ? id.slice(0, 8) + "…" + id.slice(-4) : id;
  async function copyReference() {
    try {
      await navigator.clipboard.writeText(id);
      setCopy("done");
    } catch {
      setCopy("failed");
    }
  }
  return (
    <div className="min-w-0">
      <dt className="text-xs leading-4 text-[#B7AAC6]">Position ID</dt>
      <dd className="min-w-0 text-sm text-white">
        <div className="flex flex-wrap items-center gap-x-2">
          <bdi className="font-mono tabular-nums">{short}</bdi>
          <button type="button" onClick={() => void copyReference()} className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-semibold text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" aria-label="Copy full position ID"><Copy size={14} aria-hidden="true" /> Copy</button>
        </div>
        <span role="status" className="block text-xs text-[#C3BBD0]">{copy === "done" ? "Position ID copied" : copy === "failed" ? "Couldn’t copy. Open the full ID to select it." : ""}</span>
        <details open={copy === "failed" ? true : undefined}>
          <summary className="min-h-11 cursor-pointer content-center text-xs font-medium text-violet-200">Full position ID</summary>
          <p className="max-w-full select-all break-all pb-2 font-mono text-xs">{id}</p>
        </details>
      </dd>
    </div>
  );
}
