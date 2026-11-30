import type { ReactNode } from 'react';
import TradingRouteShell from '../../components/TradingRouteShell';

export default function TradingLayout({ children }: { children: ReactNode }) {
  return <TradingRouteShell>{children}</TradingRouteShell>;
}
