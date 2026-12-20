import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Pages publiques couvertes, sur les données fictives de la pile de test. */
const PAGES = [
  '/',
  '/courses',
  '/races/00000000-0000-4000-8006-000000000001',
  '/horse/00000000-0000-4000-8005-000000000001',
  '/jockey/00000000-0000-4000-8004-000000000001',
  '/trainer/00000000-0000-4000-8003-000000000001',
  '/mentions-legales',
  '/login',
];

function suivreErreurs(page: Page): string[] {
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') erreurs.push(m.text());
  });
  return erreurs;
}

for (const chemin of PAGES) {
  test(`${chemin} : accessible, sans débordement ni erreur`, async ({ page }) => {
    const erreurs = suivreErreurs(page);
    const reponse = await page.goto(chemin);
    expect(reponse?.status()).toBe(200);
    await page.waitForLoadState('networkidle');

    const { violations } = await new AxeBuilder({ page }).analyze();
    const graves = violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    expect(graves, 'violations graves ou critiques (axe)').toEqual([]);

    const debordement = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(debordement, 'défilement horizontal de la page').toBeLessThanOrEqual(0);

    expect(erreurs, 'erreurs JavaScript ou console').toEqual([]);
  });
}

test('Clavier : le lien d’évitement ou la navigation est atteint en premier', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const premier = await page.evaluate(() => {
    const el = document.activeElement;
    return el ? el.tagName : '';
  });
  expect(['A', 'BUTTON']).toContain(premier);
});

test('Clavier : le classement d’une course défile au clavier', async ({ page }) => {
  await page.goto('/races/00000000-0000-4000-8006-000000000001');
  const zone = page.getByRole('region', { name: 'Classement complet' });
  await zone.focus();
  await expect(zone).toBeFocused();
});

test('Mobile : le menu s’ouvre et se ferme au clavier', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'menu replié seulement sur écran étroit');
  await page.goto('/');
  const bouton = page.getByRole('button', { name: 'Ouvrir le menu' });
  await bouton.focus();
  await page.keyboard.press('Enter');
  const menu = page.locator('#menu-mobile');
  await expect(menu).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fermer le menu' })).toHaveAttribute('aria-expanded', 'true');
  await menu.getByRole('link', { name: 'Courses' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/courses$/);
  await expect(menu).toBeHidden();
});
