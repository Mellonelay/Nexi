import type { Address } from "viem";
import { parseSiweMessage, validateSiweMessage } from "viem/siwe";

let walletAttemptActive = false;
export function acquireWalletAttempt() {
  if (walletAttemptActive) return null;
  walletAttemptActive = true;
  return () => { walletAttemptActive = false; };
}

export function assertWalletProfileIdentity(
  expectedPublicId: unknown,
  profile: { id?: unknown; walletAddress?: string | null; chainId?: number | null } | null | undefined,
  address: string,
  chainId: number,
) {
  if (typeof expectedPublicId !== "string" || !expectedPublicId || profile?.id !== expectedPublicId ||
      profile.walletAddress?.toLowerCase() !== address.toLowerCase() || profile.chainId !== chainId) {
    throw new Error("The verified session readback did not match the connected wallet and network.");
  }
}

function assertSiweChallenge(message: string, origin: string, address: Address, chainId: number) {
  const site = new URL(origin);
  const parsed = parseSiweMessage(message);
  if (parsed.version !== "1" || parsed.uri !== site.origin || parsed.chainId !== chainId ||
      !/^[a-zA-Z0-9]{8,}$/.test(parsed.nonce ?? "") ||
      !parsed.expirationTime || !Number.isFinite(parsed.expirationTime.getTime()) ||
      !parsed.issuedAt || !Number.isFinite(parsed.issuedAt.getTime()) ||
      !validateSiweMessage({ message: parsed, domain: site.host, scheme: site.protocol.slice(0, -1), address })) {
    throw new Error("The wallet sign-in challenge is invalid or expired. Retry to request a new one.");
  }
}

export type WalletChallenge = {
  message: string;
  chainId: number;
};

export type ConnectorClientParameters<ConnectorType> = {
  connector: ConnectorType;
  account: Address;
  chainId: number;
  assertChainId: true;
};

export type WalletSigningClient = {
  account: { address: string };
  chain: { id: number };
  signMessage: (input: {
    account: Address;
    message: string;
  }) => Promise<string>;
};

type CompleteWalletSiweParameters<ConnectorType, Session> = {
  connector: ConnectorType;
  address: Address;
  chainId: number;
  referralCode: string | null;
  assertCurrent: () => void | Promise<void>;
  origin: string;
  onSignatureRequest?: () => void;
  requestSignature?: (sign: () => Promise<string>) => Promise<string>;
  requestChallenge: (
    address: string,
    chainId: number,
  ) => Promise<WalletChallenge>;
  getWalletClient: (
    parameters: ConnectorClientParameters<ConnectorType>,
  ) => Promise<WalletSigningClient>;
  verifyChallenge: (
    message: string,
    signature: string,
    referralCode: string | null,
  ) => Promise<Session>;
};

export async function completeWalletSiwe<ConnectorType, Session>({
  connector,
  address,
  chainId,
  referralCode,
  assertCurrent,
  origin,
  requestChallenge,
  getWalletClient,
  verifyChallenge,
  onSignatureRequest,
  requestSignature,
}: CompleteWalletSiweParameters<ConnectorType, Session>): Promise<Session> {
  const challenge = await requestChallenge(address, chainId);
  if (challenge.chainId !== chainId) {
    throw new Error(
      "Wallet challenge chain does not match the selected wallet.",
    );
  }

  assertSiweChallenge(challenge.message, origin, address, chainId);
  await assertCurrent();
  const client = await getWalletClient({
    connector,
    account: address,
    chainId,
    assertChainId: true,
  });

  if (
    client.account.address.toLowerCase() !== address.toLowerCase() ||
    client.chain.id !== chainId
  ) {
    throw new Error("Wallet account or network changed during authentication.");
  }

  await assertCurrent();
  const sign = () => {
    // A mobile browser may need a new tap after preparation. Never open the
    // wallet with an expired challenge even if the account is still selected.
    assertSiweChallenge(challenge.message, origin, address, chainId);
    onSignatureRequest?.();
    return client.signMessage({ account: address, message: challenge.message });
  };
  const signature = await (requestSignature ? requestSignature(sign) : sign());
  await assertCurrent();
  assertSiweChallenge(challenge.message, origin, address, chainId);
  return verifyChallenge(challenge.message, signature, referralCode);
}
