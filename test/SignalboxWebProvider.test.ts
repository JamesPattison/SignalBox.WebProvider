import { ErrorCode, ProviderEvents } from '@openfeature/web-sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contextFingerprint } from '../src/cache/contextFingerprint.js';
import { SignalboxWebProvider } from '../src/SignalboxWebProvider.js';
import type { SignalboxProviderOptions } from '../src/SignalboxProviderOptions.js';
import { AliceContext, BobContext, DemoClientKey, LocalApiUrl } from './fakes/Contexts.js';
import { FakeDocument } from './fakes/FakeDocument.js';
import { FakeEventStream } from './fakes/FakeEventStream.js';
import { FakeFetch } from './fakes/FakeFetch.js';
import { MemoryStorage } from './fakes/MemoryStorage.js';

/** The key of the boolean flag the tests read. */
const CheckoutFlagKey = 'new-checkout';

/** The poll interval the tests use, in milliseconds. */
const PollMs = 5_000;

/** An evaluate body serving `new-checkout` with the given value. */
function checkoutBody(value: boolean, version = 1): unknown {
  return { version, flags: { [CheckoutFlagKey]: { value, variant: value ? 'on' : 'off', reason: 'RULE_MATCH' } } };
}

/** The pieces one test drives the provider with. */
interface Rig {
  /** The fake network. */
  fake: FakeFetch;
  /** The fake localStorage. */
  storage: MemoryStorage;
  /** The fake document, for tab visibility. */
  document: FakeDocument;
  /** The provider under test. */
  provider: SignalboxWebProvider;
}

function rig(overrides: Partial<SignalboxProviderOptions> = {}, storage = new MemoryStorage()): Rig {
  const fake = new FakeFetch();
  const document = new FakeDocument();
  const provider = new SignalboxWebProvider({
    baseUrl: LocalApiUrl, clientKey: DemoClientKey, pollIntervalMs: PollMs, storage, fetch: fake.fetch, document, ...overrides,
  });
  return { fake, storage, document, provider };
}

/** Resolves `new-checkout` with default false. The context is static, so the provider ignores the one passed per call. */
function checkout(provider: SignalboxWebProvider): ReturnType<SignalboxWebProvider['resolveBooleanEvaluation']> {
  return provider.resolveBooleanEvaluation(CheckoutFlagKey, false);
}

/** Records how often each provider event fires. */
function recordEvents(provider: SignalboxWebProvider): { stale: number; ready: number; changed: string[][] } {
  const seen = { stale: 0, ready: 0, changed: [] as string[][] };
  provider.events.addHandler(ProviderEvents.Stale, () => { seen.stale += 1; });
  provider.events.addHandler(ProviderEvents.Ready, () => { seen.ready += 1; });
  provider.events.addHandler(ProviderEvents.ConfigurationChanged, (details) => { const keys: unknown = details?.flagsChanged; seen.changed.push(Array.isArray(keys) ? keys.map(String) : []); });
  return seen;
}

describe('SignalboxWebProvider', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  describe('constructor', () => {
    it('constructor_withEmptyClientKey_shouldThrowWithoutKeyInMessage', () => {
      // Arrange
      const options = { baseUrl: LocalApiUrl, clientKey: '' };

      // Act
      const create = (): SignalboxWebProvider => new SignalboxWebProvider(options);

      // Assert
      expect(create).toThrow(/clientKey/);
    });

    it('constructor_withBlankBaseUrl_shouldThrow', () => {
      // Arrange
      const options = { baseUrl: '  ', clientKey: DemoClientKey };

      // Act
      const create = (): SignalboxWebProvider => new SignalboxWebProvider(options);

      // Assert
      expect(create).toThrow(/baseUrl/);
    });

    it('constructor_withPollIntervalBelowOneSecond_shouldThrow', () => {
      // Arrange
      const options = { baseUrl: LocalApiUrl, clientKey: DemoClientKey, pollIntervalMs: 999 };

      // Act
      const create = (): SignalboxWebProvider => new SignalboxWebProvider(options);

      // Assert
      expect(create).toThrow(/pollIntervalMs/);
    });

    it('constructor_withInvalidOption_shouldNotEchoClientKey', () => {
      // Arrange
      const options = { baseUrl: LocalApiUrl, clientKey: DemoClientKey, pollIntervalMs: 1 };

      // Act
      const create = (): SignalboxWebProvider => new SignalboxWebProvider(options);

      // Assert
      expect(create).toThrow(expect.not.objectContaining({ message: expect.stringContaining(DemoClientKey) as unknown }) as Error);
    });
  });

  describe('initialize', () => {
    it('initialize_withFetchOk_shouldServeFetchedValues', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"v1"' });

      // Act
      await provider.initialize(AliceContext);

      // Assert
      expect(checkout(provider)).toEqual({ value: true, variant: 'on', reason: 'RULE_MATCH' });
    });

    it('initialize_withFetchFailingAndCachedFlags_shouldServeCachedValues', async () => {
      // Arrange
      const storage = new MemoryStorage();
      const earlier = rig({}, storage);
      earlier.fake.json(200, checkoutBody(true), { ETag: '"v1"' });
      await earlier.provider.initialize(AliceContext);
      await earlier.provider.onClose();
      const { fake, provider } = rig({}, storage);
      fake.json(503, { title: 'Service Unavailable' });

      // Act
      await provider.initialize(AliceContext);

      // Assert
      expect(checkout(provider)).toEqual({ value: true, variant: 'on', reason: 'CACHED' });
    });

    it('initialize_withCachedFlags_shouldSendCachedEtag', async () => {
      // Arrange
      const storage = new MemoryStorage();
      const earlier = rig({}, storage);
      earlier.fake.json(200, checkoutBody(true), { ETag: '"v1"' });
      await earlier.provider.initialize(AliceContext);
      await earlier.provider.onClose();
      const { fake, provider } = rig({}, storage);
      fake.empty(304, { ETag: '"v1"' });

      // Act
      await provider.initialize(AliceContext);

      // Assert
      expect(fake.requests[0]?.init.headers).toMatchObject({ 'If-None-Match': '"v1"' });
      expect(checkout(provider)).toEqual({ value: true, variant: 'on', reason: 'RULE_MATCH' });
    });

    it('initialize_withFetchFailingAndNoCache_shouldReject', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.networkError();

      // Act
      const initializing = provider.initialize(AliceContext);

      // Assert
      await expect(initializing).rejects.toThrow('Signalbox: flags unavailable');
      expect(checkout(provider)).toMatchObject({ value: false, errorCode: ErrorCode.FLAG_NOT_FOUND });
    });

    it('initialize_withoutTargetingKey_shouldNotFetchAndReturnTargetingKeyMissing', async () => {
      // Arrange
      const { fake, provider } = rig();

      // Act
      await provider.initialize({ country: 'GB' });

      // Assert
      expect(fake.requests).toHaveLength(0);
      expect(checkout(provider)).toEqual({ value: false, reason: 'ERROR', errorCode: ErrorCode.TARGETING_KEY_MISSING });
    });

    it('initialize_withFetchOk_shouldCacheUnderContextFingerprintOnly', async () => {
      // Arrange
      const { fake, storage, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"v1"' });

      // Act
      await provider.initialize(AliceContext);

      // Assert
      const alice = await contextFingerprint(`${LocalApiUrl.replace(/\/+$/, '')}\n${DemoClientKey}`, AliceContext);
      expect(storage.keys().sort()).toEqual([`signalbox:${alice}`, 'signalbox:current']);
      expect(JSON.stringify([...storage.keys().map((key) => storage.getItem(key))])).not.toContain(DemoClientKey);
    });
  });

  describe('outages', () => {
    it('initialize_withFetchFailingAndCachedFlags_shouldEmitStaleOnceAfterLoad', async () => {
      // Arrange
      const storage = new MemoryStorage();
      const earlier = rig({}, storage);
      earlier.fake.json(200, checkoutBody(true), { ETag: '"v1"' });
      await earlier.provider.initialize(AliceContext);
      await earlier.provider.onClose();
      const { fake, provider } = rig({}, storage);
      fake.networkError().networkError().networkError();
      const events = recordEvents(provider);

      // Act
      await provider.initialize(AliceContext);
      await vi.advanceTimersByTimeAsync(PollMs * 2);

      // Assert
      expect(events).toEqual({ stale: 1, ready: 0, changed: [] });
    });

    it('onContextChange_afterErrorThenCachedUser_shouldEmitStaleNotStayInError', async () => {
      // Arrange
      const storage = new MemoryStorage();
      const earlier = rig({}, storage);
      earlier.fake.json(200, checkoutBody(true), { ETag: '"bob"' });
      await earlier.provider.initialize(BobContext);
      await earlier.provider.onClose();
      const { fake, provider } = rig({}, storage);
      fake.networkError().networkError();
      await provider.initialize(AliceContext).catch(() => undefined);
      const events = recordEvents(provider);

      // Act
      await provider.onContextChange(AliceContext, BobContext);
      await vi.advanceTimersByTimeAsync(0);

      // Assert
      expect(events.stale).toBe(1);
      expect(checkout(provider)).toMatchObject({ value: true, reason: 'CACHED' });
    });

    it('initialize_withoutWebCrypto_shouldStillFetchAndPoll', async () => {
      // Arrange
      vi.stubGlobal('crypto', {});
      const { fake, storage, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"v1"' }).json(200, checkoutBody(false), { ETag: '"v2"' });

      // Act
      await provider.initialize(AliceContext);
      await vi.advanceTimersByTimeAsync(PollMs);

      // Assert
      expect(fake.requests).toHaveLength(2);
      expect(checkout(provider)).toMatchObject({ value: false });
      expect(storage.keys()).toEqual([]);
    });

    it('initialize_withCacheFromOtherClientKey_shouldNotServeIt', async () => {
      // Arrange
      const storage = new MemoryStorage();
      const earlier = rig({ clientKey: 'sbk_fake_dev_key' }, storage);
      earlier.fake.json(200, checkoutBody(true), { ETag: '"v1"' });
      await earlier.provider.initialize(AliceContext);
      await earlier.provider.onClose();
      const { fake, provider } = rig({ clientKey: 'sbk_fake_prod_key' }, storage);
      fake.networkError();

      // Act
      const initializing = provider.initialize(AliceContext);

      // Assert
      await expect(initializing).rejects.toThrow('Signalbox: flags unavailable');
    });
  });

  describe('polling', () => {
    it('poll_afterInterval_shouldSendIfNoneMatchWithLastEtag', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"v1"' }).empty(304, { ETag: '"v1"' });
      await provider.initialize(AliceContext);

      // Act
      await vi.advanceTimersByTimeAsync(PollMs);

      // Assert
      expect(fake.requests).toHaveLength(2);
      expect(fake.requests[1]?.init.headers).toMatchObject({ 'If-None-Match': '"v1"' });
    });

    it('poll_withChangedValue_shouldEmitConfigurationChangedWithChangedKeys', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"v1"' }).json(200, checkoutBody(false, 2), { ETag: '"v2"' });
      await provider.initialize(AliceContext);
      const events = recordEvents(provider);

      // Act
      await vi.advanceTimersByTimeAsync(PollMs);

      // Assert
      expect(events.changed).toEqual([[CheckoutFlagKey]]);
      expect(checkout(provider)).toEqual({ value: false, variant: 'off', reason: 'RULE_MATCH' });
    });

    it('poll_withSameValuesNewVersion_shouldNotEmit', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, checkoutBody(true, 1), { ETag: '"v1"' }).json(200, checkoutBody(true, 2), { ETag: '"v2"' });
      await provider.initialize(AliceContext);
      const events = recordEvents(provider);

      // Act
      await vi.advanceTimersByTimeAsync(PollMs);

      // Assert
      expect(events.changed).toEqual([]);
    });

    it('poll_withNotModified_shouldNotEmit', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"v1"' }).empty(304, { ETag: '"v1"' });
      await provider.initialize(AliceContext);
      const events = recordEvents(provider);

      // Act
      await vi.advanceTimersByTimeAsync(PollMs);

      // Assert
      expect(events).toEqual({ stale: 0, ready: 0, changed: [] });
    });

    it('poll_withFailure_shouldEmitStaleOnceAndKeepValues', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"v1"' }).networkError().json(503, {});
      await provider.initialize(AliceContext);
      const events = recordEvents(provider);

      // Act
      await vi.advanceTimersByTimeAsync(PollMs * 2);

      // Assert
      expect(events.stale).toBe(1);
      expect(checkout(provider)).toEqual({ value: true, variant: 'on', reason: 'RULE_MATCH' });
    });

    it('poll_afterStaleThenOk_shouldEmitReady', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"v1"' }).networkError().empty(304, { ETag: '"v1"' });
      await provider.initialize(AliceContext);
      const events = recordEvents(provider);

      // Act
      await vi.advanceTimersByTimeAsync(PollMs * 2);

      // Assert
      expect(events).toEqual({ stale: 1, ready: 1, changed: [] });
    });

    it('poll_afterFailedInitializeThenOk_shouldEmitReadyAndChanged', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.networkError().json(200, checkoutBody(true), { ETag: '"v1"' });
      await provider.initialize(AliceContext).catch(() => undefined);
      const events = recordEvents(provider);

      // Act
      await vi.advanceTimersByTimeAsync(PollMs);

      // Assert
      expect(events).toEqual({ stale: 0, ready: 1, changed: [[CheckoutFlagKey]] });
      expect(checkout(provider)).toMatchObject({ value: true });
    });

    it('visibilityChange_toVisible_shouldPollImmediately', async () => {
      // Arrange
      const { fake, document, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"v1"' }).empty(304, { ETag: '"v1"' });
      await provider.initialize(AliceContext);
      document.hide();

      // Act
      document.show();
      await vi.advanceTimersByTimeAsync(0);

      // Assert
      expect(fake.requests).toHaveLength(2);
    });

    it('visibilityChange_toHidden_shouldNotPoll', async () => {
      // Arrange
      const { fake, document, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"v1"' });
      await provider.initialize(AliceContext);

      // Act
      document.hide();
      await vi.advanceTimersByTimeAsync(0);

      // Assert
      expect(fake.requests).toHaveLength(1);
    });

    it('onClose_afterInitialize_shouldStopPollingAndWatching', async () => {
      // Arrange
      const { fake, document, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"v1"' });
      await provider.initialize(AliceContext);

      // Act
      await provider.onClose();
      await vi.advanceTimersByTimeAsync(PollMs * 10);

      // Assert
      expect(fake.requests).toHaveLength(1);
      expect(document.listenerCount).toBe(0);
    });
  });

  describe('onContextChange', () => {
    it('onContextChange_withNewUser_shouldServeNewUsersValues', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"alice"' }).json(200, checkoutBody(false), { ETag: '"bob"' });
      await provider.initialize(AliceContext);

      // Act
      await provider.onContextChange(AliceContext, BobContext);

      // Assert
      expect(checkout(provider)).toEqual({ value: false, variant: 'off', reason: 'RULE_MATCH' });
      expect(JSON.parse(fake.requests[1]?.init.body as string)).toEqual({ context: BobContext });
    });

    it('onContextChange_withNewUser_shouldFetchWithoutOldEtag', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"alice"' }).json(200, checkoutBody(false), { ETag: '"bob"' });
      await provider.initialize(AliceContext);

      // Act
      await provider.onContextChange(AliceContext, BobContext);

      // Assert
      expect(fake.requests[1]?.init.headers).not.toHaveProperty('If-None-Match');
    });

    it('onContextChange_withRequestInFlight_shouldDiscardOldResponse', async () => {
      // Arrange
      const { fake, storage, provider } = rig();
      const releaseAlice = fake.held(true);
      fake.json(200, checkoutBody(false), { ETag: '"bob"' });
      const initializing = provider.initialize(AliceContext);
      await vi.waitFor(() => { expect(fake.requests).toHaveLength(1); });

      // Act
      await provider.onContextChange(AliceContext, BobContext);
      releaseAlice(new Response(JSON.stringify(checkoutBody(true)), { status: 200, headers: { ETag: '"alice"' } }));
      await initializing;

      // Assert
      expect(checkout(provider)).toEqual({ value: false, variant: 'off', reason: 'RULE_MATCH' });
      const bob = await contextFingerprint(`${LocalApiUrl.replace(/\/+$/, '')}\n${DemoClientKey}`, BobContext);
      expect(storage.keys().sort()).toEqual([`signalbox:${bob}`, 'signalbox:current']);
    });

    it('onContextChange_withFetchFailingAndNoCache_shouldRejectAndServeDefaults', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"alice"' }).networkError();
      await provider.initialize(AliceContext);

      // Act
      const changing = provider.onContextChange(AliceContext, BobContext);

      // Assert
      await expect(changing).rejects.toThrow('Signalbox: flags unavailable');
      expect(checkout(provider)).toMatchObject({ value: false, errorCode: ErrorCode.FLAG_NOT_FOUND });
    });

    it('onContextChange_toNoTargetingKey_shouldStopPolling', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, checkoutBody(true), { ETag: '"alice"' });
      await provider.initialize(AliceContext);

      // Act
      await provider.onContextChange(AliceContext, {});
      await vi.advanceTimersByTimeAsync(PollMs * 3);

      // Assert
      expect(fake.requests).toHaveLength(1);
      expect(checkout(provider)).toMatchObject({ errorCode: ErrorCode.TARGETING_KEY_MISSING });
    });
  });

  describe('resolving', () => {
    it('resolveStringEvaluation_withStringFlag_shouldReturnValue', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, { version: 1, flags: { 'banner-text': { value: 'Hello GB', variant: 'gb', reason: 'RULE_MATCH' } } });
      await provider.initialize(AliceContext);

      // Act
      const result = provider.resolveStringEvaluation('banner-text', 'Hello');

      // Assert
      expect(result).toEqual({ value: 'Hello GB', variant: 'gb', reason: 'RULE_MATCH' });
    });

    it('resolveNumberEvaluation_withNumberFlag_shouldReturnValue', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, { version: 1, flags: { 'page-size': { value: 25, variant: 'medium', reason: 'FALLTHROUGH' } } });
      await provider.initialize(AliceContext);

      // Act
      const result = provider.resolveNumberEvaluation('page-size', 10);

      // Assert
      expect(result).toEqual({ value: 25, variant: 'medium', reason: 'FALLTHROUGH' });
    });

    it('resolveObjectEvaluation_withObjectFlag_shouldReturnValue', async () => {
      // Arrange
      const { fake, provider } = rig();
      fake.json(200, { version: 1, flags: { theme: { value: { primary: '#036' }, variant: 'navy', reason: 'FALLTHROUGH' } } });
      await provider.initialize(AliceContext);

      // Act
      const result = provider.resolveObjectEvaluation('theme', {});

      // Assert
      expect(result).toEqual({ value: { primary: '#036' }, variant: 'navy', reason: 'FALLTHROUGH' });
    });
  });
});

describe('SignalboxWebProvider streaming', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  /** Long enough that no timed poll happens during a test, so every poll seen was triggered by the stream. */
  const NoTimedPoll = 600_000;

  it('streaming_off_shouldNotOpenStream', async () => {
    // Arrange
    const { fake, provider } = rig();
    fake.json(200, checkoutBody(false));

    // Act
    await provider.initialize(AliceContext);
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    expect(fake.streamRequests).toHaveLength(0);
    await provider.onClose();
  });

  it('streaming_on_shouldOpenStreamWithKeyHeader', async () => {
    // Arrange
    const { fake, provider } = rig({ streaming: true, pollIntervalMs: NoTimedPoll });
    fake.stream(new FakeEventStream()).json(200, checkoutBody(false));

    // Act
    await provider.initialize(AliceContext);
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    expect(fake.streamRequests).toHaveLength(1);
    expect(fake.streamRequests[0]?.url).toBe('http://localhost:5080/client/v1/stream');
    expect(new Headers(fake.streamRequests[0]?.init.headers).get('X-Client-Key')).toBe(DemoClientKey);
    await provider.onClose();
  });

  it('streaming_onChanged_shouldPollAtOnce', async () => {
    // Arrange
    const events = new FakeEventStream();
    const { fake, provider } = rig({ streaming: true, pollIntervalMs: NoTimedPoll });
    fake.stream(events).json(200, checkoutBody(false)).json(200, checkoutBody(true, 2));
    await provider.initialize(AliceContext);
    events.event('ready', '{"version":1}');

    // Act
    events.event('changed', '{"version":2}');
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    expect(fake.evaluateRequests).toHaveLength(2);
    expect(checkout(provider).value).toBe(true);
    await provider.onClose();
  });

  it('streaming_onChangedDuringPoll_shouldPollAgainAfter', async () => {
    // Arrange
    const events = new FakeEventStream();
    const { fake, provider } = rig({ streaming: true, pollIntervalMs: NoTimedPoll });
    fake.stream(events).json(200, checkoutBody(false));
    const releaseSecond = fake.held();
    fake.json(200, checkoutBody(true, 3));
    await provider.initialize(AliceContext);
    events.event('changed', '{"version":2}');
    await vi.advanceTimersByTimeAsync(0);

    // Act
    events.event('changed', '{"version":3}');
    await vi.advanceTimersByTimeAsync(0);
    releaseSecond(new Response(JSON.stringify(checkoutBody(false, 2)), { status: 200 }));
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    expect(fake.evaluateRequests).toHaveLength(3);
    expect(checkout(provider).value).toBe(true);
    await provider.onClose();
  });

  it('streaming_whenTabHidden_shouldCloseStreamAndReopenWhenVisible', async () => {
    // Arrange
    const first = new FakeEventStream();
    const { fake, provider, document } = rig({ streaming: true, pollIntervalMs: NoTimedPoll });
    fake.stream(first).stream(new FakeEventStream()).json(200, checkoutBody(false)).empty(304);
    await provider.initialize(AliceContext);
    await vi.advanceTimersByTimeAsync(0);

    // Act
    document.hide();
    await vi.advanceTimersByTimeAsync(0);
    const whileHidden = fake.streamRequests.length;
    document.show();
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    expect(first.aborted).toBe(true);
    expect(whileHidden).toBe(1);
    expect(fake.streamRequests).toHaveLength(2);
    expect(fake.evaluateRequests).toHaveLength(2);
    await provider.onClose();
  });

  it('streaming_whenTabStartsHidden_shouldNotOpenStreamUntilVisible', async () => {
    // Arrange
    const { fake, provider, document } = rig({ streaming: true, pollIntervalMs: NoTimedPoll });
    fake.stream(new FakeEventStream()).json(200, checkoutBody(false)).empty(304);
    document.visibilityState = 'hidden';

    // Act
    await provider.initialize(AliceContext);
    await vi.advanceTimersByTimeAsync(0);
    const whileHidden = fake.streamRequests.length;
    document.show();
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    expect(whileHidden).toBe(0);
    expect(fake.streamRequests).toHaveLength(1);
    await provider.onClose();
  });

  it('streaming_withNoDataFor45s_shouldReconnect', async () => {
    // Arrange
    const first = new FakeEventStream();
    const { fake, provider } = rig({ streaming: true, pollIntervalMs: NoTimedPoll });
    fake.stream(first).stream(new FakeEventStream()).json(200, checkoutBody(false));
    await provider.initialize(AliceContext);
    first.event('ready', '{"version":1}');

    // Act
    await vi.advanceTimersByTimeAsync(45_000 + 1_000);

    // Assert
    expect(first.aborted).toBe(true);
    expect(fake.streamRequests).toHaveLength(2);
    await provider.onClose();
  });

  it('streaming_on401_shouldStopStreamingAndKeepPolling', async () => {
    // Arrange
    const { fake, provider } = rig({ streaming: true });
    fake.streamStatus(401).json(200, checkoutBody(false)).empty(304).empty(304);

    // Act
    await provider.initialize(AliceContext);
    await vi.advanceTimersByTimeAsync(PollMs * 2);

    // Assert
    expect(fake.streamRequests).toHaveLength(1);
    expect(fake.evaluateRequests).toHaveLength(3);
    await provider.onClose();
  });

  it('streaming_on401ThenTabShownAgain_shouldNotOpenStreamAgain', async () => {
    // Arrange
    const { fake, provider, document } = rig({ streaming: true, pollIntervalMs: NoTimedPoll });
    fake.streamStatus(401).stream(new FakeEventStream()).json(200, checkoutBody(false)).empty(304);
    await provider.initialize(AliceContext);
    await vi.advanceTimersByTimeAsync(0);

    // Act
    document.hide();
    await vi.advanceTimersByTimeAsync(0);
    document.show();
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    expect(fake.streamRequests).toHaveLength(1);
    expect(fake.evaluateRequests).toHaveLength(2);
    await provider.onClose();
  });

  it('streaming_whenStreamEnds_shouldReconnectWithBackoffAndPoll', async () => {
    // Arrange
    const first = new FakeEventStream();
    const second = new FakeEventStream();
    const { fake, provider } = rig({ streaming: true, pollIntervalMs: NoTimedPoll });
    fake.stream(first).stream(second).json(200, checkoutBody(false)).empty(304);
    await provider.initialize(AliceContext);
    first.event('ready', '{"version":1}');
    await vi.advanceTimersByTimeAsync(0);

    // Act
    first.end();
    await vi.advanceTimersByTimeAsync(1_000);
    second.event('ready', '{"version":1}');
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    expect(fake.streamRequests).toHaveLength(2);
    expect(fake.evaluateRequests).toHaveLength(2);
    await provider.onClose();
  });

  it('streaming_streamFailure_shouldNotChangeProviderStatus', async () => {
    // Arrange
    const { fake, provider } = rig({ streaming: true, pollIntervalMs: NoTimedPoll });
    fake.streamNetworkError().streamNetworkError().json(200, checkoutBody(false));
    const seen = recordEvents(provider);

    // Act
    await provider.initialize(AliceContext);
    await vi.advanceTimersByTimeAsync(1_000);

    // Assert
    expect(seen.stale).toBe(0);
    expect(checkout(provider).reason).not.toBe('ERROR');
    await provider.onClose();
  });

  it('onClose_shouldStopStream', async () => {
    // Arrange
    const events = new FakeEventStream();
    const { fake, provider } = rig({ streaming: true, pollIntervalMs: NoTimedPoll });
    fake.stream(events).json(200, checkoutBody(false));
    await provider.initialize(AliceContext);
    await vi.advanceTimersByTimeAsync(0);

    // Act
    await provider.onClose();
    await vi.advanceTimersByTimeAsync(120_000);

    // Assert
    expect(events.aborted).toBe(true);
    expect(fake.streamRequests).toHaveLength(1);
  });
});

describe('SignalboxWebProvider usage', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  /** An evaluate body serving `new-checkout` on (variation 0) and a string flag. */
  const IndexedBody = {
    version: 1,
    flags: {
      [CheckoutFlagKey]: { value: true, variant: 'on', reason: 'RULE_MATCH', variationIndex: 0 },
      'banner-text': { value: 'Hello', variant: 'default', reason: 'FALLTHROUGH', variationIndex: 1 },
    },
  };

  it('usage_shouldCountReadsAndSendOnTheInterval', async () => {
    // Arrange
    const { fake, provider } = rig({ usageIntervalMs: 10_000, pollIntervalMs: 600_000 });
    fake.json(200, IndexedBody);
    await provider.initialize(AliceContext);
    checkout(provider);
    checkout(provider);
    provider.resolveStringEvaluation('banner-text', 'x');

    // Act
    await vi.advanceTimersByTimeAsync(10_000);

    // Assert
    expect(fake.usageBodies).toEqual([{ flags: [
      { key: CheckoutFlagKey, variation: 0, count: 2 },
      { key: 'banner-text', variation: 1, count: 1 },
    ] }]);
    await provider.onClose();
  });

  it('usage_shouldCountATypeMismatchAsNullVariation', async () => {
    // Arrange
    const { fake, provider } = rig({ usageIntervalMs: 10_000, pollIntervalMs: 600_000 });
    fake.json(200, IndexedBody);
    await provider.initialize(AliceContext);

    // Act
    provider.resolveNumberEvaluation(CheckoutFlagKey, 0);
    await vi.advanceTimersByTimeAsync(10_000);

    // Assert
    expect(fake.usageBodies).toEqual([{ flags: [{ key: CheckoutFlagKey, variation: null, count: 1 }] }]);
    await provider.onClose();
  });

  it('usage_shouldNotCountUnknownFlagsOrReadsBeforeReady', async () => {
    // Arrange
    const { fake, provider } = rig({ usageIntervalMs: 10_000, pollIntervalMs: 600_000 });
    fake.json(200, IndexedBody);
    checkout(provider);
    await provider.initialize(AliceContext);

    // Act
    provider.resolveBooleanEvaluation('no-such-flag', false);
    await vi.advanceTimersByTimeAsync(10_000);

    // Assert
    expect(fake.usageRequests).toHaveLength(0);
    await provider.onClose();
  });

  it('usage_shouldFlushWithKeepaliveWhenThePageIsHidden', async () => {
    // Arrange
    const { fake, document, provider } = rig({ pollIntervalMs: 600_000 });
    fake.json(200, IndexedBody);
    await provider.initialize(AliceContext);
    checkout(provider);

    // Act
    document.hide();
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    expect(fake.usageRequests).toHaveLength(1);
    expect(fake.usageRequests[0]?.init.keepalive).toBe(true);
    await provider.onClose();
  });

  it('usage_shouldFlushOnClose', async () => {
    // Arrange
    const { fake, provider } = rig({ pollIntervalMs: 600_000 });
    fake.json(200, IndexedBody);
    await provider.initialize(AliceContext);
    checkout(provider);

    // Act
    await provider.onClose();

    // Assert
    expect(fake.usageBodies).toEqual([{ flags: [{ key: CheckoutFlagKey, variation: 0, count: 1 }] }]);
  });

  it('usage_cachedValuesWithoutIndex_shouldCountNull', async () => {
    // Arrange
    const { fake, provider } = rig({ pollIntervalMs: 600_000 });
    fake.json(200, checkoutBody(true));
    await provider.initialize(AliceContext);
    checkout(provider);

    // Act
    await provider.onClose();

    // Assert
    expect(fake.usageBodies).toEqual([{ flags: [{ key: CheckoutFlagKey, variation: null, count: 1 }] }]);
  });

  it('usage_false_shouldSendNothing', async () => {
    // Arrange
    const { fake, document, provider } = rig({ usage: false, usageIntervalMs: 10_000, pollIntervalMs: 600_000 });
    fake.json(200, IndexedBody);
    await provider.initialize(AliceContext);
    checkout(provider);

    // Act
    await vi.advanceTimersByTimeAsync(30_000);
    document.hide();
    await provider.onClose();

    // Assert
    expect(fake.usageRequests).toHaveLength(0);
  });

  it('constructor_withUsageIntervalBelowOneSecond_shouldThrow', () => {
    // Arrange
    const options = { baseUrl: LocalApiUrl, clientKey: DemoClientKey, usageIntervalMs: 999 };

    // Act
    const create = (): SignalboxWebProvider => new SignalboxWebProvider(options);

    // Assert
    expect(create).toThrow(/usageIntervalMs/);
  });
});
