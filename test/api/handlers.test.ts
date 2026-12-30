import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { createApp, createRouter, toNodeListener } from 'h3';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as schema from '../../server/db/schema.sqlite';

const holder = vi.hoisted(() => ({
  db: null as unknown as ReturnType<typeof drizzle<typeof schema>>,
}));

vi.mock('@nuxthub/db', () => ({
  get db() {
    return holder.db;
  },
  schema,
}));

const migrationFiles = [
  'server/db/migrations/sqlite/0000_green_aaron_stack.sql',
  'server/db/migrations/sqlite/0002_overconfident_meltdown.sql',
];

describe('API handlers integration', () => {
  let client: Client;
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    client = createClient({ url: ':memory:' });
    for (const relPath of migrationFiles) {
      const sqlContent = readFileSync(resolve(process.cwd(), relPath), 'utf8')
        .replaceAll('--> statement-breakpoint', '\n');
      await client.executeMultiple(sqlContent);
    }
    holder.db = drizzle(client, { schema });

    const [postTopic, getTopic, getMessages, getTopics] = await Promise.all([
      import('../../server/api/[topic].post').then(m => m.default),
      import('../../server/api/[topic].get').then(m => m.default),
      import('../../server/api/messages.get').then(m => m.default),
      import('../../server/api/topics.get').then(m => m.default),
    ]);

    const app = createApp();
    const router = createRouter();
    router.post('/api/:topic', postTopic);
    router.get('/api/messages', getMessages);
    router.get('/api/topics', getTopics);
    router.get('/api/:topic', getTopic);
    app.use(router);

    server = createServer(toNodeListener(app));
    await new Promise<void>(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  beforeEach(async () => {
    delete process.env.AUDITARR_API_TOKEN;
    delete process.env.NUXT_API_TOKEN;
    await client.execute('DELETE FROM messages');
  });

  afterAll(async () => {
    await new Promise<void>((resolveClose, rejectClose) => {
      server.close(err => (err ? rejectClose(err) : resolveClose()));
    });
    client.close();
  });

  it('publishes messages via headers, normalizes topic casing, and handles concurrent inserts', async () => {
    const [res1, res2] = await Promise.all([
      fetch(`${baseUrl}/api/Sonarr`, {
        method: 'POST',
        headers: {
          'X-Title': 'Episode One',
          'X-Priority': 'high',
          'X-Tags': 'tv, download',
          'X-Filename': 'ep1.mkv',
        },
        body: 'First episode imported',
      }),
      fetch(`${baseUrl}/api/Sonarr`, {
        method: 'POST',
        headers: {
          'X-Title': 'Episode Two',
          'X-Priority': '2',
        },
        body: 'Second episode imported',
      }),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    const body1 = await res1.json();
    const body2 = await res2.json();

    expect(body1.id).not.toBe(body2.id);
    expect(body1.topic).toBe('sonarr');
    expect(body1.title).toBe('Episode One');
    expect(body1.priority).toBe(4);
    expect(body1.tags).toEqual(['tv', 'download']);
    expect(body1.metadata?.fileName).toBe('ep1.mkv');
    expect(body1.metadata?.filename).toBeUndefined();
    expect(body2.topic).toBe('sonarr');
    expect(body2.title).toBe('Episode Two');
    expect(body2.priority).toBe(2);
  });

  it('supports mixed-case query params and JSON request bodies', async () => {
    const queryRes = await fetch(`${baseUrl}/api/Radarr?Title=Query%20Movie&Priority=urgent&Tags=movie,4k&message=Grabbed`, {
      method: 'POST',
    });
    expect(queryRes.status).toBe(200);
    const queryMsg = await queryRes.json();
    expect(queryMsg.topic).toBe('radarr');
    expect(queryMsg.title).toBe('Query Movie');
    expect(queryMsg.priority).toBe(5);
    expect(queryMsg.tags).toEqual(['movie', '4k']);
    expect(queryMsg.message).toBe('Grabbed');

    const jsonRes = await fetch(`${baseUrl}/api/System`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Backup OK',
        message: 'Nightly backup finished',
        priority: 3,
        tags: ['backup', 'ok'],
        metadata: {
          poster: 'https://example.com/poster.jpg',
          imdbId: 'tt0111161',
          customFormatScore: 0,
        },
      }),
    });
    expect(jsonRes.status).toBe(200);
    const jsonMsg = await jsonRes.json();
    expect(jsonMsg.topic).toBe('system');
    expect(jsonMsg.title).toBe('Backup OK');
    expect(jsonMsg.message).toBe('Nightly backup finished');
    expect(jsonMsg.metadata?.poster).toBe('https://example.com/poster.jpg');
    expect(jsonMsg.metadata?.imdbId).toBe('tt0111161');
    expect(jsonMsg.metadata?.customFormatScore).toBe(0);
  });

  it('returns 400 on invalid priority, URL, or actions JSON, and 413 on oversized bodies', async () => {
    const badPriority = await fetch(`${baseUrl}/api/test`, {
      method: 'POST',
      headers: { 'X-Priority': '99' },
      body: 'hi',
    });
    expect(badPriority.status).toBe(400);

    const badUrl = await fetch(`${baseUrl}/api/test`, {
      method: 'POST',
      headers: { 'X-Click': 'not-a-url' },
      body: 'hi',
    });
    expect(badUrl.status).toBe(400);

    const badActions = await fetch(`${baseUrl}/api/test`, {
      method: 'POST',
      headers: { 'X-Actions': '{broken' },
      body: 'hi',
    });
    expect(badActions.status).toBe(400);

    const oversized = await fetch(`${baseUrl}/api/test`, {
      method: 'POST',
      body: 'x'.repeat(1024 * 1024 + 10),
    });
    expect(oversized.status).toBe(413);
  });

  it('enforces optional AUDITARR_API_TOKEN when configured', async () => {
    process.env.AUDITARR_API_TOKEN = 'secret-token-123';

    const unauth = await fetch(`${baseUrl}/api/test`, {
      method: 'POST',
      body: 'nope',
    });
    expect(unauth.status).toBe(401);

    const wrong = await fetch(`${baseUrl}/api/test`, {
      method: 'POST',
      headers: { Authorization: 'Bearer wrong-token' },
      body: 'nope',
    });
    expect(wrong.status).toBe(401);

    const okHeader = await fetch(`${baseUrl}/api/test`, {
      method: 'POST',
      headers: { Authorization: 'Bearer secret-token-123' },
      body: 'allowed via header',
    });
    expect(okHeader.status).toBe(200);

    const okQuery = await fetch(`${baseUrl}/api/test?auth=secret-token-123`, {
      method: 'POST',
      body: 'allowed via query',
    });
    expect(okQuery.status).toBe(200);
  });

  it('queries topic messages case-insensitively with limit and offset', async () => {
    for (let i = 1; i <= 5; i++) {
      await holder.db.insert(schema.messages).values({
        topic: 'sonarr',
        message: `Message ${i}`,
        priority: 3,
        event: 'message',
        createdAt: new Date(`2026-09-12T10:0${i}:00Z`),
      });
    }

    const res = await fetch(`${baseUrl}/api/Sonarr?limit=2&offset=1`);
    expect(res.status).toBe(200);
    const items = await res.json();
    expect(items).toHaveLength(2);
    expect(items[0].message).toBe('Message 4');
    expect(items[1].message).toBe('Message 3');
  });

  it('filters messages with inclusive endDate, mixed-case topic, search, pagination, and SQL stats', async () => {
    const now = new Date();
    const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
    const targetDayMid = new Date('2026-09-12T15:30:00Z');

    await holder.db.insert(schema.messages).values([
      {
        topic: 'sonarr',
        message: 'Target day afternoon message',
        title: 'Afternoon',
        priority: 5,
        event: 'message',
        createdAt: targetDayMid,
      },
      {
        topic: 'radarr',
        message: 'Older high priority movie alert',
        title: 'Blade Runner',
        priority: 4,
        event: 'message',
        createdAt: threeDaysAgo,
      },
      {
        topic: 'system',
        message: 'Recent routine backup',
        title: 'Backup',
        priority: 2,
        event: 'message',
        createdAt: now,
      },
      {
        topic: 'system',
        message: 'Recent urgent disk warning',
        title: 'Disk Full',
        priority: 5,
        event: 'message',
        createdAt: now,
      },
    ]);

    // Inclusive endDate on YYYY-MM-DD captures afternoon message on 2026-09-12
    const dateRes = await fetch(`${baseUrl}/api/messages?startDate=2026-09-12&endDate=2026-09-12`);
    expect(dateRes.status).toBe(200);
    const datePage = await dateRes.json();
    expect(datePage.total).toBe(1);
    expect(datePage.messages[0].title).toBe('Afternoon');

    // Invalid date returns 400
    const badDateRes = await fetch(`${baseUrl}/api/messages?endDate=invalid-date`);
    expect(badDateRes.status).toBe(400);

    // Mixed-case topic filter works
    const topicRes = await fetch(`${baseUrl}/api/messages?topic=Sonarr`);
    expect(topicRes.status).toBe(200);
    const topicPage = await topicRes.json();
    expect(topicPage.total).toBe(1);
    expect(topicPage.messages[0].topic).toBe('sonarr');

    // 'all' topic returns everything with pagination & full SQL-aggregated stats
    const pageRes = await fetch(`${baseUrl}/api/messages?topic=all&limit=2&offset=0`);
    expect(pageRes.status).toBe(200);
    const page = await pageRes.json();
    expect(page.messages).toHaveLength(2);
    expect(page.total).toBe(4);
    expect(page.highPriorityCount).toBe(3);
    expect(page.recentCount).toBe(2);

    // Search matches across title/message/topic
    const searchRes = await fetch(`${baseUrl}/api/messages?search=Blade`);
    const searchPage = await searchRes.json();
    expect(searchPage.total).toBe(1);
    expect(searchPage.messages[0].topic).toBe('radarr');

    // GET /api/topics returns sorted unique topics
    const topicsRes = await fetch(`${baseUrl}/api/topics`);
    expect(topicsRes.status).toBe(200);
    expect(await topicsRes.json()).toEqual(['radarr', 'sonarr', 'system']);
  });
});
