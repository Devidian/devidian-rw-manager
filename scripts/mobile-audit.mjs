// Run from the checkout with Playwright available via NODE_PATH.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join, isAbsolute } from 'node:path';
import { build } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const origin = 'https://manager.test';
const routes = {
  admin: ['/admin/users', '/admin/server-duplicates', '/profile', '/', '/serverliste', '/statistiken'],
  user: [
    '/spielerliste',
    '/player/1',
    '/global-intercom',
    '/chat/0',
    '/embedded-chat/0',
    '/teilnehmen',
    '/server/missing',
  ],
  guest: [
    '/setup',
    '/auth/login',
    '/auth/steam/callback',
    '/chat/0/auth/steam/callback',
    '/embedded-chat/0/auth/steam/callback',
    '/embedded-map/0/auth/steam/callback',
    '/embedded-map',
    '/imprint',
    '/privacy',
    '/terms',
    '/community-rules',
    '/report',
    '/missing',
  ],
};
const cardsOnly = process.argv.includes('--cards');
const statesOnly = process.argv.includes('--states');
const sizes = [
  [320, 568],
  [390, 844],
  [568, 320],
  [844, 390],
  [1280, 800],
];
const bounds = { minX: 0, minZ: 0, maxX: 1, maxZ: 1 };
const metadata = {
  serverId: '0',
  schemaVersion: 5,
  worldKey: 'world',
  worldName: 'World',
  tileSize: 256,
  chunkSize: 32,
  pixelsPerBlock: 4,
  nativeTileSizeChunks: 2,
  minZoom: 0,
  nativeZoom: 8,
  generatedChunkBounds: bounds,
  generatedTileBounds: bounds,
  updatedAt: '2026-11-16T00:00:00Z',
  tileUrl: '/tiles/{z}/{x}/{y}.png',
};
const servers = Array.from({ length: 6 }, (_, i) => ({
  id: String(i),
  label: 'Server' + 'LongName'.repeat(8) + i,
  queryUrl: origin,
  dashboardVisible: i < 2,
  ...(i === 0 ? fixture('/live', 'user') : {}),
}));
const players = Array.from({ length: 121 }, (_, i) => ({ id: i, uid: String(i), name: 'Tester ' + i }));
const images = servers.slice(0, 4).map(({ id }, i) => ({
  id,
  title: 'Bridge ' + id,
  description: 'Lake',
  capturedAtMs: 42,
  x: Math.floor(i / 2) * 30,
  y: 2,
  z: 3,
}));

function fixture(path, role) {
  const user = { id: '1', steamId: role, username: 'Test', role, state: 'verified', createdAt: '2026-01-01' };
  switch (path) {
    case '/api/':
      return { ok: true, services: ['auth', 'storage'] };
    case '/api/auth/validate':
      return { user };
    case '/api/storage/user':
      return { users: [{ ...user, id: '2' }] };
    case '/api/storage/server':
      return { servers };
    case '/api/data/gallery/random':
      return {
        items: images.map((image) => ({
          mapLayerAvailable: true,
          serverId: image.id,
          serverName: servers[image.id].label,
          image,
        })),
      };
  }
  if (path.endsWith('/live'))
    return {
      status: 'online',
      lastChecked: new Date().toISOString(),
      queryData: { map: 'Highlands', version: '0.9.4', maxplayers: 64, playercount: 12 },
      onlinePlayers: Array.from({ length: 12 }, (_, i) => ({
        id: 'test:' + i,
        uid: String(76561199000000000n + BigInt(i)),
        platform: 'Steam',
        name: i === 11 ? 'Explorer'.repeat(10) : 'Explorer ' + i,
      })),
    };
  if (path.endsWith('/refresh-query-data')) return { ok: true };
  if (path.endsWith('/map')) return { available: !path.includes('/1/') && !path.includes('/3/'), metadata };
  if (path.endsWith('/gallery'))
    return {
      available: !path.includes('/2/') && !path.includes('/3/'),
      mapLayerAvailable: true,
      items: images,
      nextOffset: null,
    };
  if (path.endsWith('/player')) return { items: players };
  if (path.endsWith('/plugins')) return { available: true, items: [] };
}

async function check(browser, out, language, theme, role) {
  const page = await browser.newPage({ hasTouch: true, locale: language, colorScheme: 'light' });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack));
  await page.routeWebSocket('**/*', () => {});
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (url.origin !== origin) return route.abort();
    if (route.request().isNavigationRequest()) return route.fulfill({ path: join(out, 'index.html') });
    if (/^\/assets\/[\w.-]+$/.test(path)) return route.fulfill({ path: join(out, path) });
    if (path.startsWith('/tiles/') || /\/(main|thumbnail)$/.test(path))
      return route.fulfill({
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          'base64',
        ),
      });
    if (
      path === '/api/storage/server' &&
      new URL(page.url()).pathname === '/serverliste' &&
      role === 'admin' &&
      page.viewportSize().width === 320
    ) {
      const catalog = Array.from({ length: 75 }, (_, i) => ({
        ...servers[0],
        id: 'public' + i,
        masterOnly: true,
        dashboardVisible: false,
      }));
      return route.fulfill({ json: { servers: [...servers, ...catalog] } });
    }
    const json = fixture(path, role);
    return json ? route.fulfill({ json }) : route.fulfill({ status: 404 });
  });
  const go = async (path) => {
    if (page.url().startsWith(origin) && new URL(page.url()).pathname !== '/auth/login') {
      await page.evaluate((path) => {
        history.pushState(null, '', path);
        dispatchEvent(new PopStateEvent('popstate'));
      }, path);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      );
    } else {
      await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
    }
    await page.locator('#root > *').first().waitFor({ state: 'attached' });
  };
  await go('/auth/login');
  await page.waitForSelector('html.dark');
  await page.evaluate(
    ({ theme, role }) => {
      if (role !== 'guest') localStorage.setItem('rwm_auth_token', 'fixture');
      localStorage.setItem('rwm-theme', theme);
    },
    { theme, role },
  );
  await page.goto(origin + '/serverliste');
  await page.waitForSelector('html.' + theme);
  await page.emulateMedia({ colorScheme: theme === 'dark' ? 'light' : 'dark' });
  const fit = async () => {
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll('html,main,[role=dialog]')]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => [el.tagName, el.clientWidth, el.scrollWidth]),
    );
    assert.deepEqual(
      overflow,
      [],
      page.url() + ' ' + JSON.stringify(page.viewportSize()) + ' ' + JSON.stringify(overflow),
    );
    assert.equal(await page.locator('html').getAttribute('class'), theme);
    assert.deepEqual(errors, []);
  };
  const checkCatalog = async (selector, width) => {
    const rows = page.locator(selector + ' tbody tr');
    await rows.first().waitFor();
    assert.equal(
      await rows.first().evaluate((el) => getComputedStyle(el).display),
      width < 1280 ? 'grid' : 'table-row',
    );
    if (width < 1280) {
      assert.ok(
        await rows.evaluateAll((items) =>
          items.every(
            (row) =>
              row.scrollWidth <= row.clientWidth + 1 &&
              row.querySelector('.catalog-title').clientWidth >= 120 &&
              [...row.cells].every((cell) => cell.scrollWidth <= cell.clientWidth + 1),
          ),
        ),
      );
      assert.ok(
        await page
          .locator(selector + ' .table-scroll')
          .first()
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
    }
    await fit();
  };
  const checkTabs = async (width) => {
    const strip = page.locator('.server-tabs');
    await strip.waitFor();
    if (width < 1280) {
      assert.ok(
        await strip.evaluate((el) => {
          const tabs = [...el.querySelectorAll('[role=tab]')];
          return (
            getComputedStyle(el).gridTemplateColumns.split(' ').length === 3 &&
            el.scrollWidth <= el.clientWidth &&
            tabs.every(
              (tab, i) =>
                tab.offsetHeight >= 44 &&
                tab.scrollWidth <= tab.clientWidth + 1 &&
                (i < 3 || tab.getBoundingClientRect().top > tabs[i - 3].getBoundingClientRect().top),
            )
          );
        }),
      );
    } else assert.equal(await strip.evaluate((el) => getComputedStyle(el).display), 'inline-flex');
    await fit();
  };
  try {
    if (cardsOnly) {
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await go('/serverliste');
        await checkCatalog('.server-catalog', width);
        if (width < 1280) {
          await page.locator('.catalog-sort select').selectOption('players');
          await page.locator('.catalog-sort button').tap();
        }
        await go('/spielerliste');
        await page.locator('.player-catalog tbody tr').nth(10).waitFor();
        await checkCatalog('.player-catalog', width);
        await go('/server/0');
        await page.getByRole('tab').nth(4).waitFor();
        await checkTabs(width);
        await page.getByRole('tab').nth(1).tap();
        await checkCatalog('.detail-players', width);
        if (width < 1280) await page.locator('.detail-players .catalog-sort select').selectOption('platform');
        await page.getByRole('tab').nth(3).tap();
        await fit();
      }
      console.log(language, theme, 'cards and tab grid passed');
      return;
    }
    if (statesOnly) {
      // Hold the first request so loading, error and empty are distinct assertions.
      const gallery = '**/api/data/gallery/random';
      await page.setViewportSize({ width: 568, height: 320 });
      const pending = Promise.withResolvers();
      await page.route(gallery, (route) => pending.resolve(route), { times: 1 });
      await go('/gallery');
      const request = await pending.promise;
      await page.locator('main [role=status]').waitFor();
      await fit();
      await request.fulfill({ status: 503 });
      await page.locator('main [role=alert]').waitFor();
      await fit();
      await page.route(gallery, (route) => route.fulfill({ json: { items: [] } }), { times: 1 });
      const refresh = page.locator('main header button');
      await refresh.tap();
      await page.locator('main header button:enabled').waitFor();
      await page.locator('main [role=status]').waitFor();
      await fit();
      await refresh.tap();
      await page.getByText('Bridge 0').click();
      await page
        .getByRole('dialog')
        .locator('button')
        .filter({ hasText: /Show on map|Auf Karte anzeigen/ })
        .tap();
      await page.waitForURL('**/server/0?tab=gallery&focus=0');
      await page.locator('.leaflet-container').waitFor();
      await fit();
      await page.setViewportSize({ width: 320, height: 568 });
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '125%';
      });
      await fit();
      await page.evaluate(() => {
        document.documentElement.style.removeProperty('font-size');
      });
      await page.setViewportSize({ width: 844, height: 390 });
      await page.route('**/api/storage/user', (route) => route.fulfill({ status: 503 }), { times: 1 });
      await page.locator('a[href="/admin/users"]').first().click();
      const close = page.locator('[toast-close]').first();
      await close.waitFor();
      assert.equal(await close.evaluate((el) => getComputedStyle(el).opacity), '1');
      assert.ok((await close.boundingBox()).width >= 44);
      await close.tap();
      await close.waitFor({ state: 'hidden' });
      await fit();
      console.log(language, theme, 'additional states passed');
      return;
    }
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      if (role === 'admin' && width === 320) {
        await page.goto(origin + '/serverliste');
        await page.locator('tbody tr').nth(70).waitFor();
        await checkCatalog('.server-catalog', width);
      }
      for (const path of routes[role]) {
        if (path.startsWith('/admin/') || ['/spielerliste', '/global-intercom', '/profile'].includes(path)) {
          await go('/serverliste');
          if (width < 768) await page.locator('[data-sidebar=trigger]').click();
          const drawer = page.locator('[data-mobile=true]');
          if (path === '/profile')
            await page.locator('[data-sidebar=footer]').getByText('Test', { exact: true }).click();
          else
            await page
              .locator('a[href="' + path + '"]')
              .first()
              .click();
          if (width < 768 && (await drawer.isVisible())) await drawer.locator(':scope > button').click();
          await page.waitForURL(origin + path);
        } else await go(path);
        await page.waitForTimeout(100);
        await fit();
        if (path === '/spielerliste') await checkCatalog('.player-catalog', width);
        if (path === '/serverliste') await checkCatalog('.server-catalog', width);
        if (path === '/admin/users') {
          const state = page.locator('table [role=combobox]').first();
          await state.click();
          const box = await page.getByRole('listbox').boundingBox();
          assert.ok(box.x >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1);
          await page.keyboard.press('Escape');
        }
      }
      for (const id of [0, 1, 2, 3]) {
        await go('/server/' + id);
        const tabs = page.getByRole('tab');
        await tabs.first().waitFor();
        await page.waitForTimeout(120);
        await checkTabs(width);
        if (!id) {
          const trigger = page.locator('[data-sidebar=trigger]');
          assert.ok((await trigger.boundingBox()).width >= 44);
          if (width < 768) await trigger.tap();
          const preference = page.locator('select[aria-label]').first();
          await preference.scrollIntoViewIfNeeded();
          assert.equal(await preference.inputValue(), theme);
          if (role === 'admin') await page.locator('a[href="/admin/users"]').first().scrollIntoViewIfNeeded();
          if (width < 768) {
            await page.locator('[data-mobile=true] > button').click();
            await page.getByRole('dialog').waitFor({ state: 'hidden' });
          }
        }
        await fit();
        if (id || role === 'guest') continue;
        await tabs.nth(1).click();
        const search = page.locator('main input[placeholder]').first();
        await search.waitFor();
        assert.ok((await search.boundingBox()).width >= 180);
        await page.getByText('›', { exact: true }).click();
        await fit();
        await page.setViewportSize({ width: height, height: width });
        assert.ok(await page.getByText('‹', { exact: true }).isEnabled());
        await search.fill('Tester 60');
        await page.setViewportSize({ width, height });
        assert.equal(await search.inputValue(), 'Tester 60');
        await fit();
      }
      await go('/embedded-map/0');
      await page.locator('.leaflet-container').waitFor();
      const last = page.locator('label [role=checkbox]').last();
      await last.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
      assert.ok(await last.evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight));
      await last.tap();
      await page.getByRole('button', { name: language === 'de' ? 'Ebenen' : 'Layers', exact: true }).tap();
      await page.locator('.leaflet-control-zoom-in').tap();
      await fit();
      await go('/gallery');
      await page.getByText('Bridge 0').click();
      const dialog = page.getByRole('dialog');
      await dialog.waitFor();
      await fit();
      await dialog.locator('button.absolute').tap();
      await dialog.waitFor({ state: 'hidden' });
      await page.locator('a[href="/server/0?tab=gallery"]').first().click();
      await page.getByText('Bridge 0').first().click();
      await dialog
        .locator('button')
        .filter({ hasText: /Show on map|Auf Karte anzeigen/ })
        .tap();
      await page.locator('.leaflet-container').waitFor();
      await page.locator('label [role=checkbox]').last().tap();
      const active = page.locator('[role=tab][data-state=active]');
      assert.ok(
        await active.evaluate((el) => {
          const tab = el.getBoundingClientRect();
          const strip = el.parentElement.getBoundingClientRect();
          return tab.left >= strip.left - 1 && tab.right <= strip.right + 1;
        }),
      );
      await fit();
    }
    await go('/serverliste');
    const select = page.locator('select[aria-label]').first();
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '125%';
    });
    await go('/server/0');
    await page.getByRole('tab').first().waitFor();
    await fit();
    await select.selectOption('light');
    await page.waitForSelector('html.light');
    await select.selectOption('dark');
    await page.waitForSelector('html.dark');
    await select.selectOption('system');
    for (const colorScheme of ['dark', 'light']) {
      await page.emulateMedia({ colorScheme });
      await page.waitForSelector('html.' + colorScheme);
    }
    await page.reload();
    await page.waitForSelector('html.light');
    assert.equal(await select.inputValue(), 'system');
    console.log(language, theme, role, 'passed');
  } catch (error) {
    console.error(language, theme, role, page.url(), errors.slice(0, 2), error.message.slice(0, 400));
    throw error;
  } finally {
    await page.close();
  }
}

const root =
  process.env.RW_TEMP_ROOT ??
  join(process.env.XDG_CACHE_HOME ?? join(process.env.HOME, '.cache'), 'risingworld/runs');
assert.ok(isAbsolute(root));
await mkdir(root, { recursive: true });
const run = await mkdtemp(join(root, 'mobile-'));
try {
  await writeFile(join(run, 'RUN'), 'Manager mobile audit | owner ' + process.pid + ' | running');
  Object.assign(process.env, {
    VITE_FIXED_BACKEND_URL: origin,
    VITE_FIXED_BACKEND_ADMIN: 'admin',
    VITE_BASE: '/',
  });
  const out = join(run, 'dist');
  await build({ logLevel: 'error', build: { outDir: out } });
  const browser = await chromium.launch();
  try {
    for (const language of ['de', 'en'])
      for (const theme of ['dark', 'light']) {
        const roles = statesOnly || cardsOnly ? ['admin'] : ['admin', 'user', 'guest'];
        await Promise.all(roles.map((role) => check(browser, out, language, theme, role)));
      }
  } finally {
    await browser.close();
  }
} finally {
  await rm(run, { recursive: true, force: true });
}
