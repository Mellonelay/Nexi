'use client';

import { getSessionGeneration } from '../../lib/auth-session';
import { authorizationFailure } from '../../lib/query-error-state';
import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Bell, Copy, Globe2, LogOut, MonitorSmartphone, ShieldCheck, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { hapticFeedback } from '../../lib/haptics';
import api from '../../lib/api';
import { SUPPORTED_LOCALES, type LocaleCode } from '../../state/locale';
import { useLocale } from '../../state/LocaleProvider';
import { type VipProfile, type WalletProfile, clearWalletSession, sessionPrincipalId } from '../../lib/wallet-auth';
import { recoverPublicSession } from '../../lib/api';
import { referralHistoryQueryOptions, settingsAccountQueryOptions, settingsQueryKeys, validPreferenceTimeZone, type Preferences, type ReferralHistoryResponse, type SettingsRead, type SettingsSession as Session, type SettingsSecurity } from '../../lib/settings-queries';
import { DataStatePanel, Field, inputClass, PageHeader, PageShell, Panel, PanelHeading, PrimaryButton, SegmentedButton } from '../../components/PagePrimitives';
import SafeBackButton from '../../components/SafeBackButton';
import WalletConnectControl from '../../components/WalletConnectControl';

const tabs = ['profile', 'security', 'notifications', 'about'] as const;
type Tab = typeof tabs[number];
type SecurityState = SettingsSecurity;

function kycStatusLabel(value: unknown): string {
  const labels: Record<string, string> = {
    NOT_SUBMITTED: 'Not started',
    PENDING: 'In review',
    MORE_INFO_REQUESTED: 'More information requested',
    APPROVED: 'Approved',
    REJECTED: 'Not approved',
  };
  return typeof value === 'string' ? labels[value] ?? 'Status unavailable' : 'Status unavailable';
}
const notificationKeys = ['tradeEvents', 'walletEvents', 'securityEvents', 'productAnnouncements'] as const;
const notificationLabels: Record<typeof notificationKeys[number], string> = { tradeEvents: 'Trade events', walletEvents: 'Wallet events', securityEvents: 'Security events', productAnnouncements: 'Product announcements' };

type VipBenefitRow = { label: string; value: string };

function displayVipBenefit(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    try { return JSON.stringify(value) ?? ''; } catch { return ''; }
  }
  return String(value);
}

function vipBenefitRows(benefits: unknown): VipBenefitRow[] {
  const entries = typeof benefits === 'string'
    ? [['Benefit', benefits] as const]
    : Array.isArray(benefits)
      ? benefits.map((value, index) => [`Benefit ${index + 1}`, value] as const)
      : benefits && typeof benefits === 'object'
        ? Object.entries(benefits)
        : [];
  return entries.flatMap(([key, rawValue]) => {
    const value = displayVipBenefit(rawValue);
    if (!value) return [];
    const label = String(key).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim();
    return [{ label: label ? label[0].toUpperCase() + label.slice(1) : 'Benefit', value }];
  });
}

function VipProgress({ progress, threshold }: { progress: string; threshold: string }) {
  const current = Number(progress);
  const maximum = Number(threshold);
  const measurable = Number.isFinite(current) && current >= 0 && Number.isFinite(maximum) && maximum > 0;
  const value = measurable ? Math.min(current, maximum) : 0;

  return (
    <div>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
        <span className="text-[var(--nexi-text-secondary)]">Progress</span>
        <span className="min-w-0 font-mono tabular-nums text-white [overflow-wrap:anywhere]">{progress} / {threshold}</span>
      </div>
      {measurable && (
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="VIP progress" aria-valuemin={0} aria-valuemax={maximum} aria-valuenow={value} aria-valuetext={`${progress} / ${threshold}`}>
          <div className="h-full rounded-full bg-[#8B5CF6]" style={{ width: `${(value / maximum) * 100}%` }} />
        </div>
      )}
    </div>
  );
}

function VipBenefits({ benefits }: { benefits: unknown }) {
  const rows = vipBenefitRows(benefits);
  return (
    <div>
      <h3 className="text-sm font-medium text-white">Benefits</h3>
      {rows.length ? (
        <dl className="mt-2 grid gap-2 sm:grid-cols-2">
          {rows.map((benefit) => (
            <div key={benefit.label} className="min-w-0 rounded-xl border border-[#2B2037] bg-[#171022] p-3">
              <dt className="text-xs text-[#8C8299]">{benefit.label}</dt>
              <dd className="mt-1 break-words text-sm text-[#F5F7FB]">{benefit.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-sm text-[#8C8299]">No benefits are currently supplied.</p>
      )}
    </div>
  );
}

function VipMembershipPanel({ vip }: { vip: VipProfile | null | undefined }) {
  return (
    <Panel className="min-w-0">
      <PanelHeading title="VIP membership" />
      {vip ? (
        <div className="space-y-4">
          <div>
            <p className="text-xs text-[#8C8299]">Current level</p>
            <p className="mt-1 font-semibold text-white">Level {vip.level}{vip.name.trim() ? ` · ${vip.name.trim()}` : ''}</p>
          </div>
          <VipProgress progress={vip.progress} threshold={vip.threshold} />
          <VipBenefits benefits={vip.benefits} />
        </div>
      ) : (
        <p className="text-sm text-[#8C8299]">VIP details are unavailable.</p>
      )}
    </Panel>
  );
}

async function copyProfileId(id: string) {
  if (!/^[1-9]\d{5}$/.test(id)) return;
  try {
    await navigator.clipboard.writeText(id);
    hapticFeedback('confirm');
    toast.success('Profile ID copied.');
  } catch {
    toast.error('Profile ID could not be copied.');
  }
}
async function copyWalletAddress(address: string) {
  if (!navigator.clipboard?.writeText) {
    toast.error('Wallet address could not be copied in this browser.');
    return;
  }
  try {
    await navigator.clipboard.writeText(address);
    hapticFeedback('confirm');
    toast.success('Wallet address copied.');
  } catch {
    toast.error('Wallet address could not be copied.');
  }
}

async function copyReferralInviteLink(referralCode: string) {
  if (!navigator.clipboard?.writeText) {
    toast.error('Invite link could not be copied in this browser.');
    return;
  }
  const invite = new URL('/signup', window.location.origin);
  invite.searchParams.set('ref', referralCode);
  try {
    await navigator.clipboard.writeText(invite.toString());
    hapticFeedback('confirm');
    toast.success('Referral invite link copied.');
  } catch {
    toast.error('Referral invite link could not be copied.');
  }
}

function referralHistoryDate(value: string | null) {
  if (!value) return 'Date unavailable';
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString();
}

function referralStatusLabel(value: string) {
  return value.toLowerCase().replace(/[_-]+/g, ' ');
}

function ReferralHistoryPanel({ principalId }: { principalId: string | null }) {
  const historyQuery = useInfiniteQuery(referralHistoryQueryOptions(principalId));
  const pages = authorizationFailure(historyQuery.error) ? [] : historyQuery.data?.pages ?? [];
  const latest = pages[pages.length - 1];
  const history: ReferralHistoryResponse | null = latest ? {
    referrals: { ...latest.referrals, items: pages.flatMap((page) => page.referrals.items) },
    rewards: { ...latest.rewards, items: pages.flatMap((page) => page.rewards.items) },
  } : null;
  const state = !principalId ? 'UNAVAILABLE' : historyQuery.isPending ? 'LOADING' : history || !historyQuery.isError ? 'LIVE' : 'ERROR';

  return (
    <Panel className="min-w-0">
      <PanelHeading title="Referral history" />
      {state === 'LOADING' && <p className="text-sm text-[#8C8299]" role="status">Loading referral history…</p>}
      {state === 'UNAVAILABLE' && <p className="text-sm text-[#8C8299]">Connect and verify your wallet to view referral history.</p>}
      {state === 'ERROR' && (
        <div className="space-y-3">
          <p className="text-sm text-[#C3BBD0]" role="alert">Referral history could not be loaded.</p>
          <button type="button" onClick={() => void historyQuery.refetch()} className="min-h-11 rounded-xl border border-violet-300/20 bg-violet-400/10 px-4 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]">Retry</button>
        </div>
      )}
      {state === 'LIVE' && history && (
        <div className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <section aria-labelledby="referral-attribution-history-title" className="min-w-0">
              <h3 id="referral-attribution-history-title" className="text-sm font-medium text-white">Referred accounts</h3>
              {history.referrals.items.length ? (
                <ul className="mt-3 space-y-2">
                  {history.referrals.items.map((item) => (
                    <li key={item.referredUserCode} className="rounded-xl border border-[#2B2037] bg-[#171022] p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <span className="text-sm text-white">NEXI user {item.referredUserCode}</span>
                        <span className="text-xs capitalize text-[#C3BBD0]">{referralStatusLabel(item.status)}</span>
                      </div>
                      <p className="mt-1 text-xs text-[#8C8299]">Attributed: {referralHistoryDate(item.attributedAt)}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-sm text-[#8C8299]">No referred accounts yet.</p>}
            </section>
            <section aria-labelledby="referral-reward-history-title" className="min-w-0">
              <h3 id="referral-reward-history-title" className="text-sm font-medium text-white">Reward history</h3>
              {history.rewards.items.length ? (
                <ul className="mt-3 space-y-2">
                  {history.rewards.items.map((item) => (
                    <li key={item.id} className="rounded-xl border border-[#2B2037] bg-[#171022] p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <span className="min-w-0 break-words font-mono text-sm tabular-nums text-white">{item.amount} {item.asset}</span>
                        <span className="text-xs capitalize text-[#C3BBD0]">{referralStatusLabel(item.status)}</span>
                      </div>
                      <p className="mt-1 text-xs text-[#8C8299]">From NEXI user {item.referredUserCode} · {referralHistoryDate(item.rewardedAt)}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-sm text-[#8C8299]">No referral rewards yet.</p>}
            </section>
          </div>
          {historyQuery.isFetchNextPageError && <p className="text-sm text-[#FCA5A5]" role="alert">More history could not be loaded.</p>}
          {(latest?.referrals.hasMore || latest?.rewards.hasMore) && (
            <button type="button" onClick={() => void historyQuery.fetchNextPage()} disabled={historyQuery.isFetchingNextPage} className="min-h-11 rounded-xl border border-violet-300/20 bg-violet-400/10 px-4 text-sm text-white disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]">
              {historyQuery.isFetchingNextPage ? 'Loading…' : 'Load more history'}
            </button>
          )}
        </div>
      )}
    </Panel>
  );
}

function ReferralMembershipPanel({ referral }: { referral: WalletProfile['referral'] }) {
  return (
    <Panel className="min-w-0">
      <PanelHeading title="Referral program" />
      {referral ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-[#8C8299]">Your referral code</p>
              <p className="mt-1 min-w-0 break-words font-mono text-sm text-white">{referral.referralCode}</p>
            </div>
            <button
              type="button"
              onClick={() => void copyReferralInviteLink(referral.referralCode)}
              className="min-h-11 rounded-xl border border-violet-300/20 bg-violet-400/10 px-4 text-sm text-white transition-colors hover:bg-violet-400/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]"
            >
              Copy invite link
            </button>
          </div>
          <dl className="grid grid-cols-2 gap-3">
            <div className="min-w-0 rounded-xl border border-[#2B2037] bg-[#171022] p-3">
              <dt className="text-xs text-[#8C8299]">Referred accounts</dt>
              <dd className="mt-1 font-mono tabular-nums text-white">{referral.referralCount}</dd>
            </div>
            <div className="min-w-0 rounded-xl border border-[#2B2037] bg-[#171022] p-3">
              <dt className="text-xs text-[#8C8299]">Referral earnings</dt>
              <dd className="mt-1 min-w-0 break-words font-mono tabular-nums text-white">{referral.totalEarnings}</dd>
            </div>
          </dl>
          <p className="text-xs text-[#C3BBD0]">
            Referred by: {referral.referredByUserCode === null ? 'None' : `NEXI user ${referral.referredByUserCode}`}
          </p>
        </div>
      ) : (
        <p className="text-sm text-[#8C8299]">Referral details are unavailable.</p>
      )}
    </Panel>
  );
}

function SessionsPanel({ sessions, onRevoke, onLogoutAll }: { sessions: Session[]; onRevoke: (id: string) => void; onLogoutAll: () => void }) {
  const activeSessions = sessions.filter((session) => !session.revokedAt);
  const revokedSessions = sessions.filter((session) => Boolean(session.revokedAt));
  const renderSession = (session: Session) => (
    <div key={session.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2B2037] bg-[#171022] p-3">
      <div className="min-w-0">
        <p className="text-sm font-medium">Session started {new Date(session.createdAt).toLocaleString('en-US', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' })} UTC</p>
        <p className="text-xs text-[#8C8299]">Last used {new Date(session.lastUsedAt).toLocaleString('en-US', { timeZone: 'UTC', timeZoneName: 'short' })}</p>
      </div>
      {session.revokedAt ? (
        <span className="shrink-0 rounded-lg border border-[#2B2037] px-3 py-2 text-xs text-[#8C8299]">Revoked</span>
      ) : (
        <button type="button" onClick={() => onRevoke(session.id)} className="min-h-11 shrink-0 rounded-lg border border-[#2B2037] px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)]">Revoke</button>
      )}
    </div>
  );

  return (
    <Panel>
      <PanelHeading title="Sessions" action={<MonitorSmartphone size={18} />} />
      <div className="space-y-2">
        {activeSessions.length ? activeSessions.map(renderSession) : <p className="text-sm text-[#8C8299]">No active sessions.</p>}
      </div>
      {revokedSessions.length > 0 && (
        <details className="mt-3 rounded-xl border border-[#2B2037] bg-[#171022] p-3">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">Revoked sessions ({revokedSessions.length})</summary>
          <div className="mt-2 space-y-2">{revokedSessions.map(renderSession)}</div>
        </details>
      )}
      <button type="button" onClick={onLogoutAll} className="mt-4 min-h-11 rounded-xl border border-[#FF748A]/40 px-4 text-sm text-[#FFB6C2]"><LogOut size={16} className="mr-2 inline"/>Log out all sessions</button>
    </Panel>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('profile');
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const principalId = sessionPrincipalId();
  const [sessionChecked, setSessionChecked] = useState(false);
  const settingsQuery = useQuery(settingsAccountQueryOptions(principalId, sessionChecked && Boolean(principalId), queryClient));
  const [profile, setProfile] = useState<WalletProfile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [timezoneDraft, setTimezoneDraft] = useState('');
  const [sessions, setSessions] = useState<Session[]>([]);
  const [security, setSecurity] = useState<SecurityState | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [mfaLabel, setMfaLabel] = useState('NEXI account');
  const [mfaToken, setMfaToken] = useState('');
  const [mfaPassword, setMfaPassword] = useState('');
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [kyc, setKyc] = useState<Record<string, unknown> | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dob, setDob] = useState('');
  const [country, setCountry] = useState('');
  const [documentType, setDocumentType] = useState('PASSPORT');
  const [frontDocument, setFrontDocument] = useState<File | null>(null);
  const [backDocument, setBackDocument] = useState<File | null>(null);
  const kycEvidenceDraftRef = useRef<{ frontFile: File; backFile: File | null; fingerprint: string; frontEvidenceId?: string; backEvidenceId?: string; idempotencyKey: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { locale, setLocale } = useLocale();
  const previousPrincipalId = useRef<string | null>(sessionPrincipalId());
  const [sessionGeneration, setSessionGeneration] = useState(getSessionGeneration);
  const previousGeneration = useRef(-1);
  const state: 'LOADING'|'LIVE'|'ERROR'|'UNAVAILABLE' = !sessionChecked ? 'LOADING' : !principalId ? 'UNAVAILABLE' : sessionGeneration !== getSessionGeneration() ? 'LOADING' : settingsQuery.isPending ? 'LOADING' : settingsQuery.isError ? 'ERROR' : settingsQuery.data && profile && preferences && security ? 'LIVE' : 'LOADING';

  useEffect(() => {
    const requestedTab = searchParams.get('tab');
    if (requestedTab && tabs.includes(requestedTab as Tab)) setTab(requestedTab as Tab);
  }, [searchParams]);

  useEffect(() => {
    if (authorizationFailure(settingsQuery.error)) { setProfile(null); setDisplayName(""); setEmail(""); return; }
    const profile = settingsQuery.data?.profile;
    if (!profile) return;
    setProfile(profile);
    setDisplayName(profile.displayName ?? '');
    setEmail(profile.email ?? '');
  }, [principalId, settingsQuery.data?.profile, settingsQuery.error]);

  useEffect(() => {
    if (settingsQuery.data?.preferences) {
      setPreferences(settingsQuery.data.preferences);
      setTimezoneDraft(settingsQuery.data.preferences.timezone);
    }
  }, [settingsQuery.data?.preferences]);

  useEffect(() => {
    if (settingsQuery.data) setKyc(settingsQuery.data.kyc);
  }, [settingsQuery.data?.kyc]);

  useEffect(() => {
    if (settingsQuery.data) setSessions(settingsQuery.data.sessions);
  }, [settingsQuery.data?.sessions]);

  useEffect(() => {
    if (settingsQuery.data?.security) setSecurity(settingsQuery.data.security);
  }, [settingsQuery.data?.security]);

  useEffect(() => {
    if (!authorizationFailure(settingsQuery.error)) return;
    setProfile(null); setDisplayName(''); setEmail(''); setPreferences(null); setSessions([]); setSecurity(null);
    setCurrentPassword(''); setNewPassword(''); setMfaToken(''); setMfaPassword(''); setMfaSetup(null); setBackupCodes([]);
    setKyc(null); setFirstName(''); setLastName(''); setDob(''); setCountry(''); setDocumentType('PASSPORT'); kycEvidenceDraftRef.current=null;
    setFrontDocument(null); setBackDocument(null); setBusy(false);
  }, [settingsQuery.error]);

  const load = async (ownerPrincipalId = principalId) => {
    if (!ownerPrincipalId || sessionPrincipalId() !== ownerPrincipalId) return;
    await queryClient.invalidateQueries({ queryKey: settingsQueryKeys.account(ownerPrincipalId), exact: true });
  };

  const updateSettings = (updates: Partial<SettingsRead>) => {
    if (!principalId || sessionPrincipalId() !== principalId) return;
    queryClient.setQueryData<SettingsRead>(settingsQueryKeys.account(principalId), (current) =>
      current ? { ...current, ...updates } : current,
    );
  };

  useEffect(() => {
    const onSession = () => {
      const prior = previousPrincipalId.current;
      const next = sessionPrincipalId();
      const generation = getSessionGeneration();
      if (prior !== next || previousGeneration.current !== generation) {
        previousGeneration.current = generation;
        setSessionGeneration(generation);
        previousPrincipalId.current = next;
        if (prior) {
          const oldKey = settingsQueryKeys.principal(prior);
          void queryClient.cancelQueries({ queryKey: oldKey });
          queryClient.removeQueries({ queryKey: oldKey });
        }
        setProfile(null); setDisplayName(''); setEmail(''); setPreferences(null); setSessions([]); setSecurity(null);
        setCurrentPassword(''); setNewPassword(''); setMfaToken(''); setMfaPassword(''); setMfaSetup(null); setBackupCodes([]);
        setKyc(null); setFirstName(''); setLastName(''); setDob(''); setCountry(''); setDocumentType('PASSPORT'); kycEvidenceDraftRef.current=null;
        setFrontDocument(null); setBackDocument(null); setBusy(false);
      }
      setSessionChecked(true);
      if (next) {
        void queryClient.invalidateQueries({ queryKey: settingsQueryKeys.account(next), exact: true });
        void queryClient.invalidateQueries({ queryKey: settingsQueryKeys.referralHistory(next) });
      }
    };
    window.addEventListener('nexi:wallet-session', onSession);
    const initialize = async () => {
      await recoverPublicSession();
      setSessionChecked(true);
    };
    void initialize();
    return () => window.removeEventListener('nexi:wallet-session', onSession);
  }, [queryClient]);

  const saveProfile = async (event: React.FormEvent) => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    event.preventDefault(); setBusy(true);
    try { const response = await api.patch<WalletProfile>('/auth/me', { displayName: displayName.trim() || undefined, email: email.trim() || undefined });
      if (operationGeneration !== getSessionGeneration()) return; if (sessionPrincipalId() === principalId) { setProfile(response.data); updateSettings({ profile: response.data }); } toast.success('Profile saved.'); }
    catch {
      if (operationGeneration !== getSessionGeneration()) return; toast.error('Profile could not be saved.'); } finally {
      if (operationGeneration === getSessionGeneration()) { setBusy(false);
      }
}
  };
  const submitKyc = async (event: React.FormEvent) => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    event.preventDefault();
    if (!principalId || sessionPrincipalId() !== principalId || !['NOT_SUBMITTED', 'REJECTED', 'MORE_INFO_REQUESTED'].includes(String(kyc?.status))) return;
    if (!frontDocument) { toast.error('Choose the front of your identity document.'); return; }
    setBusy(true);
    try {
      const upload = async (file: File) => (await api.post<{ evidenceId: string }>('/kyc/evidence', file, { headers: { 'Content-Type': file.type } })).data.evidenceId;
      const fingerprint = JSON.stringify([firstName, lastName, dob, country, documentType]);
      let draft = kycEvidenceDraftRef.current;
      if (!draft || draft.frontFile !== frontDocument || draft.backFile !== backDocument || draft.fingerprint !== fingerprint) {
        draft = { frontFile: frontDocument, backFile: backDocument, fingerprint, idempotencyKey: crypto.randomUUID() };
        kycEvidenceDraftRef.current = draft;
      }
      if (!draft.frontEvidenceId) {
        const frontEvidenceId = await upload(frontDocument);
        if (operationGeneration !== getSessionGeneration() || sessionPrincipalId() !== principalId || kycEvidenceDraftRef.current !== draft) return;
        draft = { ...draft, frontEvidenceId };
        kycEvidenceDraftRef.current = draft;
      }
      if (operationGeneration !== getSessionGeneration()) return;
      if (backDocument && !draft.backEvidenceId) {
        const backEvidenceId = await upload(backDocument);
        if (operationGeneration !== getSessionGeneration() || sessionPrincipalId() !== principalId || kycEvidenceDraftRef.current !== draft) return;
        draft = { ...draft, backEvidenceId };
        kycEvidenceDraftRef.current = draft;
      }
      if (operationGeneration !== getSessionGeneration() || sessionPrincipalId() !== principalId || kycEvidenceDraftRef.current !== draft) return;
      const response = await api.post('/kyc/submit', {
        firstName, lastName, dob, country, documentType,
        frontEvidenceId: draft.frontEvidenceId,
        ...(draft.backEvidenceId ? { backEvidenceId: draft.backEvidenceId } : {}),
        idempotencyKey: draft.idempotencyKey,
      });
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() === principalId) {
        setKyc(response.data);
        updateSettings({ kyc: response.data as Record<string, unknown> });
        setFrontDocument(null);
        setBackDocument(null);
        kycEvidenceDraftRef.current = null;
        void load(principalId).catch(() => undefined);
      }
      toast.success('KYC submitted for review.');
    } catch {
      if (operationGeneration !== getSessionGeneration()) return;
      await load(principalId).catch(() => undefined);
      if (operationGeneration === getSessionGeneration()) toast.error('KYC submission could not be confirmed. Review your current verification status before retrying.');
    } finally {
      if (operationGeneration === getSessionGeneration()) { setBusy(false); }
    }
  };
  const patchPreferences = async (patch: Partial<Preferences>) => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    setBusy(true);
    try {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: settingsQueryKeys.preferences(principalId), exact: true }),
        queryClient.cancelQueries({ queryKey: settingsQueryKeys.account(principalId), exact: true }),
      ]);
      if (operationGeneration !== getSessionGeneration() || sessionPrincipalId() !== principalId) return;
      const response = await api.patch<Preferences>('/auth/preferences', patch);
      if (operationGeneration !== getSessionGeneration()) return; if (sessionPrincipalId() === principalId) { setPreferences(response.data); setTimezoneDraft(response.data.timezone); queryClient.setQueryData(settingsQueryKeys.preferences(principalId), response.data); updateSettings({ preferences: response.data }); if (response.data.locale) setLocale(response.data.locale as LocaleCode); } toast.success('Preference saved.'); }
    catch {
      if (operationGeneration !== getSessionGeneration()) return; toast.error('Preference could not be saved.'); } finally {
      if (operationGeneration === getSessionGeneration()) { setBusy(false);
      }
}
  };
  const saveSecurityPassword = async (event: React.FormEvent) => {
    const operationGeneration = sessionGeneration;
    event.preventDefault();
    if (!security) return;
    const initialSetup = !security.passwordSet;
    if (operationGeneration !== getSessionGeneration()) return;
    setBusy(true);
    try {
      await api.post('/auth/security/password/change', { newSecurityPassword: newPassword, ...(security?.passwordSet ? { currentSecurityPassword: currentPassword } : {}) });
      if (operationGeneration !== getSessionGeneration()) return;
      setCurrentPassword(''); setNewPassword(''); setSecurity((value) => value ? { ...value, passwordSet: true } : value);
      if (initialSetup) {
        if (security && sessionPrincipalId() === principalId) updateSettings({ security: { ...security, passwordSet: true } });
        await load(principalId).catch(() => undefined);
        if (operationGeneration !== getSessionGeneration()) return;
        toast.success('Security password saved. Your wallet session remains verified.');
      } else {
        clearWalletSession(); toast.success('Security password changed. Please verify your wallet again.'); router.replace('/login');
      }
    } catch {
      if (operationGeneration !== getSessionGeneration()) return;
      await load(principalId).catch(() => undefined);
      if (operationGeneration === getSessionGeneration()) toast.error('Could not confirm the security password was saved. Review your security status before retrying.'); } finally {
      if (operationGeneration === getSessionGeneration()) { setBusy(false);
      }
}
  };
  const setupMfa = async () => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    setBusy(true);
    try { const response = await api.post<{ secret: string; uri: string }>('/auth/security/mfa/setup', { label: mfaLabel });
      if (operationGeneration !== getSessionGeneration()) return; setMfaSetup(response.data); toast.success('MFA setup created. Verify a code to enable it.'); }
    catch {
      if (operationGeneration !== getSessionGeneration()) return; toast.error('MFA setup could not be created.'); } finally {
      if (operationGeneration === getSessionGeneration()) { setBusy(false);
      }
}
  };
  const verifyMfa = async () => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    setBusy(true);
    try { await api.post('/auth/security/mfa/verify', { token: mfaToken });
      if (operationGeneration !== getSessionGeneration()) return; setMfaSetup(null); setMfaToken(''); await load();
      if (operationGeneration !== getSessionGeneration()) return; toast.success('MFA enabled.'); }
    catch {
      if (operationGeneration !== getSessionGeneration()) return; toast.error('MFA code is invalid.'); } finally {
      if (operationGeneration === getSessionGeneration()) { setBusy(false);
      }
}
  };
  const generateBackupCodes = async () => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    setBusy(true);
    try { const response = await api.post<{ codes: string[] }>('/auth/security/mfa/backup-codes', { securityPassword: mfaPassword, token: mfaToken });
      if (operationGeneration !== getSessionGeneration()) return; setBackupCodes(response.data.codes); setMfaPassword(''); setMfaToken(''); await load();
      if (operationGeneration !== getSessionGeneration()) return; toast.success('New recovery codes generated.'); }
    catch {
      if (operationGeneration !== getSessionGeneration()) return; toast.error('Recovery codes could not be generated.'); } finally {
      if (operationGeneration === getSessionGeneration()) { setBusy(false);
      }
}
  };
  const disableMfa = async () => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    setBusy(true);
    try { await api.post('/auth/security/mfa/disable', { securityPassword: mfaPassword, token: mfaToken });
      if (operationGeneration !== getSessionGeneration()) return; setMfaPassword(''); setMfaToken(''); await load();
      if (operationGeneration !== getSessionGeneration()) return; toast.success('MFA disabled.'); }
    catch {
      if (operationGeneration !== getSessionGeneration()) return; toast.error('MFA could not be disabled.'); } finally {
      if (operationGeneration === getSessionGeneration()) { setBusy(false);
      }
}
  };
  const revokeSession = async (id: string) => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return; try { await api.post(`/auth/sessions/${encodeURIComponent(id)}/revoke`);
      if (operationGeneration !== getSessionGeneration()) return; await load();
      if (operationGeneration !== getSessionGeneration()) return; toast.success('Session revoked.'); } catch {
      if (operationGeneration !== getSessionGeneration()) return; toast.error('Session could not be revoked.'); } };
  const logoutAll = async () => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    try {
      await api.post('/auth/logout-all');
      if (operationGeneration !== getSessionGeneration()) return;
      clearWalletSession();
      toast.success('All sessions revoked.');
      router.replace('/');
    } catch {
      if (operationGeneration !== getSessionGeneration()) return;
      await load(principalId).catch(() => undefined);
      if (operationGeneration === getSessionGeneration()) toast.error('Could not confirm that all sessions were revoked. Review your sessions before retrying.');
    }
  };

  const kycStatus = typeof kyc?.status === 'string' ? kyc.status : 'UNAVAILABLE';
  if (state === 'LOADING') return <PageShell><DataStatePanel state="LOADING" title="Loading account settings" /></PageShell>;
  if (state === 'UNAVAILABLE') return <PageShell><div className="mx-auto max-w-xl pt-8 sm:pt-14"><Panel className="p-5 text-center sm:p-7"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#48C0CC]">Protected account</p><h1 className="mt-2 text-xl font-semibold text-white">Verify your Ethereum wallet</h1><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#8C8299]">Profile, KYC, security, sessions and account preferences require an authenticated NEXI wallet session.</p><div className="mx-auto mt-5 max-w-xs"><WalletConnectControl compact /></div></Panel></div></PageShell>;
  if (state !== 'LIVE' || !profile || !preferences || !security) return <PageShell><DataStatePanel state={state} title="Account settings unavailable" /></PageShell>;

  return <PageShell><div className="mb-4"><SafeBackButton fallback="/dashboard" label="Back to Dashboard" /></div><PageHeader eyebrow="Account" title="Settings" description="Manage profile, identity verification, sessions, notifications, locale and appearance." /><section className="mx-auto min-w-0 max-w-7xl"><div className="mb-4 grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-2 pb-1 [&>button]:min-w-0 [&>button]:whitespace-normal" role="group" aria-label="Settings sections">{tabs.map((item)=><SegmentedButton key={item} active={tab===item} onClick={()=>setTab(item)}>{item[0].toUpperCase()+item.slice(1)}</SegmentedButton>)}</div>
  {tab==='profile'&&<div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))] gap-4"><Panel><PanelHeading title="Connected wallet" /><div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3"><div className="min-w-0 rounded-xl border border-[#2B2037] bg-[#171022] p-3 text-sm"><p>Address</p>{profile.walletAddress ? <><div className="mt-1 flex min-w-0 items-center gap-2"><span className="min-w-0 break-all font-mono text-xs" title={profile.walletAddress}>{profile.walletAddress.slice(0, 6)}…{profile.walletAddress.slice(-4)}</span><button type="button" onClick={() => void copyWalletAddress(profile.walletAddress!)} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[#2B2037] text-[#C3BBD0] hover:bg-[#2A1742] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A78BFA]" aria-label="Copy wallet address"><Copy size={16} /></button></div><details className="mt-1"><summary className="min-h-11 cursor-pointer content-center text-xs text-[#A78BFA]">View full address</summary><p className="max-w-full overflow-x-auto whitespace-nowrap font-mono text-xs text-[#C3BBD0]">{profile.walletAddress}</p></details></> : <span className="text-xs text-[#8C8299]">Not connected</span>}</div><p className="rounded-xl border border-[#2B2037] bg-[#171022] p-3 text-sm">Network<br/><span>{profile.chainId===1?'Ethereum Mainnet':'—'}</span></p><p className="rounded-xl border border-[#2B2037] bg-[#171022] p-3 text-sm">KYC<br/><span>{kycStatusLabel(kycStatus)}</span></p></div></Panel><Panel><PanelHeading title="Preferences" action={<Globe2 size={18}/>} /><p className="mb-2 text-xs text-[#8C8299]">Language</p><div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Language">{SUPPORTED_LOCALES.map((item)=><button type="button" key={item.code} aria-pressed={locale===item.code} onClick={()=>void patchPreferences({locale:item.code})} className={`min-h-11 rounded-xl border px-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B996FF] ${locale===item.code?'border-[#6D41FF] bg-[#6D41FF]/15 text-white':'border-[#2B2037] bg-[#171022]'}`}><span className="font-semibold">{item.label}</span><span className="ml-2 text-xs text-[#8C8299]">{item.code}</span></button>)}</div><div className="mt-4 grid gap-2"><Field label="Time zone" hint="Enter an IANA time zone, for example Asia/Yangon or UTC."><input className={inputClass} value={timezoneDraft} maxLength={64} onChange={(e)=>setTimezoneDraft(e.target.value)} list="nexi-timezones" /></Field><datalist id="nexi-timezones">{[...new Set(["UTC", preferences.timezone, ...(typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [])])].map(zone=><option key={zone} value={zone}/>)}</datalist><button type="button" disabled={busy || !validPreferenceTimeZone(timezoneDraft) || timezoneDraft===preferences.timezone} onClick={()=>void patchPreferences({timezone:timezoneDraft})} className="min-h-11 rounded-xl border border-[#2B2037] px-3 text-sm disabled:opacity-50">Save time zone</button></div><p className="mb-2 mt-4 text-xs text-[#8C8299]">Appearance</p><div className="flex gap-2"><button type="button" aria-pressed={preferences.theme==='dark'} onClick={()=>void patchPreferences({theme:'dark'})} className={`min-h-11 rounded-xl border px-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B996FF] ${preferences.theme==='dark'?'border-[#6D41FF] bg-[#6D41FF]/15 text-white':'border-[#2B2037]'}`}>Dark</button><button type="button" aria-pressed={preferences.theme==='system'} onClick={()=>void patchPreferences({theme:'system'})} className={`min-h-11 rounded-xl border px-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B996FF] ${preferences.theme==='system'?'border-[#6D41FF] bg-[#6D41FF]/15 text-white':'border-[#2B2037]'}`}>System</button></div></Panel><Panel><PanelHeading title="Profile" action={<UserRound size={18}/>} /><div className="mb-4 rounded-xl border border-[#2B2037] bg-[#171022] px-3 py-2"><p className="text-xs text-[#C3BBD0]">Profile ID</p>{/^[1-9]\d{5}$/.test(profile.id) ? <div className="flex min-w-0 items-center justify-between gap-2"><span className="font-mono tabular-nums text-base font-semibold">{profile.id}</span><button type="button" onClick={() => void copyProfileId(profile.id)} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[#2B2037] text-[#C3BBD0] hover:bg-[#2A1742] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A78BFA]" aria-label="Copy Profile ID"><Copy size={16} aria-hidden="true" /></button></div> : <span className="text-xs text-[#8C8299]">—</span>}</div><form onSubmit={saveProfile} className="space-y-3"><Field label="Display name"><input className={inputClass} value={displayName} onChange={(e)=>setDisplayName(e.target.value)} /></Field><Field label="Email"><input className={inputClass} type="email" value={email} onChange={(e)=>setEmail(e.target.value)} /></Field><PrimaryButton type="submit" disabled={busy}>Save profile</PrimaryButton></form></Panel><Panel><PanelHeading title="Identity verification" action={<ShieldCheck size={18}/>} /><p className="mb-4 text-sm text-[#C3BBD0]">Status: <strong>{kycStatusLabel(kycStatus)}</strong></p>{kycStatus==='MORE_INFO_REQUESTED'&&typeof kyc?.requestedInformation==='string'&&<p role="status" className="mb-4 rounded-xl border border-amber-300/25 bg-amber-300/5 p-3 text-sm text-amber-100">Additional information requested: {kyc.requestedInformation}</p>}{(kycStatus==='NOT_SUBMITTED'||kycStatus==='REJECTED'||kycStatus==='MORE_INFO_REQUESTED')&&<form onSubmit={submitKyc} className="space-y-3"><Field label="First name"><input className={inputClass} value={firstName} onChange={(e)=>setFirstName(e.target.value)} required /></Field><Field label="Last name"><input className={inputClass} value={lastName} onChange={(e)=>setLastName(e.target.value)} required /></Field><Field label="Date of birth"><input className={inputClass} type="date" value={dob} onChange={(e)=>setDob(e.target.value)} required /></Field><Field label="Country"><input className={inputClass} value={country} onChange={(e)=>setCountry(e.target.value)} required /></Field><Field label="Document type"><select className={inputClass} value={documentType} onChange={(e)=>setDocumentType(e.target.value)}><option>PASSPORT</option><option>ID_CARD</option><option>DRIVERS_LICENSE</option></select></Field><Field label="Identity document front"><input className={inputClass} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e)=>{setFrontDocument(e.target.files?.[0] ?? null);kycEvidenceDraftRef.current=null;}} required /></Field><Field label="Identity document back (optional)"><input className={inputClass} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e)=>{setBackDocument(e.target.files?.[0] ?? null);kycEvidenceDraftRef.current=null;}} /></Field><p className="text-xs text-[#C3BBD0]">Private upload. JPEG, PNG, WebP or PDF up to 5 MiB per file.</p><PrimaryButton type="submit" disabled={busy}>{kycStatus==='MORE_INFO_REQUESTED'?'Resubmit requested information':'Submit for verification'}</PrimaryButton></form>}</Panel><VipMembershipPanel vip={profile.vip} /><ReferralMembershipPanel referral={profile.referral} /><ReferralHistoryPanel principalId={principalId} /></div>}
  {tab==='security'&&<div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))] gap-4"><SessionsPanel sessions={sessions} onRevoke={(id)=>void revokeSession(id)} onLogoutAll={()=>void logoutAll()} /><Panel><PanelHeading title="Security password" action={<ShieldCheck size={18}/>} /><p className="mb-4 text-sm text-[#C3BBD0]">This password protects sensitive account actions. It is not a public login credential; Sign in with your connected Ethereum wallet to access your account.</p><form onSubmit={saveSecurityPassword} className="space-y-3">{security.passwordSet&&<Field label="Current password"><input className={inputClass} type="password" value={currentPassword} onChange={(e)=>setCurrentPassword(e.target.value)} required /></Field>}<Field label={security.passwordSet?'New security password':'Set security password'}><input className={inputClass} type="password" minLength={12} value={newPassword} onChange={(e)=>setNewPassword(e.target.value)} required /></Field><PrimaryButton type="submit" disabled={busy}>{security.passwordSet?'Change password':'Set password'}</PrimaryButton></form></Panel><Panel><PanelHeading title="Authenticator MFA" action={<ShieldCheck size={18}/>} /><p className="mb-4 text-sm text-[#C3BBD0]">TOTP and one-time recovery codes are managed here for sensitive actions.</p>{!security.mfa.enabled&&!mfaSetup&&<div className="space-y-3"><Field label="Authenticator label"><input className={inputClass} value={mfaLabel} onChange={(e)=>setMfaLabel(e.target.value)} /></Field><PrimaryButton type="button" onClick={()=>void setupMfa()} disabled={busy}>Set up MFA</PrimaryButton></div>}{mfaSetup&&<div className="space-y-3"><p className="break-all rounded-xl border border-[#2B2037] bg-[#171022] p-3 font-mono text-xs">Secret: {mfaSetup.secret}<br />URI: {mfaSetup.uri}</p><Field label="Authenticator code"><input className={inputClass} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={mfaToken} onChange={(e)=>setMfaToken(e.target.value)} /></Field><PrimaryButton type="button" onClick={()=>void verifyMfa()} disabled={busy}>Verify and enable MFA</PrimaryButton></div>}{security.mfa.enabled&&<div className="space-y-3"><p className="text-sm text-emerald-300">MFA is enabled.</p><button type="button" onClick={()=>void generateBackupCodes()} disabled={busy||!mfaPassword.trim()||!mfaToken.trim()} className="min-h-11 rounded-xl border border-[#2B2037] px-4 text-sm">Generate recovery codes</button><Field label="Security password"><input className={inputClass} type="password" value={mfaPassword} onChange={(e)=>setMfaPassword(e.target.value)} /></Field><Field label="TOTP or recovery code"><input className={inputClass} inputMode="text" autoCapitalize="characters" autoComplete="one-time-code" value={mfaToken} onChange={(e)=>setMfaToken(e.target.value)} /></Field><button type="button" onClick={()=>void disableMfa()} disabled={busy} className="min-h-11 rounded-xl border border-[#FF748A]/40 px-4 text-sm text-[#FFB6C2]">Disable MFA</button></div>}{backupCodes.length>0&&<div className="mt-4 rounded-xl border border-amber-300/30 bg-amber-300/5 p-3"><p className="text-xs text-amber-200">Store these recovery codes securely. They are shown once.</p><p className="mt-2 break-all font-mono text-xs">{backupCodes.join(' · ')}</p></div>}</Panel></div>}
  {tab==='notifications'&&<Panel><PanelHeading title="Notifications" action={<Bell size={18}/>} /><div className="space-y-3">{notificationKeys.map((key)=><label key={key} className="flex min-h-12 items-center justify-between rounded-xl border border-[#2B2037] bg-[#171022] p-3"><span>{notificationLabels[key]}</span><input type="checkbox" disabled={busy} checked={preferences.notificationSettings?.[key] !== false} onChange={(e)=>void patchPreferences({ notificationSettings: { ...(preferences.notificationSettings??{}), [key]:e.target.checked } })} /></label>)}</div></Panel>}




  {tab==='about'&&<Panel className="space-y-5"><div><PanelHeading title="About NEXI" /><p className="max-w-3xl text-sm leading-6 text-[#C3BBD0]">Explore supported markets and account services with your connected wallet.</p></div><section className="border-t border-[#2B2037] pt-4"><h2 className="text-sm font-semibold text-white">Who We Are</h2><p className="mt-2 text-sm leading-6 text-[#C3BBD0]">NEXI brings market tools and wallet services together.</p></section><section className="border-t border-[#2B2037] pt-4"><h2 className="text-sm font-semibold text-white">Mission</h2><p className="mt-2 text-sm leading-6 text-[#C3BBD0]">Our aim is to make market and wallet workflows clear, accessible, and transparent about account and service status.</p></section><section className="border-t border-[#2B2037] pt-4"><h2 className="text-sm font-semibold text-white">What We Offer</h2><p className="mt-2 text-sm leading-6 text-[#C3BBD0]">Quotes Hub covers 53 instruments across crypto, stocks, forex, and metals. Spot and isolated Margin provide charting, order entry, market depth, trades, orders, and positions where supported. Available Options durations and payouts are shown before you confirm. Wallet, Deposit, Withdrawal, Transfer, Convert, Earn, Mining, and Loans depend on account and service availability.</p></section><section className="border-t border-[#2B2037] pt-4"><h2 className="text-sm font-semibold text-white">Security &amp; Technology</h2><p className="mt-2 text-sm leading-6 text-[#C3BBD0]">Sign in securely with your wallet. Your balances and activity reflect your account. Sensitive actions may require your security password or authenticator.</p></section><section className="border-t border-[#2B2037] pt-4"><h2 className="text-sm font-semibold text-white">Values</h2><p className="mt-2 text-sm leading-6 text-[#C3BBD0]">Clear information, careful handling of account access, and honest unavailable or error states guide the product experience.</p></section><section id="risk-disclosure" className="border-t border-[#2B2037] pt-4"><h2 className="text-sm font-semibold text-white">Risk Disclosure</h2><p className="mt-2 text-sm leading-6 text-[#C3BBD0]">Digital assets and other markets can be volatile and may result in loss. Isolated margin and short-duration options involve substantial risk, including loss of the amount committed. Market data, prices, liquidity, and service availability can change; review each transaction and its displayed terms before confirming. This information is not financial advice.</p></section><section className="border-t border-[#2B2037] pt-4"><h2 className="text-sm font-semibold text-white">Regional Availability</h2><p className="mt-2 text-sm leading-6 text-[#C3BBD0]">Available markets and account features may vary by region, eligibility, and verification status. A disabled or unavailable service is not offered for the current account context. <Link className="underline decoration-violet-300/40 underline-offset-4 hover:text-white" href="/dashboard/support">Contact Support</Link> for current service and regional information.</p></section><section className="border-t border-[#2B2037] pt-4"><h2 className="text-sm font-semibold text-white">Corporate Information</h2><p className="mt-2 text-sm leading-6 text-[#C3BBD0]">This page does not publish a verified legal-entity registration or regulatory authorization. Request current corporate information through Support.</p></section><section className="border-t border-[#2B2037] pt-4"><h2 className="text-sm font-semibold text-white">Help, Contact &amp; Policies</h2><p className="mt-2 text-sm leading-6 text-[#C3BBD0]"><Link className="underline decoration-violet-300/40 underline-offset-4 hover:text-white" href="/dashboard/support">Help Center and Contact Support</Link> · <a className="underline decoration-violet-300/40 underline-offset-4 hover:text-white" href="#risk-disclosure">Risk Disclosure</a>. Request current policy documents through Support.</p><Link className="mt-2 inline-flex min-h-11 items-center text-sm text-[var(--nexi-text)] underline underline-offset-4 hover:text-[var(--nexi-focus)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nexi-focus)]" href="/open-source">Open-source credits</Link></section></Panel>}
  </section></PageShell>;
}
