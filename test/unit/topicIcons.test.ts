import { describe, expect, it } from 'vitest';
import { getTopicColor, getTopicIcon, topicColors, type TopicColor } from '../../app/utils/topicIcons';

const VALID_SEMANTIC_COLORS = new Set<TopicColor>([
  'primary',
  'secondary',
  'success',
  'info',
  'warning',
  'error',
  'neutral',
]);

describe('topicIcons', () => {
  it('returns brand icons for known topics case-insensitively', () => {
    expect(getTopicIcon('Sonarr')).toBe('i-simple-icons-sonarr');
    expect(getTopicIcon('RADARR')).toBe('i-simple-icons-radarr');
    expect(getTopicIcon('Zerobyte')).toBe('i-lucide-cloud-backup');
    expect(getTopicIcon('Portabase')).toBe('i-lucide-database-backup');
    expect(getTopicIcon('Shelfmark')).toBe('i-lucide-book-marked');
  });

  it('falls back to the default icon for unknown topics', () => {
    expect(getTopicIcon('unknown-service')).toBe('i-heroicons-bell');
  });

  it('only uses valid Nuxt UI v4 semantic colors', () => {
    for (const [topic, color] of Object.entries(topicColors)) {
      expect(VALID_SEMANTIC_COLORS.has(color), `topic "${topic}" uses invalid color "${color}"`).toBe(true);
    }
    expect(getTopicColor('Sonarr')).toBe('info');
    expect(getTopicColor('Zerobyte')).toBe('info');
    expect(getTopicColor('Portabase')).toBe('secondary');
    expect(getTopicColor('Shelfmark')).toBe('success');
    expect(getTopicColor('unknown-service')).toBe('primary');
  });
});
