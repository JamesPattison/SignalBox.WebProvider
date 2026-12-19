import { ErrorCode, GeneralError, OpenFeatureEventEmitter, ProviderEvents, StandardResolutionReasons } from '@openfeature/web-sdk';
import type { EvaluationContext, JsonValue, Provider, ResolutionDetails } from '@openfeature/web-sdk';
import { contextFingerprint } from './cache/contextFingerprint.js';
import { FlagCache } from './cache/FlagCache.js';
import { ContextSession } from './context/ContextSession.js';
import { EvaluateClient } from './http/EvaluateClient.js';
import type { EvaluateOutcome } from './http/EvaluateOutcome.js';
import { resolveOptions } from './options/resolveOptions.js';
import { Poller } from './polling/Poller.js';
import type { VisibilitySource } from './polling/VisibilitySource.js';
import { watchVisibility } from './polling/watchVisibility.js';
import { changedFlagKeys } from './resolution/changedFlagKeys.js';
import type { FlagType } from './resolution/FlagType.js';
import { resolveFlag } from './resolution/resolveFlag.js';
import type { SignalboxProviderOptions } from './SignalboxProviderOptions.js';
import { ChangeStream } from './streaming/ChangeStream.js';
import { UsageCounter } from './usage/UsageCounter.js';
import { UsageSender } from './usage/UsageSender.js';

/** The message of the error raised when neither the API nor the cache has values for the context. */
const UnavailableMessage = 'Signalbox: flags unavailable';

/** Whether the provider's values are current ('ok'), last known ('stale'), or missing ('error'). */
type Health = 'ok' | 'stale' | 'error';

/**
 * The OpenFeature web provider for Signalbox. Flags are evaluated by the API for the static evaluation context;
 * the provider polls for changes, refreshes when the tab becomes visible and caches the last values per context.
 */
export class SignalboxWebProvider implements Provider {
  readonly metadata = { name: 'Signalbox' } as const;
  readonly runsOn = 'client';
  readonly events = new OpenFeatureEventEmitter();
  private readonly client: EvaluateClient;
  private readonly cache: FlagCache;
  private readonly poller: Poller;
  private readonly visibility: VisibilitySource | null;
  private readonly stream: ChangeStream | null;
  private readonly cacheScope: string;
  private readonly usageCounter = new UsageCounter();
  private readonly usage: UsageSender | null;
  private current = new ContextSession({});
  private health: Health = 'ok';
  private stopWatching: () => void = () => undefined;

  constructor(options: SignalboxProviderOptions) {
    const resolved = resolveOptions(options);
    this.client = new EvaluateClient(resolved.baseUrl, resolved.clientKey, resolved.fetch, resolved.requestTimeoutMs);
    this.cache = new FlagCache(resolved.storage, resolved.cacheNamespace);
    this.poller = new Poller(resolved.pollIntervalMs);
    this.visibility = resolved.document;
    this.cacheScope = `${resolved.baseUrl}\n${resolved.clientKey}`;
    this.usage = resolved.usage
      ? new UsageSender(resolved.baseUrl, resolved.clientKey, resolved.fetch, this.usageCounter, resolved.usageIntervalMs, resolved.requestTimeoutMs)
      : null;
    this.stream = resolved.streaming ? this.createStream(resolved.baseUrl, resolved.clientKey, resolved.fetch) : null;
  }

  /** Serves cached values at once, then the API's; rejects only when neither has values for the context. */
  async initialize(context: EvaluationContext = {}): Promise<void> {
    this.stopWatching();
    this.stopWatching = watchVisibility(this.visibility, () => { this.onVisible(); }, () => { this.onHidden(); });
    this.usage?.start();
    if (this.visibility === null || this.visibility.visibilityState === 'visible') {
      this.stream?.start();
    }

    await this.switchTo(context);
  }

  /** Drops the old context's values and requests, then loads the new context as `initialize` does. */
  async onContextChange(_oldContext: EvaluationContext, newContext: EvaluationContext): Promise<void> {
    await this.switchTo(newContext);
  }

  /** Stops polling, streaming and watching, cancels any request in flight, and reports usage one last time. */
  async onClose(): Promise<void> {
    this.stream?.stop();
    this.endSession();
    this.stopWatching();
    this.stopWatching = () => undefined;
    this.usage?.stop();
    await this.usage?.sendNow({ keepalive: true });
  }

  resolveBooleanEvaluation(flagKey: string, defaultValue: boolean): ResolutionDetails<boolean> {
    return this.resolve(flagKey, defaultValue, 'boolean');
  }

  resolveStringEvaluation(flagKey: string, defaultValue: string): ResolutionDetails<string> {
    return this.resolve(flagKey, defaultValue, 'string');
  }

  resolveNumberEvaluation(flagKey: string, defaultValue: number): ResolutionDetails<number> {
    return this.resolve(flagKey, defaultValue, 'number');
  }

  resolveObjectEvaluation<T extends JsonValue>(flagKey: string, defaultValue: T): ResolutionDetails<T> {
    return this.resolve(flagKey, defaultValue, 'object');
  }

  /** The stream only ever asks for a poll: values still come from evaluate, and its problems never change status. */
  private createStream(baseUrl: string, clientKey: string, fetchFn: typeof fetch): ChangeStream {
    const pollNow = (): void => { this.poller.triggerNow(); };
    return new ChangeStream(`${baseUrl}/client/v1/stream`, clientKey, fetchFn, { onChange: pollNow, onReconnected: pollNow });
  }

  /** The page may be closing: report usage now, in a request that outlives the page. */
  private onHidden(): void {
    this.stream?.stop();
    void this.usage?.sendNow({ keepalive: true });
  }

  private onVisible(): void {
    this.poller.triggerNow();
    this.stream?.start();
  }

  private resolve<T extends JsonValue>(flagKey: string, defaultValue: T, type: FlagType): ResolutionDetails<T> {
    const session = this.current;
    if (!session.hasTargetingKey) {
      return { value: defaultValue, reason: StandardResolutionReasons.ERROR, errorCode: ErrorCode.TARGETING_KEY_MISSING };
    }

    const result = resolveFlag(session.flags, flagKey, defaultValue, type, session.cached);
    this.countUsage(session, flagKey, result);
    return result;
  }

  /** Counts a read of a flag the session holds; a default served counts as variation null. */
  private countUsage(session: ContextSession, flagKey: string, result: ResolutionDetails<JsonValue>): void {
    if (this.usage === null || !Object.hasOwn(session.flags, flagKey)) {
      return;
    }

    const index = result.errorCode === undefined ? session.flags[flagKey]?.variationIndex : undefined;
    this.usageCounter.count(flagKey, index ?? null);
  }

  private async switchTo(context: EvaluationContext): Promise<void> {
    this.endSession();
    const session = new ContextSession(context);
    this.current = session;
    this.health = 'ok';
    if (session.hasTargetingKey && !(await this.load(session))) {
      this.health = 'error';
      throw new GeneralError(UnavailableMessage);
    }

    this.reportStaleAfterLoad(session);
  }

  /**
   * A load that serves last known values resolves, so the SDK marks the provider READY. Stale is emitted on the next
   * tick, after that, so apps see the outage; later failing polls then stay quiet until a success emits Ready.
   */
  private reportStaleAfterLoad(session: ContextSession): void {
    if (this.health !== 'stale') {
      return;
    }

    setTimeout(() => {
      if (!session.isEnded() && this.health === 'stale') {
        this.events.emit(ProviderEvents.Stale);
      }
    }, 0);
  }

  private endSession(): void {
    this.current.controller.abort();
    this.poller.stop();
  }

  /** Loads cache then API for a new session and starts polling; false when nothing can be served. */
  private async load(session: ContextSession): Promise<boolean> {
    session.fingerprint = await this.fingerprint(session.context);
    if (session.isEnded()) {
      return true;
    }

    this.restoreFromCache(session);
    const outcome = await this.request(session);
    if (outcome === null || session.isEnded()) {
      return true;
    }

    this.apply(session, outcome, false);
    this.poller.start(() => this.poll(session));
    return outcome.kind !== 'failed' || session.cached;
  }

  private async fingerprint(context: EvaluationContext): Promise<string | null> {
    try {
      return await contextFingerprint(this.cacheScope, context);
    } catch {
      return null;
    }
  }

  private restoreFromCache(session: ContextSession): void {
    const entry = session.fingerprint === null ? null : this.cache.read(session.fingerprint);
    if (entry !== null) {
      session.flags = entry.flags;
      session.etag = entry.etag;
      session.cached = true;
    }
  }

  private async poll(session: ContextSession): Promise<void> {
    const outcome = await this.request(session);
    if (outcome !== null && !session.isEnded()) {
      this.apply(session, outcome, true);
    }
  }

  /** One evaluate call for the session; null when the session ended while it was in flight. */
  private async request(session: ContextSession): Promise<EvaluateOutcome | null> {
    try {
      return await this.client.evaluate(session.context, session.etag, session.controller.signal);
    } catch {
      return null;
    }
  }

  /** Applies an outcome to the live session. Events are emitted for polls only: the SDK reports load results itself. */
  private apply(session: ContextSession, outcome: EvaluateOutcome, emit: boolean): void {
    if (outcome.kind === 'failed') {
      this.degrade(emit);
      return;
    }

    const changed = outcome.kind === 'ok' ? this.store(session, outcome.body.flags, outcome.etag) : [];
    session.cached = false;
    this.recover(emit);
    if (emit && changed.length > 0) {
      this.events.emit(ProviderEvents.ConfigurationChanged, { flagsChanged: changed });
    }
  }

  private store(session: ContextSession, flags: ContextSession['flags'], etag: string | null): string[] {
    const changed = changedFlagKeys(session.flags, flags);
    session.flags = flags;
    session.etag = etag;
    if (session.fingerprint !== null) {
      this.cache.write(session.fingerprint, { flags: { ...flags }, etag });
    }

    return changed;
  }

  private recover(emit: boolean): void {
    if (this.health !== 'ok') {
      this.health = 'ok';
      if (emit) {
        this.events.emit(ProviderEvents.Ready);
      }
    }
  }

  private degrade(emit: boolean): void {
    if (this.health === 'ok') {
      this.health = 'stale';
      if (emit) {
        this.events.emit(ProviderEvents.Stale);
      }
    }
  }
}
