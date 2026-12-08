import { Panel } from '../../../components/PagePrimitives';

export type WalletRecoveryAction = 'Deposit' | 'Withdraw' | 'Transfer' | 'Convert';

export interface WalletRecoveryCardProps {
  readonly actions: readonly WalletRecoveryAction[];
  readonly onSelect: (action: WalletRecoveryAction) => void;
}

export default function WalletRecoveryCard({ actions, onSelect }: WalletRecoveryCardProps) {
  return <section aria-labelledby="wallet-recovery-heading">
    <Panel className="border border-amber-300/25 bg-amber-300/[.04] p-3 sm:p-4">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><h2 id="wallet-recovery-heading" className="text-sm font-semibold text-amber-100">Check an earlier operation</h2><p className="mt-1 text-xs leading-5 text-[#C3BBD0]">A request still needs confirmation. Open its original status check before trying again.</p></div>
        <div className="flex min-w-0 flex-wrap gap-2">
          {actions.map((action) => <button key={action} type="button" onClick={() => onSelect(action)} className="min-h-11 rounded-lg border border-amber-300/30 px-3 text-xs font-semibold text-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B996FF]">Check original {action}</button>)}
        </div>
      </div>
      <p className="mt-2 text-xs text-amber-100/80">No new operation is sent from this card.</p>
    </Panel>
  </section>;
}
