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
  acknowledgeMessage: vi.fn(),
  acknowledgeMessages: vi.fn(),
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

  it('supports clickable stat filters, date presets, and bulk delete selection', async () => {
    apiMocks.deleteMessages.mockResolvedValue({ deletedCount: 1 });
    wrapper = await mountSuspended(MessagesPageView, { attachTo: document.body });

    expect(await screen.findByText('Episode Imported')).toBeTruthy();

    // Clicking high priority stat card toggles minPriority: 4
    const highPrioBtn = screen.getByRole('button', { name: /high priority/i });
    await fireEvent.click(highPrioBtn);
    await waitFor(() => {
      expect(apiMocks.fetchMessages).toHaveBeenCalledWith(expect.objectContaining({ minPriority: 4 }));
    });

    // Clicking 24h preset sets startDate
    const preset24h = screen.getByRole('button', { name: '24h' });
    await fireEvent.click(preset24h);
    const expectedStart = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
    await waitFor(() => {
      expect(apiMocks.fetchMessages).toHaveBeenCalledWith(expect.objectContaining({ startDate: expectedStart }));
    });

    // Select a row checkbox and bulk delete with two-step confirmation
    const rowCheckbox = (await screen.findAllByLabelText('Select message'))[0]!;
    await fireEvent.click(rowCheckbox);
    expect(await screen.findByText('1 selected')).toBeTruthy();

    await fireEvent.click(await screen.findByRole('button', { name: 'Delete selected' }));
    await fireEvent.click(await screen.findByRole('button', { name: 'Confirm delete' }));

    await waitFor(() => {
      expect(apiMocks.deleteMessages).toHaveBeenCalledWith({ ids: ['1'] });
    });
  });

  it('filters by unacknowledged status and bulk acknowledges selected messages', async () => {
    apiMocks.acknowledgeMessages.mockResolvedValue({ updatedCount: 1 });
    wrapper = await mountSuspended(MessagesPageView, { attachTo: document.body });

    expect(await screen.findByText('Episode Imported')).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Unack' }));
    await waitFor(() => {
      expect(apiMocks.fetchMessages).toHaveBeenCalledWith(expect.objectContaining({ acknowledged: false }));
    });

    const rowCheckbox = (await screen.findAllByLabelText('Select message'))[0]!;
    await fireEvent.click(rowCheckbox);
    await fireEvent.click(await screen.findByRole('button', { name: 'Acknowledge' }));

    await waitFor(() => {
      expect(apiMocks.acknowledgeMessages).toHaveBeenCalledWith({ acknowledged: true, ids: ['1'] });
    });
  });

  it('hides bulk Acknowledge button when only default or lower priority messages are selected', async () => {
    apiMocks.fetchMessages.mockResolvedValue(makePage({
      messages: [
        {
          id: '2',
          topic: 'system',
          title: 'Daily Backup',
          message: 'Backup finished cleanly',
          priority: 3,
          tags: ['backup'],
          event: 'message',
          time: new Date('2026-09-12T10:00:00Z').toISOString(),
        },
      ],
    }));

    wrapper = await mountSuspended(MessagesPageView, { attachTo: document.body });
    expect(await screen.findByText('Daily Backup')).toBeTruthy();

    const rowCheckbox = (await screen.findAllByLabelText('Select message'))[0]!;
    await fireEvent.click(rowCheckbox);
    expect(await screen.findByText('1 selected')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete selected' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).toBeNull();
  });
});
