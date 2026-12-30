import { describe, expect, it } from 'vitest';
import { formatBytes, parseArrWebhook } from '../../server/utils/arrWebhooks';
import { messageMetadataSchema } from '../../server/schemas/message';

describe('formatBytes', () => {
  it('formats byte values cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024 * 1024 * 1536)).toBe('1.50 GB');
  });
});

describe('parseArrWebhook', () => {
  it('parses Sonarr Grab webhook with rich metadata, images, and IDs', () => {
    const parsed = parseArrWebhook('Sonarr', {
      eventType: 'Grab',
      applicationUrl: 'https://sonarr.example.com',
      downloadClient: 'SABnzbd',
      series: {
        title: 'Breaking Bad',
        tvdbId: 81189,
        imdbId: 'tt0903747',
        tmdbId: 1396,
        images: [
          { coverType: 'poster', remoteUrl: 'https://art.example.com/poster.jpg', url: '/MediaCover/1/poster.jpg' },
          { coverType: 'fanart', url: '/MediaCover/1/fanart.jpg' },
        ],
      },
      episodes: [{ seasonNumber: 5, episodeNumber: 14, title: 'Ozymandias' }],
      release: {
        releaseTitle: 'Breaking.Bad.S05E14.1080p.BluRay-GROUP',
        quality: 'Bluray-1080p',
        size: 3221225472,
        releaseGroup: 'GROUP',
        indexer: 'NZBgeek',
      },
      customFormatInfo: {
        customFormats: [{ name: 'HDR' }, { name: 'Atmos' }],
        customFormatScore: 0,
      },
    });

    expect(parsed.topic).toBe('sonarr');
    expect(parsed.metadata.title).toBe('Episode Grabbed: Breaking Bad S05E14');
    expect(parsed.metadata.priority).toBe(3);
    expect(parsed.metadata.click).toBe('https://sonarr.example.com/');
    expect(parsed.metadata.tags).toEqual(['tv', 'grab']);
    expect(parsed.metadata.metadata).toMatchObject({
      source: 'sonarr',
      seriesName: 'Breaking Bad',
      episodeTitle: 'Ozymandias',
      seasonNumber: '5',
      episodeNumber: '14',
      quality: 'Bluray-1080p',
      size: '3.00 GB',
      releaseGroup: 'GROUP',
      indexer: 'NZBgeek',
      downloadClient: 'SABnzbd',
      customFormat: 'HDR, Atmos',
      customFormatScore: 0,
      poster: 'https://art.example.com/poster.jpg',
      imdbId: 'tt0903747',
      tvdbId: '81189',
      tmdbId: '1396',
    });
    expect(parsed.metadata.metadata?.fanart).toBeUndefined();
    expect(() => messageMetadataSchema.parse(parsed.metadata)).not.toThrow();
  });

  it('parses Sonarr Health error webhook with urgent priority', () => {
    const parsed = parseArrWebhook('sonarr', {
      eventType: 'Health',
      level: 'error',
      type: 'DownloadClientStatusCheck',
      message: 'All download clients are unavailable',
    });

    expect(parsed.metadata.priority).toBe(5);
    expect(parsed.metadata.title).toBe('Sonarr Health error');
    expect(parsed.metadata.tags).toContain('health');
    expect(parsed.message).toBe('All download clients are unavailable');
  });

  it('parses Radarr Download upgrade and ManualInteractionRequired webhooks', () => {
    const download = parseArrWebhook('radarr', {
      eventType: 'Download',
      isUpgrade: true,
      movie: {
        title: 'Inception',
        year: 2010,
        imdbId: 'tt1375666',
        tmdbId: 27205,
        images: [{ coverType: 'poster', remoteUrl: 'https://art.example.com/inception.jpg' }],
      },
      movieFile: {
        quality: 'WEBDL-2160p',
        size: 1024 * 1024 * 1024 * 10,
        releaseGroup: 'SPARKS',
        relativePath: 'Inception (2010)/Inception.2010.2160p.mkv',
      },
    });

    expect(download.topic).toBe('radarr');
    expect(download.metadata.title).toBe('Movie Upgraded: Inception (2010)');
    expect(download.metadata.tags).toEqual(['movie', 'download', 'upgrade']);
    expect(download.metadata.metadata?.movieYear).toBe('2010');
    expect(download.metadata.metadata?.poster).toBe('https://art.example.com/inception.jpg');
    expect(() => messageMetadataSchema.parse(download.metadata)).not.toThrow();

    const manual = parseArrWebhook('radarr', {
      eventType: 'ManualInteractionRequired',
      movie: { title: 'Dune', year: 2021 },
    });
    expect(manual.metadata.priority).toBe(5);
    expect(manual.metadata.tags).toContain('warning');
  });

  it('parses Prowlarr Grab webhook with string or object categories, flags, and trigger', () => {
    const parsed = parseArrWebhook('Prowlarr', {
      eventType: 'Grab',
      instanceName: 'Prowlarr',
      applicationUrl: 'https://prowlarr.example.com',
      trigger: 'Manual',
      source: 'Sonarr',
      host: '192.168.1.10',
      downloadClient: 'SABnzbd',
      downloadClientType: 'Sabnzbd',
      downloadId: 'SABnzbd_nzo_123',
      release: {
        releaseTitle: 'Severance.S02E01.1080p.WEB-DL-GROUP',
        indexer: 'NZBgeek',
        size: 1024 * 1024 * 1024 * 2,
        categories: ['TV', 'TV/HD'],
        genres: ['Sci-Fi', 'Thriller'],
        indexerFlags: ['Freeleech', 'Internal'],
        publishDate: '2026-09-12T08:00:00Z',
      },
    });

    expect(parsed.topic).toBe('prowlarr');
    expect(parsed.metadata.title).toBe('Release Grabbed: Severance.S02E01.1080p.WEB-DL-GROUP');
    expect(parsed.metadata.priority).toBe(3);
    expect(parsed.metadata.click).toBe('https://prowlarr.example.com/');
    expect(parsed.metadata.tags).toEqual(['prowlarr', 'grab', 'sonarr', 'freeleech', 'internal']);
    expect(parsed.metadata.metadata).toMatchObject({
      source: 'Sonarr',
      indexer: 'NZBgeek',
      fileName: 'Severance.S02E01.1080p.WEB-DL-GROUP',
      size: '2.00 GB',
      categories: ['TV', 'TV/HD'],
      genres: ['Sci-Fi', 'Thriller'],
      indexerFlags: ['Freeleech', 'Internal'],
      grabTrigger: 'Manual',
      host: '192.168.1.10',
      downloadClient: 'SABnzbd',
      downloadClientType: 'Sabnzbd',
      downloadId: 'SABnzbd_nzo_123',
      publishDate: '2026-09-12T08:00:00Z',
    });
    expect(() => messageMetadataSchema.parse(parsed.metadata)).not.toThrow();

    const withObjectCategories = parseArrWebhook('prowlarr', {
      eventType: 'Grab',
      release: {
        title: 'Example.Release',
        categories: [{ id: 2000, name: 'Movies' }, { id: 2040, name: 'Movies/HD' }],
      },
    });
    expect(withObjectCategories.metadata.metadata?.categories).toEqual(['Movies', 'Movies/HD']);
    expect(withObjectCategories.metadata.metadata?.fileName).toBe('Example.Release');
  });

  it('parses Prowlarr Health, HealthRestored, ApplicationUpdate, and Test webhooks', () => {
    const healthErr = parseArrWebhook('prowlarr', {
      eventType: 'Health',
      level: 'Error',
      type: 'IndexerLongTermStatusCheck',
      message: 'All indexers are unavailable',
      wikiUrl: 'https://wiki.servarr.com/prowlarr/system#indexers-are-unavailable',
    });
    expect(healthErr.metadata.priority).toBe(5);
    expect(healthErr.metadata.title).toBe('Prowlarr Health Error');
    expect(healthErr.metadata.click).toBe('https://wiki.servarr.com/prowlarr/system#indexers-are-unavailable');
    expect(healthErr.metadata.metadata?.wikiUrl).toBe('https://wiki.servarr.com/prowlarr/system#indexers-are-unavailable');
    expect(healthErr.metadata.metadata?.healthType).toBe('IndexerLongTermStatusCheck');
    expect(healthErr.metadata.tags).toEqual(['prowlarr', 'health', 'error']);

    const healthWarn = parseArrWebhook('prowlarr', {
      eventType: 'Health',
      level: 'Warning',
      type: 'IndexerStatusCheck',
      applicationUrl: 'https://prowlarr.example.com',
      wikiUrl: 'https://wiki.servarr.com/prowlarr/system#indexer-status',
    });
    expect(healthWarn.metadata.priority).toBe(4);
    expect(healthWarn.metadata.click).toBe('https://prowlarr.example.com/');

    const restored = parseArrWebhook('prowlarr', {
      eventType: 'HealthRestored',
      type: 'IndexerStatusCheck',
      message: 'All indexers recovered',
    });
    expect(restored.metadata.priority).toBe(2);
    expect(restored.metadata.title).toBe('Prowlarr Health Restored');
    expect(restored.metadata.tags).toEqual(['prowlarr', 'healthrestored', 'health']);

    const update = parseArrWebhook('prowlarr', {
      eventType: 'ApplicationUpdate',
      previousVersion: '1.20.0.4600',
      newVersion: '1.21.0.4650',
    });
    expect(update.metadata.priority).toBe(2);
    expect(update.message).toBe('Updated from 1.20.0.4600 to 1.21.0.4650');
    expect(update.metadata.metadata?.previousVersion).toBe('1.20.0.4600');
    expect(update.metadata.metadata?.newVersion).toBe('1.21.0.4650');

    const testEvent = parseArrWebhook('prowlarr', {
      eventType: 'Test',
      instanceName: 'MyProwlarr',
    });
    expect(testEvent.metadata.priority).toBe(2);
    expect(testEvent.metadata.title).toBe('MyProwlarr Webhook Test');
    expect(testEvent.message).toBe('Test webhook received from Prowlarr.');
  });

  it('parses generic homelab webhooks like Overseerr', () => {
    const parsed = parseArrWebhook('overseerr', {
      notification_type: 'MEDIA_APPROVED',
      subject: 'Movie Approved',
      message: 'Dune: Part Two was approved',
      image: 'https://art.example.com/dune2.jpg',
      media: { tmdbId: 693134 },
    });

    expect(parsed.topic).toBe('overseerr');
    expect(parsed.metadata.title).toBe('Movie Approved');
    expect(parsed.metadata.metadata?.tmdbId).toBe('693134');
    expect(parsed.metadata.metadata?.image).toBe('https://art.example.com/dune2.jpg');
    expect(() => messageMetadataSchema.parse(parsed.metadata)).not.toThrow();
  });

  it('parses Zerobyte generic notification webhooks across all event types', () => {
    const success = parseArrWebhook('Zerobyte', {
      title: 'Zerobyte nightly-appdata completed successfully',
      message: [
        'Volume: appdata',
        'Repository: b2-offsite',
        'Schedule: nightly-appdata',
        'Overview:',
        '- Data added: 184.20 MiB',
        '- Total files processed: 12,480',
        '- Total bytes processed: 4.82 GiB',
        'Backup Statistics:',
        '- Total duration: 1m 42s',
        '- Snapshot: a1b2c3d4',
      ].join('\n'),
    });

    expect(success.topic).toBe('zerobyte');
    expect(success.metadata.priority).toBe(2);
    expect(success.metadata.tags).toEqual(['zerobyte', 'backup', 'success']);
    expect(success.metadata.metadata).toMatchObject({
      source: 'zerobyte',
      eventName: 'success',
      status: 'success',
      volume: 'appdata',
      repository: 'b2-offsite',
      schedule: 'nightly-appdata',
      size: '4.82 GiB',
      filesProcessed: '12,480',
      duration: '1m 42s',
      snapshotId: 'a1b2c3d4',
    });
    expect(() => messageMetadataSchema.parse(success.metadata)).not.toThrow();

    const warning = parseArrWebhook('zerobyte', {
      title: 'Zerobyte db-backup completed with warnings',
      message: 'Volume: postgres\nRepository: local\nWarning: post hook failed\nSnapshot: N/A\nTotal duration: N/A',
    });
    expect(warning.metadata.priority).toBe(4);
    expect(warning.metadata.tags).toEqual(['zerobyte', 'backup', 'warning']);
    expect(warning.metadata.metadata?.snapshotId).toBeUndefined();
    expect(warning.metadata.metadata?.duration).toBeUndefined();
    expect(() => messageMetadataSchema.parse(warning.metadata)).not.toThrow();

    const failure = parseArrWebhook('zerobyte', {
      title: 'Zerobyte media failed',
      message: 'Volume: media\nRepository: s3-cold\nSchedule: media\nError: connection refused',
    });
    expect(failure.metadata.priority).toBe(5);
    expect(failure.metadata.tags).toEqual(['zerobyte', 'backup', 'failure']);
    expect(failure.metadata.metadata?.status).toBe('failure');
    expect(() => messageMetadataSchema.parse(failure.metadata)).not.toThrow();

    const mirrorFailure = parseArrWebhook('zerobyte', {
      title: 'Zerobyte nightly mirror sync failed',
      message: 'Schedule: nightly\nSource repository: primary\nMirror repository: offsite\nError: timeout',
    });
    expect(mirrorFailure.metadata.priority).toBe(5);
    expect(mirrorFailure.metadata.tags).toEqual(['zerobyte', 'backup', 'mirror', 'failure']);
    expect(mirrorFailure.metadata.metadata?.eventName).toBe('mirror_sync_failure');
    expect(mirrorFailure.metadata.metadata?.repository).toBe('primary → offsite');
    expect(() => messageMetadataSchema.parse(mirrorFailure.metadata)).not.toThrow();

    const started = parseArrWebhook('zerobyte', {
      title: 'Zerobyte docs started',
      message: 'Volume: docs\nRepository: nas',
    });
    expect(started.metadata.priority).toBe(2);
    expect(started.metadata.tags).toEqual(['zerobyte', 'backup', 'start']);
    expect(started.metadata.metadata?.status).toBe('started');
    expect(() => messageMetadataSchema.parse(started.metadata)).not.toThrow();

    const testNotif = parseArrWebhook('zerobyte', {
      title: 'Zerobyte Test Notification',
      message: 'This is a test notification from Zerobyte for destination: AuditArr',
    });
    expect(testNotif.metadata.priority).toBe(2);
    expect(testNotif.metadata.tags).toEqual(['zerobyte', 'test']);
    expect(testNotif.metadata.metadata?.eventName).toBe('test');
    expect(() => messageMetadataSchema.parse(testNotif.metadata)).not.toThrow();
  });

  it('parses Zerobyte pre and post backup lifecycle webhooks', () => {
    const pre = parseArrWebhook('zerobyte', {
      phase: 'pre',
      event: 'backup.pre',
      jobId: 'job_123',
      scheduleId: 'sched_456',
      organizationId: 'org_789',
      sourcePath: 'data/postgres',
    });
    expect(pre.topic).toBe('zerobyte');
    expect(pre.metadata.priority).toBe(2);
    expect(pre.metadata.title).toBe('Zerobyte Pre-Backup: data/postgres');
    expect(pre.metadata.tags).toEqual(['zerobyte', 'backup', 'pre']);
    expect(pre.metadata.metadata).toMatchObject({
      source: 'zerobyte',
      backupPhase: 'pre',
      eventName: 'backup.pre',
      jobId: 'job_123',
      schedule: 'sched_456',
      filePath: 'data/postgres',
      status: 'started',
    });
    expect(pre.message).toContain('Organization ID: org_789');
    expect(() => messageMetadataSchema.parse(pre.metadata)).not.toThrow();

    const postStatuses = [
      { status: 'success', priority: 2, label: 'Succeeded' },
      { status: 'warning', priority: 4, label: 'Warning' },
      { status: 'cancelled', priority: 4, label: 'Cancelled' },
      { status: 'error', priority: 5, label: 'Failed' },
    ];
    for (const item of postStatuses) {
      const post = parseArrWebhook('zerobyte', {
        phase: 'post',
        event: 'backup.post',
        jobId: 'job_999',
        scheduleId: 'sched_888',
        sourcePath: 'data',
        status: item.status,
        error: item.status === 'success' ? undefined : `detail for ${item.status}`,
      });
      expect(post.metadata.priority).toBe(item.priority);
      expect(post.metadata.title).toBe(`Zerobyte Post-Backup ${item.label}: data`);
      expect(post.metadata.tags).toEqual(['zerobyte', 'backup', 'post', item.status]);
      if (item.status !== 'success') {
        expect(post.message).toContain(`Error: detail for ${item.status}`);
      }
      expect(() => messageMetadataSchema.parse(post.metadata)).not.toThrow();
    }
  });

  it('parses Portabase EventPayload webhooks cleanly', () => {
    const errBackup = parseArrWebhook('Portabase', {
      title: 'Backup Notification',
      message: 'An error occurred during backup.',
      level: 'critical',
      event: 'error_backup',
      timestamp: '2026-12-30T08:00:00.000Z',
      data: {
        host: 'prod-pg',
        databaseName: 'prod-pg',
        id: 'db_1',
        error: 'Check database connection or agent',
      },
    });
    expect(errBackup.topic).toBe('portabase');
    expect(errBackup.metadata.priority).toBe(5);
    expect(errBackup.metadata.title).toBe('Backup Notification: prod-pg');
    expect(errBackup.message).toBe('An error occurred during backup.\nError: Check database connection or agent');
    expect(errBackup.metadata.tags).toEqual(['portabase', 'error_backup', 'backup', 'critical']);
    expect(errBackup.metadata.metadata).toMatchObject({
      source: 'portabase',
      eventName: 'error_backup',
      level: 'critical',
      status: 'error',
      databaseName: 'prod-pg',
      host: 'prod-pg',
      timestamp: '2026-12-30T08:00:00.000Z',
    });
    expect(() => messageMetadataSchema.parse(errBackup.metadata)).not.toThrow();

    const okBackup = parseArrWebhook('portabase', {
      title: 'Backup Notification',
      message: 'Backup completed successfully.',
      level: 'info',
      event: 'success_backup',
      data: {
        databaseName: 'analytics',
        error: null,
      },
    });
    expect(okBackup.metadata.priority).toBe(2);
    expect(okBackup.metadata.metadata?.status).toBe('success');
    expect(okBackup.message).toBe('Backup completed successfully.');
    expect(okBackup.message).not.toContain('null');
    expect(() => messageMetadataSchema.parse(okBackup.metadata)).not.toThrow();

    const agentDown = parseArrWebhook('portabase', {
      title: 'Agent down',
      message: 'Agent eu-west-1 is down, (notification number: 1/3)',
      level: 'critical',
      event: 'error_health_agent',
      data: {
        agent: 'eu-west-1',
        id: 'agent_1',
        error: 'Agent is down',
      },
    });
    expect(agentDown.metadata.priority).toBe(5);
    expect(agentDown.metadata.title).toBe('Agent down: eu-west-1');
    expect(agentDown.metadata.tags).toEqual(['portabase', 'error_health_agent', 'health', 'critical']);
    expect(agentDown.metadata.metadata?.agent).toBe('eu-west-1');
    expect(() => messageMetadataSchema.parse(agentDown.metadata)).not.toThrow();

    const dbDown = parseArrWebhook('portabase', {
      title: 'Database down',
      message: 'Database orders is down, (notification number: 2/3)',
      level: 'critical',
      event: 'error_health_database',
      data: {
        agent: 'orders',
        databaseName: 'orders',
        error: 'Database is down',
      },
    });
    expect(dbDown.metadata.priority).toBe(5);
    expect(dbDown.metadata.metadata?.databaseName).toBe('orders');
    expect(dbDown.metadata.metadata?.agent).toBe('orders');
    expect(() => messageMetadataSchema.parse(dbDown.metadata)).not.toThrow();

    const auditAlert = parseArrWebhook('portabase', {
      title: 'Security Alert',
      message: 'Repeated failed logins detected',
      level: 'warning',
      event: 'audit_alert',
      data: {
        actor: 'admin@example.com',
        target: 'api-key-prod',
        outcome: 'failure',
        occurredAt: '2026-12-30T07:55:00.000Z',
      },
    });
    expect(auditAlert.metadata.priority).toBe(4);
    expect(auditAlert.metadata.title).toBe('Security Alert: api-key-prod');
    expect(auditAlert.metadata.tags).toEqual(['portabase', 'audit_alert', 'audit', 'warning']);
    expect(auditAlert.metadata.metadata).toMatchObject({
      actor: 'admin@example.com',
      target: 'api-key-prod',
      status: 'failure',
      timestamp: '2026-12-30T07:55:00.000Z',
    });
    expect(() => messageMetadataSchema.parse(auditAlert.metadata)).not.toThrow();

    const testChannel = parseArrWebhook('portabase', {
      title: 'Test Channel',
      message: 'We are testing channel AuditArr',
      level: 'info',
    });
    expect(testChannel.metadata.priority).toBe(2);
    expect(testChannel.metadata.tags).toEqual(['portabase', 'test', 'info']);
    expect(() => messageMetadataSchema.parse(testChannel.metadata)).not.toThrow();
  });
});
