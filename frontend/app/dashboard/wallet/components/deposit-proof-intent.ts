import api from '../../../lib/api';
import { getAccessToken, getAccessTokenPrincipalId, getSessionGeneration } from '../../../lib/auth-session';
import { type PendingIntentKey } from '../../../lib/intent-key';

export type PendingDepositClaim = { proof: File; fingerprint: string; objectKey: string; intent: PendingIntentKey };

export function sameDepositClaim(current: PendingDepositClaim | null, proof: File, fingerprint: string): current is PendingDepositClaim {
  return current?.proof === proof && current.fingerprint === fingerprint;
}

export async function uploadDepositProofObject(proof: File): Promise<string> {
  const principal = getAccessTokenPrincipalId();
  const generation = getSessionGeneration();
  const current = () => principal !== null && getAccessTokenPrincipalId() === principal && getSessionGeneration() === generation;
  if (!current()) throw new Error('Verify the wallet session before uploading deposit evidence');
  const intent = await api.post<{ key: string }>('/financial/deposit-proof-intents', {
    contentType: proof.type,
    byteSize: String(proof.size),
  });
  if (!current()) throw new Error('Wallet session changed before proof upload');
  const token = getAccessToken();
  if (!token || !intent.data?.key) throw new Error('Deposit proof upload intent is unavailable');
  const platformOrigin = (process.env.NEXT_PUBLIC_PLATFORM_URL || window.location.origin).replace(/\/$/, '');
  const upload = await fetch(`${platformOrigin}/storage/deposit-proof?key=${encodeURIComponent(intent.data.key)}`, {
    method: 'PUT',
    headers: { 'Content-Type': proof.type, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: proof,
  });
  if (!current()) throw new Error('Wallet session changed during proof upload');
  if (!upload.ok) throw new Error(`Proof upload failed (${upload.status})`);
  return intent.data.key;
}
