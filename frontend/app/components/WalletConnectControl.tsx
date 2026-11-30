"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAccount, useConnect, useDisconnect } from "wagmi";
import { getWalletClient } from "wagmi/actions";
import type { Address } from "viem";
import axios from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Wallet } from "lucide-react";
import {
  captureReferralCode,
  clearReferralCode,
  clearWalletSession,
  loadCurrentUser,
  logoutWallet,
  requestWalletChallenge,
  sessionPrincipalId,
  setWalletSession,
  verifyWalletChallenge,
} from "../lib/wallet-auth";
import { hasAuthSession, getSessionGeneration } from "../lib/auth-session";
import {
  config as wagmiConfig,
  walletChain,
} from "../lib/wagmi";
import {
  getWalletConnectorLabel,
  getWalletConnectorOptions,
  isCoinbaseInjectedProvider,
} from "../lib/wallet-connector-options";
import { completeWalletSiwe } from "../lib/wallet-siwe";

function truncateAddress(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}
function walletErrorMessage(error: unknown) {
  if (axios.isAxiosError(error))
    return "Wallet verification failed. Check your wallet connection and try again.";
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/tab is not active|not active/i.test(message))
    return "Open the wallet, approve the request, then retry.";
  if (/user rejected|rejected the request|denied/i.test(message))
    return "Wallet request was rejected. Approve the connection to continue.";
  if (
    /unsupported chain|switch chain|chain not configured|wallet network/i.test(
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
    () => getWalletConnectorOptions(connectors, coinbaseProviderDetected),
    [connectors, coinbaseProviderDetected],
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
    const addressChanged = Boolean(
      address &&
      previousAddress.current &&
      previousAddress.current.toLowerCase() !== address.toLowerCase(),
    );
    const chainChanged = Boolean(
      chainId && previousChainId.current && previousChainId.current !== chainId,
    );
    const disconnected = !isConnected && Boolean(previousAddress.current);
    if (addressChanged || chainChanged || disconnected) {
      // The shared session event owner cancels and removes private user and
      // wallet queries after the principal changes.
      clearWalletSession();
    }
    previousAddress.current = address ?? null;
    previousChainId.current = chainId ?? null;
  }, [address, chainId, isConnected, queryClient]);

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
    ) => {
      const verified = await completeWalletSiwe<
        (typeof connectors)[number],
        Awaited<ReturnType<typeof verifyWalletChallenge>>
      >({
        connector,
        address: selectedAddress,
        chainId: selectedChainId,
        referralCode: captureReferralCode(),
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
          verifyWalletChallenge(message, signature, referralCode),
      });
      setWalletSession(verified);
      clearReferralCode();
      await queryClient.invalidateQueries({ queryKey: ["user", "me"] });
      setOpen(false);
      setMessage("Connected");
    },
    [queryClient],
  );

  const connect = useCallback(
    async (connector: (typeof connectors)[number]) => {
      if (busy) return;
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
        );
      } catch (error) {
        setMessage(walletErrorMessage(error));
      } finally {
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
      await disconnectAsync();
      setBusy(false);
    }
  };

  const sessionWalletAddress = !sessionQuery.isError && generation === getSessionGeneration() ? sessionQuery.data?.walletAddress : undefined;
  const verifiedWalletAddress = isConnected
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
        onClick={() => (open ? setOpen(false) : openWalletChooser())}
        disabled={busy}
        aria-label={verifiedWalletAddress ? "Choose wallet, connected " + verifiedWalletAddress : "Choose wallet"}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={compact ? "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-violet-300/25 bg-[#2A1742] px-3 text-sm font-semibold text-[#F8F6FF] transition hover:border-violet-300/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]" : "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-violet-300/25 bg-[#2A1742] px-3 text-sm font-semibold text-[#F8F6FF] transition hover:border-violet-300/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]"}
      >
        {busy ? "Connecting…" : <><Wallet size={17} aria-hidden="true" />{verifiedWalletAddress ? truncateAddress(verifiedWalletAddress) : isConnected && address ? "Verify wallet" : "Connect"}</>}
      </button>

      <dialog
            ref={chooserRef}
            onCancel={(event) => {
              event.preventDefault();
              setOpen(false);
            }}
            className="fixed inset-x-3 bottom-[calc(8px+env(safe-area-inset-bottom))] m-0 max-h-[calc(min(100dvh,var(--nexi-visible-viewport-height,100dvh))-16px-env(safe-area-inset-bottom))] max-w-none flex flex-col overflow-hidden rounded-2xl border border-violet-300/25 bg-[#0B0A0E] p-3 shadow-2xl backdrop:bg-black/55 sm:inset-x-auto sm:right-4 sm:top-16 sm:bottom-auto sm:w-80 sm:max-h-[min(70dvh,520px)]"
            aria-label="Choose an Ethereum wallet"
          >
            <div className="flex items-start justify-between gap-3 px-1 pb-2">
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
                onClick={() => setOpen(false)}
                className="min-h-11 min-w-11 rounded-lg text-[#8C8299] hover:bg-[#171022] hover:text-white"
                aria-label="Close wallet chooser"
              >
                ×
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pr-1">
              {walletOptions.map((connector) => {
                const connected =
                  activeConnector?.uid === connector.uid && isConnected;
                return (
                  <button
                    type="button"
                    key={connector.uid}
                    onClick={() => void connect(connector)}
                    disabled={busy || connected}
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
                        Connected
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
                className="mt-2 min-h-11 w-full rounded-xl border border-rose-300/20 px-3 text-sm font-semibold text-rose-200 hover:bg-rose-300/5 disabled:opacity-50">
                Disconnect wallet
              </button>
            )}

            {(message || connectionError) && (
              <p
                className="mt-2 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-[#FFB6C2]"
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
