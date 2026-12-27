'use client';

import * as React from 'react';
import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { Toaster, toast } from 'sonner';
import { ActivePairProvider } from './state/ActivePairProvider';
import { LocaleProvider } from './state/LocaleProvider';
import { MarketDataProvider } from './hooks/useMarketData';
import { WagmiProvider } from 'wagmi';
import { config as wagmiConfig } from './lib/wagmi';
import { sessionPrincipalId } from './lib/wallet-auth';
import { invalidateWalletAuthority } from './lib/wallet-queries';
import { privateQueryKey } from './lib/query-error-state';
import { miningQueryKeys } from './lib/mining-queries';
import { loanQueryKeys } from './lib/loans-queries';

export function Providers({ children }: { children: React.ReactNode }) {
  // A client per rendered provider prevents query cache state from crossing
  // server-rendered requests while remaining stable across client rerenders.
  const [queryClient] = React.useState(() => new QueryClient());
  const principalRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    principalRef.current = sessionPrincipalId();
    const clearPrivateCacheOnPrincipalChange = (event: Event) => {
      const nextPrincipal = sessionPrincipalId();
      const kind = (event as CustomEvent<unknown>).detail;
      if (nextPrincipal === principalRef.current && kind !== 'login' && kind !== 'logout') return;
      principalRef.current = nextPrincipal;
      toast.dismiss();
      const isPrivate = (query: { queryKey: readonly unknown[] }) => privateQueryKey(query.queryKey);
      void queryClient.cancelQueries({ predicate: isPrivate });
      queryClient.removeQueries({ predicate: isPrivate });
    };
    const refreshWalletAuthority = () => {
      const principal = sessionPrincipalId();
      if (!principal) return;
      void Promise.all([
        invalidateWalletAuthority(queryClient, principal),
        queryClient.invalidateQueries({ queryKey: miningQueryKeys.account(principal) }),
        queryClient.invalidateQueries({ queryKey: loanQueryKeys.account(principal) }),
      ]);
    };
    window.addEventListener('nexi:wallet-session', clearPrivateCacheOnPrincipalChange);
    window.addEventListener('nexi:wallet-authority-changed', refreshWalletAuthority);
    return () => {
      window.removeEventListener('nexi:wallet-session', clearPrivateCacheOnPrincipalChange);
      window.removeEventListener('nexi:wallet-authority-changed', refreshWalletAuthority);
    };
  }, [queryClient]);
  const content = (
      <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <MarketDataProvider>
        <ActivePairProvider>
          {children}
          <Toaster
            position="top-center"
            theme="dark"
            visibleToasts={1}
            offset={{ top: "calc(var(--nexi-visible-viewport-top, 0px) + max(12px, var(--nexi-safe-top)))", left: 12, right: 12 }}
            mobileOffset={{ top: "calc(var(--nexi-visible-viewport-top, 0px) + max(12px, var(--nexi-safe-top)))", left: 12, right: 12 }}
            className="nexi-toast-provider"
            toastOptions={{
              classNames: {
                toast: 'nexi-shell-glass min-w-0 border-violet-300/20 text-white [overflow-wrap:anywhere]',
                description: 'text-[var(--nexi-text-secondary)]',
              },
            }}
          />
        </ActivePairProvider>
        </MarketDataProvider>
      </LocaleProvider>
      </QueryClientProvider>
  );
  return wagmiConfig ? <WagmiProvider config={wagmiConfig}>{content}</WagmiProvider> : content;
}
