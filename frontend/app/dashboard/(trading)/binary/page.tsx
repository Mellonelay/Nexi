import { Suspense } from 'react';
import BinaryPageClient from '../../binary/BinaryPageClient';
import TradingWorkspaceLoading from '../../../components/TradingWorkspaceLoading';

export default function Page() {
  return <Suspense fallback={<TradingWorkspaceLoading />}><BinaryPageClient /></Suspense>;
}
