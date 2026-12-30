import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/vue';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import type { VueWrapper } from '@vue/test-utils';
import type { DashboardStats } from '~/utils/api';
import DashboardPage from '~/pages/index.vue';

const apiMocks = vi.hoisted(() => ({
  fetchDashboardStats: vi.fn(),
  deleteMessage: vi.fn(),
  acknowledgeMessage: vi.fn(),
  acknowledgeMessages: vi.fn(),
  postMessage: vi.fn(),
}));

vi.mock('~/utils/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/utils/api')>();
  return {
    ...actual,
    ...apiMocks,
  };
});

function makeStats(overrides: Partial<DashboardStats> = {}): DashboardStats {
  const nowIso = new Date('2026-12-30T12:00:00Z').toISOString();
  return {
    range: '7d',
    rangeStart: '2026-12-24T00:00:00.000Z',
    generatedAt: nowIso,
    summary: {
      totalInRange: 12,
      previousPeriodTotal: 8,
      totalAllTime: 25,
      activeTopics: 3,
      highPriorityCount: 3,
      urgentCount: 1,
      unacknowledgedHighPriorityCount: 1,
      unacknowledgedUrgentCount: 1,
      last24hCount: 5,
    },
    timelineGranularity: 'day',
    timeline: [
      { bucket: '2026-12-24', total: 1, highPriority: 0, urgent: 0 },
      { bucket: '2026-12-25', total: 2, highPriority: 1, urgent: 0 },
      { bucket: '2026-12-26', total: 0, highPriority: 0, urgent: 0 },
      { bucket: '2026-12-27', total: 3, highPriority: 1, urgent: 1 },
      { bucket: '2026-12-28', total: 1, highPriority: 0, urgent: 0 },
      { bucket: '2026-12-29', total: 2, highPriority: 0, urgent: 0 },
      { bucket: '2026-12-30', total: 3, highPriority: 1, urgent: 0 },
    ],
    byTopic: [
      { topic: 'sonarr', count: 6, highPriorityCount: 2, urgentCount: 1, lastMessageAt: nowIso },
      { topic: 'radarr', count: 4, highPriorityCount: 1, urgentCount: 0, lastMessageAt: nowIso },
      { topic: 'zerobyte', count: 2, highPriorityCount: 0, urgentCount: 0, lastMessageAt: nowIso },
    ],
    byPriority: [
      { priority: 5, count: 1 },
      { priority: 4, count: 2 },
      { priority: 3, count: 6 },
      { priority: 2, count: 3 },
      { priority: 1, count: 0 },
    ],
    topTags: [
      { tag: 'tv', count: 6 },
      { tag: 'movie', count: 4 },
      { tag: 'backup', count: 2 },
    ],
    recentHighPriority: [
      {
        id: '10',
        topic: 'sonarr',
        title: 'Import Failed: Severance',
        message: 'Disk full during import',
        priority: 5,
        tags: ['tv', 'error'],
        event: 'message',
        time: nowIso,
      },
    ],
    recentMessages: [
      {
        id: '11',
        topic: 'radarr',
        title: 'Movie Downloaded: Dune',
        message: 'Dune (2021) imported successfully',
        priority: 3,
        tags: ['movie'],
        event: 'message',
        time: nowIso,
      },
    ],
    ...overrides,
  };
}

describe('dashboard homepage', () => {
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.fetchDashboardStats.mockResolvedValue(makeStats());
    apiMocks.deleteMessage.mockResolvedValue({ deleted: true, id: '11' });
    apiMocks.acknowledgeMessage.mockResolvedValue({
      id: '10',
      topic: 'sonarr',
      title: 'Import Failed: Severance',
      message: 'Disk full during import',
      priority: 5,
      tags: ['tv', 'error'],
      event: 'message',
      time: new Date('2026-12-30T12:00:00Z').toISOString(),
      acknowledgedAt: new Date('2026-12-30T12:05:00Z').toISOString(),
    });
    apiMocks.acknowledgeMessages.mockResolvedValue({ updatedCount: 1 });
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    cleanup();
  });

  it('renders KPI cards, activity chart, breakdowns, attention alerts, and recent activity', async () => {
    wrapper = await mountSuspended(DashboardPage, { attachTo: document.body });

    expect(await screen.findByText('Event Activity')).toBeTruthy();
    expect(screen.getByText('Events by Topic')).toBeTruthy();
    expect(screen.getByText('Events by Priority')).toBeTruthy();
    expect(screen.getByText('Top Tags')).toBeTruthy();
    expect(screen.getByText('Needs Attention')).toBeTruthy();
    expect(screen.getByText('Recent Activity')).toBeTruthy();
    expect(screen.getByText('+50%')).toBeTruthy();
    expect(screen.getByText('1 urgent')).toBeTruthy();
    expect(screen.getByText('Import Failed: Severance')).toBeTruthy();
    expect(screen.getByText('Movie Downloaded: Dune')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Messages' })).toBeTruthy();
  });

  it('switches time ranges and refetches dashboard stats', async () => {
    wrapper = await mountSuspended(DashboardPage, { attachTo: document.body });
    expect(await screen.findByText('Event Activity')).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: '24h' }));
    await waitFor(() => {
      expect(apiMocks.fetchDashboardStats).toHaveBeenCalledWith('24h');
    });

    await fireEvent.click(screen.getByRole('button', { name: '30d' }));
    await waitFor(() => {
      expect(apiMocks.fetchDashboardStats).toHaveBeenCalledWith('30d');
    });

    await fireEvent.click(screen.getByRole('button', { name: 'All' }));
    await waitFor(() => {
      expect(apiMocks.fetchDashboardStats).toHaveBeenCalledWith('all');
    });
  });

  it('opens MessageModal from recent activity and deletes the event', async () => {
    wrapper = await mountSuspended(DashboardPage, { attachTo: document.body });

    const recentItem = await screen.findByText('Movie Downloaded: Dune');
    await fireEvent.click(recentItem);

    const deleteBtn = await screen.findByRole('button', { name: 'Delete' });
    await fireEvent.click(deleteBtn);
    const confirmBtn = await screen.findByRole('button', { name: 'Confirm delete' });
    await fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(apiMocks.deleteMessage).toHaveBeenCalledWith('11');
      expect(apiMocks.fetchDashboardStats).toHaveBeenCalledTimes(2);
    });
  });

  it('opens the Setup modal containing IntegrationsPanel', async () => {
    wrapper = await mountSuspended(DashboardPage, { attachTo: document.body });
    expect(await screen.findByText('Event Activity')).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Setup' }));

    expect(await screen.findByText('Integrations & Setup')).toBeTruthy();
    expect(await screen.findByText(/\/api\/webhooks\/sonarr/)).toBeTruthy();
  });

  it('renders onboarding empty state with inline IntegrationsPanel when database is empty', async () => {
    apiMocks.fetchDashboardStats.mockResolvedValue(makeStats({
      summary: {
        totalInRange: 0,
        previousPeriodTotal: 0,
        totalAllTime: 0,
        activeTopics: 0,
        highPriorityCount: 0,
        urgentCount: 0,
        unacknowledgedHighPriorityCount: 0,
        unacknowledgedUrgentCount: 0,
        last24hCount: 0,
      },
      byTopic: [],
      byPriority: [
        { priority: 5, count: 0 },
        { priority: 4, count: 0 },
        { priority: 3, count: 0 },
        { priority: 2, count: 0 },
        { priority: 1, count: 0 },
      ],
      topTags: [],
      recentHighPriority: [],
      recentMessages: [],
      timeline: [],
    }));

    wrapper = await mountSuspended(DashboardPage, { attachTo: document.body });

    expect(await screen.findByText('No events recorded yet')).toBeTruthy();
    expect(await screen.findByText('Interactive Setup')).toBeTruthy();
    expect(await screen.findByText(/\/api\/webhooks\/sonarr/)).toBeTruthy();
  });

  it('shows empty-window banner when older events exist outside the active range', async () => {
    apiMocks.fetchDashboardStats.mockResolvedValue(makeStats({
      range: '24h',
      summary: {
        totalInRange: 0,
        previousPeriodTotal: 0,
        totalAllTime: 18,
        activeTopics: 0,
        highPriorityCount: 0,
        urgentCount: 0,
        unacknowledgedHighPriorityCount: 0,
        unacknowledgedUrgentCount: 0,
        last24hCount: 0,
      },
      byTopic: [],
      topTags: [],
      recentHighPriority: [],
      recentMessages: [],
    }));

    wrapper = await mountSuspended(DashboardPage, { attachTo: document.body });

    expect(await screen.findByText(/No events in the last 7 days/)).toBeTruthy();
    expect(screen.getByText(/18 total events are recorded outside this window/)).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'View All time' }));
    await waitFor(() => {
      expect(apiMocks.fetchDashboardStats).toHaveBeenCalledWith('all');
    });
  });

  it('shows error alert with Retry button when fetchDashboardStats fails', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    apiMocks.fetchDashboardStats
      .mockRejectedValueOnce(new Error('Stats unavailable'))
      .mockResolvedValueOnce(makeStats());

    wrapper = await mountSuspended(DashboardPage, { attachTo: document.body });

    expect(await screen.findByText('Failed to load dashboard')).toBeTruthy();
    await fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Event Activity')).toBeTruthy();
    errSpy.mockRestore();
  });

  it('acknowledges an individual alert and all alerts from Needs Attention', async () => {
    wrapper = await mountSuspended(DashboardPage, { attachTo: document.body });
    expect(await screen.findByText('Import Failed: Severance')).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Acknowledge alert' }));
    await waitFor(() => {
      expect(apiMocks.acknowledgeMessage).toHaveBeenCalledWith('10', true);
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Acknowledge all alerts' }));
    await waitFor(() => {
      expect(apiMocks.acknowledgeMessages).toHaveBeenCalledWith({ minPriority: 4, acknowledged: true });
    });
  });
});
