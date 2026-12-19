import { BinaryService } from "../../../backend/src/binary/binary.service";

describe("Binary accepted-terms readback", () => {
  const position = {
    id: "position-1",
    userId: "owner-1",
    pair: "ETH/USDT",
    side: "CALL",
    stake: "12.5",
    durationSeconds: 60,
    configurationVersion: 4,
    state: "ACTIVE",
    entryPrice: "3200",
    expiresAt: "2026-12-09T12:01:00.000Z",
  };

  function makeSqlite(rows: any[] = [position]) {
    const acceptedVersion = {
      pair: "ETH/USDT",
      durationSeconds: 60,
      version: 4,
      payoutRate: "0.80",
      minStake: "1",
      maxStake: "100",
      settlementDelaySeconds: 12,
    };
    const currentPolicy = {
      pair: "ETH/USDT",
      durationSeconds: 60,
      version: 5,
      payoutRate: "0.95",
      minStake: "2",
      maxStake: "90",
      settlementDelaySeconds: 30,
    };
    const d1 = {
      listBinaryPositions: jest.fn().mockResolvedValue(rows),
      getBinaryConfigurationsByVersions: jest.fn(async (keys: Array<{ pair: string; durationSeconds: number; version: number }>) =>
        keys.map((key) => key.version === acceptedVersion.version ? acceptedVersion : currentPolicy),
      ),
      listBinaryConfigurations: jest.fn().mockResolvedValue([currentPolicy]),
    };

    return { d1, acceptedVersion };
  }

  function makeService(d1: ReturnType<typeof makeSqlite>["d1"]) {
    return new BinaryService(
      {} as never,
      {} as never,
      {} as never,
      d1 as never,
    );
  }

  it.each([false, true])("returns exact terms immediately on opening (replay=%s)", async (replay) => {
    const { d1, acceptedVersion } = makeSqlite();
    const gateway = {
      ...d1,
      getBinaryPositionForIntent: jest.fn().mockResolvedValue(replay ? position : null),
      getActiveMarketPair: jest.fn().mockResolvedValue({ symbol: position.pair, quoteAsset: "USDT" }),
      getBinaryConfiguration: jest.fn().mockResolvedValue({ ...acceptedVersion, enabled: true, payoutRate: "0.95" }),
      openBinaryPosition: jest.fn().mockResolvedValue(position),
    };
    const emitPositionUpdate = jest.fn();
    const service = new BinaryService({ user: { findUnique: jest.fn().mockResolvedValue(null) } } as never,
      { emitPositionUpdate } as never, {} as never, gateway as never);
    jest.spyOn(service as any, "isBinaryPairAvailable").mockReturnValue(true);
    jest.spyOn(service as any, "getApprovedSettlementQuote").mockResolvedValue({ price: "3200" });
    const readback = await service.openPosition(position.userId, {
      pair: position.pair, side: "CALL", stake: position.stake, durationSeconds: 60,
      configurationVersion: 4, idempotencyKey: "accepted-terms-original-intent",
    });
    expect(readback.acceptedTerms?.payoutRate).toBe("0.80");
    expect(Boolean(readback.replayed)).toBe(replay);
    expect(gateway.openBinaryPosition).toHaveBeenCalledTimes(replay ? 0 : 1);
    if (replay) expect(emitPositionUpdate).not.toHaveBeenCalled();
    else expect(emitPositionUpdate).toHaveBeenCalledWith(position.userId, {
      event: "binary.position.opened", position: readback,
    });
  });

  it("uses the accepted version after the current policy advances", async () => {
    const { d1, acceptedVersion } = makeSqlite();
    const [readback] = await makeService(d1).getCurrentPositions("owner-1");

    expect(d1.getBinaryConfigurationsByVersions).toHaveBeenCalledWith([
      { pair: "ETH/USDT", durationSeconds: 60, version: 4 },
    ]);
    expect(d1.listBinaryConfigurations).not.toHaveBeenCalled();
    expect(readback.acceptedTerms).toEqual({
      pair: acceptedVersion.pair,
      durationSeconds: acceptedVersion.durationSeconds,
      configurationVersion: acceptedVersion.version,
      payoutRate: acceptedVersion.payoutRate,
      minStake: acceptedVersion.minStake,
      maxStake: acceptedVersion.maxStake,
      settlementDelaySeconds: acceptedVersion.settlementDelaySeconds,
    });
  });

  it("preserves the position with unavailable terms when exact history is missing", async () => {
    const { d1 } = makeSqlite();
    d1.getBinaryConfigurationsByVersions.mockResolvedValue([]);
    const positions = await makeService(d1).getCurrentPositions("owner-1");

    expect(positions).toHaveLength(1);
    expect(positions[0].acceptedTerms).toBeNull();
    expect(d1.getBinaryConfigurationsByVersions).toHaveBeenCalledWith([
      { pair: "ETH/USDT", durationSeconds: 60, version: 4 },
    ]);
  });

  it("batches repeated accepted versions once for Current and History", async () => {
    const repeated = { ...position, id: "position-2" };
    for (const [state, method] of [["ACTIVE", "getCurrentPositions"], ["WIN", "getHistory"]] as const) {
      const { d1 } = makeSqlite([position, repeated].map((row) => ({ ...row, state })));
      const result = await (makeService(d1) as any)[method]("owner-1");
      expect(result).toHaveLength(2);
      expect(d1.getBinaryConfigurationsByVersions).toHaveBeenCalledTimes(1);
      expect(d1.getBinaryConfigurationsByVersions).toHaveBeenCalledWith([
        { pair: "ETH/USDT", durationSeconds: 60, version: 4 },
      ]);
      expect(result.every((row: any) => row.acceptedTerms?.configurationVersion === 4)).toBe(true);
    }
  });
});
