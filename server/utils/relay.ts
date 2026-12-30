import type { H3Event } from 'h3';
import { consola } from 'consola';
import type { MessageResponse } from '../schemas/message';

export const RELAY_HEADER = 'x-auditarr-relayed';

export interface RelayConfig {
  upstreamUrl: string;
  upstreamToken: string;
  upstreamUser: string;
  upstreamPassword: string;
  upstreamTopics: string[];
  minPriority: number;
  timeoutMs: number;
}

export interface RelayResult {
  forwarded: boolean;
  status?: number;
  error?: string;
}

interface RelayRuntimeConfig {
  upstreamUrl?: string;
  upstreamToken?: string;
  upstreamUser?: string;
  upstreamPassword?: string;
  upstreamTopics?: string;
  upstreamMinPriority?: number | string;
  upstreamTimeoutMs?: number | string;
}

const PRIORITY_NAMES: Record<string, number> = {
  min: 1,
  low: 2,
  default: 3,
  high: 4,
  urgent: 5,
  max: 5,
};

export function parseMinPriority(raw: unknown): number {
  if (raw === undefined || raw === null || raw === '') {
    return 0;
  }
  if (typeof raw === 'number') {
    return Number.isInteger(raw) && raw >= 0 && raw <= 5 ? raw : 0;
  }
  const normalized = String(raw).trim().toLowerCase();
  if (!normalized) {
    return 0;
  }
  const named = PRIORITY_NAMES[normalized];
  if (named !== undefined) {
    return named;
  }
  if (/^[0-5]$/.test(normalized)) {
    return Number(normalized);
  }
  return 0;
}

export function getRelayConfig(event?: H3Event): RelayConfig {
  const runtimeConfigFn = (globalThis as { useRuntimeConfig?: (e?: H3Event) => RelayRuntimeConfig }).useRuntimeConfig;
  const rc = runtimeConfigFn ? runtimeConfigFn(event) : undefined;

  const rawUrl = (rc?.upstreamUrl || process.env.NUXT_UPSTREAM_URL || process.env.AUDITARR_UPSTREAM_URL || '').trim();
  const upstreamUrl = rawUrl.replace(/\/+$/, '');
  const upstreamToken = (rc?.upstreamToken || process.env.NUXT_UPSTREAM_TOKEN || process.env.AUDITARR_UPSTREAM_TOKEN || '').trim();
  const upstreamUser = (rc?.upstreamUser || process.env.NUXT_UPSTREAM_USER || process.env.AUDITARR_UPSTREAM_USER || '').trim();
  const upstreamPassword = (rc?.upstreamPassword || process.env.NUXT_UPSTREAM_PASSWORD || process.env.AUDITARR_UPSTREAM_PASSWORD || '').trim();
  const rawTopics = (rc?.upstreamTopics || process.env.NUXT_UPSTREAM_TOPICS || process.env.AUDITARR_UPSTREAM_TOPICS || '').trim();
  const upstreamTopics = rawTopics
    ? rawTopics.split(',').map(t => t.trim().toLowerCase()).filter(Boolean)
    : [];
  const rawTimeout = Number(rc?.upstreamTimeoutMs || process.env.NUXT_UPSTREAM_TIMEOUT_MS || process.env.AUDITARR_UPSTREAM_TIMEOUT_MS || 5000);
  const timeoutMs = Number.isFinite(rawTimeout) && rawTimeout > 0 ? rawTimeout : 5000;
  const minPriority = parseMinPriority(
    rc?.upstreamMinPriority || process.env.NUXT_UPSTREAM_MIN_PRIORITY || process.env.AUDITARR_UPSTREAM_MIN_PRIORITY,
  );

  return {
    upstreamUrl,
    upstreamToken,
    upstreamUser,
    upstreamPassword,
    upstreamTopics,
    minPriority,
    timeoutMs,
  };
}

export function shouldRelayTopic(topic: string, allowlist: string[]): boolean {
  if (allowlist.length === 0) {
    return true;
  }
  return allowlist.includes(topic.trim().toLowerCase());
}

export function shouldRelayPriority(priority: number, minPriority: number): boolean {
  return minPriority <= 0 || priority >= minPriority;
}

export function buildUpstreamRequest(
  message: MessageResponse,
  config: RelayConfig,
): { url: string; init: RequestInit } {
  const url = `${config.upstreamUrl.replace(/\/+$/, '')}/${encodeURIComponent(message.topic)}`;
  const headers: Record<string, string> = {
    'Content-Type': 'text/plain; charset=utf-8',
    'X-Priority': String(message.priority),
    'X-AuditArr-Relayed': '1',
  };

  if (message.title) headers['X-Title'] = message.title;
  if (message.tags?.length) headers['X-Tags'] = message.tags.join(',');
  if (message.click) headers['X-Click'] = message.click;
  if (message.icon) headers['X-Icon'] = message.icon;
  if (message.actions?.length) headers['X-Actions'] = JSON.stringify(message.actions);

  if (config.upstreamToken) {
    headers.Authorization = `Bearer ${config.upstreamToken}`;
  }
  else if (config.upstreamUser && config.upstreamPassword) {
    const encoded = Buffer.from(`${config.upstreamUser}:${config.upstreamPassword}`, 'utf8').toString('base64');
    headers.Authorization = `Basic ${encoded}`;
  }

  return {
    url,
    init: {
      method: 'POST',
      headers,
      body: message.message,
      signal: AbortSignal.timeout(config.timeoutMs),
    },
  };
}

export async function relayToUpstreamNtfy(
  message: MessageResponse,
  options: { event?: H3Event; config?: RelayConfig; fetchFn?: typeof fetch } = {},
): Promise<RelayResult> {
  const config = options.config ?? getRelayConfig(options.event);
  if (!config.upstreamUrl) {
    return { forwarded: false };
  }

  if (!shouldRelayTopic(message.topic, config.upstreamTopics)) {
    return { forwarded: false };
  }

  if (!shouldRelayPriority(message.priority, config.minPriority)) {
    return { forwarded: false };
  }

  const fetchImpl = options.fetchFn ?? fetch;
  const { url, init } = buildUpstreamRequest(message, config);

  try {
    const response = await fetchImpl(url, init);
    if (!response.ok) {
      const error = `Upstream ntfy returned HTTP ${response.status}`;
      consola.warn(`[AuditArr] Relay failed for topic "${message.topic}": ${error}`);
      return { forwarded: false, status: response.status, error };
    }
    return { forwarded: true, status: response.status };
  }
  catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    consola.warn(`[AuditArr] Relay failed for topic "${message.topic}": ${error}`);
    return { forwarded: false, error };
  }
}
