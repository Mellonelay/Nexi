import type { FinancialOperationsControllerCreateDepositProofIntentResponse, LocalDepositProofControllerUploadResponse } from '../../../../../shared/contracts/generated';
import api, { apiBaseUrl } from '../../../lib/api';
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
  const intent = await api.post<FinancialOperationsControllerCreateDepositProofIntentResponse>('/financial/deposit-proof-intents', {
    contentType: proof.type,
    byteSize: String(proof.size),
  });
  if (!current()) throw new Error('Wallet session changed before proof upload');
  const token = getAccessToken();
  if (!token || !intent.data?.key || !intent.data.uploadPath || intent.data.contentType !== proof.type || !Number.isSafeInteger(intent.data.maxBytes) || proof.size > intent.data.maxBytes) throw new Error('Deposit proof upload intent is unavailable');
  const apiUrl = new URL(apiBaseUrl, window.location.origin);
  const uploadUrl = new URL(intent.data.uploadPath, apiUrl);
  if (uploadUrl.origin !== apiUrl.origin || uploadUrl.searchParams.get("key") !== intent.data.key) throw new Error('Deposit proof upload destination is invalid');
  const upload = await fetch(uploadUrl, {
    method: 'PUT',
    redirect: 'error',
    headers: { 'Content-Type': proof.type, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: proof,
  });
  if (!current()) throw new Error('Wallet session changed during proof upload');
  if (!upload.ok) throw new Error(`Proof upload failed (${upload.status})`);
  const receipt: LocalDepositProofControllerUploadResponse | null = await upload.json();
  if (!current() || receipt?.key !== intent.data.key || receipt?.status !== 'UPLOADED') {
    throw new Error('Deposit proof upload could not be confirmed');
  }
  return intent.data.key;
}
