import type { SignalboxProviderOptions } from '../SignalboxProviderOptions.js';
import { defaultDocument, defaultFetch, defaultStorage } from './browserDefaults.js';
import type { ResolvedOptions } from './ResolvedOptions.js';

/** The default poll interval: the brief's 30–60 s for real use. */
const DefaultPollIntervalMs = 60_000;

/** The shortest poll interval allowed. */
const MinPollIntervalMs = 1_000;

/** The default usage report interval. */
const DefaultUsageIntervalMs = 60_000;

/** The default request timeout. */
const DefaultRequestTimeoutMs = 10_000;

/** Fills in defaults and checks the options. Error messages name the option, never its value. */
export function resolveOptions(options: SignalboxProviderOptions): ResolvedOptions {
  return {
    baseUrl: requireText(options.baseUrl, 'baseUrl').replace(/\/+$/, ''),
    clientKey: requireText(options.clientKey, 'clientKey'),
    pollIntervalMs: requireAtLeast(options.pollIntervalMs ?? DefaultPollIntervalMs, MinPollIntervalMs, 'pollIntervalMs'),
    requestTimeoutMs: requireAtLeast(options.requestTimeoutMs ?? DefaultRequestTimeoutMs, 1, 'requestTimeoutMs'),
    cacheNamespace: requireText(options.cacheNamespace ?? 'signalbox', 'cacheNamespace'),
    storage: options.storage === undefined ? defaultStorage() : options.storage,
    fetch: options.fetch ?? defaultFetch(),
    streaming: options.streaming === true,
    usage: options.usage !== false,
    usageIntervalMs: requireAtLeast(options.usageIntervalMs ?? DefaultUsageIntervalMs, MinPollIntervalMs, 'usageIntervalMs'),
    document: options.document === undefined ? defaultDocument() : options.document,
  };
}

function requireText(value: string, name: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`Signalbox: ${name} is required.`);
  }

  return value.trim();
}

function requireAtLeast(value: number, minimum: number, name: string): number {
  if (!Number.isFinite(value) || value < minimum) {
    throw new RangeError(`Signalbox: ${name} must be at least ${String(minimum)}.`);
  }

  return value;
}
