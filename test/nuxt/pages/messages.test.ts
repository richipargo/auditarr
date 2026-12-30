import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/vue';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import type { VueWrapper } from '@vue/test-utils';
import type { MessagesPage } from '~/utils/api';
import MessagesPageView from '~/pages/messages.vue';

const apiMocks = vi.hoisted(() => ({
  fetchMessages: vi.fn(),
  fetchTopics: vi.fn(),
  fetchTags: vi.fn(),
  deleteMessage: vi.fn(),
  deleteMessages: vi.fn(),
}));

vi.mock('~/utils/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/utils/api')>();
  return {
    ...actual,
    ...apiMocks,
  };
});

function makePage(overrides: Partial<MessagesPage> = {}): MessagesPage {
  return {
    messages: [
      {
        id: '1',
        topic: 'sonarr',
        title: 'Episode Imported',
        message: 'Young Sheldon S06E05 imported',
        priority: 4,
        tags: ['tv'],
        event: 'message',
        time: new Date('2026-09-12T10:00:00Z').toISOString(),
      },
    ],
    total: 1,
    limit: 50,
    offset: 0,
    highPriorityCount: 1,
    recentCount: 1,
    ...overrides,
  };
}

describe('messages page', () => {
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.fetchTopics.mockResolvedValue(['sonarr', 'radarr']);
    apiMocks.fetchTags.mockResolvedValue(['tv', 'movie']);
    apiMocks.fetchMessages.mockResolvedValue(makePage());
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    cleanup();
  });

  it('renders filters, stats, and loaded messages', async () => {
    wrapper = await mountSuspended(MessagesPageView, { attachTo: document.body });

    expect(await screen.findByText('Episode Imported')).toBeTruthy();
    expect(screen.getByText('Topic', { selector: 'label' })).toBeTruthy();
    expect(screen.getByText('Priority', { selector: 'label' })).toBeTruthy();
    expect(screen.getByText('Tag', { selector: 'label' })).toBeTruthy();
    expect(screen.getByPlaceholderText('Search messages...')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Export' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
  });

  it('shows error alert with Retry button when API fails', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    apiMocks.fetchMessages
      .mockRejectedValueOnce(new Error('Boom'))
      .mockResolvedValueOnce(makePage());

    wrapper = await mountSuspended(MessagesPageView, { attachTo: document.body });

    expect(await screen.findByText('Failed to load messages')).toBeTruthy();
    const retryBtn = await screen.findByRole('button', { name: 'Retry' });
    await fireEvent.click(retryBtn);

    expect(await screen.findByText('Episode Imported')).toBeTruthy();
    errSpy.mockRestore();
  });

  it('debounces search input and shows pagination when total exceeds limit', async () => {
    apiMocks.fetchMessages.mockResolvedValue(makePage({ total: 120, limit: 50, offset: 0 }));
    wrapper = await mountSuspended(MessagesPageView, { attachTo: document.body });

    expect(await screen.findByText('Showing 1–1 of 120')).toBeTruthy();

    const searchInput = screen.getByPlaceholderText('Search messages...');
    await fireEvent.update(searchInput, 'Sheldon');

    await waitFor(() => {
      expect(apiMocks.fetchMessages).toHaveBeenCalledWith(expect.objectContaining({ search: 'Sheldon' }));
    }, { timeout: 1500 });
  });
});
