import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue';
import { IntegrationsPanel } from '#components';

const apiMocks = vi.hoisted(() => ({
  postMessage: vi.fn(),
}));

vi.mock('~/utils/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/utils/api')>();
  return {
    ...actual,
    ...apiMocks,
  };
});

describe('IntegrationsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.postMessage.mockResolvedValue({
      id: '99',
      topic: 'test',
      message: 'Test notification',
      priority: 3,
      event: 'message',
      time: new Date('2026-12-30T10:00:00Z').toISOString(),
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('switches integration tabs to show copy-ready endpoints', async () => {
    render(IntegrationsPanel);

    expect(await screen.findByText(/\/api\/webhooks\/sonarr/)).toBeTruthy();

    const shelfmarkTab = screen.getByRole('tab', { name: 'Shelfmark' });
    await fireEvent.mouseDown(shelfmarkTab, { button: 0 });
    await fireEvent.click(shelfmarkTab);
    expect(await screen.findByText(/\/api\/webhooks\/shelfmark/)).toBeTruthy();
    expect(await screen.findByText(/ntfy:\/\/.*\/shelfmark/)).toBeTruthy();

    const portabaseTab = screen.getByRole('tab', { name: 'Portabase' });
    await fireEvent.mouseDown(portabaseTab, { button: 0 });
    await fireEvent.click(portabaseTab);
    expect(await screen.findByText(/\/api\/webhooks\/portabase/)).toBeTruthy();

    const tabList = screen.getByRole('tablist');
    expect(tabList.className).toContain('overflow-x-auto');
  });

  it('sends a test notification when clicking Send Test Notification', async () => {
    render(IntegrationsPanel);

    const sendBtn = await screen.findByRole('button', { name: 'Send Test Notification' });
    await fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(apiMocks.postMessage).toHaveBeenCalledWith(
        'test',
        expect.stringContaining('Test notification sent from AuditArr setup panel'),
        expect.objectContaining({ 'X-Title': 'AuditArr Test (test)' }),
      );
    });
    expect(await screen.findByText('Sent to /api/test')).toBeTruthy();
  });
});
