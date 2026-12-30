import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/vue';
import { MessageTable } from '#components';
import type { MessageResponse } from '~/utils/api';

describe('MessageTable', () => {
  afterEach(() => {
    cleanup();
  });
  const mockMessages: MessageResponse[] = [
    {
      id: '123-abc',
      topic: 'sonarr',
      message: 'Episode downloaded successfully',
      title: 'Episode Downloaded',
      priority: 3,
      tags: ['tv', 'download'],
      event: 'message',
      time: new Date('2024-01-15T10:00:00Z').toISOString(),
    },
    {
      id: '456-def',
      topic: 'radarr',
      message: 'Movie grabbed',
      title: 'Movie Grabbed',
      priority: 4,
      tags: ['movie', 'grab'],
      event: 'message',
      time: new Date('2024-01-15T09:00:00Z').toISOString(),
    },
    {
      id: '789-ghi',
      topic: 'system',
      message: 'Backup complete',
      title: 'Backup Complete',
      priority: 2,
      tags: ['system', 'backup', 'success'],
      event: 'message',
      time: new Date('2024-01-14T10:00:00Z').toISOString(),
    },
  ];

  it('renders table with column headers', () => {
    render(MessageTable, {
      props: { messages: mockMessages },
    });

    expect(screen.getByRole('columnheader', { name: 'Priority' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Topic' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Message' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Time' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Tags' })).toBeTruthy();
  });

  it('displays titles and body previews for titled messages', () => {
    render(MessageTable, {
      props: { messages: mockMessages },
    });

    expect(screen.getAllByText('Episode Downloaded').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Episode downloaded successfully').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Movie Grabbed').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Backup Complete').length).toBeGreaterThan(0);
  });

  it('does not duplicate text for untitled messages', () => {
    const untitledMessage: MessageResponse = {
      id: '999-zzz',
      topic: 'test',
      message: 'This is a very long untitled message that should be truncated once at eighty characters without duplication',
      title: undefined,
      priority: 3,
      tags: [],
      event: 'message',
      time: new Date().toISOString(),
    };

    const { container } = render(MessageTable, {
      props: { messages: [untitledMessage] },
    });

    const cellParagraphs = container.querySelectorAll('tbody tr td p');
    expect(cellParagraphs).toHaveLength(1);
    expect(cellParagraphs[0]?.textContent?.trim()).toContain('...');
  });

  it('shows priority indicators via title attribute', () => {
    render(MessageTable, {
      props: { messages: mockMessages },
    });

    expect(screen.getAllByTitle('Default').length).toBeGreaterThan(0);
    expect(screen.getAllByTitle('High').length).toBeGreaterThan(0);
    expect(screen.getAllByTitle('Low').length).toBeGreaterThan(0);
  });

  it('displays topic badges and tag previews', () => {
    render(MessageTable, {
      props: { messages: mockMessages },
    });

    expect(screen.getAllByText('sonarr').length).toBeGreaterThan(0);
    expect(screen.getAllByText('radarr').length).toBeGreaterThan(0);
    expect(screen.getAllByText('system').length).toBeGreaterThan(0);
    expect(screen.getAllByText('tv').length).toBeGreaterThan(0);
    expect(screen.getAllByText('download').length).toBeGreaterThan(0);
    expect(screen.getAllByText('+1').length).toBeGreaterThan(0);
  });

  it('emits select event when a row is clicked', async () => {
    const { container, emitted } = render(MessageTable, {
      props: { messages: mockMessages },
    });

    const firstRow = container.querySelector('tbody tr');
    expect(firstRow).toBeTruthy();
    await fireEvent.click(firstRow!);

    expect(emitted().select).toBeTruthy();
    expect(emitted().select?.[0]).toEqual([mockMessages[0]]);
  });

  it('renders empty table when no messages', () => {
    const { container } = render(MessageTable, {
      props: { messages: [] },
    });

    expect(container.querySelector('table')).toBeTruthy();
  });

  it('handles messages without tags and renders correct row count', () => {
    const messageNoTags: MessageResponse = {
      id: '111-aaa',
      topic: 'test',
      message: 'No tags message',
      title: 'No Tags',
      priority: 3,
      tags: undefined,
      event: 'message',
      time: new Date().toISOString(),
    };

    const { container } = render(MessageTable, {
      props: { messages: [messageNoTags] },
    });

    expect(screen.getByText('No Tags', { selector: 'p' })).toBeTruthy();
    expect(container.querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it('supports selectable checkboxes and click-to-filter without triggering row select', async () => {
    const { emitted } = render(MessageTable, {
      props: {
        messages: mockMessages,
        selectable: true,
        selectedIds: [],
      },
    });

    const selectAll = screen.getByLabelText('Select all messages');
    await fireEvent.click(selectAll);
    expect(emitted()['update:selectedIds']?.[0]).toEqual([['123-abc', '456-def', '789-ghi']]);

    const rowCheckboxes = screen.getAllByLabelText('Select message');
    await fireEvent.click(rowCheckboxes[0]!);
    expect(emitted()['update:selectedIds']?.[1]).toEqual([['123-abc']]);
    expect(emitted().select).toBeUndefined();

    await fireEvent.click(screen.getByTitle('Filter by topic: sonarr'));
    await fireEvent.click(screen.getByTitle('Filter by tag: tv'));
    expect(emitted()['filter-topic']).toEqual([['sonarr']]);
    expect(emitted()['filter-tag']).toEqual([['tv']]);
    expect(emitted().select).toBeUndefined();
  });

  it('includes mobile-friendly responsive column and inline metadata classes', () => {
    const { container } = render(MessageTable, {
      props: { messages: mockMessages },
    });

    const priorityHeader = screen.getByRole('columnheader', { name: 'Priority' });
    expect(priorityHeader.innerHTML).toContain('sr-only sm:not-sr-only');

    const topicHeader = screen.getByRole('columnheader', { name: 'Topic' });
    expect(topicHeader.className).toContain('hidden sm:table-cell');

    const timeHeader = screen.getByRole('columnheader', { name: 'Time' });
    expect(timeHeader.className).toContain('hidden sm:table-cell');

    const tagsHeader = screen.getByRole('columnheader', { name: 'Tags' });
    expect(tagsHeader.className).toContain('hidden md:table-cell');

    expect(container.querySelector('.sm\\:hidden')).toBeTruthy();
  });
});
