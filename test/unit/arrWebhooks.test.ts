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
});
