import { readdirSync, readFileSync } from 'node:fs';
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

const migrationsDir = resolve(process.cwd(), 'server/db/migrations/sqlite');
const migrationFiles = readdirSync(migrationsDir)
  .filter(file => file.endsWith('.sql'))
  .sort((a, b) => a.localeCompare(b));

describe('API handlers integration', () => {
  let client: Client;
  let server: Server;
  let baseUrl: string;
  let pruneMessages: typeof import('../../server/utils/retention').pruneMessages;

  beforeAll(async () => {
    client = createClient({ url: ':memory:' });
    for (const filename of migrationFiles) {
      const sqlContent = readFileSync(resolve(migrationsDir, filename), 'utf8')
        .replaceAll('--> statement-breakpoint', '\n');
      await client.executeMultiple(sqlContent);
    }
    holder.db = drizzle(client, { schema });

    const [
      postRootSlash,
      postRoot,
      postTopic,
      getTopic,
      getMessages,
      patchMessages,
      patchMessageById,
      deleteMessages,
      deleteMessageById,
      getTopics,
      getTags,
      getStats,
      getHealth,
      getStream,
      getExport,
      postWebhook,
      retentionMod,
    ] = await Promise.all([
      import('../../server/routes/index.post').then(m => m.default),
      import('../../server/api/index.post').then(m => m.default),
      import('../../server/api/[topic].post').then(m => m.default),
      import('../../server/api/[topic].get').then(m => m.default),
      import('../../server/api/messages.get').then(m => m.default),
      import('../../server/api/messages.patch').then(m => m.default),
      import('../../server/api/messages/[id].patch').then(m => m.default),
      import('../../server/api/messages.delete').then(m => m.default),
      import('../../server/api/messages/[id].delete').then(m => m.default),
      import('../../server/api/topics.get').then(m => m.default),
      import('../../server/api/tags.get').then(m => m.default),
      import('../../server/api/stats.get').then(m => m.default),
      import('../../server/api/health.get').then(m => m.default),
      import('../../server/api/stream.get').then(m => m.default),
      import('../../server/api/export.get').then(m => m.default),
      import('../../server/api/webhooks/[source].post').then(m => m.default),
      import('../../server/utils/retention'),
    ]);

    pruneMessages = retentionMod.pruneMessages;

    const app = createApp();
    const router = createRouter();
    // Register static and nested routes before catch-all /:topic routes
    router.get('/api/health', getHealth);
    router.get('/api/messages', getMessages);
    router.patch('/api/messages', patchMessages);
    router.patch('/api/messages/:id', patchMessageById);
    router.delete('/api/messages', deleteMessages);
    router.delete('/api/messages/:id', deleteMessageById);
    router.get('/api/topics', getTopics);
    router.get('/api/tags', getTags);
    router.get('/api/stats', getStats);
    router.get('/api/stream', getStream);
    router.get('/api/export', getExport);
    router.post('/api/webhooks/:source', postWebhook);
    router.post('/', postRootSlash);
    router.post('/api', postRoot);
    router.post('/api/:topic', postTopic);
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
    delete process.env.AUDITARR_BASIC_USER;
    delete process.env.AUDITARR_BASIC_PASSWORD;
    delete process.env.AUDITARR_PROTECT_READS;
    delete process.env.AUDITARR_UPSTREAM_URL;
    delete process.env.AUDITARR_UPSTREAM_MIN_PRIORITY;
    delete process.env.NUXT_UPSTREAM_MIN_PRIORITY;
    delete process.env.AUDITARR_APPRISE_URL;
    delete process.env.NUXT_APPRISE_URL;
    delete process.env.AUDITARR_APPRISE_KEY;
    delete process.env.NUXT_APPRISE_KEY;
    delete process.env.AUDITARR_APPRISE_URLS;
    delete process.env.NUXT_APPRISE_URLS;
    delete process.env.AUDITARR_APPRISE_TAG;
    delete process.env.NUXT_APPRISE_TAG;
    delete process.env.AUDITARR_APPRISE_TOKEN;
    delete process.env.NUXT_APPRISE_TOKEN;
    delete process.env.AUDITARR_APPRISE_USER;
    delete process.env.NUXT_APPRISE_USER;
    delete process.env.AUDITARR_APPRISE_PASSWORD;
    delete process.env.NUXT_APPRISE_PASSWORD;
    delete process.env.AUDITARR_APPRISE_TOPICS;
    delete process.env.NUXT_APPRISE_TOPICS;
    delete process.env.AUDITARR_APPRISE_MIN_PRIORITY;
    delete process.env.NUXT_APPRISE_MIN_PRIORITY;
    delete process.env.AUDITARR_APPRISE_TIMEOUT_MS;
    delete process.env.NUXT_APPRISE_TIMEOUT_MS;
    delete process.env.APP_VERSION;
    await client.execute('DELETE FROM messages');
  });

  afterAll(async () => {
    server.closeAllConnections?.();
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
    expect(jsonMsg.metadata?.poster).toBe('https://example.com/poster.jpg');
    expect(jsonMsg.metadata?.customFormatScore).toBe(0);
  });

  it('returns 400 on invalid priority, URL, or actions JSON, and 413 on oversized bodies', async () => {
    expect((await fetch(`${baseUrl}/api/test`, { method: 'POST', headers: { 'X-Priority': '99' }, body: 'hi' })).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/test`, { method: 'POST', headers: { 'X-Click': 'not-a-url' }, body: 'hi' })).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/test`, { method: 'POST', headers: { 'X-Actions': '{broken' }, body: 'hi' })).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/test`, { method: 'POST', body: 'x'.repeat(1024 * 1024 + 10) })).status).toBe(413);
  });

  it('enforces Bearer, Basic, and optional read auth while keeping /api/health public', async () => {
    process.env.AUDITARR_API_TOKEN = 'secret-token-123';
    process.env.AUDITARR_BASIC_USER = 'admin';
    process.env.AUDITARR_BASIC_PASSWORD = 'pw';
    process.env.AUDITARR_PROTECT_READS = 'true';

    expect((await fetch(`${baseUrl}/api/health`)).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/messages`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/test`, { method: 'POST', body: 'nope' })).status).toBe(401);

    const basicHeader = `Basic ${Buffer.from('admin:pw').toString('base64')}`;
    const basicTokenHeader = `Basic ${Buffer.from(':secret-token-123').toString('base64')}`;

    expect((await fetch(`${baseUrl}/api/test`, {
      method: 'POST',
      headers: { Authorization: 'Bearer secret-token-123' },
      body: 'ok',
    })).status).toBe(200);

    expect((await fetch(`${baseUrl}/api/messages`, {
      headers: { Authorization: basicHeader },
    })).status).toBe(200);

    expect((await fetch(`${baseUrl}/api/tags`, {
      headers: { Authorization: basicTokenHeader },
    })).status).toBe(200);
  });

  it('ingests native Sonarr and Radarr webhooks with rich metadata', async () => {
    const sonarrPayload = {
      eventType: 'Download',
      series: {
        title: 'The Last of Us',
        tvdbId: 392256,
        imdbId: 'tt3581920',
        images: [{ coverType: 'poster', remoteUrl: 'https://art.example.com/tlou.jpg' }],
      },
      episodes: [{ seasonNumber: 1, episodeNumber: 1, title: 'When You\'re Lost in the Darkness' }],
      episodeFile: { quality: 'WEBDL-1080p', size: 2147483648, releaseGroup: 'NTb' },
    };
    const sonarrRes = await fetch(`${baseUrl}/api/webhooks/sonarr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sonarrPayload),
    });
    expect(sonarrRes.status).toBe(200);
    const sonarrMsg = await sonarrRes.json();
    expect(sonarrMsg.topic).toBe('sonarr');
    expect(sonarrMsg.metadata?.seriesName).toBe('The Last of Us');
    expect(sonarrMsg.metadata?.poster).toBe('https://art.example.com/tlou.jpg');
    expect(sonarrMsg.metadata?.imdbId).toBe('tt3581920');
    expect(sonarrMsg.metadata?.rawPayload).toEqual(sonarrPayload);

    const radarrRes = await fetch(`${baseUrl}/api/webhooks/radarr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'Grab',
        movie: { title: 'Interstellar', year: 2014, tmdbId: 157336 },
        release: { quality: 'Remux-2160p', size: 53687091200, indexer: 'NZBgeek' },
      }),
    });
    expect(radarrRes.status).toBe(200);
    const radarrMsg = await radarrRes.json();
    expect(radarrMsg.topic).toBe('radarr');
    expect(radarrMsg.metadata?.movieTitle).toBe('Interstellar');
    expect(radarrMsg.metadata?.size).toBe('50.00 GB');
  });

  it('ingests native Prowlarr Grab and Health webhooks and filters by topic', async () => {
    const grabRes = await fetch(`${baseUrl}/api/webhooks/prowlarr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'Grab',
        source: 'Sonarr',
        trigger: 'Manual',
        downloadClient: 'SABnzbd',
        release: {
          releaseTitle: 'Severance.S02E01.1080p.WEB-DL',
          indexer: 'NZBgeek',
          size: 2147483648,
          categories: ['TV', 'TV/HD'],
          indexerFlags: ['Freeleech'],
        },
      }),
    });
    expect(grabRes.status).toBe(200);
    const grabMsg = await grabRes.json();
    expect(grabMsg.topic).toBe('prowlarr');
    expect(grabMsg.priority).toBe(3);
    expect(grabMsg.tags).toEqual(['prowlarr', 'grab', 'sonarr', 'freeleech']);
    expect(grabMsg.metadata?.categories).toEqual(['TV', 'TV/HD']);
    expect(grabMsg.metadata?.indexerFlags).toEqual(['Freeleech']);
    expect(grabMsg.metadata?.grabTrigger).toBe('Manual');

    const healthRes = await fetch(`${baseUrl}/api/webhooks/prowlarr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'Health',
        level: 'Error',
        type: 'IndexerLongTermStatusCheck',
        message: 'Indexer unavailable',
        wikiUrl: 'https://wiki.servarr.com/prowlarr/system',
      }),
    });
    expect(healthRes.status).toBe(200);
    const healthMsg = await healthRes.json();
    expect(healthMsg.topic).toBe('prowlarr');
    expect(healthMsg.priority).toBe(5);
    expect(healthMsg.metadata?.healthType).toBe('IndexerLongTermStatusCheck');
    expect(healthMsg.metadata?.wikiUrl).toBe('https://wiki.servarr.com/prowlarr/system');

    const filtered = await (await fetch(`${baseUrl}/api/messages?topic=prowlarr`)).json();
    expect(filtered.total).toBe(2);
  });

  it('ingests native Zerobyte and Portabase webhooks and supports POST /api root JSON publish', async () => {
    const zbGenericRes = await fetch(`${baseUrl}/api/webhooks/zerobyte`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Zerobyte nightly completed successfully',
        message: 'Volume: appdata\nRepository: b2\nSchedule: nightly\nSize: 4.00 GiB\nSnapshot: snap123',
      }),
    });
    expect(zbGenericRes.status).toBe(200);
    const zbGeneric = await zbGenericRes.json();
    expect(zbGeneric.topic).toBe('zerobyte');
    expect(zbGeneric.priority).toBe(2);
    expect(zbGeneric.metadata).toMatchObject({
      volume: 'appdata',
      repository: 'b2',
      schedule: 'nightly',
      size: '4.00 GiB',
      snapshotId: 'snap123',
    });

    const zbPostRes = await fetch(`${baseUrl}/api/webhooks/zerobyte`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phase: 'post',
        event: 'backup.post',
        jobId: 'job_42',
        scheduleId: 'sched_9',
        sourcePath: 'data',
        status: 'error',
        error: 'hook timed out',
      }),
    });
    expect(zbPostRes.status).toBe(200);
    const zbPost = await zbPostRes.json();
    expect(zbPost.priority).toBe(5);
    expect(zbPost.metadata?.backupPhase).toBe('post');
    expect(zbPost.metadata?.jobId).toBe('job_42');

    const zbFiltered = await (await fetch(`${baseUrl}/api/messages?topic=zerobyte`)).json();
    expect(zbFiltered.total).toBe(2);

    const pbErrRes = await fetch(`${baseUrl}/api/webhooks/portabase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Backup Notification',
        message: 'Backup failed',
        level: 'critical',
        event: 'error_backup',
        data: { databaseName: 'prod-pg', host: 'prod-pg', error: 'Connection refused' },
      }),
    });
    expect(pbErrRes.status).toBe(200);
    const pbErr = await pbErrRes.json();
    expect(pbErr.topic).toBe('portabase');
    expect(pbErr.priority).toBe(5);
    expect(pbErr.metadata?.databaseName).toBe('prod-pg');

    const pbAuditRes = await fetch(`${baseUrl}/api/webhooks/portabase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Audit Alert',
        message: 'Token revoked',
        level: 'warning',
        event: 'audit_alert',
        data: { actor: 'alice', target: 'backup-token', outcome: 'success' },
      }),
    });
    expect(pbAuditRes.status).toBe(200);
    const pbAudit = await pbAuditRes.json();
    expect(pbAudit.metadata?.actor).toBe('alice');
    expect(pbAudit.metadata?.target).toBe('backup-token');

    const pbFiltered = await (await fetch(`${baseUrl}/api/messages?topic=portabase`)).json();
    expect(pbFiltered.total).toBe(2);

    // Root ntfy JSON publish (Portabase's built-in ntfy channel)
    const missingTopicRes = await fetch(`${baseUrl}/api`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'No topic here' }),
    });
    expect(missingTopicRes.status).toBe(400);

    process.env.AUDITARR_API_TOKEN = 'root-secret';
    expect((await fetch(`${baseUrl}/api`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'portabase', message: 'Unauthorized' }),
    })).status).toBe(401);

    const rootBody = {
      topic: 'Portabase',
      title: 'Backup Notification',
      message: 'Backup failed\n\nDetails:\n- databaseName: prod-pg',
      priority: 5,
      tags: ['floppy_disk', 'rotating_light'],
    };
    const rootRes = await fetch(`${baseUrl}/api`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer root-secret',
      },
      body: JSON.stringify(rootBody),
    });
    expect(rootRes.status).toBe(200);
    const rootMsg = await rootRes.json();
    expect(rootMsg.topic).toBe('portabase');
    expect(rootMsg.title).toBe('Backup Notification');
    expect(rootMsg.priority).toBe(5);
    expect(rootMsg.tags).toEqual(['floppy_disk', 'rotating_light']);
    expect(rootMsg.metadata?.rawPayload).toEqual(rootBody);
  });

  it('ingests native Shelfmark webhooks and supports POST / root Apprise ntfy publish', async () => {
    const completePayload = {
      version: '1.0',
      title: 'Download Complete',
      message: '"Dune" by Frank Herbert downloaded successfully.',
      attachments: [],
      type: 'success',
    };
    const completeRes = await fetch(`${baseUrl}/api/webhooks/shelfmark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(completePayload),
    });
    expect(completeRes.status).toBe(200);
    const completeMsg = await completeRes.json();
    expect(completeMsg.topic).toBe('shelfmark');
    expect(completeMsg.title).toBe('Download Complete: Dune');
    expect(completeMsg.priority).toBe(3);
    expect(completeMsg.metadata).toMatchObject({
      source: 'shelfmark',
      eventName: 'download_complete',
      bookTitle: 'Dune',
      author: 'Frank Herbert',
      status: 'completed',
      rawPayload: completePayload,
    });

    const failedRes = await fetch(`${baseUrl}/api/webhooks/shelfmark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        version: '1.0',
        title: 'Download Failed',
        message: 'Failed to download "Hyperion" by Dan Simmons.\nError: Connection timeout',
        type: 'failure',
      }),
    });
    expect(failedRes.status).toBe(200);
    const failedMsg = await failedRes.json();
    expect(failedMsg.priority).toBe(5);
    expect(failedMsg.metadata?.status).toBe('failed');

    const appriseRootRes = await fetch(`${baseUrl}/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Icon': 'https://raw.githubusercontent.com/calibrain/shelfmark/main/src/frontend/public/logo.png',
        'X-Priority': 'high',
      },
      body: JSON.stringify({
        topic: 'shelfmark',
        title: 'Download Complete',
        message: '"Dune" by Frank Herbert downloaded successfully.',
      }),
    });
    expect(appriseRootRes.status).toBe(200);
    const appriseMsg = await appriseRootRes.json();
    expect(appriseMsg.topic).toBe('shelfmark');
    expect(appriseMsg.title).toBe('Download Complete');
    expect(appriseMsg.priority).toBe(4);
    expect(appriseMsg.icon).toBe('https://raw.githubusercontent.com/calibrain/shelfmark/main/src/frontend/public/logo.png');

    const filtered = await (await fetch(`${baseUrl}/api/messages?topic=shelfmark`)).json();
    expect(filtered.total).toBe(3);
  });

  it('filters by priority, minPriority, exact tag (json_each), and exports JSON/CSV', async () => {
    await holder.db.insert(schema.messages).values([
      {
        topic: 'sonarr',
        message: 'TV episode "quoted", line 1\nline 2',
        title: 'TV Alert',
        priority: 4,
        tags: JSON.stringify(['tv', 'download']),
        event: 'message',
        createdAt: new Date('2026-09-12T10:00:00Z'),
      },
      {
        topic: 'iptv',
        message: 'IPTV stream alert',
        title: 'IPTV Alert',
        priority: 5,
        tags: JSON.stringify(['iptv', 'stream']),
        event: 'message',
        createdAt: new Date('2026-09-12T11:00:00Z'),
      },
      {
        topic: 'system',
        message: 'Routine check',
        title: 'OK',
        priority: 2,
        tags: JSON.stringify(['system']),
        event: 'message',
        createdAt: new Date('2026-09-12T12:00:00Z'),
      },
    ]);

    // Exact tag match: "tv" must NOT match "iptv"
    const tagRes = await fetch(`${baseUrl}/api/messages?tag=tv`);
    expect(tagRes.status).toBe(200);
    const tagPage = await tagRes.json();
    expect(tagPage.total).toBe(1);
    expect(tagPage.messages[0].topic).toBe('sonarr');

    // Exact priority & minPriority
    expect((await (await fetch(`${baseUrl}/api/messages?priority=5`)).json()).total).toBe(1);
    expect((await (await fetch(`${baseUrl}/api/messages?minPriority=4`)).json()).total).toBe(2);

    // Distinct sorted tags
    const tagsRes = await fetch(`${baseUrl}/api/tags`);
    expect(tagsRes.status).toBe(200);
    expect(await tagsRes.json()).toEqual(['download', 'iptv', 'stream', 'system', 'tv']);

    // Health endpoint reports messageCount and version when APP_VERSION is set
    process.env.APP_VERSION = '0.1.0';
    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    expect(health.status).toBe('ok');
    expect(health.database).toBe('connected');
    expect(health.version).toBe('0.1.0');
    expect(health.messageCount).toBe(3);

    // JSON export
    const jsonExport = await fetch(`${baseUrl}/api/export?format=json&tag=tv`);
    expect(jsonExport.status).toBe(200);
    expect(jsonExport.headers.get('content-disposition')).toContain('.json');
    const jsonItems = await jsonExport.json();
    expect(jsonItems).toHaveLength(1);

    // CSV export with RFC 4180 escaping
    const csvExport = await fetch(`${baseUrl}/api/export?format=csv&tag=tv`);
    expect(csvExport.status).toBe(200);
    expect(csvExport.headers.get('content-disposition')).toContain('.csv');
    const csvText = await csvExport.text();
    expect(csvText).toContain('"TV episode ""quoted"", line 1\nline 2"');
  });

  it('supports single delete, bulk delete guards, and retention pruning', async () => {
    const now = Date.now();
    const inserted = await holder.db.insert(schema.messages).values([
      { topic: 'sonarr', message: 'Old 1', priority: 3, event: 'message', createdAt: new Date(now - 40 * 86400_000) },
      { topic: 'sonarr', message: 'New 1', priority: 3, event: 'message', createdAt: new Date(now - 1000) },
      { topic: 'radarr', message: 'New 2', priority: 3, event: 'message', createdAt: new Date(now - 500) },
      { topic: 'system', message: 'New 3', priority: 3, event: 'message', createdAt: new Date(now) },
    ]).returning();

    // Unfiltered DELETE rejected
    expect((await fetch(`${baseUrl}/api/messages`, { method: 'DELETE' })).status).toBe(400);

    // Single delete 200 and 404
    const firstId = inserted[0]!.id;
    expect((await fetch(`${baseUrl}/api/messages/${firstId}`, { method: 'DELETE' })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/messages/${firstId}`, { method: 'DELETE' })).status).toBe(404);

    // Bulk delete by ids
    const idRes = await fetch(`${baseUrl}/api/messages`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [inserted[1]!.id] }),
    });
    expect(await idRes.json()).toEqual({ deletedCount: 1 });

    // Re-seed for retention prune
    await holder.db.insert(schema.messages).values([
      { topic: 'logs', message: 'Ancient', priority: 1, event: 'message', createdAt: new Date(now - 60 * 86400_000) },
      { topic: 'logs', message: 'Recent A', priority: 1, event: 'message', createdAt: new Date(now + 1000) },
    ]);

    const pruned = await pruneMessages({ retentionDays: 30, maxMessages: 2 });
    expect(pruned.deletedByAge).toBe(1);
    expect(pruned.deletedByCount).toBe(1);
    expect(pruned.totalDeleted).toBe(2);

    // Delete by topic & all=true
    const topicDel = await (await fetch(`${baseUrl}/api/messages?topic=logs`, { method: 'DELETE' })).json();
    expect(topicDel.deletedCount).toBe(1);
    const allDel = await (await fetch(`${baseUrl}/api/messages?all=true`, { method: 'DELETE' })).json();
    expect(allDel.deletedCount).toBe(1);
  });

  it('streams live messages over SSE /api/stream', async () => {
    const controller = new AbortController();
    const res = await fetch(`${baseUrl}/api/stream`, { signal: controller.signal });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();

    // Read initial connected event
    const initialChunk = await reader.read();
    expect(decoder.decode(initialChunk.value)).toContain('event: connected');

    // Trigger a POST while stream is open
    await fetch(`${baseUrl}/api/system`, {
      method: 'POST',
      headers: { 'X-Title': 'SSE Live Ping' },
      body: 'Live stream body',
    });

    const msgChunk = await reader.read();
    const text = decoder.decode(msgChunk.value);
    expect(text).toContain('event: message');
    expect(text).toContain('SSE Live Ping');

    controller.abort();
    await reader.cancel().catch(() => {});
  });

  it('queries topic messages case-insensitively and filters /api/messages with inclusive endDate', async () => {
    const now = new Date();
    const targetDayMid = new Date('2026-09-12T15:30:00Z');
    await holder.db.insert(schema.messages).values([
      { topic: 'sonarr', message: 'Target', title: 'Afternoon', priority: 5, event: 'message', createdAt: targetDayMid },
      { topic: 'radarr', message: 'Recent', title: 'Blade Runner', priority: 4, event: 'message', createdAt: now },
    ]);

    const datePage = await (await fetch(`${baseUrl}/api/messages?startDate=2026-09-12&endDate=2026-09-12`)).json();
    expect(datePage.total).toBe(1);
    expect(datePage.messages[0].title).toBe('Afternoon');

    expect((await fetch(`${baseUrl}/api/messages?endDate=invalid-date`)).status).toBe(400);
    expect(await (await fetch(`${baseUrl}/api/topics`)).json()).toEqual(['radarr', 'sonarr']);
    expect((await (await fetch(`${baseUrl}/api/Sonarr?limit=1&offset=0`)).json())).toHaveLength(1);
  });

  it('returns zeroed dashboard stats on an empty database for GET /api/stats', async () => {
    const res = await fetch(`${baseUrl}/api/stats`);
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.range).toBe('7d');
    expect(body.timelineGranularity).toBe('day');
    expect(body.timeline).toHaveLength(7);
    expect(body.timeline.every((b: { total: number }) => b.total === 0)).toBe(true);
    expect(body.summary).toEqual({
      totalInRange: 0,
      previousPeriodTotal: 0,
      totalAllTime: 0,
      activeTopics: 0,
      highPriorityCount: 0,
      urgentCount: 0,
      unacknowledgedHighPriorityCount: 0,
      unacknowledgedUrgentCount: 0,
      last24hCount: 0,
    });
    expect(body.byPriority).toEqual([
      { priority: 5, count: 0 },
      { priority: 4, count: 0 },
      { priority: 3, count: 0 },
      { priority: 2, count: 0 },
      { priority: 1, count: 0 },
    ]);
    expect(body.byTopic).toEqual([]);
    expect(body.topTags).toEqual([]);
    expect(body.recentHighPriority).toEqual([]);
    expect(body.recentMessages).toEqual([]);
  });

  it('aggregates topic, priority, tag, timeline, and period delta stats for GET /api/stats', async () => {
    const now = new Date();
    const todayUtcStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const twoHoursAgo = new Date(now.getTime() - 2 * 3600_000);
    const threeDaysAgo = new Date(todayUtcStart.getTime() - 3 * 86400_000 + 12 * 3600_000);
    const tenDaysAgo = new Date(todayUtcStart.getTime() - 10 * 86400_000 + 12 * 3600_000);
    const fortyDaysAgo = new Date(todayUtcStart.getTime() - 40 * 86400_000 + 12 * 3600_000);

    await holder.db.insert(schema.messages).values([
      {
        topic: 'sonarr',
        message: 'Urgent import error',
        title: 'Sonarr Error',
        priority: 5,
        tags: JSON.stringify(['TV', 'Error', 'tv']),
        event: 'message',
        createdAt: twoHoursAgo,
      },
      {
        topic: 'sonarr',
        message: 'Episode downloaded',
        title: 'Sonarr Download',
        priority: 3,
        tags: JSON.stringify(['tv', 'download', '  ']),
        event: 'message',
        createdAt: threeDaysAgo,
      },
      {
        topic: 'radarr',
        message: 'High priority movie grab',
        title: 'Radarr Grab',
        priority: 4,
        tags: 'not-valid-json',
        event: 'message',
        createdAt: twoHoursAgo,
      },
      {
        topic: 'prowlarr',
        message: 'Indexer warning',
        title: 'Prowlarr Prior 7d',
        priority: 4,
        tags: JSON.stringify(['indexer', 'TV']),
        event: 'message',
        createdAt: tenDaysAgo,
      },
      {
        topic: 'system',
        message: 'Old backup complete',
        title: 'System Old',
        priority: 2,
        tags: JSON.stringify(['backup']),
        event: 'message',
        createdAt: fortyDaysAgo,
      },
    ]);

    const res7d = await fetch(`${baseUrl}/api/stats?range=7d`);
    expect(res7d.status).toBe(200);
    const body7d = await res7d.json();

    expect(body7d.summary).toEqual({
      totalInRange: 3,
      previousPeriodTotal: 1,
      totalAllTime: 5,
      activeTopics: 2,
      highPriorityCount: 2,
      urgentCount: 1,
      unacknowledgedHighPriorityCount: 2,
      unacknowledgedUrgentCount: 1,
      last24hCount: 2,
    });
    expect(body7d.byTopic).toHaveLength(2);
    expect(body7d.byTopic[0]).toMatchObject({
      topic: 'sonarr',
      count: 2,
      highPriorityCount: 1,
      urgentCount: 1,
    });
    expect(body7d.byTopic[1]).toMatchObject({
      topic: 'radarr',
      count: 1,
      highPriorityCount: 1,
      urgentCount: 0,
    });
    expect(body7d.byPriority).toEqual([
      { priority: 5, count: 1 },
      { priority: 4, count: 1 },
      { priority: 3, count: 1 },
      { priority: 2, count: 0 },
      { priority: 1, count: 0 },
    ]);
    expect(body7d.topTags).toEqual([
      { tag: 'tv', count: 2 },
      { tag: 'download', count: 1 },
      { tag: 'error', count: 1 },
    ]);
    expect(body7d.timeline.reduce((sum: number, b: { total: number }) => sum + b.total, 0)).toBe(3);
    expect(body7d.recentHighPriority.map((m: { title: string }) => m.title)).toEqual(
      expect.arrayContaining(['Sonarr Error', 'Radarr Grab']),
    );
    expect(body7d.recentMessages).toHaveLength(3);

    const res24h = await (await fetch(`${baseUrl}/api/stats?range=24h`)).json();
    expect(res24h.timelineGranularity).toBe('hour');
    expect(res24h.summary.totalInRange).toBe(2);
    expect(res24h.timeline.reduce((sum: number, b: { total: number }) => sum + b.total, 0)).toBe(2);

    const res30d = await (await fetch(`${baseUrl}/api/stats?range=30d`)).json();
    expect(res30d.summary.totalInRange).toBe(4);
    expect(res30d.summary.previousPeriodTotal).toBe(1);

    const resAll = await (await fetch(`${baseUrl}/api/stats?range=all`)).json();
    expect(resAll.rangeStart).toBeNull();
    expect(resAll.summary.totalInRange).toBe(5);
    expect(resAll.summary.previousPeriodTotal).toBeNull();
    expect(resAll.summary.activeTopics).toBe(4);
    expect(resAll.topTags[0]).toEqual({ tag: 'tv', count: 3 });
  });

  it('validates range query and enforces optional read auth on GET /api/stats', async () => {
    expect((await fetch(`${baseUrl}/api/stats?range=invalid`)).status).toBe(400);

    process.env.AUDITARR_API_TOKEN = 'secret-stats-token';
    process.env.AUDITARR_PROTECT_READS = 'true';

    expect((await fetch(`${baseUrl}/api/stats`)).status).toBe(401);
    const okRes = await fetch(`${baseUrl}/api/stats`, {
      headers: { Authorization: 'Bearer secret-stats-token' },
    });
    expect(okRes.status).toBe(200);
  });

  it('acknowledges and reopens alerts, filters ?acknowledged=, updates stats, and broadcasts SSE updated', async () => {
    const now = new Date();
    const inserted = await holder.db.insert(schema.messages).values([
      { topic: 'sonarr', message: 'Urgent error', title: 'Alert One', priority: 5, event: 'message', createdAt: now },
      { topic: 'radarr', message: 'High warning', title: 'Alert Two', priority: 4, event: 'message', createdAt: now },
      { topic: 'system', message: 'Normal info', title: 'Info Three', priority: 3, event: 'message', createdAt: now },
    ]).returning({ id: schema.messages.id });

    const id1 = String(inserted[0]!.id);
    const id2 = String(inserted[1]!.id);
    const id3 = String(inserted[2]!.id);

    // Validation, priority guard, & 404
    expect((await fetch(`${baseUrl}/api/messages/not-an-id`, { method: 'PATCH' })).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/messages/999999`, { method: 'PATCH' })).status).toBe(404);
    expect((await fetch(`${baseUrl}/api/messages/${id1}`, { method: 'PATCH', body: '{bad' })).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/messages/${id3}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acknowledged: true }),
    })).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/messages`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acknowledged: true }),
    })).status).toBe(400);

    // Subscribe to SSE before PATCH
    const controller = new AbortController();
    const streamRes = await fetch(`${baseUrl}/api/stream`, { signal: controller.signal });
    const reader = streamRes.body!.getReader();
    const decoder = new TextDecoder();
    await reader.read(); // connected

    // Single acknowledge
    const patchRes = await fetch(`${baseUrl}/api/messages/${id1}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acknowledged: true }),
    });
    expect(patchRes.status).toBe(200);
    const patched = await patchRes.json();
    expect(patched.acknowledgedAt).toBeTruthy();

    const sseChunk = await reader.read();
    const sseText = decoder.decode(sseChunk.value);
    expect(sseText).toContain('event: updated');
    expect(sseText).toContain(`"${id1}"`);
    controller.abort();
    await reader.cancel().catch(() => {});

    // Filter by acknowledged status (unacknowledged = priority >= 4 only)
    const unackPage = await (await fetch(`${baseUrl}/api/messages?acknowledged=false`)).json();
    expect(unackPage.total).toBe(1);
    expect(unackPage.messages[0].id).toBe(id2);
    const ackPage = await (await fetch(`${baseUrl}/api/messages?acknowledged=true`)).json();
    expect(ackPage.total).toBe(1);
    expect(ackPage.messages[0].id).toBe(id1);

    // Stats excludes acknowledged alert from recentHighPriority and unacknowledged counts
    const statsAfterOne = await (await fetch(`${baseUrl}/api/stats?range=7d`)).json();
    expect(statsAfterOne.summary.highPriorityCount).toBe(2);
    expect(statsAfterOne.summary.urgentCount).toBe(1);
    expect(statsAfterOne.summary.unacknowledgedHighPriorityCount).toBe(1);
    expect(statsAfterOne.summary.unacknowledgedUrgentCount).toBe(0);
    expect(statsAfterOne.recentHighPriority.map((m: { id: string }) => m.id)).toEqual([id2]);

    // Bulk acknowledge with all: true still skips priority <= 3 and already-acked id1
    const bulkRes = await (await fetch(`${baseUrl}/api/messages`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acknowledged: true, all: true }),
    })).json();
    expect(bulkRes.updatedCount).toBe(1);

    // Reopen id1 via unacknowledge
    const reopenRes = await (await fetch(`${baseUrl}/api/messages/${id1}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acknowledged: false }),
    })).json();
    expect(reopenRes.acknowledgedAt).toBeUndefined();

    // Auth enforcement
    process.env.AUDITARR_API_TOKEN = 'ack-secret';
    expect((await fetch(`${baseUrl}/api/messages/${id1}`, { method: 'PATCH' })).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/messages`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [Number(id1)], acknowledged: true }),
    })).status).toBe(401);
  });

  it('relays only urgent/critical alerts to Apprise API and honors loop guard', async () => {
    const received: Array<{ url?: string; headers: Record<string, string | string[] | undefined>; body: string }> = [];
    const appriseServer = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', chunk => chunks.push(chunk));
      req.on('end', () => {
        received.push({
          url: req.url,
          headers: req.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{}');
      });
    });

    await new Promise<void>(resolveListen => appriseServer.listen(0, '127.0.0.1', resolveListen));
    try {
      const { port } = appriseServer.address() as AddressInfo;
      process.env.AUDITARR_APPRISE_URL = `http://127.0.0.1:${port}`;
      process.env.AUDITARR_APPRISE_KEY = 'ops';

      // Priority 4 (high) should NOT relay under default threshold (5)
      const highRes = await fetch(`${baseUrl}/api/sonarr`, {
        method: 'POST',
        headers: { 'X-Priority': 'high', 'X-Title': 'Episode Grabbed' },
        body: 'Queued for download',
      });
      expect(highRes.status).toBe(200);
      expect(received).toHaveLength(0);

      // Priority critical (5) SHOULD relay to /notify/ops
      const critRes = await fetch(`${baseUrl}/api/radarr`, {
        method: 'POST',
        headers: { 'X-Priority': 'critical', 'X-Title': 'Import Failed' },
        body: 'Disk full on /media',
      });
      expect(critRes.status).toBe(200);
      expect(received).toHaveLength(1);
      expect(received[0]?.url).toBe('/notify/ops');
      expect(received[0]?.headers['x-auditarr-relayed']).toBe('1');
      expect(JSON.parse(received[0]!.body)).toEqual({
        title: '[radarr] Import Failed',
        body: 'Disk full on /media',
        type: 'failure',
        format: 'text',
      });

      // Loop guard skips already-relayed critical notifications
      const loopedRes = await fetch(`${baseUrl}/api/radarr`, {
        method: 'POST',
        headers: { 'X-Priority': '5', 'X-AuditArr-Relayed': '1', 'X-Title': 'Relayed Critical' },
        body: 'Should not loop',
      });
      expect(loopedRes.status).toBe(200);
      expect(received).toHaveLength(1);
    }
    finally {
      appriseServer.closeAllConnections?.();
      await new Promise<void>((resolveClose, rejectClose) => {
        appriseServer.close(err => (err ? rejectClose(err) : resolveClose()));
      });
    }
  });
});
