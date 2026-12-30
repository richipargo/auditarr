import { defineEventHandler, type H3Event } from 'h3';
import { handleRootNtfyPublish } from '../utils/rootPublish';

export default defineEventHandler(async (event: H3Event) => {
  return await handleRootNtfyPublish(event);
});
