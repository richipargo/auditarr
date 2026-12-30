// Map of homelab app topics to their brand icons and semantic Nuxt UI v4 colors.
// Uses simple-icons (brand logos) where available, falls back to heroicons/lucide.

export type TopicColor = 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'error' | 'neutral';

const DEFAULT_TOPIC_ICON = 'i-heroicons-bell';
const DEFAULT_TOPIC_COLOR: TopicColor = 'primary';

export const topicIcons: Record<string, string> = {
  // Media managers — brand logos from simple-icons
  sonarr: 'i-simple-icons-sonarr',
  radarr: 'i-simple-icons-radarr',
  lidarr: 'i-heroicons-musical-note',
  readarr: 'i-heroicons-book-open',
  bazarr: 'i-heroicons-language',
  prowlarr: 'i-heroicons-magnifying-glass-circle',
  whisparr: 'i-heroicons-sparkles',
  overseerr: 'i-heroicons-film',
  jellyseerr: 'i-heroicons-film',
  notifiarr: 'i-heroicons-bell-snooze',

  // Media servers — brand logos from simple-icons
  jellyfin: 'i-simple-icons-jellyfin',
  plex: 'i-simple-icons-plex',
  emby: 'i-simple-icons-emby',
  kodi: 'i-simple-icons-kodi',
  navidrome: 'i-heroicons-musical-note',
  audiobookshelf: 'i-simple-icons-audiobookshelf',

  // Download clients — brand logos from simple-icons
  sabnzbd: 'i-heroicons-cloud-arrow-down',
  qbittorrent: 'i-simple-icons-qbittorrent',
  deluge: 'i-simple-icons-deluge',
  transmission: 'i-simple-icons-transmission',
  nzbget: 'i-heroicons-arrow-down-tray',
  nzbhydra: 'i-heroicons-magnifying-glass',

  // Indexers / search
  jackett: 'i-heroicons-magnifying-glass',

  // Request managers
  ombi: 'i-heroicons-hand-raised',

  // Automation
  unpackerr: 'i-heroicons-archive-box',
  kometa: 'i-heroicons-film',
  maintainerr: 'i-heroicons-wrench-screwdriver',
  automations: 'i-heroicons-cog',

  // System / general
  system: 'i-heroicons-cpu-chip',
  services: 'i-heroicons-server-stack',
  backup: 'i-heroicons-archive-box-arrow-down',
  health: 'i-lucide-heart-pulse',
  test: 'i-heroicons-beaker',
  ntfy: 'i-simple-icons-ntfy',

  // Backups & databases
  zerobyte: 'i-lucide-cloud-backup',
  portabase: 'i-lucide-database-backup',

  // Books & reading
  shelfmark: 'i-lucide-book-marked',

  // Fallback
  default: DEFAULT_TOPIC_ICON,
};

export const topicColors: Record<string, TopicColor> = {
  // Media managers
  sonarr: 'info',
  radarr: 'warning',
  lidarr: 'success',
  readarr: 'info',
  bazarr: 'info',
  prowlarr: 'primary',
  whisparr: 'secondary',
  overseerr: 'info',
  jellyseerr: 'info',
  notifiarr: 'warning',

  // Media servers
  jellyfin: 'info',
  plex: 'warning',
  emby: 'success',
  kodi: 'primary',
  navidrome: 'success',
  audiobookshelf: 'primary',

  // Download clients
  sabnzbd: 'warning',
  qbittorrent: 'info',
  deluge: 'success',
  transmission: 'secondary',
  nzbget: 'success',
  nzbhydra: 'secondary',

  // Indexers
  jackett: 'error',

  // Request managers
  ombi: 'secondary',

  // Automation
  unpackerr: 'neutral',
  kometa: 'secondary',
  maintainerr: 'neutral',
  automations: 'neutral',

  // System
  system: 'neutral',
  services: 'neutral',
  backup: 'info',
  health: 'error',
  test: 'info',
  ntfy: 'primary',

  // Backups & databases
  zerobyte: 'info',
  portabase: 'secondary',

  // Books & reading
  shelfmark: 'success',

  // Fallback
  default: DEFAULT_TOPIC_COLOR,
};

// Get icon for a topic, falls back to default bell icon
export function getTopicIcon(topic: string): string {
  const normalized = topic.toLowerCase();
  return topicIcons[normalized] ?? DEFAULT_TOPIC_ICON;
}

// Get semantic Nuxt UI v4 color for a topic, falls back to primary
export function getTopicColor(topic: string): TopicColor {
  const normalized = topic.toLowerCase();
  return topicColors[normalized] ?? DEFAULT_TOPIC_COLOR;
}
