import { OpenFeature, ProviderEvents, ProviderStatus } from '@openfeature/web-sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignalboxWebProvider } from '../../src/index.js';
import { AliceContext, BobContext, DemoClientKey, LocalApiUrl } from '../fakes/Contexts.js';
import { FakeEventStream } from '../fakes/FakeEventStream.js';
import { FakeFetch } from '../fakes/FakeFetch.js';
import { MemoryStorage } from '../fakes/MemoryStorage.js';

/** The key of the boolean flag the tests read. */
const CheckoutFlagKey = 'new-checkout';

/** The poll interval the tests use, in milliseconds. */
const PollMs = 5_000;

/** An evaluate body serving `new-checkout` with the given value. */
function checkoutBody(value: boolean): unknown {
  return { version: 1, flags: { [CheckoutFlagKey]: { value, variant: value ? 'on' : 'off', reason: 'RULE_MATCH' } } };
}

function providerFor(fake: FakeFetch, storage = new MemoryStorage()): SignalboxWebProvider {
  return new SignalboxWebProvider({
    baseUrl: LocalApiUrl, clientKey: DemoClientKey, pollIntervalMs: PollMs, storage, fetch: fake.fetch, document: null,
  });
}

describe('SignalboxWebProvider through the OpenFeature web SDK', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });

  afterEach(async () => {
    await OpenFeature.clearProviders();
    await OpenFeature.clearContext();
    vi.useRealTimers();
  });

  it('getBooleanValue_afterSetProviderAndWait_shouldReturnServedValue', async () => {
    // Arrange
    const fake = new FakeFetch().json(200, checkoutBody(true), { ETag: '"alice"' });
    await OpenFeature.setContext(AliceContext);

    // Act
    await OpenFeature.setProviderAndWait(providerFor(fake));

    // Assert
    expect(OpenFeature.getClient().getBooleanDetails(CheckoutFlagKey, false)).toMatchObject({ value: true, variant: 'on', reason: 'RULE_MATCH' });
  });

  it('setContext_withNewUser_shouldReturnNewUsersValue', async () => {
    // Arrange
    const fake = new FakeFetch().json(200, checkoutBody(true), { ETag: '"alice"' }).json(200, checkoutBody(false), { ETag: '"bob"' });
    await OpenFeature.setContext(AliceContext);
    await OpenFeature.setProviderAndWait(providerFor(fake));

    // Act
    await OpenFeature.setContext(BobContext);

    // Assert
    expect(OpenFeature.getClient().getBooleanValue(CheckoutFlagKey, true)).toBe(false);
    expect(JSON.parse(fake.requests[1]?.init.body as string)).toEqual({ context: BobContext });
  });

  it('addHandler_ConfigurationChanged_afterPollWithChange_shouldFire', async () => {
    // Arrange
    const fake = new FakeFetch().json(200, checkoutBody(true), { ETag: '"v1"' }).json(200, checkoutBody(false), { ETag: '"v2"' });
    await OpenFeature.setContext(AliceContext);
    await OpenFeature.setProviderAndWait(providerFor(fake));
    const changed = vi.fn();
    OpenFeature.getClient().addHandler(ProviderEvents.ConfigurationChanged, changed);

    // Act
    await vi.advanceTimersByTimeAsync(PollMs);

    // Assert
    expect(changed).toHaveBeenCalledWith(expect.objectContaining({ flagsChanged: [CheckoutFlagKey] }));
    expect(OpenFeature.getClient().getBooleanValue(CheckoutFlagKey, true)).toBe(false);
  });

  it('getBooleanDetails_withProviderInError_shouldReturnDefault', async () => {
    // Arrange
    const fake = new FakeFetch().networkError();
    await OpenFeature.setContext(AliceContext);

    // Act
    await OpenFeature.setProviderAndWait(providerFor(fake)).catch(() => undefined);

    // Assert
    const client = OpenFeature.getClient();
    expect(client.providerStatus).toBe(ProviderStatus.ERROR);
    expect(client.getBooleanDetails(CheckoutFlagKey, true)).toMatchObject({ value: true, reason: 'ERROR' });
  });

  it('provider_afterOutageThenRecovery_shouldReturnToReady', async () => {
    // Arrange
    const fake = new FakeFetch().networkError().json(200, checkoutBody(true), { ETag: '"v1"' });
    await OpenFeature.setContext(AliceContext);
    await OpenFeature.setProviderAndWait(providerFor(fake)).catch(() => undefined);

    // Act
    await vi.advanceTimersByTimeAsync(PollMs);

    // Assert
    const client = OpenFeature.getClient();
    expect(client.providerStatus).toBe(ProviderStatus.READY);
    expect(client.getBooleanValue(CheckoutFlagKey, false)).toBe(true);
  });

  it('providerStatus_withOutageAtStartAndWarmCache_shouldBeStale', async () => {
    // Arrange
    const storage = new MemoryStorage();
    await OpenFeature.setContext(AliceContext);
    await OpenFeature.setProviderAndWait(providerFor(new FakeFetch().json(200, checkoutBody(true), { ETag: '"v1"' }), storage));
    await OpenFeature.clearProviders();
    const fake = new FakeFetch().networkError().networkError().networkError();

    // Act
    await OpenFeature.setProviderAndWait(providerFor(fake, storage));
    await vi.advanceTimersByTimeAsync(PollMs * 2);

    // Assert
    const client = OpenFeature.getClient();
    expect(client.providerStatus).toBe(ProviderStatus.STALE);
    expect(client.getBooleanDetails(CheckoutFlagKey, false)).toMatchObject({ value: true, reason: 'CACHED' });
  });

  it('openFeature_withStreaming_changedEvent_shouldEmitConfigurationChanged', async () => {
    // Arrange
    const events = new FakeEventStream();
    const fake = new FakeFetch().stream(events).json(200, checkoutBody(false)).json(200, checkoutBody(true));
    const provider = new SignalboxWebProvider({
      baseUrl: LocalApiUrl, clientKey: DemoClientKey, pollIntervalMs: 600_000, storage: new MemoryStorage(), fetch: fake.fetch, document: null, streaming: true,
    });
    await OpenFeature.setContext(AliceContext);
    await OpenFeature.setProviderAndWait(provider);
    const changed: string[] = [];
    OpenFeature.getClient().addHandler(ProviderEvents.ConfigurationChanged, (details) => { changed.push(...(details?.flagsChanged ?? [])); });

    // Act
    events.event('ready', '{"version":1}');
    events.event('changed', '{"version":2}');
    await vi.advanceTimersByTimeAsync(0);

    // Assert
    expect(changed).toEqual([CheckoutFlagKey]);
    expect(OpenFeature.getClient().getBooleanValue(CheckoutFlagKey, false)).toBe(true);
  });
});
