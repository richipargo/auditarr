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

export interface AppriseRelayConfig {
  appriseUrl: string;
  appriseKey: string;
  appriseUrls: string;
  appriseTag: string;
  appriseToken: string;
  appriseUser: string;
  apprisePassword: string;
  appriseTopics: string[];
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
  appriseUrl?: string;
  appriseKey?: string;
  appriseUrls?: string;
  appriseTag?: string;
  appriseToken?: string;
  appriseUser?: string;
  apprisePassword?: string;
  appriseTopics?: string;
  appriseMinPriority?: number | string;
  appriseTimeoutMs?: number | string;
}

const PRIORITY_NAMES: Record<string, number> = {
  all: 0,
  min: 1,
  low: 2,
  default: 3,
  high: 4,
  urgent: 5,
  critical: 5,
  max: 5,
};

function firstNonEmpty(...values: Array<string | number | undefined | null>): string | number | undefined {
  for (const val of values) {
    if (val === undefined || val === null) continue;
    if (typeof val === 'string') {
      if (val.trim() !== '') return val;
      continue;
    }
    return val;
  }
  return undefined;
}

function parseTopicList(raw: string): string[] {
  const trimmed = raw.trim();
  return trimmed
    ? trimmed.split(',').map(t => t.trim().toLowerCase()).filter(Boolean)
    : [];
}

function parseTimeoutMs(raw: string | number | undefined): number {
  const parsed = Number(raw || 5000);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 5000;
}

function applyAuthHeader(
  headers: Record<string, string>,
  token: string,
  user: string,
  password: string,
): void {
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  else if (user && password) {
    const encoded = Buffer.from(`${user}:${password}`, 'utf8').toString('base64');
    headers.Authorization = `Basic ${encoded}`;
  }
}

export function parseMinPriority(raw: unknown, defaultValue = 0): number {
  if (raw === undefined || raw === null || raw === '') {
    return defaultValue;
  }
  if (typeof raw === 'number') {
    return Number.isInteger(raw) && raw >= 0 && raw <= 5 ? raw : defaultValue;
  }
  const normalized = String(raw).trim().toLowerCase();
  if (!normalized) {
    return defaultValue;
  }
  const named = PRIORITY_NAMES[normalized];
  if (named !== undefined) {
    return named;
  }
  if (/^[0-5]$/.test(normalized)) {
    return Number(normalized);
  }
  return defaultValue;
}

function readRuntimeConfig(event?: H3Event): RelayRuntimeConfig | undefined {
  const runtimeConfigFn = (globalThis as { useRuntimeConfig?: (e?: H3Event) => RelayRuntimeConfig }).useRuntimeConfig;
  return runtimeConfigFn ? runtimeConfigFn(event) : undefined;
}

export function getRelayConfig(event?: H3Event): RelayConfig {
  const rc = readRuntimeConfig(event);

  const rawUrl = (rc?.upstreamUrl || process.env.NUXT_UPSTREAM_URL || process.env.AUDITARR_UPSTREAM_URL || '').trim();
  const upstreamUrl = rawUrl.replace(/\/+$/, '');
  const upstreamToken = (rc?.upstreamToken || process.env.NUXT_UPSTREAM_TOKEN || process.env.AUDITARR_UPSTREAM_TOKEN || '').trim();
  const upstreamUser = (rc?.upstreamUser || process.env.NUXT_UPSTREAM_USER || process.env.AUDITARR_UPSTREAM_USER || '').trim();
  const upstreamPassword = (rc?.upstreamPassword || process.env.NUXT_UPSTREAM_PASSWORD || process.env.AUDITARR_UPSTREAM_PASSWORD || '').trim();
  const rawTopics = rc?.upstreamTopics || process.env.NUXT_UPSTREAM_TOPICS || process.env.AUDITARR_UPSTREAM_TOPICS || '';
  const upstreamTopics = parseTopicList(rawTopics);
  const timeoutMs = parseTimeoutMs(
    rc?.upstreamTimeoutMs || process.env.NUXT_UPSTREAM_TIMEOUT_MS || process.env.AUDITARR_UPSTREAM_TIMEOUT_MS,
  );
  const minPriority = parseMinPriority(
    firstNonEmpty(rc?.upstreamMinPriority, process.env.NUXT_UPSTREAM_MIN_PRIORITY, process.env.AUDITARR_UPSTREAM_MIN_PRIORITY),
    0,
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

export function getAppriseRelayConfig(event?: H3Event): AppriseRelayConfig {
  const rc = readRuntimeConfig(event);

  const appriseUrl = (rc?.appriseUrl || process.env.NUXT_APPRISE_URL || process.env.AUDITARR_APPRISE_URL || '').trim().replace(/\/+$/, '');
  const appriseKey = (rc?.appriseKey || process.env.NUXT_APPRISE_KEY || process.env.AUDITARR_APPRISE_KEY || '').trim();
  const appriseUrls = (rc?.appriseUrls || process.env.NUXT_APPRISE_URLS || process.env.AUDITARR_APPRISE_URLS || '').trim();
  const appriseTag = (rc?.appriseTag || process.env.NUXT_APPRISE_TAG || process.env.AUDITARR_APPRISE_TAG || '').trim();
  const appriseToken = (rc?.appriseToken || process.env.NUXT_APPRISE_TOKEN || process.env.AUDITARR_APPRISE_TOKEN || '').trim();
  const appriseUser = (rc?.appriseUser || process.env.NUXT_APPRISE_USER || process.env.AUDITARR_APPRISE_USER || '').trim();
  const apprisePassword = (rc?.apprisePassword || process.env.NUXT_APPRISE_PASSWORD || process.env.AUDITARR_APPRISE_PASSWORD || '').trim();
  const rawTopics = rc?.appriseTopics || process.env.NUXT_APPRISE_TOPICS || process.env.AUDITARR_APPRISE_TOPICS || '';
  const appriseTopics = parseTopicList(rawTopics);
  const timeoutMs = parseTimeoutMs(
    rc?.appriseTimeoutMs || process.env.NUXT_APPRISE_TIMEOUT_MS || process.env.AUDITARR_APPRISE_TIMEOUT_MS,
  );
  const minPriority = parseMinPriority(
    firstNonEmpty(rc?.appriseMinPriority, process.env.NUXT_APPRISE_MIN_PRIORITY, process.env.AUDITARR_APPRISE_MIN_PRIORITY),
    5,
  );

  return {
    appriseUrl,
    appriseKey,
    appriseUrls,
    appriseTag,
    appriseToken,
    appriseUser,
    apprisePassword,
    appriseTopics,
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

export function resolveAppriseNotifyUrl(appriseUrl: string, appriseKey?: string): string {
  const trimmed = appriseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '';
  }
  if (/\/notify(\/|$)/i.test(trimmed)) {
    return trimmed;
  }
  const key = appriseKey?.trim() ?? '';
  return key
    ? `${trimmed}/notify/${encodeURIComponent(key)}`
    : `${trimmed}/notify`;
}

export function mapPriorityToAppriseType(priority: number): 'failure' | 'warning' | 'info' {
  if (priority >= 5) return 'failure';
  if (priority === 4) return 'warning';
  return 'info';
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

  applyAuthHeader(headers, config.upstreamToken, config.upstreamUser, config.upstreamPassword);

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

export function buildAppriseRequest(
  message: MessageResponse,
  config: AppriseRelayConfig,
): { url: string; init: RequestInit } {
  const url = resolveAppriseNotifyUrl(config.appriseUrl, config.appriseKey);
  const rawTitle = message.title?.trim() ?? '';
  const topicLower = message.topic.toLowerCase();
  let title: string;
  if (!rawTitle) {
    title = `[${message.topic}] Alert`;
  }
  else if (
    rawTitle.toLowerCase().startsWith(topicLower)
    || rawTitle.toLowerCase().startsWith(`[${topicLower}]`)
  ) {
    title = rawTitle;
  }
  else {
    title = `[${message.topic}] ${rawTitle}`;
  }

  const payload: Record<string, string> = {
    title,
    body: message.message,
    type: mapPriorityToAppriseType(message.priority),
    format: 'text',
  };
  if (config.appriseUrls) {
    payload.urls = config.appriseUrls;
  }
  if (config.appriseTag) {
    payload.tag = config.appriseTag;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'X-AuditArr-Relayed': '1',
  };
  applyAuthHeader(headers, config.appriseToken, config.appriseUser, config.apprisePassword);

  return {
    url,
    init: {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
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

export async function relayToApprise(
  message: MessageResponse,
  options: { event?: H3Event; config?: AppriseRelayConfig; fetchFn?: typeof fetch } = {},
): Promise<RelayResult> {
  const config = options.config ?? getAppriseRelayConfig(options.event);
  if (!config.appriseUrl) {
    return { forwarded: false };
  }

  if (!shouldRelayTopic(message.topic, config.appriseTopics)) {
    return { forwarded: false };
  }

  if (!shouldRelayPriority(message.priority, config.minPriority)) {
    return { forwarded: false };
  }

  const fetchImpl = options.fetchFn ?? fetch;
  const { url, init } = buildAppriseRequest(message, config);

  try {
    const response = await fetchImpl(url, init);
    if (!response.ok) {
      const error = `Apprise returned HTTP ${response.status}`;
      consola.warn(`[AuditArr] Apprise relay failed for topic "${message.topic}": ${error}`);
      return { forwarded: false, status: response.status, error };
    }
    return { forwarded: true, status: response.status };
  }
  catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    consola.warn(`[AuditArr] Apprise relay failed for topic "${message.topic}": ${error}`);
    return { forwarded: false, error };
  }
}

export async function relayMessage(
  message: MessageResponse,
  options: {
    event?: H3Event;
    ntfyConfig?: RelayConfig;
    appriseConfig?: AppriseRelayConfig;
    fetchFn?: typeof fetch;
  } = {},
): Promise<{ ntfy: RelayResult; apprise: RelayResult }> {
  const [ntfy, apprise] = await Promise.all([
    relayToUpstreamNtfy(message, {
      event: options.event,
      config: options.ntfyConfig,
      fetchFn: options.fetchFn,
    }),
    relayToApprise(message, {
      event: options.event,
      config: options.appriseConfig,
      fetchFn: options.fetchFn,
    }),
  ]);
  return { ntfy, apprise };
}
