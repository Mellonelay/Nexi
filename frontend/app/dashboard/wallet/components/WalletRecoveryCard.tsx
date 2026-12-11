import LocalDateTime from '../../../components/LocalDateTime';
import { Panel } from '../../../components/PagePrimitives';

export type WalletRecoveryAction = 'Deposit' | 'Withdraw' | 'Transfer' | 'Convert';

export interface WalletRecoveryCardProps {
  readonly actions: readonly WalletRecoveryAction[];
  readonly savedAtByAction?: Partial<Record<WalletRecoveryAction, string>>;
  readonly onSelect: (action: WalletRecoveryAction) => void;
}

export default function WalletRecoveryCard({ actions, savedAtByAction, onSelect }: WalletRecoveryCardProps) {
  return <section aria-labelledby="wallet-recovery-heading">
    <Panel className="border border-amber-300/25 bg-amber-300/[.04] p-3 sm:p-4">
      <div className="min-w-0">
        <h2 id="wallet-recovery-heading" className="text-base leading-[22px] font-semibold text-amber-100">Check an earlier operation</h2>
        <p className="mt-1 text-xs leading-5 text-[#C3BBD0]">Open the original status check before trying again. The saved request does not confirm its financial outcome.</p>
      </div>
      <ul className="mt-3 divide-y divide-amber-300/15">
        {actions.map((action) => <li key={action} className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2">
          <div className="min-w-0"><p className="text-sm font-semibold">{action === 'Deposit' ? 'Deposit claim' : action === 'Withdraw' ? 'Withdrawal' : action === 'Convert' ? 'Conversion' : 'Transfer'}</p><span className="inline-flex min-h-[22px] items-center rounded-full border border-amber-300/25 px-2 text-xs text-amber-100">Status unconfirmed</span>{savedAtByAction?.[action] && <p className="mt-1 text-xs text-[#C3BBD0]">Request saved locally: <LocalDateTime value={savedAtByAction[action]} dateStyle="medium" timeStyle="short" /></p>}</div>
          <button type="button" onClick={() => onSelect(action)} className="min-h-11 rounded-lg border border-amber-300/30 px-3 text-xs font-semibold text-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B996FF]">Check original {action}</button>
        </li>)}
      </ul>
      <p className="mt-2 text-xs text-amber-100/80">No new operation is sent from this card.</p>
    </Panel>
  </section>;
}
