import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MessagesPage } from '~/utils/api';
import { useMessages } from '~/composables/useMessages';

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

function makePage(id: string, total = 1): MessagesPage {
  return {
    messages: [{
      id,
      topic: 'sonarr',
      message: `Message ${id}`,
      priority: 3,
      event: 'message',
      time: new Date('2026-09-12T10:00:00Z').toISOString(),
    }],
    total,
    limit: 50,
    offset: 0,
    highPriorityCount: 0,
    recentCount: 1,
  };
}

describe('useMessages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.fetchTopics.mockResolvedValue(['sonarr']);
    apiMocks.fetchTags.mockResolvedValue(['tv', 'download']);
  });

  it('ignores out-of-order responses', async () => {
    let resolveFirst!: (val: MessagesPage) => void;
    let resolveSecond!: (val: MessagesPage) => void;

    apiMocks.fetchMessages
      .mockImplementationOnce(() => new Promise(res => { resolveFirst = res; }))
      .mockImplementationOnce(() => new Promise(res => { resolveSecond = res; }));

    const state = useMessages();
    const first = state.loadMessages({ search: 'a' });
    const second = state.loadMessages({ search: 'ab' });

    resolveSecond(makePage('2', 2));
    await second;
    expect(state.messages.value[0]?.id).toBe('2');
    expect(state.loading.value).toBe(false);

    resolveFirst(makePage('1', 1));
    await first;
    expect(state.messages.value[0]?.id).toBe('2');
    expect(state.total.value).toBe(2);
  });

  it('populates error and resets counts on fetch failure', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    apiMocks.fetchMessages.mockRejectedValueOnce(new Error('Network error'));

    const state = useMessages();
    await state.loadMessages();

    expect(state.error.value?.message).toBe('Network error');
    expect(state.messages.value).toEqual([]);
    expect(state.total.value).toBe(0);
    expect(state.loading.value).toBe(false);
    errSpy.mockRestore();
  });

  it('loads tags and refreshes state after removeMessage', async () => {
    apiMocks.fetchMessages.mockResolvedValue(makePage('10', 1));
    apiMocks.deleteMessage.mockResolvedValue({ deleted: true, id: '10' });

    const state = useMessages();
    await state.loadTags();
    expect(state.tags.value).toEqual(['tv', 'download']);

    await state.removeMessage('10');
    expect(apiMocks.deleteMessage).toHaveBeenCalledWith('10');
    expect(apiMocks.fetchMessages).toHaveBeenCalled();
    expect(apiMocks.fetchTopics).toHaveBeenCalled();
    expect(apiMocks.fetchTags).toHaveBeenCalled();
  });
});
