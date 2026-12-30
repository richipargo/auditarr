import { describe, expect, it, vi } from 'vitest';
import {
  buildUpstreamRequest,
  relayToUpstreamNtfy,
  shouldRelayTopic,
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

    expect(fetchFn).not.toHaveBeenCalled();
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
});
