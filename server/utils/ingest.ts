import type { H3Event } from 'h3';
import { getHeader } from 'h3';
import { db, schema } from '@nuxthub/db';
import {
  messageResponseSchema,
  type MessageMetadata,
  type MessageResponse,
} from '../schemas/message';
import { toMessageResponse } from './messages';
import { publishLiveEvent } from './eventBus';
import { RELAY_HEADER, relayToUpstreamNtfy } from './relay';

export interface PersistMessageInput {
  topic: string;
  message: string;
  metadata: MessageMetadata;
  createdAt?: Date;
}

export async function persistMessage(
  input: PersistMessageInput,
  options: { event?: H3Event; skipRelay?: boolean } = {},
): Promise<MessageResponse> {
  const [inserted] = await db.insert(schema.messages).values({
    topic: input.topic,
    message: input.message,
    title: input.metadata.title,
    priority: input.metadata.priority,
    tags: input.metadata.tags ? JSON.stringify(input.metadata.tags) : null,
    click: input.metadata.click,
    icon: input.metadata.icon,
    actions: input.metadata.actions ? JSON.stringify(input.metadata.actions) : null,
    metadata: input.metadata.metadata ? JSON.stringify(input.metadata.metadata) : null,
    event: 'message',
    createdAt: input.createdAt ?? new Date(),
  }).returning();

  if (!inserted) {
    throw new Error('Failed to retrieve inserted message');
  }

  const persisted = messageResponseSchema.parse(toMessageResponse(inserted));
  publishLiveEvent({ type: 'message', data: persisted });

  const alreadyRelayed = options.event ? getHeader(options.event, RELAY_HEADER) === '1' : false;
  if (!options.skipRelay && !alreadyRelayed) {
    await relayToUpstreamNtfy(persisted, { event: options.event });
  }

  return persisted;
}
