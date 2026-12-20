import assert from "node:assert/strict";
import { test } from "node:test";
import { acquireWalletAttempt, assertWalletProfileIdentity, completeWalletSiwe } from "../../../frontend/app/lib/wallet-siwe.ts";

const address = "0xAbCd000000000000000000000000000000001234";
const connector = { uid: "coinbase-eip6963" };
const origin = "https://www.nexitrading.app";
const issuedAt = new Date().toISOString();
const expiresAt = new Date(Date.now() + 300_000).toISOString();
const challenge = {
  message: [
    origin + " wants you to sign in with your Ethereum account:",
    address, "", "Sign in to NEXI.", "",
    "URI: " + origin, "Version: 1", "Chain ID: 1", "Nonce: nExI20261219",
    "Issued At: " + issuedAt, "Expiration Time: " + expiresAt,
  ].join("\n"),
  chainId: 1,
};
const scope = { origin, assertCurrent: () => {} };

function client(overrides = {}) {
  return {
    account: { address },
    chain: { id: 1 },
    signMessage: async ({ account, message }) => {
      assert.equal(account, address);
      assert.equal(message, challenge.message);
      return "signature";
    },
    ...overrides,
  };
}

test("SIWE requests, signs with the selected connector and account, then verifies in order", async () => {
  const calls = [];
  const session = await completeWalletSiwe({
    ...scope,
    connector,
    address,
    chainId: 1,
    referralCode: "REF",
    onSignatureRequest: () => calls.push(["prompt"]),
    requestChallenge: async (requestedAddress, chainId) => {
      calls.push(["challenge", requestedAddress, chainId]);
      return challenge;
    },
    getWalletClient: async (parameters) => {
      calls.push(["client", parameters]);
      return client({
        signMessage: async (input) => {
          calls.push(["sign", input]);
          return "signature";
        },
      });
    },
    verifyChallenge: async (...args) => {
      calls.push(["verify", ...args]);
      return { access_token: "test" };
    },
  });

  assert.deepEqual(session, { access_token: "test" });
  assert.deepEqual(
    calls.map(([name]) => name),
    ["challenge", "client", "prompt", "sign", "verify"],
  );
  assert.equal(calls[0][1], address);
  assert.equal(calls[0][2], 1);
  assert.deepEqual(calls[1][1], {
    connector,
    account: address,
    chainId: 1,
    assertChainId: true,
  });
  assert.deepEqual(calls[3][1], {
    account: address,
    message: challenge.message,
  });
  assert.deepEqual(calls[4].slice(1), [challenge.message, "signature", "REF"]);
});

test("SIWE rejects a challenge for a different chain before opening a signing request", async () => {
  let signed = false;

  await assert.rejects(
    completeWalletSiwe({
      ...scope,
      connector,
      address,
      chainId: 1,
      referralCode: null,
      requestChallenge: async () => ({ ...challenge, chainId: 8453 }),
      getWalletClient: async () =>
        client({
          signMessage: async () => {
            signed = true;
            return "signature";
          },
        }),
      verifyChallenge: async () => ({ ok: true }),
    }),
    /challenge chain does not match/,
  );

  assert.equal(signed, false);
});

test("SIWE refuses a connector client whose account or chain changed", async () => {
  await assert.rejects(
    completeWalletSiwe({
      ...scope,
      connector,
      address,
      chainId: 1,
      referralCode: null,
      requestChallenge: async () => challenge,
      getWalletClient: async () =>
        client({
          account: { address: "0x0000000000000000000000000000000000000001" },
        }),
      verifyChallenge: async () => ({ ok: true }),
    }),
    /account or network changed/,
  );
});

test("SIWE does not verify after wallet signing is rejected", async () => {
  let verified = false;

  await assert.rejects(
    completeWalletSiwe({
      ...scope,
      connector,
      address,
      chainId: 1,
      referralCode: null,
      requestChallenge: async () => challenge,
      getWalletClient: async () =>
        client({
          signMessage: async () => {
            throw new Error("User rejected request");
          },
        }),
      verifyChallenge: async () => {
        verified = true;
        return { ok: true };
      },
    }),
    /User rejected request/,
  );

  assert.equal(verified, false);
});

test("SIWE propagates backend verification failure without yielding a session", async () => {
  await assert.rejects(
    completeWalletSiwe({
      ...scope,
      connector,
      address,
      chainId: 1,
      referralCode: null,
      requestChallenge: async () => challenge,
      getWalletClient: async () => client(),
      verifyChallenge: async () => {
        throw new Error("Invalid SIWE signature");
      },
    }),
    /Invalid SIWE signature/,
  );
});

test("SIWE will not prompt for another origin, account, expired challenge, or embedded wrong chain", async () => {
  for (const message of [
    challenge.message.replaceAll(origin, "https://different.example"),
    challenge.message.replace(address, "0x0000000000000000000000000000000000000001"),
    challenge.message.replace(expiresAt, "2024-12-01T00:00:00.000Z"),
    challenge.message.replace("Chain ID: 1", "Chain ID: 8453"),
  ]) {
    await assert.rejects(completeWalletSiwe({
      ...scope, connector, address, chainId: 1, referralCode: null,
      requestChallenge: async () => ({ message, chainId: 1 }),
      getWalletClient: async () => assert.fail("must not open wallet"),
      verifyChallenge: async () => assert.fail("must not verify"),
    }), /invalid or expired/);
  }
});

test("a canceled activation follow-up opens no wallet request and sends no verification", async () => {
  await assert.rejects(completeWalletSiwe({
    ...scope, connector, address, chainId: 1, referralCode: null,
    requestChallenge: async () => challenge,
    getWalletClient: async () => client({ signMessage: async () => assert.fail("must wait for a fresh tap") }),
    onSignatureRequest: () => assert.fail("no prompt started"),
    requestSignature: async () => { throw new Error("Wallet sign-in canceled."); },
    verifyChallenge: async () => assert.fail("must not verify"),
  }), /sign-in canceled/);
});

test("switching accounts while the wallet prompt is open stops server verification", async () => {
  let switched = false;
  await assert.rejects(completeWalletSiwe({
    ...scope, connector, address, chainId: 1, referralCode: null,
    assertCurrent: () => { if (switched) throw new Error("wallet account changed"); },
    requestChallenge: async () => challenge,
    getWalletClient: async () => client({ signMessage: async () => { switched = true; return "signature"; } }),
    verifyChallenge: async () => assert.fail("must not verify after the switch"),
  }), /wallet account changed/);
});

test("profile checks the verified public code, wallet and network, not an internal UUID", () => {
  const profile = { id: "123456", walletAddress: address.toLowerCase(), chainId: 1 };
  assert.doesNotThrow(() => assertWalletProfileIdentity("123456", profile, address, 1));
  assert.throws(() => assertWalletProfileIdentity("7e50e6d4-abcd-4a87-968f-3979c1234567", profile, address, 1), /did not match/);
  assert.throws(() => assertWalletProfileIdentity("123456", profile, address, 8453), /did not match/);
  assert.throws(() => assertWalletProfileIdentity("123456", profile, "0x0000000000000000000000000000000000000001", 1), /did not match/);
});

test("a second control cannot start another wallet prompt while one is active", () => {
  const release = acquireWalletAttempt();
  assert.equal(typeof release, "function");
  assert.equal(acquireWalletAttempt(), null);
  release();
  const next = acquireWalletAttempt();
  assert.equal(typeof next, "function");
  next();
});
