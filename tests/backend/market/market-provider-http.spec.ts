import { requestMarketProvider } from "../../../backend/src/market/market-provider-http";

describe('requestMarketProvider', () => {
  const originalFetch = global.fetch;

  beforeEach(() => jest.useFakeTimers());

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  it('aborts a provider request at its configured timeout and clears the timer', async () => {
    global.fetch = jest.fn((_input: string | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) return reject(new Error('Expected a bounded request signal'));
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    })) as typeof fetch;

    const request = requestMarketProvider(
      'https://market.invalid/quote',
      {},
      25,
      (response) => response.json(),
    );
    const assertion = expect(request).rejects.toMatchObject({ name: 'AbortError' });
    await jest.advanceTimersByTimeAsync(25);

    await assertion;
    expect(jest.getTimerCount()).toBe(0);
  });

  it('forwards caller cancellation without changing the original AbortError contract', async () => {
    const caller = new AbortController();
    global.fetch = jest.fn((_input: string | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) return reject(new Error('Expected the combined request signal'));
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    })) as typeof fetch;

    const request = requestMarketProvider(
      'https://market.invalid/quote',
      { signal: caller.signal },
      1_000,
      (response) => response.json(),
    );
    const assertion = expect(request).rejects.toMatchObject({ name: 'AbortError' });
    caller.abort();

    await assertion;
    expect(jest.getTimerCount()).toBe(0);
  });

  it('keeps the configured timeout active until a delayed response body is consumed', async () => {
    let bodyStarted!: () => void;
    const bodyReading = new Promise<void>((resolve) => { bodyStarted = resolve; });
    global.fetch = jest.fn((_input: string | URL, init?: RequestInit) => {
      const signal = init?.signal;
      if (!signal) throw new Error('Expected a bounded response signal');
      const response = {
        ok: true,
        status: 200,
        json: () => new Promise((_resolve, reject) => {
          bodyStarted();
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        }),
      } as unknown as Response;
      return Promise.resolve(response);
    }) as typeof fetch;

    const request = requestMarketProvider(
      'https://market.invalid/quote',
      {},
      25,
      (response) => response.json(),
    );
    const assertion = expect(request).rejects.toMatchObject({ name: 'AbortError' });
    await bodyReading;
    expect(jest.getTimerCount()).toBe(1);
    await jest.advanceTimersByTimeAsync(25);

    await assertion;
    expect(jest.getTimerCount()).toBe(0);
  });

  it('forwards caller cancellation while a delayed response body is being consumed', async () => {
    const caller = new AbortController();
    let bodyStarted!: () => void;
    const bodyReading = new Promise<void>((resolve) => { bodyStarted = resolve; });
    global.fetch = jest.fn((_input: string | URL, init?: RequestInit) => {
      const signal = init?.signal;
      if (!signal) throw new Error('Expected the combined response signal');
      const response = {
        ok: true,
        status: 200,
        json: () => new Promise((_resolve, reject) => {
          bodyStarted();
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        }),
      } as unknown as Response;
      return Promise.resolve(response);
    }) as typeof fetch;

    const request = requestMarketProvider(
      'https://market.invalid/quote',
      { signal: caller.signal },
      1_000,
      (response) => response.json(),
    );
    const assertion = expect(request).rejects.toMatchObject({ name: 'AbortError' });
    await bodyReading;
    caller.abort();

    await assertion;
    expect(jest.getTimerCount()).toBe(0);
  });
});
