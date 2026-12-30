import type { MessageResponse } from '../schemas/message';

export type LiveEvent =
  | { type: 'message'; data: MessageResponse }
  | { type: 'updated'; data: { ids?: string[]; topic?: string; acknowledged?: boolean } }
  | { type: 'deleted'; data: { ids?: string[]; topic?: string; pruned?: number } };

export type LiveEventListener = (event: LiveEvent) => void;

const listeners = new Set<LiveEventListener>();

export function subscribeLiveEvents(listener: LiveEventListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function publishLiveEvent(event: LiveEvent): void {
  for (const listener of listeners) {
    try {
      listener(event);
    }
    catch {
      // Ignore individual subscriber errors so other listeners continue receiving events.
    }
  }
}

export function getLiveSubscriberCount(): number {
  return listeners.size;
}
