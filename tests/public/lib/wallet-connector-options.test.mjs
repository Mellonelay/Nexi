import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getWalletConnectorLabel,
  getWalletConnectorOptions,
  isCoinbaseInjectedProvider,
} from "../../../frontend/app/lib/wallet-connector-options.ts";

const connector = (uid, name, id = "injected", type = "injected") => ({
  uid,
  name,
  id,
  type,
});

test("wallet chooser prefers a discovered Coinbase provider over a second SDK popup", () => {
  const coinbaseSdk = connector(
    "coinbase-sdk",
    "Coinbase Wallet",
    "coinbaseWallet",
    "coinbaseWallet",
  );
  const coinbaseExtension = connector(
    "eip6963-coinbase",
    "Coinbase Wallet",
    "injected",
    "injected",
  );
  const metamask = connector("metamask", "MetaMask", "injected");

  assert.deepEqual(
    getWalletConnectorOptions([coinbaseSdk, coinbaseExtension, metamask]),
    [metamask, coinbaseExtension],
  );
});

test("wallet chooser uses the native connection when Coinbase is the actual generic provider", () => {
  const coinbaseSdk = connector(
    "coinbase-sdk",
    "Coinbase Wallet",
    "coinbaseWallet",
    "coinbaseWallet",
  );
  const injected = connector("injected-fallback", "Injected");

  assert.deepEqual(getWalletConnectorOptions([coinbaseSdk, injected], true), [
    injected,
  ]);
});

test("wallet chooser keeps the injected Coinbase fallback when the SDK is absent", () => {
  const injected = connector("injected-fallback", "Injected");
  assert.deepEqual(getWalletConnectorOptions([injected], true), [injected]);
  assert.equal(getWalletConnectorLabel(injected, true), "Coinbase Wallet");
});

test("Coinbase provider detection does not mislabel a mixed legacy provider as Coinbase", () => {
  assert.equal(isCoinbaseInjectedProvider({ isCoinbaseWallet: true }), true);
  assert.equal(
    isCoinbaseInjectedProvider({
      providers: [{ isCoinbaseWallet: true }],
    }),
    false,
  );
  assert.equal(isCoinbaseInjectedProvider({ isMetaMask: true }), false);
});

test("wallet chooser removes only duplicate connector instances and generic injected fallback", () => {
  const named = connector("coinbase-extension", "Coinbase Wallet", "injected");
  const generic = connector("injected-fallback", "Injected");
  const duplicateUid = { ...named, name: "Coinbase" };
  const metamask = connector("metamask", "MetaMask", "injected");

  assert.deepEqual(
    getWalletConnectorOptions([generic, named, duplicateUid, metamask]).map(
      ({ uid }) => uid,
    ),
    ["metamask", "coinbase-extension"],
  );
});

test("wallet chooser preserves named EIP-6963 providers", () => {
  const names = [
    "MetaMask",
    "Trust Wallet",
    "Rabby Wallet",
    "Brave Wallet",
    "Other EVM Wallet",
  ];
  const providers = names.map((name) => connector(name, name));

  assert.deepEqual(
    getWalletConnectorOptions(providers).map(({ name }) => name),
    names,
  );
});

test("chooser keeps an already-connected SDK option so canceled signatures can retry on it", () => {
  const sdk = connector("sdk", "Coinbase Wallet", "coinbaseWallet", "coinbaseWallet");
  const native = connector("native", "Coinbase Wallet");
  assert.deepEqual(getWalletConnectorOptions([sdk, native], false, "sdk").map(x => x.uid).sort(), ["native", "sdk"]);
  assert.deepEqual(getWalletConnectorOptions([sdk]), [sdk]);
});
