import { and, eq, gte, isNotNull, isNull, like, lte, or, sql, type SQL } from 'drizzle-orm';
import { schema } from '@nuxthub/db';
import { parseDateRangeBound } from './ntfy';

export interface MessageFilterInput {
  topic?: string;
  search?: string;
  tag?: string;
  priority?: number;
  minPriority?: number;
  startDate?: string;
  endDate?: string;
  acknowledged?: boolean;
}

export function buildMessageFilterConditions(filters: MessageFilterInput): SQL[] {
  const conditions: SQL[] = [];

  if (filters.topic) {
    const normalizedTopic = filters.topic.trim().toLowerCase();
    if (normalizedTopic && normalizedTopic !== 'all') {
      conditions.push(eq(schema.messages.topic, normalizedTopic));
    }
  }

  if (filters.search) {
    const trimmedSearch = filters.search.trim();
    if (trimmedSearch) {
      const searchPattern = `%${trimmedSearch}%`;
      const searchCondition = or(
        like(schema.messages.message, searchPattern),
        like(schema.messages.topic, `%${trimmedSearch.toLowerCase()}%`),
        like(schema.messages.title, searchPattern),
        like(schema.messages.tags, searchPattern),
      );
      if (searchCondition) {
        conditions.push(searchCondition);
      }
    }
  }

  if (filters.priority !== undefined) {
    conditions.push(eq(schema.messages.priority, filters.priority));
  }

  if (filters.minPriority !== undefined) {
    conditions.push(gte(schema.messages.priority, filters.minPriority));
  }

  if (filters.tag) {
    const normalizedTag = filters.tag.trim().toLowerCase();
    if (normalizedTag && normalizedTag !== 'all') {
      conditions.push(
        sql`(${schema.messages.tags} IS NOT NULL AND json_valid(${schema.messages.tags}) AND EXISTS (SELECT 1 FROM json_each(${schema.messages.tags}) WHERE lower(value) = ${normalizedTag}))`,
      );
    }
  }

  if (filters.startDate) {
    conditions.push(gte(schema.messages.createdAt, parseDateRangeBound(filters.startDate, 'start')));
  }

  if (filters.endDate) {
    conditions.push(lte(schema.messages.createdAt, parseDateRangeBound(filters.endDate, 'end')));
  }

  if (filters.acknowledged === true) {
    conditions.push(isNotNull(schema.messages.acknowledgedAt));
  }
  else if (filters.acknowledged === false) {
    conditions.push(gte(schema.messages.priority, 4));
    conditions.push(isNull(schema.messages.acknowledgedAt));
  }

  return conditions;
}

export function combineFilterConditions(conditions: SQL[]): SQL | undefined {
  return conditions.length > 0 ? and(...conditions) : undefined;
}
