import { db, schema } from '@nuxthub/db';
import { desc } from 'drizzle-orm';
import { defineEventHandler, getQuery, setHeader, setResponseStatus, type H3Event } from 'h3';
import { exportQuerySchema, messagesArraySchema, type MessageResponse } from '../schemas/message';
import { toMessageResponseList } from '../utils/messages';
import { buildMessageFilterConditions, combineFilterConditions } from '../utils/filters';
import { RequestValidationError, sendUnauthorized, verifyOptionalReadAuth } from '../utils/ntfy';

function escapeCsvCell(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function toCsv(messages: MessageResponse[]): string {
  const header = ['id', 'time', 'topic', 'priority', 'title', 'message', 'tags', 'click', 'icon', 'event', 'acknowledgedAt', 'metadata'];
  const lines = [header.join(',')];
  for (const msg of messages) {
    lines.push([
      escapeCsvCell(msg.id),
      escapeCsvCell(msg.time),
      escapeCsvCell(msg.topic),
      escapeCsvCell(msg.priority),
      escapeCsvCell(msg.title),
      escapeCsvCell(msg.message),
      escapeCsvCell(msg.tags?.join(',')),
      escapeCsvCell(msg.click),
      escapeCsvCell(msg.icon),
      escapeCsvCell(msg.event),
      escapeCsvCell(msg.acknowledgedAt),
      escapeCsvCell(msg.metadata ? JSON.stringify(msg.metadata) : ''),
    ].join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

export default defineEventHandler(async (event: H3Event) => {
  try {
    if (!verifyOptionalReadAuth(event)) {
      return sendUnauthorized(event);
    }

    const parsedQuery = exportQuerySchema.safeParse(getQuery(event));
    if (!parsedQuery.success) {
      setResponseStatus(event, 400);
      return { error: 'Invalid query parameters', details: parsedQuery.error.issues };
    }

    const filters = parsedQuery.data;
    const conditions = buildMessageFilterConditions(filters);
    const whereClause = combineFilterConditions(conditions);

    const rowsQuery = db
      .select()
      .from(schema.messages)
      .orderBy(desc(schema.messages.createdAt), desc(schema.messages.id))
      .limit(filters.limit);

    const rows = whereClause ? await rowsQuery.where(whereClause) : await rowsQuery;
    const messages = messagesArraySchema.parse(toMessageResponseList(rows));
    const dateStamp = new Date().toISOString().slice(0, 10);

    if (filters.format === 'csv') {
      setHeader(event, 'Content-Type', 'text/csv; charset=utf-8');
      setHeader(event, 'Content-Disposition', `attachment; filename="auditarr-messages-${dateStamp}.csv"`);
      return toCsv(messages);
    }

    setHeader(event, 'Content-Type', 'application/json; charset=utf-8');
    setHeader(event, 'Content-Disposition', `attachment; filename="auditarr-messages-${dateStamp}.json"`);
    return JSON.stringify(messages, null, 2);
  }
  catch (error) {
    if (error instanceof RequestValidationError) {
      setResponseStatus(event, 400);
      return { error: error.message };
    }
    console.error('Error exporting messages:', error);
    setResponseStatus(event, 500);
    return { error: 'Internal Server Error' };
  }
});
