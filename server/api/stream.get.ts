import { createEventStream, defineEventHandler, getQuery, setResponseStatus, type H3Event } from 'h3';
import { subscribeLiveEvents } from '../utils/eventBus';
import {
  RequestValidationError,
  normalizeQueryKeys,
  normalizeTopic,
  sendUnauthorized,
  verifyOptionalReadAuth,
} from '../utils/ntfy';

export default defineEventHandler(async (event: H3Event) => {
  if (!verifyOptionalReadAuth(event)) {
    return sendUnauthorized(event);
  }

  let filterTopic: string | undefined;
  try {
    const query = normalizeQueryKeys(getQuery(event));
    if (typeof query.topic === 'string' && query.topic.trim() && query.topic.trim().toLowerCase() !== 'all') {
      filterTopic = normalizeTopic(query.topic);
    }
  }
  catch (error) {
    if (error instanceof RequestValidationError) {
      setResponseStatus(event, 400);
      return { error: error.message };
    }
    throw error;
  }

  const eventStream = createEventStream(event);
  let cleaned = false;

  const unsubscribe = subscribeLiveEvents((liveEvent) => {
    if (cleaned) return;
    if (filterTopic && liveEvent.type === 'message' && liveEvent.data.topic !== filterTopic) {
      return;
    }
    if (filterTopic && liveEvent.type === 'deleted' && liveEvent.data.topic && liveEvent.data.topic !== filterTopic) {
      return;
    }
    if (filterTopic && liveEvent.type === 'updated' && liveEvent.data.topic && liveEvent.data.topic !== filterTopic) {
      return;
    }
    void eventStream.push({
      event: liveEvent.type,
      data: JSON.stringify(liveEvent.data),
    });
  });

  const heartbeat = setInterval(() => {
    if (cleaned) return;
    void eventStream.push({
      event: 'ping',
      data: JSON.stringify({ time: new Date().toISOString() }),
    });
  }, 25000);

  eventStream.onClosed(async () => {
    if (cleaned) return;
    cleaned = true;
    clearInterval(heartbeat);
    unsubscribe();
    await eventStream.close();
  });

  // Start sending the stream before pushing so TransformStream backpressure cannot deadlock.
  const sendPromise = eventStream.send();
  void eventStream.push({
    event: 'connected',
    data: JSON.stringify({ time: new Date().toISOString(), topic: filterTopic ?? null }),
  });

  return sendPromise;
});
