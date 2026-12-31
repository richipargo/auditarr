import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/vue';
import { MessageModal } from '#components';
import type { MessageResponse } from '~/utils/api';

describe('MessageModal', () => {
  afterEach(() => {
    cleanup();
  });
  const mockMessage: MessageResponse = {
    id: '123-abc',
    topic: 'sonarr',
    message: 'Test message content',
    title: 'Test Title',
    priority: 4,
    tags: ['tv', 'download', '✅'],
    click: 'https://example.com',
    icon: undefined,
    actions: [
      { action: 'view', label: 'View', url: 'https://example.com/view' },
    ],
    event: 'message',
    time: new Date('2024-01-15T10:00:00Z').toISOString(),
  };

  function renderModal(overrides: Partial<MessageResponse> = {}) {
    const message = { ...mockMessage, ...overrides };
    return render(MessageModal, {
      props: { message, modelValue: true },
    });
  }

  it('renders modal with message title, content, topic, and priority badge', async () => {
    renderModal();
    expect((await screen.findAllByText('Test Title')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Test message content')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('sonarr')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('High')).length).toBeGreaterThan(0);
  });

  it('does not show priority badge for default priority', async () => {
    renderModal({ priority: 3 });
    expect((await screen.findAllByText(/Default \(3\/5\)/)).length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Default', { exact: true })).toHaveLength(0);
  });

  it('displays tags, details, and actions', async () => {
    renderModal();
    expect((await screen.findAllByText('Tags')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('tv')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('download')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('✅')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Details')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('123-abc')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Sent')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Actions')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('View Details')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('View')).length).toBeGreaterThan(0);
  });

  it('displays different priority levels correctly', async () => {
    const priorities = [
      { priority: 1, label: 'Min' },
      { priority: 2, label: 'Low' },
      { priority: 4, label: 'High' },
      { priority: 5, label: 'Urgent' },
    ];

    for (const { priority, label } of priorities) {
      const { unmount } = renderModal({ priority });
      expect((await screen.findAllByText(label)).length).toBeGreaterThan(0);
      unmount();
    }
  });

  it('shows images section when images are present', async () => {
    renderModal({
      message: 'Check this image: https://example.com/image.jpg',
      icon: 'https://example.com/icon.png',
    });
    expect((await screen.findAllByText('Images')).length).toBeGreaterThan(0);
  });

  it('handles message without title', async () => {
    renderModal({ title: undefined });
    expect((await screen.findAllByText('Untitled Message')).length).toBeGreaterThan(0);
  });

  it('renders rich media info, partial episode numbers, zero CF score, and external links', async () => {
    renderModal({
      metadata: {
        quality: 'WEBDL-1080p',
        episodeNumber: '5',
        customFormatScore: 0,
        imdbId: 'tt0111161',
        tmdbId: '278',
        tvdbId: '81189',
        traktId: 'the-shawshank-redemption-1994',
      },
    });

    expect((await screen.findAllByText('Media Info')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('WEBDL-1080p')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('E5')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('0')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('IMDb')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('TMDb')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('TVDb')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Trakt')).length).toBeGreaterThan(0);
  });

  it('emits update:modelValue false when close button is clicked', async () => {
    const { emitted } = renderModal();
    const closeButton = await screen.findByLabelText('Close modal');
    await fireEvent.click(closeButton);

    expect(emitted()['update:modelValue']).toEqual([[false]]);
  });

  it('renders Prowlarr metadata fields and Wiki link', async () => {
    renderModal({
      topic: 'prowlarr',
      metadata: {
        categories: ['TV', 'TV/HD'],
        indexerFlags: ['Freeleech'],
        genres: ['Sci-Fi'],
        grabTrigger: 'Manual',
        host: '192.168.1.10',
        healthType: 'IndexerStatusCheck',
        previousVersion: '1.20.0',
        newVersion: '1.21.0',
        wikiUrl: 'https://wiki.servarr.com/prowlarr/system',
      },
    });

    expect((await screen.findAllByText('Categories')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('TV, TV/HD')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Indexer Flags')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Freeleech')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Trigger')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Manual')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Health Check')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('IndexerStatusCheck')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('1.20.0 → 1.21.0')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Wiki')).length).toBeGreaterThan(0);
  });

  it('renders Zerobyte backup metadata and Portabase database/audit metadata', async () => {
    const { unmount } = renderModal({
      topic: 'zerobyte',
      metadata: {
        source: 'zerobyte',
        volume: 'appdata',
        repository: 'b2-offsite',
        schedule: 'nightly',
        duration: '1m 42s',
        filesProcessed: '12,480',
        snapshotId: 'a1b2c3d4',
        backupPhase: 'post',
        jobId: 'job_42',
        filePath: 'data/postgres',
      },
    });

    expect((await screen.findAllByText('Backup Info')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Volume')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('appdata')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Repository')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('b2-offsite')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Schedule')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('nightly')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Duration')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('1m 42s')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Snapshot')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('a1b2c3d4')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Path')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('data/postgres')).length).toBeGreaterThan(0);
    unmount();

    const { unmount: unmountDb } = renderModal({
      topic: 'portabase',
      metadata: {
        source: 'portabase',
        eventName: 'error_backup',
        level: 'critical',
        status: 'error',
        databaseName: 'prod-pg',
        agent: 'eu-west-1',
      },
    });
    expect((await screen.findAllByText('Backup Info')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Database')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('prod-pg')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Agent')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('eu-west-1')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Event')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('error_backup')).length).toBeGreaterThan(0);
    unmountDb();

    renderModal({
      topic: 'portabase',
      metadata: {
        source: 'portabase',
        eventName: 'audit_alert',
        level: 'warning',
        status: 'failure',
        actor: 'admin@example.com',
        target: 'api-key-prod',
      },
    });
    expect((await screen.findAllByText('Event Info')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Actor')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('admin@example.com')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Target')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('api-key-prod')).length).toBeGreaterThan(0);
  });

  it('renders Shelfmark book metadata under Book Info', async () => {
    renderModal({
      topic: 'shelfmark',
      metadata: {
        source: 'shelfmark',
        bookTitle: 'Dune',
        author: 'Frank Herbert',
        format: 'epub',
        contentType: 'ebook',
        actor: 'alice',
      },
    });

    expect((await screen.findAllByText('Book Info')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Book')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Dune')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Author')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Frank Herbert')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Format')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('epub')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Content Type')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('ebook')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Actor')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('alice')).length).toBeGreaterThan(0);
  });

  it('renders raw webhook JSON collapsed by default, expands on click, copies JSON, and hides empty Media Info', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const rawPayload = {
      eventType: 'Download',
      nested: { debugFlag: true },
    };

    try {
      renderModal({
        topic: 'sonarr',
        metadata: { rawPayload },
      });

      const trigger = await screen.findByRole('button', { name: /Raw JSON Payload/i });
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(screen.queryByText('Media Info')).toBeNull();
      expect(screen.queryByText(/"debugFlag": true/)).toBeNull();

      await fireEvent.click(trigger);

      expect(trigger.getAttribute('aria-expanded')).toBe('true');
      expect(await screen.findByText(/"debugFlag": true/)).toBeTruthy();

      const copyJsonBtn = await screen.findByRole('button', { name: 'Copy JSON' });
      await fireEvent.click(copyJsonBtn);

      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText).toHaveBeenCalledWith(JSON.stringify(rawPayload, null, 2));
      expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
    }
    finally {
      Object.defineProperty(navigator, 'clipboard', {
        value: originalClipboard,
        configurable: true,
      });
    }
  });

  it('uses a scrollable modal body with pinned header and footer and copies message text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    try {
      renderModal({
        message: Array.from({ length: 40 }, (_, i) => `Line ${i + 1}: long audit trail content`).join('\n'),
      });

      const copyBtn = await screen.findByRole('button', { name: 'Copy' });
      const contentEl = document.body.querySelector('[data-slot="content"]');
      const headerEl = document.body.querySelector('[data-slot="header"]');
      const bodyEl = document.body.querySelector('[data-slot="body"]');
      const footerEl = document.body.querySelector('[data-slot="footer"]');

      expect(contentEl?.className).toContain('max-h-');
      expect(headerEl?.className).toContain('shrink-0');
      expect(bodyEl?.className).toContain('overflow-y-auto');
      expect(bodyEl?.className).toContain('min-h-0');
      expect(footerEl?.className).toContain('shrink-0');

      await fireEvent.click(copyBtn);

      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText.mock.calls[0]?.[0]).toContain('Line 1: long audit trail content');
      expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
    }
    finally {
      Object.defineProperty(navigator, 'clipboard', {
        value: originalClipboard,
        configurable: true,
      });
    }
  });

  it('requires two-step confirmation before emitting delete', async () => {
    const { emitted } = renderModal();
    const deleteBtn = await screen.findByRole('button', { name: 'Delete' });
    await fireEvent.click(deleteBtn);

    expect(emitted().delete).toBeUndefined();
    const confirmBtn = await screen.findByRole('button', { name: 'Confirm delete' });
    await fireEvent.click(confirmBtn);

    expect(emitted().delete).toEqual([['123-abc']]);
  });

  it('supports prev/next footer navigation, keyboard shortcuts, click-to-filter, and poster hero layout', async () => {
    const { emitted } = render(MessageModal, {
      props: {
        message: {
          ...mockMessage,
          metadata: {
            poster: 'https://art.example.com/poster.jpg',
            quality: 'WEBDL-1080p',
            size: '2.50 GB',
          },
        },
        modelValue: true,
        hasPrevious: true,
        hasNext: true,
        positionLabel: '2 / 5',
      },
    });

    expect(await screen.findByText('2 / 5')).toBeTruthy();

    // Poster hero rendered once at top without duplicate Images gallery
    const posterImgs = document.body.querySelectorAll('img[src="https://art.example.com/poster.jpg"]');
    expect(posterImgs).toHaveLength(1);
    expect(screen.queryByText('Images')).toBeNull();

    // Footer buttons emit previous / next
    await fireEvent.click(await screen.findByLabelText('Previous message'));
    await fireEvent.click(await screen.findByLabelText('Next message'));
    expect(emitted().previous).toHaveLength(1);
    expect(emitted().next).toHaveLength(1);

    // Keyboard shortcuts emit previous / next
    await fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(emitted().previous).toHaveLength(2);
    expect(emitted().next).toHaveLength(2);

    // Click topic badge and tag badge emit filter events
    await fireEvent.click(await screen.findByTitle('Filter by topic: sonarr'));
    await fireEvent.click(await screen.findByTitle('Filter by tag: tv'));
    expect(emitted()['filter-topic']).toEqual([['sonarr']]);
    expect(emitted()['filter-tag']).toEqual([['tv']]);
  });

  it('supports acknowledging and reopening high/urgent alerts and hides Acknowledge for default or lower priority', async () => {
    for (const priority of [1, 2, 3]) {
      const { unmount } = renderModal({ priority });
      await screen.findByRole('button', { name: 'Copy' });
      expect(screen.queryByRole('button', { name: 'Acknowledge' })).toBeNull();
      unmount();
    }

    const { emitted, unmount } = renderModal({ priority: 4 });
    const ackBtn = await screen.findByRole('button', { name: 'Acknowledge' });
    await fireEvent.click(ackBtn);
    expect(emitted().acknowledge).toEqual([['123-abc', true]]);
    unmount();

    const ackedAt = new Date('2024-01-15T11:30:00Z').toISOString();
    const { emitted: emittedAcked } = renderModal({ priority: 5, acknowledgedAt: ackedAt });
    expect((await screen.findAllByText('ACK')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Acknowledged')).length).toBeGreaterThan(0);

    const unackBtn = await screen.findByRole('button', { name: 'Unacknowledge' });
    await fireEvent.click(unackBtn);
    expect(emittedAcked().acknowledge).toEqual([['123-abc', false]]);
  });
});
