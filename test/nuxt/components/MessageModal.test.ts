import { describe, it, expect, afterEach } from 'vitest';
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

  it('requires two-step confirmation before emitting delete', async () => {
    const { emitted } = renderModal();
    const deleteBtn = await screen.findByRole('button', { name: 'Delete' });
    await fireEvent.click(deleteBtn);

    expect(emitted().delete).toBeUndefined();
    const confirmBtn = await screen.findByRole('button', { name: 'Confirm delete' });
    await fireEvent.click(confirmBtn);

    expect(emitted().delete).toEqual([['123-abc']]);
  });
});
