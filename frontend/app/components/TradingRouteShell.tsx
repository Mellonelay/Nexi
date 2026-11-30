import type { ReactNode } from 'react';

export default function TradingRouteShell({ children }: { children: ReactNode }) {
  return (
    <div className="nexi-trading-page nexi-page-shell min-h-full w-full min-w-0 overflow-x-clip pb-8 text-[#F8F6FF]">
      {children}
    </div>
  );
}
