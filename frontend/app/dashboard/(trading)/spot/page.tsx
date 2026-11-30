import { Suspense } from 'react';
import SpotPageClient from '../../spot/SpotPageClient';
import TradingWorkspaceLoading from '../../../components/TradingWorkspaceLoading';

export default function Page() {
  return <Suspense fallback={<TradingWorkspaceLoading />}><SpotPageClient /></Suspense>;
}
