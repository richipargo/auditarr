import { existsSync } from 'node:fs';

const isProd = process.env.NODE_ENV === 'production';
const hasPackage = (pkg: string) =>
  existsSync(new URL(`./node_modules/${pkg}/package.json`, import.meta.url));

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
    upstreamTimeoutMs: 5000,
  },
  icon: {
    serverBundle: {
      collections: ['heroicons', 'lucide', 'simple-icons'],
    },
    clientBundle: {
      scan: true,
      sizeLimitKb: 512,
    },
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
