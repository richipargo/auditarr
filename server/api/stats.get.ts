import { db, schema } from '@nuxthub/db';
import { and, asc, desc, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import { defineEventHandler, getQuery, setResponseStatus, type H3Event } from 'h3';
import {
  dashboardQuerySchema,
  dashboardStatsSchema,
  type DashboardRange,
  type PriorityBreakdownItem,
  type TimelineBucket,
} from '../schemas/message';
import { toMessageResponseList } from '../utils/messages';
import { sendUnauthorized, verifyOptionalReadAuth } from '../utils/ntfy';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const PRIORITY_TIERS = [5, 4, 3, 2, 1] as const;

function floorToUtcHour(date: Date): Date {
  return new Date(Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    date.getUTCHours(),
  ));
}

function buildTimeWindow(range: DashboardRange, now: Date) {
  const oneDayAgo = new Date(now.getTime() - DAY_MS);
  const todayUtcStart = new Date(Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  ));

  if (range === '24h') {
    const windowStart = oneDayAgo;
    const previousWindowStart = new Date(now.getTime() - 2 * DAY_MS);
    const bucketKeys: string[] = [];
    const endHourMs = floorToUtcHour(now).getTime();
    for (let ts = floorToUtcHour(windowStart).getTime(); ts <= endHourMs; ts += HOUR_MS) {
      bucketKeys.push(new Date(ts).toISOString());
    }
    return {
      granularity: 'hour' as const,
      oneDayAgo,
      windowStart,
      previousWindowStart,
      timelineStart: windowStart,
      bucketKeys,
    };
  }

  if (range === '7d') {
    const windowStart = new Date(todayUtcStart.getTime() - 6 * DAY_MS);
    const previousWindowStart = new Date(windowStart.getTime() - 7 * DAY_MS);
    const bucketKeys: string[] = [];
    for (let ts = windowStart.getTime(); ts <= todayUtcStart.getTime(); ts += DAY_MS) {
      bucketKeys.push(new Date(ts).toISOString().slice(0, 10));
    }
    return {
      granularity: 'day' as const,
      oneDayAgo,
      windowStart,
      previousWindowStart,
      timelineStart: windowStart,
      bucketKeys,
    };
  }

  if (range === '30d') {
    const windowStart = new Date(todayUtcStart.getTime() - 29 * DAY_MS);
    const previousWindowStart = new Date(windowStart.getTime() - 30 * DAY_MS);
    const bucketKeys: string[] = [];
    for (let ts = windowStart.getTime(); ts <= todayUtcStart.getTime(); ts += DAY_MS) {
      bucketKeys.push(new Date(ts).toISOString().slice(0, 10));
    }
    return {
      granularity: 'day' as const,
      oneDayAgo,
      windowStart,
      previousWindowStart,
      timelineStart: windowStart,
      bucketKeys,
    };
  }

  const timelineStart = new Date(todayUtcStart.getTime() - 29 * DAY_MS);
  const bucketKeys: string[] = [];
  for (let ts = timelineStart.getTime(); ts <= todayUtcStart.getTime(); ts += DAY_MS) {
    bucketKeys.push(new Date(ts).toISOString().slice(0, 10));
  }
  return {
    granularity: 'day' as const,
    oneDayAgo,
    windowStart: null,
    previousWindowStart: null,
    timelineStart,
    bucketKeys,
  };
}

export default defineEventHandler(async (event: H3Event) => {
  try {
    if (!verifyOptionalReadAuth(event)) {
      return sendUnauthorized(event);
    }

    const parsedQuery = dashboardQuerySchema.safeParse(getQuery(event));
    if (!parsedQuery.success) {
      setResponseStatus(event, 400);
      return { error: 'Invalid query parameters', details: parsedQuery.error.issues };
    }

    const { range } = parsedQuery.data;
    const now = new Date();
    const {
      granularity,
      oneDayAgo,
      windowStart,
      previousWindowStart,
      timelineStart,
      bucketKeys,
    } = buildTimeWindow(range, now);

    const rangeWhere = windowStart ? gte(schema.messages.createdAt, windowStart) : undefined;
    const prevWhere = (windowStart && previousWindowStart)
      ? and(gte(schema.messages.createdAt, previousWindowStart), lt(schema.messages.createdAt, windowStart))
      : undefined;
    const highPriorityWhere = rangeWhere
      ? and(rangeWhere, gte(schema.messages.priority, 4))
      : gte(schema.messages.priority, 4);
    const urgentWhere = rangeWhere
      ? and(rangeWhere, eq(schema.messages.priority, 5))
      : eq(schema.messages.priority, 5);
    const unackHighPriorityWhere = and(highPriorityWhere, isNull(schema.messages.acknowledgedAt));
    const unackUrgentWhere = and(urgentWhere, isNull(schema.messages.acknowledgedAt));

    const summaryQuery = db
      .select({
        totalAllTime: sql<number>`count(*)`,
        last24hCount: sql<number>`coalesce(sum(case when ${gte(schema.messages.createdAt, oneDayAgo)} then 1 else 0 end), 0)`,
        totalInRange: rangeWhere
          ? sql<number>`coalesce(sum(case when ${rangeWhere} then 1 else 0 end), 0)`
          : sql<number>`count(*)`,
        previousPeriodTotal: prevWhere
          ? sql<number>`coalesce(sum(case when ${prevWhere} then 1 else 0 end), 0)`
          : sql<number>`0`,
        highPriorityCount: sql<number>`coalesce(sum(case when ${highPriorityWhere} then 1 else 0 end), 0)`,
        urgentCount: sql<number>`coalesce(sum(case when ${urgentWhere} then 1 else 0 end), 0)`,
        unacknowledgedHighPriorityCount: sql<number>`coalesce(sum(case when ${unackHighPriorityWhere} then 1 else 0 end), 0)`,
        unacknowledgedUrgentCount: sql<number>`coalesce(sum(case when ${unackUrgentWhere} then 1 else 0 end), 0)`,
      })
      .from(schema.messages);

    const baseTopicQuery = db
      .select({
        topic: schema.messages.topic,
        count: sql<number>`count(*)`,
        highPriorityCount: sql<number>`coalesce(sum(case when ${schema.messages.priority} >= 4 then 1 else 0 end), 0)`,
        urgentCount: sql<number>`coalesce(sum(case when ${schema.messages.priority} = 5 then 1 else 0 end), 0)`,
        lastCreatedAt: sql<number>`max(${schema.messages.createdAt})`,
      })
      .from(schema.messages);
    const topicQuery = (rangeWhere ? baseTopicQuery.where(rangeWhere) : baseTopicQuery)
      .groupBy(schema.messages.topic)
      .orderBy(sql`count(*) desc`, asc(schema.messages.topic));

    const basePriorityQuery = db
      .select({
        priority: schema.messages.priority,
        count: sql<number>`count(*)`,
      })
      .from(schema.messages);
    const priorityQuery = (rangeWhere ? basePriorityQuery.where(rangeWhere) : basePriorityQuery)
      .groupBy(schema.messages.priority);

    const bucketExpr = granularity === 'hour'
      ? sql<string>`strftime('%Y-%m-%dT%H:00:00.000Z', ${schema.messages.createdAt}, 'unixepoch')`
      : sql<string>`strftime('%Y-%m-%d', ${schema.messages.createdAt}, 'unixepoch')`;

    const timelineQuery = db
      .select({
        bucket: bucketExpr,
        total: sql<number>`count(*)`,
        highPriority: sql<number>`coalesce(sum(case when ${schema.messages.priority} >= 4 then 1 else 0 end), 0)`,
        urgent: sql<number>`coalesce(sum(case when ${schema.messages.priority} = 5 then 1 else 0 end), 0)`,
      })
      .from(schema.messages)
      .where(gte(schema.messages.createdAt, timelineStart))
      .groupBy(bucketExpr)
      .orderBy(bucketExpr);

    const topTagsQuery = windowStart
      ? db.all<{ tag: string; count: number }>(sql`
          SELECT lower(trim(je.value)) AS tag, count(DISTINCT messages.id) AS count
          FROM messages, json_each(messages.tags) AS je
          WHERE messages.tags IS NOT NULL
            AND json_valid(messages.tags)
            AND json_type(messages.tags) = 'array'
            AND typeof(je.value) = 'text'
            AND trim(je.value) != ''
            AND messages.createdAt >= ${Math.floor(windowStart.getTime() / 1000)}
          GROUP BY lower(trim(je.value))
          ORDER BY count DESC, tag ASC
          LIMIT 12
        `)
      : db.all<{ tag: string; count: number }>(sql`
          SELECT lower(trim(je.value)) AS tag, count(DISTINCT messages.id) AS count
          FROM messages, json_each(messages.tags) AS je
          WHERE messages.tags IS NOT NULL
            AND json_valid(messages.tags)
            AND json_type(messages.tags) = 'array'
            AND typeof(je.value) = 'text'
            AND trim(je.value) != ''
          GROUP BY lower(trim(je.value))
          ORDER BY count DESC, tag ASC
          LIMIT 12
        `);

    const recentHighPriorityQuery = db
      .select()
      .from(schema.messages)
      .where(unackHighPriorityWhere)
      .orderBy(desc(schema.messages.createdAt), desc(schema.messages.id))
      .limit(5);

    const baseRecentMessagesQuery = db
      .select()
      .from(schema.messages);
    const recentMessagesQuery = (rangeWhere ? baseRecentMessagesQuery.where(rangeWhere) : baseRecentMessagesQuery)
      .orderBy(desc(schema.messages.createdAt), desc(schema.messages.id))
      .limit(8);

    const [
      summaryRows,
      topicRows,
      priorityRows,
      timelineRows,
      tagRows,
      recentHighPriorityRows,
      recentMessageRows,
    ] = await Promise.all([
      summaryQuery,
      topicQuery,
      priorityQuery,
      timelineQuery,
      topTagsQuery,
      recentHighPriorityQuery,
      recentMessagesQuery,
    ]);

    const summary = summaryRows[0] ?? {
      totalAllTime: 0,
      last24hCount: 0,
      totalInRange: 0,
      previousPeriodTotal: 0,
      highPriorityCount: 0,
      urgentCount: 0,
      unacknowledgedHighPriorityCount: 0,
      unacknowledgedUrgentCount: 0,
    };

    const byTopic = topicRows.map(row => ({
      topic: row.topic,
      count: Number(row.count),
      highPriorityCount: Number(row.highPriorityCount),
      urgentCount: Number(row.urgentCount),
      lastMessageAt: new Date(Number(row.lastCreatedAt) * 1000).toISOString(),
    }));

    const priorityCounts = new Map<number, number>();
    for (const row of priorityRows) {
      priorityCounts.set(Number(row.priority), Number(row.count));
    }
    const byPriority: PriorityBreakdownItem[] = PRIORITY_TIERS.map(priority => ({
      priority,
      count: priorityCounts.get(priority) ?? 0,
    }));

    const timelineMap = new Map<string, TimelineBucket>();
    for (const row of timelineRows) {
      timelineMap.set(String(row.bucket), {
        bucket: String(row.bucket),
        total: Number(row.total),
        highPriority: Number(row.highPriority),
        urgent: Number(row.urgent),
      });
    }
    const timeline: TimelineBucket[] = bucketKeys.map(bucket => timelineMap.get(bucket) ?? {
      bucket,
      total: 0,
      highPriority: 0,
      urgent: 0,
    });

    const topTags = tagRows.map(row => ({
      tag: String(row.tag),
      count: Number(row.count),
    }));

    return dashboardStatsSchema.parse({
      range,
      rangeStart: windowStart ? windowStart.toISOString() : null,
      generatedAt: now.toISOString(),
      summary: {
        totalInRange: Number(summary.totalInRange),
        previousPeriodTotal: windowStart ? Number(summary.previousPeriodTotal) : null,
        totalAllTime: Number(summary.totalAllTime),
        activeTopics: byTopic.length,
        highPriorityCount: Number(summary.highPriorityCount),
        urgentCount: Number(summary.urgentCount),
        unacknowledgedHighPriorityCount: Number(summary.unacknowledgedHighPriorityCount),
        unacknowledgedUrgentCount: Number(summary.unacknowledgedUrgentCount),
        last24hCount: Number(summary.last24hCount),
      },
      timelineGranularity: granularity,
      timeline,
      byTopic,
      byPriority,
      topTags,
      recentHighPriority: toMessageResponseList(recentHighPriorityRows),
      recentMessages: toMessageResponseList(recentMessageRows),
    });
  }
  catch (error) {
    console.error('Error retrieving dashboard stats:', error);
    setResponseStatus(event, 500);
    return { error: 'Internal Server Error' };
  }
});
