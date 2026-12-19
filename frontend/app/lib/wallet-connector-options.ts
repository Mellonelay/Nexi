export type WalletConnectorOption = {
  id: string;
  uid: string;
  name: string;
  type: string;
};

function walletKey(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ");
}

function walletPriority(name: string, id: string) {
  const value = walletKey(`${name} ${id}`);
  if (value.includes("metamask")) return 10;
  if (value.includes("trust")) return 20;
  if (value.includes("base")) return 40;
  if (value.includes("coinbase")) return 50;
  if (value.includes("rabby")) return 60;
  if (value.includes("brave")) return 70;
  if (value.trim() === "injected") return 900;
  return 100;
}

export function isCoinbaseInjectedProvider(provider: unknown): boolean {
  if (!provider || typeof provider !== "object") return false;
  // Label the actual generic connector, not another provider in a mixed
  // extension array. Named EIP-6963 discovery handles those independently.
  return (provider as { isCoinbaseWallet?: boolean }).isCoinbaseWallet === true;
}

export function getWalletConnectorOptions<T extends WalletConnectorOption>(
  connectors: readonly T[],
  coinbaseProviderDetected = false,
  activeUid?: string,
): T[] {
  const hasNamedInjected = connectors.some(
    (connector) =>
      connector.type === "injected" && walletKey(connector.name) !== "injected",
  );
  const nativeCoinbase = connectors.find((connector) =>
    connector.type === "injected" && walletKey(connector.name).includes("coinbase"));
  const hasNativeCoinbase = Boolean(nativeCoinbase) || (coinbaseProviderDetected &&
    connectors.some((connector) => connector.type === "injected" && walletKey(connector.name) === "injected"));
  const seenUids = new Set<string>();

  return [...connectors]
    .sort(
      (a, b) =>
        walletPriority(a.name, a.id) - walletPriority(b.name, b.id) ||
        a.name.localeCompare(b.name) ||
        a.uid.localeCompare(b.uid),
    )
    .filter((connector) => {
      if (seenUids.has(connector.uid)) return false;
      seenUids.add(connector.uid);
      if (connector.uid === activeUid) return true;
      const name = walletKey(connector.name);
      if (hasNativeCoinbase && connector.type !== "injected" && name.includes("coinbase")) return false;
      if (connector.type !== "injected" || name !== "injected") return true;
      return coinbaseProviderDetected ? !nativeCoinbase : !hasNamedInjected;
    });
}

export function getWalletConnectorLabel(
  connector: WalletConnectorOption,
  coinbaseProviderDetected = false,
): string {
  if (
    coinbaseProviderDetected &&
    connector.type === "injected" &&
    walletKey(connector.name) === "injected"
  ) {
    return "Coinbase Wallet";
  }
  return connector.name;
}
