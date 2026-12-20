import { defineConfig } from '@playwright/test';

/**
 * Parcours navigateur sur l'application déjà démarrée (pile Docker de la CI
 * ou démarrage local). Aucune donnée n'est écrite : pages publiques seulement.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: process.env.E2E_URL ?? 'http://127.0.0.1:3000',
    trace: 'off',
    launchOptions: process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {},
  },
  projects: [
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
    { name: 'bureau', use: { viewport: { width: 1280, height: 800 } } },
  ],
});
