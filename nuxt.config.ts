import { existsSync, readFileSync } from 'node:fs';
import { topicIcons } from './app/utils/topicIcons';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version?: string };
const pkgVersion = pkg.version?.trim() || 'dev';

const isProd = process.env.NODE_ENV === 'production';
const hasPackage = (pkg: string) =>
  existsSync(new URL(`./node_modules/${pkg}/package.json`, import.meta.url));

const ICON_PREFIXES = ['simple-icons', 'heroicons', 'lucide'] as const;
function toIconifyName(icon: string): string {
  for (const prefix of ICON_PREFIXES) {
    const token = `i-${prefix}-`;
    if (icon.startsWith(token)) {
      return `${prefix}:${icon.slice(token.length)}`;
    }
  }
  return icon;
}
const topicIconNames = [...new Set(Object.values(topicIcons).map(toIconifyName))];

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    ...(hasPackage('@nuxt/eslint') ? ['@nuxt/eslint'] : []),
    ...(!isProd && hasPackage('@nuxt/a11y') ? ['@nuxt/a11y'] : []),
    ...(!isProd && hasPackage('@nuxt/test-utils') ? ['@nuxt/test-utils/module'] : []),
    '@nuxt/ui',
    '@nuxthub/core',
  ],
  devtools: { enabled: true },
  app: {
    head: {
      title: 'Auditarr',
      htmlAttrs: {
        lang: 'en',
      },
    },
  },
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    apiToken: '',
    basicUser: '',
    basicPassword: '',
    protectReads: false,
    retentionDays: 0,
    maxMessages: 0,
    upstreamUrl: '',
    upstreamToken: '',
    upstreamUser: '',
    upstreamPassword: '',
    upstreamTopics: '',
    upstreamMinPriority: 0,
    upstreamTimeoutMs: 5000,
    appriseUrl: '',
    appriseKey: '',
    appriseUrls: '',
    appriseTag: '',
    appriseToken: '',
    appriseUser: '',
    apprisePassword: '',
    appriseTopics: '',
    appriseMinPriority: '',
    appriseTimeoutMs: 5000,
    public: {
      appVersion: process.env.APP_VERSION || pkgVersion || 'dev',
      appCommit: process.env.APP_COMMIT || '',
    },
  },
  icon: {
    collections: ['heroicons', 'lucide', 'simple-icons'],
    provider: 'none',
    serverBundle: false,
    clientBundle: {
      scan: true,
      icons: topicIconNames,
      sizeLimitKb: 512,
    },
  },
  sourcemap: {
    server: false,
    client: false,
  },
  compatibilityDate: '2025-07-15',
  nitro: {
    experimental: {
      tasks: true,
    },
    scheduledTasks: {
      '0 3 * * *': ['db:prune'],
    },
  },
  hub: {
    db: 'sqlite',
    dir: 'data',
  },
  eslint: {
    config: {
      stylistic: false,
    },
  },
});
