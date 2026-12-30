import { db, schema } from '@nuxthub/db';

// Seed data with realistic Sonarr/Radarr notifications including rich metadata
const messages: schema.NewMessage[] = [
  {
    topic: 'sonarr',
    message: `Young Sheldon S06E05 "A Resident Advisor and the Word 'Sketchy'" has been downloaded and imported.`,
    title: 'Episode Downloaded: Young Sheldon',
    priority: 3,
    tags: JSON.stringify(['tv', 'download', '✅']),
    click: 'https://sonarr.local/series/young-sheldon',
    icon: null,
    actions: null,
    metadata: JSON.stringify({
      seriesName: 'Young Sheldon',
      episodeTitle: 'A Resident Advisor and the Word \'Sketchy\'',
      episodeNumber: '5',
      seasonNumber: '6',
      quality: 'WEBDL-1080p',
      size: '1.34 GB',
      releaseGroup: 'GLHF',
      indexer: '1337x',
      source: 'Prowlarr',
      downloadClient: 'SABnzbd',
    }),
    event: 'message',
    createdAt: new Date(Date.now() - 3600000),
  },
  {
    topic: 'sonarr',
    message: `Breaking Bad S05E14 "Ozymandias" has been grabbed and is queued for download.`,
    title: '📺 Episode Grabbed: Breaking Bad',
    priority: 4,
    tags: JSON.stringify(['tv', 'grab', '⬇️']),
    click: null,
    icon: null,
    actions: null,
    metadata: JSON.stringify({
      seriesName: 'Breaking Bad',
      episodeTitle: 'Ozymandias',
      episodeNumber: '14',
      seasonNumber: '5',
      quality: 'Bluray-1080p',
      indexer: 'NZBgeek',
      downloadClient: 'SABnzbd',
    }),
    event: 'message',
    createdAt: new Date(Date.now() - 7200000),
  },
  {
    topic: 'radarr',
    message: `The Shawshank Redemption (1994) has been downloaded and added to your library.`,
    title: '🎬 Movie Downloaded: The Shawshank Redemption',
    priority: 3,
    tags: JSON.stringify(['movie', 'download', '✅', '1994']),
    click: 'https://radarr.local/movie/the-shawshank-redemption-1994',
    icon: null,
    actions: null,
    metadata: JSON.stringify({
      movieTitle: 'The Shawshank Redemption',
      movieYear: '1994',
      quality: 'Bluray-1080p',
      size: '8.5 GB',
      releaseGroup: 'SPARKS',
      customFormat: 'Bluray-1080p',
      customFormatScore: 150,
    }),
    event: 'message',
    createdAt: new Date(Date.now() - 10800000),
  },
  {
    topic: 'radarr',
    message: `Inception (2010) has been grabbed and sent to qBittorrent.`,
    title: 'Movie Grabbed: Inception',
    priority: 4,
    tags: JSON.stringify(['movie', 'grab', '4K', 'HDR']),
    click: null,
    icon: null,
    actions: null,
    metadata: JSON.stringify({
      movieTitle: 'Inception',
      movieYear: '2010',
      quality: 'WEBDL-2160p HDR',
      size: '25.3 GB',
      indexer: 'RARBG',
      downloadClient: 'qBittorrent',
      customFormatScore: 200,
    }),
    event: 'message',
    createdAt: new Date(Date.now() - 14400000),
  },
  {
    topic: 'sonarr',
    message: `Health check warning: Download client qBittorrent is unavailable.

Unable to connect to download client. Check that qBittorrent is running and accessible.`,
    title: '⚠️ Sonarr Health Warning',
    priority: 4,
    tags: JSON.stringify(['health', 'warning', '⚠️']),
    click: null,
    icon: null,
    actions: null,
    event: 'message',
    createdAt: new Date(Date.now() - 18000000),
  },
  {
    topic: 'sonarr',
    message: `The Last of Us (2023) has been added to your series library.

Seasons: 1
Episodes: 9
Quality Profile: HD-1080p
Monitor: All Episodes`,
    title: '➕ New Series Added: The Last of Us',
    priority: 2,
    tags: JSON.stringify(['tv', 'new-series', '2023']),
    click: null,
    icon: null,
    actions: null,
    event: 'message',
    createdAt: new Date(Date.now() - 25200000),
  },
  {
    topic: 'radarr',
    message: `Interstellar (2014) could not be found on any indexers.

Searched 12 indexers with no results.
Check that the movie title is correct or try again later.`,
    title: '❌ Movie Not Found: Interstellar',
    priority: 2,
    tags: JSON.stringify(['movie', 'missing', '🔍']),
    click: null,
    icon: null,
    actions: null,
    event: 'message',
    createdAt: new Date(Date.now() - 28800000),
  },
  {
    topic: 'sonarr',
    message: `File rename completed for Game of Thrones Season 8.

10 files renamed to match naming convention.`,
    title: 'Files Renamed: Game of Thrones',
    priority: 2,
    tags: JSON.stringify(['tv', 'rename', '📝']),
    click: null,
    icon: null,
    actions: null,
    event: 'message',
    createdAt: new Date(Date.now() - 32400000),
  },
  {
    topic: 'radarr',
    message: `Failed to import: Blade.Runner.2049.2017.1080p.BluRay.x264-SPARKS.mkv

Error: Unable to parse movie title from filename.
Please check the file and try importing manually.`,
    title: '❌ Import Failed',
    priority: 5,
    tags: JSON.stringify(['movie', 'error', '⚠️']),
    click: null,
    icon: null,
    actions: null,
    event: 'message',
    createdAt: new Date(Date.now() - 36000000),
  },
  {
    topic: 'system',
    message: `Backup completed successfully.

Database backup saved to: /backups/auditarr-2024-02-14.db
Size: 45.2 MB`,
    title: '💾 Backup Complete',
    priority: 2,
    tags: JSON.stringify(['system', 'backup', '✅']),
    click: null,
    icon: null,
    actions: null,
    event: 'message',
    createdAt: new Date(Date.now() - 39600000),
  },
  {
    topic: 'test',
    message: 'This is a test notification with interactive actions.',
    title: '🧪 Test Notification',
    priority: 3,
    tags: JSON.stringify(['test', 'example']),
    click: null,
    icon: null,
    actions: JSON.stringify([
      { action: 'view', label: 'View Details', url: 'https://example.com/details' },
      { action: 'http', label: 'Acknowledge', url: 'https://example.com/ack' },
    ]),
    event: 'message',
    createdAt: new Date(Date.now() - 43200000),
  },
  {
    topic: 'prowlarr',
    message: 'Release grabbed from NZBgeek via Sonarr.\nCategories: TV, TV/HD\nSize: 1.85 GB\nDownload Client: SABnzbd',
    title: 'Release Grabbed: Severance.S02E01.1080p.WEB-DL-GROUP',
    priority: 3,
    tags: JSON.stringify(['prowlarr', 'grab', 'sonarr', 'freeleech']),
    click: 'https://prowlarr.local',
    icon: null,
    actions: null,
    metadata: JSON.stringify({
      source: 'Sonarr',
      indexer: 'NZBgeek',
      fileName: 'Severance.S02E01.1080p.WEB-DL-GROUP',
      size: '1.85 GB',
      categories: ['TV', 'TV/HD'],
      indexerFlags: ['Freeleech'],
      grabTrigger: 'Manual',
      downloadClient: 'SABnzbd',
      rawPayload: {
        eventType: 'Grab',
        source: 'Sonarr',
        trigger: 'Manual',
        downloadClient: 'SABnzbd',
        applicationUrl: 'https://prowlarr.local',
        release: {
          releaseTitle: 'Severance.S02E01.1080p.WEB-DL-GROUP',
          indexer: 'NZBgeek',
          size: 1986422374,
          categories: ['TV', 'TV/HD'],
          indexerFlags: ['Freeleech'],
        },
      },
    }),
    event: 'message',
    createdAt: new Date(Date.now() - 1800000),
  },
  {
    topic: 'zerobyte',
    message: 'Volume: appdata\nRepository: b2-offsite\nSchedule: nightly-appdata\nOverview:\n- Data added: 184.20 MiB\n- Total files processed: 12,480\n- Total bytes processed: 4.82 GiB\nBackup Statistics:\n- Total duration: 1m 42s\n- Snapshot: a1b2c3d4',
    title: 'Zerobyte nightly-appdata completed successfully',
    priority: 2,
    tags: JSON.stringify(['zerobyte', 'backup', 'success']),
    click: null,
    icon: null,
    actions: null,
    metadata: JSON.stringify({
      source: 'zerobyte',
      eventName: 'success',
      status: 'success',
      volume: 'appdata',
      repository: 'b2-offsite',
      schedule: 'nightly-appdata',
      size: '4.82 GiB',
      duration: '1m 42s',
      filesProcessed: '12,480',
      snapshotId: 'a1b2c3d4',
      rawPayload: {
        title: 'Zerobyte nightly-appdata completed successfully',
        message: 'Volume: appdata\nRepository: b2-offsite\nSchedule: nightly-appdata\nOverview:\n- Data added: 184.20 MiB\n- Total files processed: 12,480\n- Total bytes processed: 4.82 GiB\nBackup Statistics:\n- Total duration: 1m 42s\n- Snapshot: a1b2c3d4',
      },
    }),
    event: 'message',
    createdAt: new Date(Date.now() - 900000),
  },
  {
    topic: 'portabase',
    message: 'An error occurred during backup on 2026-12-30.\nError: Check database connection or agent',
    title: 'Backup Notification: prod-postgres',
    priority: 5,
    tags: JSON.stringify(['portabase', 'error_backup', 'backup', 'critical']),
    click: null,
    icon: null,
    actions: null,
    metadata: JSON.stringify({
      source: 'portabase',
      eventName: 'error_backup',
      level: 'critical',
      status: 'error',
      databaseName: 'prod-postgres',
      host: 'prod-postgres',
      rawPayload: {
        title: 'Backup Notification',
        message: 'An error occurred during backup on 2026-12-30.',
        level: 'critical',
        event: 'error_backup',
        data: {
          databaseName: 'prod-postgres',
          host: 'prod-postgres',
          error: 'Check database connection or agent',
        },
      },
    }),
    event: 'message',
    createdAt: new Date(Date.now() - 300000),
  },
  {
    topic: 'shelfmark',
    message: '"Dune" by Frank Herbert downloaded successfully.',
    title: 'Download Complete: Dune',
    priority: 3,
    tags: JSON.stringify(['shelfmark', 'books', 'download', 'completed', 'ebook']),
    click: null,
    icon: null,
    actions: null,
    metadata: JSON.stringify({
      source: 'shelfmark',
      eventName: 'download_complete',
      status: 'completed',
      bookTitle: 'Dune',
      author: 'Frank Herbert',
      format: 'epub',
      contentType: 'ebook',
      rawPayload: {
        version: '1.0',
        title: 'Download Complete',
        message: '"Dune" by Frank Herbert downloaded successfully.',
        attachments: [],
        type: 'success',
      },
    }),
    event: 'message',
    createdAt: new Date(Date.now() - 120000),
  },
];

export default defineTask({
  meta: {
    name: 'db:seed',
    description: 'Seed database',
  },
  async run() {
    console.log('Seeding database with example messages...\n');

    await db.insert(schema.messages).values(messages);

    console.log(`Successfully seeded ${messages.length} messages`);
    console.log('\nTopics seeded:');
    console.log('  - sonarr (5 messages)');
    console.log('  - radarr (4 messages)');
    console.log('  - prowlarr (1 message)');
    console.log('  - zerobyte (1 message)');
    console.log('  - portabase (1 message)');
    console.log('  - shelfmark (1 message)');
    console.log('  - system (1 message)');
    console.log('  - test (1 message)');
    console.log('\nSeeding complete!');

    return { result: 'Success' };
  },
});
