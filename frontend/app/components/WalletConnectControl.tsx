"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAccount, useConnect, useDisconnect } from "wagmi";
import { getAccount, getWalletClient } from "wagmi/actions";
import type { Address } from "viem";
import axios, { type AxiosError } from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, LoaderCircle, Wallet } from "lucide-react";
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
  [4001, "Wallet request canceled. If your wallet is on a different network, switch to Ethereum mainnet before retrying."],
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
  if (/wallet sign-in challenge is invalid or expired|wallet account read timed out/i.test(message)) return message;
  if (/pop[- ]?up.*(?:block|closed)|(?:block|closed).*pop[- ]?up/i.test(message))
    return "The wallet window couldn’t open or was closed. Allow pop-ups for NEXI or open it in your wallet browser, then retry.";
  if (/tab is not active|not active/i.test(message))
    return "Open the wallet, approve the request, then retry.";
  if (/user rejected|rejected the request|denied|request rejected/i.test(message))
    return "Wallet request was canceled. To verify, use Ethereum mainnet and retry when ready. Your wallet stays connected.";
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

type WalletPhase = "idle" | "connecting" | "preparing" | "ready" | "signature" | "verifying" | "disconnecting";
const WALLET_PROMPT_NOTICE_MS = 12_000;

async function readWalletIdentity<T>(read: Promise<T>): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([read, new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error("Wallet account read timed out. Open the wallet and retry sign-in.")), 8_000);
    })]);
  } finally {
    clearTimeout(timeout);
  }
}

function WalletConnectControlInner({ compact = false }: { compact?: boolean }) {
  const {
    address,
    chainId,
    connector: activeConnector,
    isConnected,
    status: walletStatus,
  } = useAccount();
  const { connectors, connectAsync } = useConnect();
  const { disconnectAsync } = useDisconnect();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<WalletPhase>("idle");
  const phaseRef = useRef<WalletPhase>("idle");
  const updatePhase = useCallback((next: WalletPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);
  const busy = phase !== "idle";
  const [promptDelayed, setPromptDelayed] = useState(false);
  const [attemptAbandoned, setAttemptAbandoned] = useState(false);
  const signingIdentity = useRef<{ uid: string; address: Address; chainId: number } | null>(null);
  const mounted = useRef(false);
  const signatureGesture = useRef<{ start: () => void; cancel: () => void } | null>(null);
  const [message, setMessage] = useState("");
  const previousAddress = useRef<string | null>(null);
  const previousChainId = useRef<number | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const chooserRef = useRef<HTMLDialogElement>(null);
  const closeChooserRef = useRef<HTMLButtonElement>(null);
  const authAttemptRef = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; authAttemptRef.current++; signatureGesture.current?.cancel(); signatureGesture.current = null; };
  }, []);
  useEffect(() => {
    if (phase !== "signature" && phase !== "connecting") return;
    const started = Date.now();
    const notice = window.setTimeout(() => setPromptDelayed(true), WALLET_PROMPT_NOTICE_MS);
    const checkOnReturn = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - started >= WALLET_PROMPT_NOTICE_MS) setPromptDelayed(true);
      const expected = signingIdentity.current;
      if (!expected) return;
      const current = getAccount(wagmiConfig);
      if (current.status === "connecting" || current.status === "reconnecting") return;
      if (current.connector?.uid !== expected.uid ||
          current.address?.toLowerCase() !== expected.address.toLowerCase() ||
          current.chainId !== expected.chainId) {
        authAttemptRef.current++;
        signingIdentity.current = null;
        setAttemptAbandoned(true);
        setMessage("Your wallet account or network changed. Close the old wallet request before starting again.");
      }
    };
    window.addEventListener("focus", checkOnReturn);
    document.addEventListener("visibilitychange", checkOnReturn);
    return () => {
      window.clearTimeout(notice);
      window.removeEventListener("focus", checkOnReturn);
      document.removeEventListener("visibilitychange", checkOnReturn);
    };
  }, [phase]);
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
      requireFreshGesture: boolean,
    ) => {
      if (selectedChainId !== walletChain.id)
        throw new Error(`Unsupported wallet chain. Switch to ${walletChain.name} and retry.`);
      const startingGeneration = getSessionGeneration();
      const stillCurrent = () => attemptId === authAttemptRef.current && startingGeneration === getSessionGeneration();
      const assertCurrentAttempt = async () => {
        const current = getAccount(wagmiConfig);
        if (!stillCurrent() || current.connector?.uid !== connector.uid ||
            current.address?.toLowerCase() !== selectedAddress.toLowerCase() || current.chainId !== selectedChainId) {
          throw new Error("Wallet account or network changed during authentication.");
        }
        // These are read-only account/chain queries, not the wallet prompt.
        // Bound a provider that stops answering reads without pretending a
        // pending connect/signMessage request can be canceled by a timer.
        const [accounts, liveChain] = await readWalletIdentity(
          Promise.all([connector.getAccounts(), connector.getChainId()]),
        );
        if (!stillCurrent() || accounts[0]?.toLowerCase() !== selectedAddress.toLowerCase()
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
        onSignatureRequest: () => {
          signingIdentity.current = { uid: connector.uid, address: selectedAddress, chainId: selectedChainId };
          setPromptDelayed(false);
          updatePhase("signature");
        },
        requestSignature: requireFreshGesture ? (sign) => {
          if (navigator.userActivation?.isActive !== false) return sign();
          return new Promise<string>((resolve, reject) => {
            updatePhase("ready");
            signatureGesture.current = {
              start: () => {
                signatureGesture.current = null;
                const current = getAccount(wagmiConfig);
                if (!stillCurrent() || current.connector?.uid !== connector.uid ||
                    current.address?.toLowerCase() !== selectedAddress.toLowerCase() || current.chainId !== selectedChainId) {
                  reject(new Error("Wallet account or network changed during authentication."));
                  return;
                }
                // Invoke the prepared request directly in this click handler.
                // The SIWE helper checks expiry again before touching the wallet.
                try { resolve(sign()); } catch (error) { reject(error); }
              },
              cancel: () => reject(new Error("Wallet sign-in canceled.")),
            };
          });
        } : undefined,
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
            updatePhase("verifying");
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
    [queryClient, updatePhase],
  );

  const connect = useCallback(
    async (connector: (typeof connectors)[number]) => {
      if (phaseRef.current !== "idle") return;
      const release = acquireWalletAttempt();
      if (!release) { setMessage("A wallet request is already pending. Finish it in your wallet first."); return; }
      const attemptId = ++authAttemptRef.current;
      setAttemptAbandoned(false);
      setPromptDelayed(false);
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
          updatePhase("connecting");
          const result = await connectAsync({ connector });
          selectedAddress = result.accounts[0];
          selectedChainId = result.chainId;
        }

        if (attemptId !== authAttemptRef.current) return;
        if (!selectedAddress || !selectedChainId)
          throw new Error("The wallet did not provide an account.");
        const isCoinbase = /coinbase/i.test(connector.id + " " + getWalletConnectorLabel(connector, coinbaseProviderDetected));
        if (isCoinbase && !sameConnector) return; // A separate Sign in tap starts SIWE.
        updatePhase("preparing");
        await authenticateConnectedWallet(
          connector,
          selectedAddress,
          selectedChainId,
          attemptId,
          isCoinbase,
        );
      } catch (error) {
        if (attemptId === authAttemptRef.current) setMessage(walletErrorMessage(error));
      } finally {
        signingIdentity.current = null;
        signatureGesture.current = null;
        release();
        if (mounted.current) {
          setAttemptAbandoned(false);
          setPromptDelayed(false);
          updatePhase("idle");
        }
      }
    },
    [
      activeConnector,
      address,
      authenticateConnectedWallet,
      chainId,
      coinbaseProviderDetected,
      connectAsync,
      isConnected,
      updatePhase,
    ],
  );

  const openWalletChooser = useCallback(() => {
    if (phaseRef.current === "idle") setMessage("");
    setOpen(true);
  }, []);
  const closeWalletChooser = () => {
    const step = phaseRef.current;
    if (step !== "verifying" && step !== "disconnecting") {
      authAttemptRef.current++;
      signingIdentity.current = null;
      signatureGesture.current?.cancel();
      signatureGesture.current = null;
      if (step !== "idle") setAttemptAbandoned(true);
    }
    // Once the verification POST has started, hiding the dialog does not
    // cancel it. The existing cookie lock and profile readback finish first.
    setOpen(false);
  };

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
      trigger?.focus({ preventScroll: true });
    };
  }, [open]);

  const disconnectWallet = async () => {
    if (phaseRef.current !== "idle") return;
    updatePhase("disconnecting");
    try {
      await logoutWallet();
    } finally {
      try { if (isConnected) await disconnectAsync(); }
      finally { if (mounted.current) updatePhase("idle"); }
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
  // An authenticated NEXI session is not proof of an attached wallet provider.
  // Conversely provider discovery or attachment never grants protected access.
  const sessionWithoutProvider = !isConnected && sessionQuery.data?.chainId === walletChain.id
    ? sessionWalletAddress : undefined;
  const phaseLabel = attemptAbandoned ? "Wallet request pending"
    : phase === "connecting" ? "Connecting wallet"
      : phase === "ready" ? "Ready to sign in"
      : phase === "preparing" ? "Preparing sign-in"
        : phase === "signature" ? "Approve in wallet"
          : phase === "verifying" ? "Checking sign-in" : "Signing out";
  const compactPhaseLabel = attemptAbandoned ? "Wallet pending"
    : phase === "connecting" ? "Connecting…" : phase === "signature" ? "Check wallet"
      : phase === "disconnecting" ? "Signing out…" : "Signing in…";
  const canHide = phase === "verifying" || phase === "disconnecting";
  const pendingHelp = attemptAbandoned
    ? "NEXI stopped this sign-in. Close or reject the old request in your wallet before trying again. If it stays stuck, close the wallet prompt, then reopen this NEXI tab."
    : phase === "signature" || phase === "connecting"
      ? promptDelayed
        ? "Check your wallet for an open request. If no prompt appeared, allow pop-ups for NEXI and return here. Cancel sign-in before retrying; an unresolved wallet request cannot be restarted here."
        : phase === "signature" ? "Open your wallet and approve the sign-in message to continue." : "Open or unlock your wallet to allow the connection."
      : phase === "verifying" ? "NEXI is checking your signature and account. You can hide this panel while it finishes."
        : phase === "ready" ? "Tap Open wallet to continue with the prepared sign-in request."
          : phase === "preparing" ? "Getting a fresh sign-in request." : "Ending your NEXI session.";

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => { if (open) closeWalletChooser(); else openWalletChooser(); }}
        aria-busy={busy || undefined}
        aria-label={busy ? phaseLabel + ", open wallet status" : verifiedWalletAddress ? "Choose wallet, connected " + verifiedWalletAddress : sessionWithoutProvider ? "Signed in to NEXI, open wallet options" : "Choose wallet"}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={compact ? "nexi-wallet-connect-compact inline-flex min-h-11 w-full max-[359px]:w-11 items-center justify-center gap-2 max-[359px]:gap-0 rounded-xl border border-violet-300/25 bg-[#2A1742] px-3 max-[359px]:px-0 text-sm font-semibold text-[#F8F6FF] transition hover:border-violet-300/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]" : "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-violet-300/25 bg-[#2A1742] px-3 text-sm font-semibold text-[#F8F6FF] transition hover:border-violet-300/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]"}
      >
        {busy ? <LoaderCircle size={17} className="shrink-0 motion-safe:animate-spin" aria-hidden="true" /> : <Wallet size={17} className="shrink-0" aria-hidden="true" />}
        <span className={compact ? "max-[359px]:sr-only" : undefined}>{busy ? compactPhaseLabel : verifiedWalletAddress ? truncateAddress(verifiedWalletAddress) : sessionWithoutProvider ? "Signed in" : isConnected && address ? "Sign in" : "Connect"}</span>
      </button>

      <dialog
            ref={chooserRef}
            onCancel={(event) => {
              event.preventDefault();
              closeWalletChooser();
            }}
            className="nexi-wallet-chooser fixed m-0 max-w-none rounded-2xl border border-violet-300/25 bg-[#0B0A0E] p-3 shadow-2xl backdrop:bg-black/55"
            aria-label="Choose an Ethereum wallet"
          >
            <div className="flex shrink-0 items-start justify-between gap-3 px-1 pb-2">
              <div>
                <p className="text-sm font-semibold text-white">
                  Choose an Ethereum wallet
                </p>
              </div>
              <button
                type="button"
                ref={closeChooserRef}
                onClick={closeWalletChooser}
                className="min-h-11 min-w-11 rounded-lg text-[#8C8299] hover:bg-[#171022] hover:text-white"
                aria-label={canHide ? "Hide wallet status" : busy ? "Cancel wallet sign-in" : "Close wallet chooser"}
              >
                ×
              </button>
            </div>

            {sessionWithoutProvider && <p className="mb-2 rounded-lg border border-violet-300/20 px-3 py-2 text-sm text-[var(--nexi-text-secondary)]" role="status">
              Signed in to NEXI. Connect the wallet again when you need it.
            </p>}
            {busy && <div className="mb-2 rounded-lg border border-violet-300/20 px-3 py-2 text-sm leading-5" role="status">
              <p className="font-semibold text-white">{phaseLabel}</p>
              <p className="mt-1 text-[var(--nexi-text-secondary)]">{pendingHelp}</p>
            </div>}
            {phase === "ready" && !attemptAbandoned && <button type="button"
              onClick={() => signatureGesture.current?.start()}
              className="mb-2 min-h-11 w-full rounded-lg bg-[var(--nexi-surface-active)] px-3 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2">
              Open wallet
            </button>}
            {busy && !canHide && !attemptAbandoned && <button type="button" onClick={closeWalletChooser}
              className="mb-2 min-h-11 w-full rounded-lg border border-violet-300/20 px-3 text-sm font-semibold text-violet-200 focus-visible:outline focus-visible:outline-2">
              Cancel sign-in
            </button>}
            <div className="shrink-0 space-y-1">
              {walletOptions.map((connector) => {
                const connected =
                  activeConnector?.uid === connector.uid && isConnected;
                return (
                  <button
                    type="button"
                    key={connector.uid}
                    onClick={() => void connect(connector)}
                    disabled={busy || (connected && Boolean(verifiedWalletAddress))}
                    className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-violet-300/15 px-3 py-1.5 text-left text-sm text-[#F8F6FF] transition hover:bg-[#2A1742] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF] disabled:opacity-60"
                  >
                    <span className="min-w-0 flex-1 break-words">
                      {getWalletConnectorLabel(
                        connector,
                        coinbaseProviderDetected,
                      )}
                    </span>
                    {connected ? (
                      <span className="min-w-0 break-words text-right text-xs font-semibold text-[var(--nexi-cyan)]">
                        {verifiedWalletAddress ? "Signed in" : chainId === walletChain.id ? "Sign in" : "Ethereum required"}
                      </span>
                    ) : <ChevronRight size={16} className="shrink-0 text-[var(--nexi-text-secondary)]" aria-hidden="true" />}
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

            {(verifiedWalletAddress || sessionWithoutProvider) && (
              <button type="button" onClick={() => void disconnectWallet()} disabled={busy}
                className="mt-2 min-h-11 w-full shrink-0 rounded-xl border border-rose-300/20 px-3 text-sm font-semibold text-rose-200 hover:bg-rose-300/5 disabled:opacity-50">
                {isConnected ? "Disconnect wallet" : "Sign out of NEXI"}
              </button>
            )}

            {message && (
              <p
                className="mt-2 shrink-0 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-[#FFB6C2]"
                role="alert"
              >
                {message}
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
