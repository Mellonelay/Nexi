"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAccount, useConnect, useDisconnect } from "wagmi";
import { getAccount, getWalletClient } from "wagmi/actions";
import type { Address } from "viem";
import axios, { type AxiosError } from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Wallet } from "lucide-react";
import {
  captureReferralCode,
  clearReferralCode,
  clearWalletSession,
  loadCurrentUser,
  loadWalletSessionProfile,
  logoutWallet,
  requestWalletChallenge,
  sessionPrincipalId,
  setWalletSession,
  verifyWalletChallenge,
} from "../lib/wallet-auth";
import { accessTokenPrincipalId, hasAuthSession, getSessionGeneration } from "../lib/auth-session";
import {
  config as wagmiConfig,
  walletChain,
} from "../lib/wagmi";
import {
  getWalletConnectorLabel,
  getWalletConnectorOptions,
  isCoinbaseInjectedProvider,
} from "../lib/wallet-connector-options";
import { withPublicAuthCookieLock } from "../lib/api";
import { acquireWalletAttempt, completeWalletSiwe } from "../lib/wallet-siwe";

function truncateAddress(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}
const PROVIDER_RECOVERY_MESSAGES = new Map<number, string>([
  [4001, "Wallet request canceled. Retry when you’re ready."],
  [4100, "Allow NEXI to access your account in the wallet, then retry."],
  [4900, "Your wallet disconnected. Open or unlock it, then retry."],
  [4901, "Switch the wallet to Ethereum mainnet and retry."],
  [-32002, "A request is already open. Check your wallet before retrying."],
]);

function walletVerificationResponseMessage(error: AxiosError) {
  const status = error.response?.status;
  const detail = error.response?.data && typeof error.response.data === "object"
    ? String((error.response.data as { message?: unknown }).message ?? "")
    : "";
  if (/wallet challenge.*(?:expired|already consumed)|expired or already consumed|already used|no longer valid/i.test(detail))
    return "This wallet challenge expired. Retry verification to request a fresh challenge.";
  if (/authentication session.*(?:expired|inactive|revoked)/i.test(detail))
    return "The NEXI wallet session expired. Verify the connected wallet again to restore protected access.";
  if (status === 401 || status === 410)
    return "The wallet verification was not accepted. Retry to request a fresh challenge; your wallet remains connected.";
  return "Wallet verification failed. Check your connection and retry; your connected wallet remains available.";
}

function walletProviderRecovery(error: unknown) {
  // Viem may wrap a provider rejection. Only inspect a bounded chain.
  let cause = error;
  for (let depth = 0; depth < 5 && cause && typeof cause === "object"; depth++) {
    const item = cause as { code?: number; cause?: unknown };
    const recovery = typeof item.code === "number" ? PROVIDER_RECOVERY_MESSAGES.get(item.code) : undefined;
    if (recovery) return recovery;
    cause = item.cause;
  }
}

function walletErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) return walletVerificationResponseMessage(error);
  const recovery = walletProviderRecovery(error);
  if (recovery) return recovery;
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/wallet sign-in challenge is invalid or expired/i.test(message)) return message;
  if (/tab is not active|not active/i.test(message))
    return "Open the wallet, approve the request, then retry.";
  if (/user rejected|rejected the request|denied|request rejected/i.test(message))
    return "Wallet request was canceled. Your wallet stays connected; retry verification when ready.";
  if (/account or network changed|account changed|chain changed|network changed|session readback did not match/i.test(message))
    return "The wallet account or network changed during verification. Reopen the chooser and retry with the current account on Ethereum mainnet.";
  if (
    /unsupported chain|switch chain|chain not configured|wallet network|chain.*does not match/i.test(
      message,
    )
  )
    return `Switch the wallet to ${walletChain.name} and retry.`;
  if (/connectoralreadyconnected/i.test(message))
    return "Choose the connected wallet below to verify it.";
  return "Wallet verification failed.";
}

function WalletConnectControlInner({ compact = false }: { compact?: boolean }) {
  const {
    address,
    chainId,
    connector: activeConnector,
    isConnected,
    status: walletStatus,
  } = useAccount();
  const { connectors, connectAsync, error: connectionError } = useConnect();
  const { disconnectAsync } = useDisconnect();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const previousAddress = useRef<string | null>(null);
  const previousChainId = useRef<number | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const chooserRef = useRef<HTMLDialogElement>(null);
  const closeChooserRef = useRef<HTMLButtonElement>(null);
  const authAttemptRef = useRef(0);
  useEffect(() => () => { authAttemptRef.current++; }, []);
  const [sessionPresent, setSessionPresent] = useState(false);
  const [generation, setGeneration] = useState(getSessionGeneration);
  const [principalId, setPrincipalId] = useState<string | null>(() => sessionPrincipalId());
  const sessionQuery = useQuery({
    queryKey: ["user", "me", principalId, generation],
    queryFn: ({ signal }) => {
      if (generation !== getSessionGeneration() || principalId !== sessionPrincipalId()) throw new Error("Session changed before profile read");
      return loadCurrentUser(signal);
    },
    enabled: sessionPresent && Boolean(principalId),
    retry: false,
    staleTime: 30_000,
  });

  const [coinbaseProviderDetected, setCoinbaseProviderDetected] =
    useState(false);
  useEffect(() => {
    setCoinbaseProviderDetected(
      isCoinbaseInjectedProvider(
        (window as Window & { ethereum?: unknown }).ethereum,
      ),
    );
  }, []);
  const walletOptions = useMemo(
    () => getWalletConnectorOptions(connectors, coinbaseProviderDetected, activeConnector?.uid),
    [connectors, coinbaseProviderDetected, activeConnector?.uid],
  );

  useEffect(() => {
    const syncSession = () => {
      setSessionPresent(hasAuthSession());
      setPrincipalId(sessionPrincipalId());
      setGeneration(getSessionGeneration());
    };
    syncSession();
    window.addEventListener("nexi:wallet-session", syncSession);
    return () => window.removeEventListener("nexi:wallet-session", syncSession);
  }, []);

  useEffect(() => {
    captureReferralCode();
  }, []);

  useEffect(() => {
    if (walletStatus === "connecting" || walletStatus === "reconnecting") return;
    const addressChanged = Boolean(
      address &&
      previousAddress.current &&
      previousAddress.current.toLowerCase() !== address.toLowerCase(),
    );
    const chainChanged = Boolean(
      chainId && previousChainId.current && previousChainId.current !== chainId,
    );
    const disconnected = walletStatus === "disconnected" && Boolean(previousAddress.current);
    if (addressChanged || chainChanged || disconnected) {
      // The shared session event owner cancels and removes private user and
      // wallet queries after the principal changes.
      clearWalletSession();
    }
    previousAddress.current = address ?? null;
    previousChainId.current = chainId ?? null;
  }, [address, chainId, walletStatus]);

  useEffect(() => {
    const verified = sessionQuery.data;
    if (isConnected && address && chainId && verified && generation === getSessionGeneration() &&
        (verified.walletAddress?.toLowerCase() !== address.toLowerCase() || verified.chainId !== chainId)) clearWalletSession();
  }, [isConnected, address, chainId, sessionQuery.data, generation]);

  useEffect(() => {
    const status = axios.isAxiosError(sessionQuery.error)
      ? sessionQuery.error.response?.status
      : undefined;
    if (status === 401 && generation === getSessionGeneration() && principalId === sessionPrincipalId()) clearWalletSession();
  }, [sessionQuery.error, generation, principalId]);

  const authenticateConnectedWallet = useCallback(
    async (
      connector: (typeof connectors)[number],
      selectedAddress: Address,
      selectedChainId: number,
      attemptId: number,
    ) => {
      if (selectedChainId !== walletChain.id)
        throw new Error(`Unsupported wallet chain. Switch to ${walletChain.name} and retry.`);
      const assertCurrentAttempt = async () => {
        const current = getAccount(wagmiConfig);
        if (attemptId !== authAttemptRef.current || current.connector?.uid !== connector.uid ||
            current.address?.toLowerCase() !== selectedAddress.toLowerCase() || current.chainId !== selectedChainId) {
          throw new Error("Wallet account or network changed during authentication.");
        }
        const [accounts, liveChain] = await Promise.all([connector.getAccounts(), connector.getChainId()]);
        if (attemptId !== authAttemptRef.current || accounts[0]?.toLowerCase() !== selectedAddress.toLowerCase()
            || liveChain !== selectedChainId) throw new Error("Wallet account or network changed during authentication.");
      };
      const verified = await completeWalletSiwe<
        (typeof connectors)[number],
        Awaited<ReturnType<typeof verifyWalletChallenge>>
      >({
        connector,
        address: selectedAddress,
        chainId: selectedChainId,
        referralCode: captureReferralCode(),
        origin: window.location.origin,
        assertCurrent: assertCurrentAttempt,
        requestChallenge: requestWalletChallenge,
        getWalletClient: ({
          connector: selectedConnector,
          account,
          chainId,
          assertChainId,
        }) =>
          getWalletClient(wagmiConfig, {
            connector: selectedConnector,
            account: account as Address,
            chainId: chainId as typeof walletChain.id,
            assertChainId,
          }),
        verifyChallenge: (message, signature, referralCode) =>
          withPublicAuthCookieLock(async () => {
            await assertCurrentAttempt();
            return verifyWalletChallenge(message, signature, referralCode);
          }),
      });

      await assertCurrentAttempt();
      const profile = await loadWalletSessionProfile(verified, selectedAddress, selectedChainId);
      await assertCurrentAttempt();
      const verifiedPrincipal = accessTokenPrincipalId(verified.access_token);
      if (!verifiedPrincipal) {
        throw new Error("The verified wallet session did not provide a matching account identity. Retry verification.");
      }
      setWalletSession(verified);
      const verifiedGeneration = getSessionGeneration();
      queryClient.setQueryData(["user", "me", verifiedPrincipal, verifiedGeneration], profile);
      clearReferralCode();
      setOpen(false);
      setMessage("Wallet verified");
    },
    [queryClient],
  );

  const connect = useCallback(
    async (connector: (typeof connectors)[number]) => {
      if (busy) return;
      const release = acquireWalletAttempt();
      if (!release) { setMessage("A wallet request is already pending. Finish it in your wallet first."); return; }
      const attemptId = ++authAttemptRef.current;
      setBusy(true);
      setMessage("");
      try {
        let selectedAddress = address;
        let selectedChainId = chainId;
        const sameConnector = Boolean(
          isConnected &&
          activeConnector?.uid === connector.uid &&
          selectedAddress,
        );

        if (!sameConnector) {
          const result = await connectAsync({ connector });
          selectedAddress = result.accounts[0];
          selectedChainId = result.chainId;
        }

        if (!selectedAddress || !selectedChainId)
          throw new Error("The wallet did not provide an account.");
        await authenticateConnectedWallet(
          connector,
          selectedAddress,
          selectedChainId,
          attemptId,
        );
      } catch (error) {
        if (attemptId === authAttemptRef.current) setMessage(walletErrorMessage(error));
      } finally {
        release();
        setBusy(false);
      }
    },
    [
      activeConnector,
      address,
      authenticateConnectedWallet,
      busy,
      chainId,
      connectAsync,
      isConnected,
    ],
  );

  const openWalletChooser = useCallback(() => {
    if (busy) return;
    setMessage("");
    setOpen(true);
  }, [busy]);

  useEffect(() => {
    window.addEventListener("nexi:verify-wallet-request", openWalletChooser);
    return () =>
      window.removeEventListener(
        "nexi:verify-wallet-request",
        openWalletChooser,
      );
  }, [openWalletChooser]);

  useEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const chooser = chooserRef.current;
    chooser?.showModal();
    closeChooserRef.current?.focus();
    return () => {
      if (chooser?.open) chooser.close();
      trigger?.focus();
    };
  }, [open]);

  const disconnectWallet = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await logoutWallet();
    } finally {
      try { await disconnectAsync(); }
      finally { setBusy(false); }
    }
  };

  const sessionWalletAddress = !sessionQuery.isError && generation === getSessionGeneration() ? sessionQuery.data?.walletAddress : undefined;
  const verifiedWalletAddress = isConnected
    && chainId === walletChain.id
    && sessionQuery.data?.chainId === walletChain.id
    && sessionWalletAddress
    && address
    && sessionWalletAddress.toLowerCase() === address.toLowerCase()
      ? sessionWalletAddress
      : null;

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => { if (!busy) open ? setOpen(false) : openWalletChooser(); }}
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        aria-label={busy ? (isConnected && address ? "Verifying wallet…" : "Connecting wallet…") : verifiedWalletAddress ? "Choose wallet, connected " + verifiedWalletAddress : "Choose wallet"}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={compact ? "inline-flex min-h-11 w-full max-[359px]:w-11 items-center justify-center gap-2 max-[359px]:gap-0 rounded-xl border border-violet-300/25 bg-[#2A1742] px-3 max-[359px]:px-0 text-sm font-semibold text-[#F8F6FF] transition hover:border-violet-300/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]" : "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-violet-300/25 bg-[#2A1742] px-3 text-sm font-semibold text-[#F8F6FF] transition hover:border-violet-300/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]"}
      >
        {busy ? <LoaderCircle size={17} className="shrink-0 motion-safe:animate-spin" aria-hidden="true" /> : <Wallet size={17} className="shrink-0" aria-hidden="true" />}
        <span className={compact ? "max-[359px]:sr-only" : undefined}>{busy ? (isConnected && address ? "Verifying…" : "Connecting…") : verifiedWalletAddress ? truncateAddress(verifiedWalletAddress) : isConnected && address ? "Verify wallet" : "Connect"}</span>
      </button>

      <dialog
            ref={chooserRef}
            onCancel={(event) => {
              event.preventDefault();
              authAttemptRef.current++;
              setOpen(false);
            }}
            className="nexi-wallet-chooser fixed m-0 max-w-none rounded-2xl border border-violet-300/25 bg-[#0B0A0E] p-3 shadow-2xl backdrop:bg-black/55"
            aria-label="Choose an Ethereum wallet"
          >
            <div className="flex shrink-0 items-start justify-between gap-3 px-1 pb-2">
              <div>
                <p className="text-sm font-semibold text-white">
                  Choose an Ethereum wallet
                </p>
                <p className="mt-1 text-xs leading-5 text-[#8C8299]">
                  Installed EVM wallets are discovered automatically.
                </p>
              </div>
              <button
                type="button"
                ref={closeChooserRef}
                onClick={() => { authAttemptRef.current++; setOpen(false); }}
                className="min-h-11 min-w-11 rounded-lg text-[#8C8299] hover:bg-[#171022] hover:text-white"
                aria-label="Close wallet chooser"
              >
                ×
              </button>
            </div>

            <div className="shrink-0 space-y-1 pr-1">
              {walletOptions.map((connector) => {
                const connected =
                  activeConnector?.uid === connector.uid && isConnected;
                return (
                  <button
                    type="button"
                    key={connector.uid}
                    onClick={() => void connect(connector)}
                    disabled={busy || (connected && Boolean(verifiedWalletAddress))}
                    className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-sm text-[#F8F6FF] transition hover:bg-[#2A1742] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]"
                  >
                    <span className="min-w-0 break-words">
                      {getWalletConnectorLabel(
                        connector,
                        coinbaseProviderDetected,
                      )}
                    </span>
                    {connected && (
                      <span className="shrink-0 text-xs font-semibold uppercase tracking-[0.1em] text-[var(--nexi-cyan)]">
                        {verifiedWalletAddress ? "Verified" : "Connected — verify"}
                      </span>
                    )}
                  </button>
                );
              })}

              {walletOptions.length === 0 && (
                <p className="rounded-xl border border-violet-300/15 bg-[#171022] px-3 py-4 text-xs leading-5 text-[#A99DB8]">
                  No compatible wallet was found. Open NEXI in your wallet app or connect
                  a supported Ethereum wallet.
                </p>
              )}
            </div>

            {verifiedWalletAddress && (
              <button type="button" onClick={() => void disconnectWallet()} disabled={busy}
                className="mt-2 min-h-11 w-full shrink-0 rounded-xl border border-rose-300/20 px-3 text-sm font-semibold text-rose-200 hover:bg-rose-300/5 disabled:opacity-50">
                Disconnect wallet
              </button>
            )}

            {(message || connectionError) && (
              <p
                className="mt-2 shrink-0 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-[#FFB6C2]"
                role="alert"
              >
                {message || "Wallet connection failed."}
              </p>
            )}
      </dialog>
    </div>
  );
}

export default function WalletConnectControl(props: { compact?: boolean }) {
  if (!wagmiConfig)
    return (
      <span className="text-xs text-[#8C8299]" role="status">
        Wallet sign-in is temporarily unavailable.
      </span>
    );
  return <WalletConnectControlInner {...props} />;
}
