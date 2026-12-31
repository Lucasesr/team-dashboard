import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PAGES = ['', 'delivery/', 'capacity/', 'one-on-ones/'];
const PALETTE_IDS = ['navy-gold', 'ice-gold'];

// Qualquer aviso ou erro de console (inclusive divergência de hidratação) falha o teste.
function watchConsole(page: Page): string[] {
  const seen: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') seen.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => seen.push(`pageerror: ${e.message}`));
  return seen;
}

async function noSeriousA11y(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.length} nó(s)`)).toEqual([]);
}

test('editar alocação e desfazer', async ({ page }) => {
  await page.goto('capacity/?week=2026-12-21');
  await page.getByRole('button', { name: 'Editar: Bruno Leal' }).click();
  await page.getByLabel('Horas em Portal do cliente').fill('30');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Alocação salva.' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Bruno Leal/ })).toContainText('70 h');
  await page.getByRole('button', { name: 'Desfazer: Bruno Leal' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Alteração desfeita.' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Bruno Leal/ })).toContainText('40 h');
});

test('criar 1:1 e concluir combinado', async ({ page }) => {
  await page.goto('one-on-ones/?member=mem_002');
  await page.getByLabel('Notas').first().fill('Pauta do teste ponta a ponta');
  await page.getByRole('button', { name: 'Criar 1:1' }).click();
  await expect(page.getByText('Registro criado.')).toBeVisible();
  const card = page.locator('section').filter({ hasText: 'Pauta do teste ponta a ponta' }).first();
  await card.getByPlaceholder('Descreva o combinado').fill('Enviar pauta antes do 1:1');
  await card.getByRole('button', { name: 'Adicionar combinado' }).click();
  const check = card.getByRole('checkbox', { name: 'Enviar pauta antes do 1:1' });
  await check.check();
  await expect(page.getByText('Combinado atualizado.')).toBeVisible();
  await expect(check).toBeChecked();
});

test('recarregar rota interna funciona', async ({ page }) => {
  await page.goto('capacity/?week=2026-12-14');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Capacidade' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Ana Prado/ })).toBeVisible();
});

test('três idiomas trocam os textos e o atributo lang', async ({ page }) => {
  await page.goto('');
  const lang = page.getByRole('combobox', { name: 'Idioma' });
  await lang.selectOption('en');
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('combobox', { name: 'Language' }).selectOption('es');
  await expect(page.getByRole('heading', { level: 1, name: 'Resumen' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
});

test('360 px sem rolagem horizontal em todas as telas', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  for (const p of PAGES) {
    await page.goto(p);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `rota ${p || '/'}`).toBeLessThanOrEqual(0);
  }
});

for (const palette of PALETTE_IDS) {
  test(`axe sem violações sérias em todas as telas (${palette})`, async ({ page }) => {
    for (const p of PAGES) {
      await page.goto(`${p}?palette=${palette}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await noSeriousA11y(page);
    }
  });
}

// Bug 1: a edição aberta não pode ser salva na semana nova.
test('trocar de semana com edição aberta descarta o rascunho', async ({ page }) => {
  await page.goto('capacity/?week=2026-12-21');
  await page.getByRole('button', { name: 'Editar: Bruno Leal' }).click();
  await expect(page.getByLabel('Horas em Portal do cliente')).toBeVisible();
  await page.getByRole('button', { name: 'Próxima semana' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Cambió de semana' }).or(page.getByText('Você trocou de semana'))).toBeVisible();
  await expect(page.getByLabel('Horas em Portal do cliente')).toHaveCount(0);
});

// Bug 2: query inválida cai na semana atual, sem tela de erro.
test('?week= inválido e ?member= desconhecido caem no padrão', async ({ page }) => {
  for (const q of ['2026-99-99', '2026-12-22', 'abc']) {
    await page.goto(`capacity/?week=${q}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Capacidade' })).toBeVisible();
    await expect(page.getByText('21 de dezembro de 2026').first()).toBeVisible();
  }
  await page.goto('one-on-ones/?member=mem_999');
  await expect(page.getByRole('combobox', { name: 'Pessoa' })).toHaveValue('mem_001');
});

// Bug 4: números seguem o locale.
test('números usam o locale do idioma escolhido', async ({ page }) => {
  await page.goto('');
  await expect(page.getByText(/\d,\d/).first()).toBeVisible();
  await page.getByRole('combobox', { name: 'Idioma' }).selectOption('en');
  await expect(page.getByText(/average of \d+\.\d/i)).toBeVisible();
});

// Bug 14: o gráfico responde ao cursor e ao teclado.
test('gráfico mostra o valor ao usar as setas', async ({ page }) => {
  await page.goto('delivery/');
  const chart = page.locator('svg.chart-svg').first();
  await chart.focus();
  const before = await page.locator('.readout').first().innerText();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.readout').first()).not.toHaveText(before);
});

// Bug 11: no celular a pessoa, a barra, as horas, a situação e a ação ficam visíveis.
test('capacidade no celular mostra horas, barra, situação e ação', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('capacity/?week=2026-12-21');
  const row = page.getByRole('row', { name: /Ana Prado/ });
  await expect(row.locator('.col-alloc')).toBeVisible();
  await expect(row.locator('.col-bar')).toBeVisible();
  await expect(row.locator('.col-status')).toBeVisible();
  await expect(row.getByRole('button', { name: 'Editar: Ana Prado' })).toBeVisible();
});

// Bug 13: a visão geral mostra as três perguntas e quantos combinados estão ocultos.
test('visão geral responde às três perguntas e resume combinados', async ({ page }) => {
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'Como está a entrega' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Quem está acima da capacidade nesta semana' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'O que foi combinado, e com quem' })).toBeVisible();
  await expect(page.getByText(/e mais \d+/)).toBeVisible();
});

// Bug 15: idioma não-pt não mostra pt antes de aplicar; pt não é afetado.
test('primeira pintura não mostra pt para en, e pt segue sem espera', async ({ browser }) => {
  const ctx = await browser.newContext({ locale: 'en-US' });
  const page = await ctx.newPage();
  // Registra o h1 visível em cada quadro: olhar só o estado final não detecta o flash.
  await page.addInitScript(() => {
    localStorage.setItem('portfolio:lang', 'en');
    const seen: string[] = ((window as unknown as { seen: string[] }).seen = []);
    const tick = () => {
      const h = document.querySelector('h1');
      if (h?.checkVisibility({ visibilityProperty: true })) seen.push(h.textContent ?? '');
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.goto('');
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/i18n-pending/);
  expect([...new Set(await page.evaluate(() => (window as unknown as { seen: string[] }).seen))]).toEqual(['Overview']);
  await ctx.close();
});

test('nenhum aviso de console nas telas (inclui hidratação)', async ({ page }) => {
  const seen = watchConsole(page);
  for (const p of PAGES) {
    await page.goto(p);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  await page.goto('');
  await page.getByRole('combobox', { name: 'Idioma' }).selectOption('es');
  await expect(page.getByRole('heading', { level: 1, name: 'Resumen' })).toBeVisible();
  expect(seen).toEqual([]);
});

// Links para o portfólio seguem o idioma; o seletor de tema cabe no conteúdo.
test('link de volta e de contato seguem o idioma', async ({ page }) => {
  const cases: [string, string, string][] = [['pt', '/', '/#contact'], ['en', '/en/', '/en/#contact'], ['es', '/en/', '/en/#contact']];
  for (const [lang, home, contact] of cases) {
    await page.goto(`?lang=${lang}`);
    await expect(page.locator('.topbar a.back').first()).toHaveAttribute('href', home);
    await expect(page.locator('.topbar a.contact')).toHaveAttribute('href', contact);
  }
});

test('360 px: contato com alvo de 44 px e sem rolagem horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('?lang=pt');
  const box = await page.locator('.topbar a.contact').boundingBox();
  expect(box && box.height >= 44).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('seletor de tema ocupa só a largura do conteúdo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('?lang=pt');
  const box = await page.getByRole('combobox', { name: 'Tema' }).boundingBox();
  expect(box && box.width < 200).toBe(true);
});
