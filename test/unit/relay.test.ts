import { describe, expect, it, vi } from 'vitest';
import {
  buildAppriseRequest,
  buildUpstreamRequest,
  getAppriseRelayConfig,
  getRelayConfig,
  mapPriorityToAppriseType,
  parseMinPriority,
  relayMessage,
  relayToApprise,
  relayToUpstreamNtfy,
  resolveAppriseNotifyUrl,
  shouldRelayPriority,
  shouldRelayTopic,
  type AppriseRelayConfig,
  type RelayConfig,
} from '../../server/utils/relay';
import type { MessageResponse } from '../../server/schemas/message';

const sampleMessage: MessageResponse = {
  id: '42',
  time: '2026-09-12T10:00:00.000Z',
  topic: 'sonarr',
  message: 'Episode downloaded',
  title: 'Sonarr Update',
  priority: 4,
  tags: ['tv', 'download'],
  click: 'https://sonarr.example.com',
  event: 'message',
};

const baseConfig: RelayConfig = {
  upstreamUrl: 'https://ntfy.example.com/',
  upstreamToken: 'tok-abc',
  upstreamUser: '',
  upstreamPassword: '',
  upstreamTopics: [],
  minPriority: 0,
  timeoutMs: 3000,
};

const baseAppriseConfig: AppriseRelayConfig = {
  appriseUrl: 'http://apprise:8000/',
  appriseKey: 'ops',
  appriseUrls: '',
  appriseTag: '',
  appriseToken: '',
  appriseUser: '',
  apprisePassword: '',
  appriseTopics: [],
  minPriority: 5,
  timeoutMs: 3000,
};

describe('relay utilities', () => {
  it('checks topic allowlists case-insensitively', () => {
    expect(shouldRelayTopic('sonarr', [])).toBe(true);
    expect(shouldRelayTopic('Sonarr', ['sonarr', 'radarr'])).toBe(true);
    expect(shouldRelayTopic('system', ['sonarr', 'radarr'])).toBe(false);
  });

  it('builds Bearer and Basic upstream requests with loop-guard header', () => {
    const bearer = buildUpstreamRequest(sampleMessage, baseConfig);
    expect(bearer.url).toBe('https://ntfy.example.com/sonarr');
    expect(bearer.init.headers).toMatchObject({
      'X-Title': 'Sonarr Update',
      'X-Priority': '4',
      'X-Tags': 'tv,download',
      'X-Click': 'https://sonarr.example.com',
      'X-AuditArr-Relayed': '1',
      Authorization: 'Bearer tok-abc',
    });

    const basic = buildUpstreamRequest(sampleMessage, {
      ...baseConfig,
      upstreamToken: '',
      upstreamUser: 'alice',
      upstreamPassword: 'pw',
    });
    expect((basic.init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from('alice:pw').toString('base64')}`,
    );
  });

  it('no-ops when upstreamUrl is empty or topic is excluded', async () => {
    const fetchFn = vi.fn<typeof fetch>();

    expect(await relayToUpstreamNtfy(sampleMessage, {
      config: { ...baseConfig, upstreamUrl: '' },
      fetchFn,
    })).toEqual({ forwarded: false });

    expect(await relayToUpstreamNtfy(sampleMessage, {
      config: { ...baseConfig, upstreamTopics: ['radarr'] },
      fetchFn,
    })).toEqual({ forwarded: false });

    expect(await relayToUpstreamNtfy(sampleMessage, {
      config: { ...baseConfig, minPriority: 5 },
      fetchFn,
    })).toEqual({ forwarded: false });

    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('parses and enforces minimum priority threshold for upstream relay', async () => {
    expect(shouldRelayPriority(1, 0)).toBe(true);
    expect(shouldRelayPriority(3, 4)).toBe(false);
    expect(shouldRelayPriority(4, 4)).toBe(true);
    expect(shouldRelayPriority(5, 4)).toBe(true);

    expect(parseMinPriority(undefined)).toBe(0);
    expect(parseMinPriority('4')).toBe(4);
    expect(parseMinPriority('high')).toBe(4);
    expect(parseMinPriority('URGENT')).toBe(5);
    expect(parseMinPriority('invalid')).toBe(0);

    const prevAuditarr = process.env.AUDITARR_UPSTREAM_MIN_PRIORITY;
    const prevNuxt = process.env.NUXT_UPSTREAM_MIN_PRIORITY;
    try {
      delete process.env.NUXT_UPSTREAM_MIN_PRIORITY;
      process.env.AUDITARR_UPSTREAM_MIN_PRIORITY = 'high';
      expect(getRelayConfig().minPriority).toBe(4);

      process.env.AUDITARR_UPSTREAM_MIN_PRIORITY = '5';
      expect(getRelayConfig().minPriority).toBe(5);
    }
    finally {
      if (prevAuditarr === undefined) delete process.env.AUDITARR_UPSTREAM_MIN_PRIORITY;
      else process.env.AUDITARR_UPSTREAM_MIN_PRIORITY = prevAuditarr;
      if (prevNuxt === undefined) delete process.env.NUXT_UPSTREAM_MIN_PRIORITY;
      else process.env.NUXT_UPSTREAM_MIN_PRIORITY = prevNuxt;
    }

    const okFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response('ok', { status: 200 }));
    expect(await relayToUpstreamNtfy(sampleMessage, {
      config: { ...baseConfig, minPriority: 4 },
      fetchFn: okFetch,
    })).toEqual({ forwarded: true, status: 200 });
    expect(okFetch).toHaveBeenCalledTimes(1);
  });

  it('handles HTTP failures and network exceptions gracefully', async () => {
    const okFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response('ok', { status: 200 }));
    expect(await relayToUpstreamNtfy(sampleMessage, { config: baseConfig, fetchFn: okFetch })).toEqual({
      forwarded: true,
      status: 200,
    });

    const failFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response('bad', { status: 502 }));
    const failRes = await relayToUpstreamNtfy(sampleMessage, { config: baseConfig, fetchFn: failFetch });
    expect(failRes.forwarded).toBe(false);
    expect(failRes.status).toBe(502);

    const throwFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error('network down'));
    const throwRes = await relayToUpstreamNtfy(sampleMessage, { config: baseConfig, fetchFn: throwFetch });
    expect(throwRes.forwarded).toBe(false);
    expect(throwRes.error).toContain('network down');
  });

  it('resolves Apprise notify URLs and maps priorities to Apprise types', () => {
    expect(resolveAppriseNotifyUrl('', 'ops')).toBe('');
    expect(resolveAppriseNotifyUrl('http://apprise:8000/', 'ops')).toBe('http://apprise:8000/notify/ops');
    expect(resolveAppriseNotifyUrl('http://apprise:8000', '')).toBe('http://apprise:8000/notify');
    expect(resolveAppriseNotifyUrl('http://apprise:8000/notify/', 'ops')).toBe('http://apprise:8000/notify');
    expect(resolveAppriseNotifyUrl('http://apprise:8000/notify/custom/', 'ops')).toBe('http://apprise:8000/notify/custom');

    expect(mapPriorityToAppriseType(5)).toBe('failure');
    expect(mapPriorityToAppriseType(4)).toBe('warning');
    expect(mapPriorityToAppriseType(3)).toBe('info');
    expect(mapPriorityToAppriseType(1)).toBe('info');
  });

  it('builds Apprise JSON requests with title prefixing, optional urls/tag, auth, and loop guard', () => {
    const req = buildAppriseRequest(
      { ...sampleMessage, priority: 5, title: 'Import Failed' },
      { ...baseAppriseConfig, appriseUrls: 'discord://id/tok', appriseTag: 'critical', appriseToken: 'tok-app' },
    );
    expect(req.url).toBe('http://apprise:8000/notify/ops');
    expect(req.init.headers).toMatchObject({
      'Content-Type': 'application/json; charset=utf-8',
      'X-AuditArr-Relayed': '1',
      Authorization: 'Bearer tok-app',
    });
    expect(JSON.parse(String(req.init.body))).toEqual({
      title: '[sonarr] Import Failed',
      body: 'Episode downloaded',
      type: 'failure',
      format: 'text',
      urls: 'discord://id/tok',
      tag: 'critical',
    });

    const alreadyPrefixed = buildAppriseRequest(
      { ...sampleMessage, priority: 5, title: 'Sonarr Health Error' },
      { ...baseAppriseConfig, appriseUser: 'alice', apprisePassword: 'pw' },
    );
    expect(JSON.parse(String(alreadyPrefixed.init.body)).title).toBe('Sonarr Health Error');
    expect((alreadyPrefixed.init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from('alice:pw').toString('base64')}`,
    );

    const untitled = buildAppriseRequest(
      { ...sampleMessage, priority: 5, title: undefined },
      baseAppriseConfig,
    );
    expect(JSON.parse(String(untitled.init.body)).title).toBe('[sonarr] Alert');
  });

  it('defaults Apprise minPriority to 5 and parses overrides cleanly', () => {
    const prevAuditarrMin = process.env.AUDITARR_APPRISE_MIN_PRIORITY;
    const prevNuxtMin = process.env.NUXT_APPRISE_MIN_PRIORITY;
    const prevAuditarrUrl = process.env.AUDITARR_APPRISE_URL;
    const prevNuxtUrl = process.env.NUXT_APPRISE_URL;
    try {
      delete process.env.AUDITARR_APPRISE_MIN_PRIORITY;
      delete process.env.NUXT_APPRISE_MIN_PRIORITY;
      delete process.env.AUDITARR_APPRISE_URL;
      delete process.env.NUXT_APPRISE_URL;
      expect(getAppriseRelayConfig().minPriority).toBe(5);

      process.env.AUDITARR_APPRISE_MIN_PRIORITY = '4';
      expect(getAppriseRelayConfig().minPriority).toBe(4);

      process.env.AUDITARR_APPRISE_MIN_PRIORITY = 'high';
      expect(getAppriseRelayConfig().minPriority).toBe(4);

      process.env.AUDITARR_APPRISE_MIN_PRIORITY = 'critical';
      expect(getAppriseRelayConfig().minPriority).toBe(5);

      process.env.AUDITARR_APPRISE_MIN_PRIORITY = '0';
      expect(getAppriseRelayConfig().minPriority).toBe(0);

      process.env.AUDITARR_APPRISE_MIN_PRIORITY = 'all';
      expect(getAppriseRelayConfig().minPriority).toBe(0);

      process.env.AUDITARR_APPRISE_MIN_PRIORITY = 'nonsense';
      expect(getAppriseRelayConfig().minPriority).toBe(5);
    }
    finally {
      if (prevAuditarrMin === undefined) delete process.env.AUDITARR_APPRISE_MIN_PRIORITY;
      else process.env.AUDITARR_APPRISE_MIN_PRIORITY = prevAuditarrMin;
      if (prevNuxtMin === undefined) delete process.env.NUXT_APPRISE_MIN_PRIORITY;
      else process.env.NUXT_APPRISE_MIN_PRIORITY = prevNuxtMin;
      if (prevAuditarrUrl === undefined) delete process.env.AUDITARR_APPRISE_URL;
      else process.env.AUDITARR_APPRISE_URL = prevAuditarrUrl;
      if (prevNuxtUrl === undefined) delete process.env.NUXT_APPRISE_URL;
      else process.env.NUXT_APPRISE_URL = prevNuxtUrl;
    }
  });

  it('relays urgent alerts to Apprise, skips lower priorities, and handles failures gracefully', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response('ok', { status: 200 }));

    // sampleMessage has priority 4; default minPriority 5 skips it
    expect(await relayToApprise(sampleMessage, { config: baseAppriseConfig, fetchFn })).toEqual({ forwarded: false });
    expect(await relayToApprise(
      { ...sampleMessage, priority: 5 },
      { config: { ...baseAppriseConfig, appriseTopics: ['radarr'] }, fetchFn },
    )).toEqual({ forwarded: false });
    expect(fetchFn).not.toHaveBeenCalled();

    // Priority 5 forwards to Apprise
    expect(await relayToApprise(
      { ...sampleMessage, priority: 5 },
      { config: baseAppriseConfig, fetchFn },
    )).toEqual({ forwarded: true, status: 200 });
    expect(fetchFn).toHaveBeenCalledTimes(1);

    // Custom minPriority 4 forwards priority 4
    expect(await relayToApprise(
      sampleMessage,
      { config: { ...baseAppriseConfig, minPriority: 4 }, fetchFn },
    )).toEqual({ forwarded: true, status: 200 });
    expect(fetchFn).toHaveBeenCalledTimes(2);

    const failFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response('err', { status: 500 }));
    const failRes = await relayToApprise({ ...sampleMessage, priority: 5 }, { config: baseAppriseConfig, fetchFn: failFetch });
    expect(failRes.forwarded).toBe(false);
    expect(failRes.status).toBe(500);

    const throwFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error('apprise down'));
    const throwRes = await relayToApprise({ ...sampleMessage, priority: 5 }, { config: baseAppriseConfig, fetchFn: throwFetch });
    expect(throwRes.forwarded).toBe(false);
    expect(throwRes.error).toContain('apprise down');

    // relayMessage forwards to both ntfy and Apprise
    const bothFetch = vi.fn<typeof fetch>().mockImplementation(async () => new Response('ok', { status: 200 }));
    const bothRes = await relayMessage(
      { ...sampleMessage, priority: 5 },
      { ntfyConfig: baseConfig, appriseConfig: baseAppriseConfig, fetchFn: bothFetch },
    );
    expect(bothRes).toEqual({
      ntfy: { forwarded: true, status: 200 },
      apprise: { forwarded: true, status: 200 },
    });
    expect(bothFetch).toHaveBeenCalledTimes(2);
  });
});
