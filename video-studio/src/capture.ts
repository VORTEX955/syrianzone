import type { Locator, Request } from 'playwright';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { captureSchema, captureThemes, eventsSchema, type Interaction } from './schema.ts';
import { json, saveJson } from './project.ts';
import { boundsInViewport } from './interaction.ts';

function targetLocator(page: { getByTestId: (id: string) => Locator; getByRole: Locator['getByRole'] }, target: {
  testId?: string;
  role?: Parameters<Locator['getByRole']>[0];
  name?: string;
}) {
  if (target.testId) return page.getByTestId(target.testId);
  if (!target.role || !target.name) throw new Error('A capture target needs a role and name.');
  return page.getByRole(target.role, { name: target.name, exact: true });
}

export async function record(root: string, name: string, refresh = false) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new Error('Use a lowercase capture name.');
  const recipe = captureSchema.parse(await json(join(root, `capture.${name}.json`)));
  const url = new URL(recipe.url);
  if (url.username || url.password) throw new Error('Credentials do not belong in a capture URL.');
  const fingerprint = createHash('sha256').update(JSON.stringify(recipe)).digest('hex').slice(0, 16);
  const take = join(root, 'capture', `${name}-${fingerprint}`);
  const image = join(take, 'screen.png');
  const video = join(take, 'screen.webm');
  const eventsFile = join(take, 'events.json');
  const snapshots = recipe.actions.flatMap(action => action.type === 'expect' && action.snapshot ? [`${action.checkpoint}.png`] : []);
  if (!refresh && existsSync(eventsFile) && (recipe.media === 'image' || existsSync(video)) && (recipe.media === 'video' || existsSync(image)) &&
      snapshots.every(file => existsSync(join(take, 'checkpoints', file)))) {
    console.log(take);
    return take;
  }

  await mkdir(take, { recursive: true });
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ executablePath: process.env.SZ_CHROME, channel: process.env.SZ_CHROME ? undefined : 'chrome', timeout: 20_000 });
  try {
    const context = await browser.newContext({
      viewport: { width: recipe.width, height: recipe.height },
      deviceScaleFactor: recipe.dpr,
      isMobile: recipe.mode === 'mobile',
      hasTouch: recipe.mode === 'mobile',
      locale: 'ar-SY',
      timezoneId: 'Asia/Damascus',
      colorScheme: captureThemes.get(recipe.theme)?.isDark ? 'dark' : 'light',
      serviceWorkers: 'block',
      storageState: process.env.SZ_CAPTURE_STORAGE_STATE,
      permissions: ['clipboard-write'],
    });
    await context.route('**/*', (route) => {
      const request = route.request();
      const isNavigation = request.isNavigationRequest();
      if (isNavigation && new URL(request.url()).origin !== url.origin) return route.abort();
      return ['GET', 'HEAD', 'OPTIONS'].includes(request.method()) ? route.continue() : route.abort();
    });
    await context.addInitScript(({ theme }) => {
      localStorage.setItem('sz-theme', theme);
    }, { theme: recipe.theme });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    const pendingTiles = new Set<Request>();
    let lastTileChange = performance.now();
    let failedTiles = 0;
    const isTile = (request: Request) => recipe.mapTileHints?.some((hint) => request.url().includes(hint));
    page.on('request', (request) => {
      if (!isTile(request)) return;
      pendingTiles.add(request);
      lastTileChange = performance.now();
    });
    page.on('requestfinished', (request) => {
      if (pendingTiles.delete(request)) lastTileChange = performance.now();
    });
    page.on('requestfailed', (request) => {
      if (!pendingTiles.delete(request)) return;
      lastTileChange = performance.now();
      failedTiles++;
    });
    page.on('response', (response) => {
      if (response.status() >= 400 && isTile(response.request())) failedTiles++;
    });
    const settleMap = async () => {
      if (!recipe.mapTileHints?.length) return;
      const deadline = performance.now() + 12_000;
      while (performance.now() < deadline) {
        if (failedTiles) throw new Error('A configured map tile failed. Check the layer and source before capturing.');
        if (!pendingTiles.size && performance.now() - lastTileChange >= 600) return;
        await page.waitForTimeout(100);
      }
      throw new Error('Map tile activity did not settle before the capture deadline.');
    };
    const response = await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    if (!response?.ok()) throw new Error(`Capture page returned HTTP ${response?.status() ?? 'unknown'}.`);
    await targetLocator(page, recipe.ready).waitFor({ state: 'visible' });
    if (recipe.theme !== 'system') {
      const scheme = captureThemes.get(recipe.theme)?.isDark ? 'dark' : 'light';
      await page.locator(`html[data-theme="${recipe.theme}"][data-scheme="${scheme}"]`).waitFor({ state: 'attached' });
    }
    if (recipe.mapReady) await targetLocator(page, recipe.mapReady).waitFor({ state: 'visible' });
    await settleMap();
    if (recipe.hideSiteOverlays) {
      await page.addStyleTag({ content: '[data-site-popup], [data-install-steps] { display: none !important; }' });
    }
    await page.evaluate(async () => {
      const visible = [...document.images].filter((image) => {
        const rect = image.getBoundingClientRect();
        return rect.top < innerHeight && rect.bottom > 0;
      });
      await Promise.race([
        Promise.all([document.fonts.ready, ...visible.map((image) => image.decode().catch(() => undefined))]),
        new Promise((resolve) => setTimeout(resolve, 3500)),
      ]);
      if (document.fonts.status === 'loading') throw new Error('Capture fonts did not finish loading.');
    });
    if (recipe.settleMs) await page.waitForTimeout(recipe.settleMs);
    const actions: Interaction[] = [];
    const checkpoints: NonNullable<ReturnType<typeof eventsSchema.parse>['checkpoints']> = [];
    const started = Date.now();
    await page.exposeFunction('studioCaptureEvent', (event: Interaction & { epoch: number }) => {
      const { epoch, ...values } = event;
      const atMs = Math.max(0, Math.round(epoch - started));
      actions.push({ ...values, atMs });
    });
    await page.evaluate(() => {
      const report = (window as unknown as { studioCaptureEvent: (event: unknown) => void }).studioCaptureEvent;
      let x = 0.5;
      let y = 0.5;
      let lastMove = -Infinity;
      let lastHand: boolean | undefined;
      const emit = (event: Event, type: string, key?: string, hand?: boolean) => {
        report({ x, y, atMs: 0, type, key, hand, epoch: performance.timeOrigin + event.timeStamp });
      };
      const position = (event: PointerEvent) => {
        x = Math.min(1, Math.max(0, event.clientX / innerWidth));
        y = Math.min(1, Math.max(0, event.clientY / innerHeight));
      };
      const isPointing = (event: PointerEvent) => {
        const element = document.elementFromPoint(event.clientX, event.clientY);
        if (!element || element.closest(':disabled,[aria-disabled="true"]')) return false;
        const cursor = getComputedStyle(element).cursor;
        if (cursor === 'pointer') return true;
        const linkOrButton = element.closest('a[href],button,summary,[role="button"],[role="link"],[role="tab"],[role="menuitem"]');
        return Boolean(linkOrButton && (cursor === 'auto' || cursor === 'default'));
      };
      const move = (event: PointerEvent) => {
        if (event.pointerType === 'touch') return;
        const hand = isPointing(event);
        if (hand === lastHand && event.timeStamp - lastMove < 90) return;
        position(event);
        lastMove = event.timeStamp;
        lastHand = hand;
        emit(event, 'move', undefined, hand);
      };
      document.addEventListener('pointermove', move, true);
      document.addEventListener('pointerover', move, true);
      document.addEventListener('pointerdown', (event) => {
        position(event);
        const touch = event.pointerType === 'touch';
        emit(event, touch ? 'touch' : 'click', undefined, touch ? undefined : isPointing(event));
      }, true);
      document.addEventListener('keydown', (event) => {
        const allowed = /^(Arrow(?:Left|Right|Up|Down)|Enter|Escape|Tab|Backspace|Delete|Home|End|PageUp|PageDown|F[1-9]|F1[0-2])$/;
        const modifiers = [event.ctrlKey && 'Ctrl', event.metaKey && 'Command', event.altKey && 'Alt', event.shiftKey && 'Shift'].filter(Boolean);
        const key = allowed.test(event.key) || (modifiers.length && /^[A-Za-z]$/.test(event.key)) ? [...modifiers, event.key].join('+') : undefined;
        emit(event, 'key', key);
      }, true);
    });
    let firstFrameEpoch: number | undefined;
    const recorder = recipe.media === 'image' ? null : await page.screencast.start({
      path: video,
      size: { width: recipe.width, height: recipe.height },
      fps: recipe.fps,
      quality: 95,
      onFrame: () => { firstFrameEpoch ??= Date.now(); },
    });
    try {
      for (const action of recipe.actions) {
        if (action.type === 'hold') {
          await page.waitForTimeout(action.ms);
          continue;
        }
        const locator = targetLocator(page, action.target);
        if (action.type === 'scroll') {
          await locator.scrollIntoViewIfNeeded();
          if (action.deltaY) {
            await locator.hover();
            for (let part = 0; part < 6; part++) {
              await page.mouse.wheel(0, action.deltaY / 6);
              await page.waitForTimeout(80);
            }
          }
        } else if (action.type === 'expect') {
          const expected = action.state;
          let observed = locator;
          if (expected) {
            const match = `[${expected.name}=${JSON.stringify(expected.value)}]`;
            const selector = expected.not ? `[${expected.name}]:not(${match})` : match;
            observed = locator.and(page.locator(selector));
          }
          await observed.waitFor({ state: 'visible' });
          await settleMap();
          if (action.checkpoint) {
            const observedState = await observed.evaluate((element, attribute) => {
              const { x, y, width, height } = element.getBoundingClientRect();
              const copy = element instanceof HTMLElement ? element.innerText : element.textContent;
              return { box: { x, y, width, height }, viewport: { width: innerWidth, height: innerHeight },
                text: copy?.trim().slice(0, 1500) || undefined,
                actualValue: attribute ? element.getAttribute(attribute) ?? undefined : undefined };
            }, expected?.name);
            const atMs = Date.now() - started;
            const bounds = boundsInViewport(observedState.box, observedState.viewport.width, observedState.viewport.height);
            let snapshot: string | undefined;
            if (action.snapshot) {
              if (!bounds) throw new Error(`Checkpoint ${action.checkpoint} is outside the viewport. Scroll to it before taking a snapshot.`);
              const directory = join(take, 'checkpoints');
              await mkdir(directory, { recursive: true });
              snapshot = `${action.checkpoint}.png`;
              await page.screenshot({ path: join(directory, snapshot), scale: 'device' });
            }
            checkpoints.push({ id: action.checkpoint, target: action.target, state: expected,
              actualValue: observedState.actualValue, atMs, bounds, text: observedState.text, snapshot });
          }
        }
        else {
          await locator.scrollIntoViewIfNeeded();
          if (action.type === 'hover') {
            await locator.hover();
          } else if (action.type === 'click') {
            if (recipe.mode === 'mobile') await locator.tap();
            else await locator.click();
          } else if (action.type === 'fill') {
            await locator.fill(action.value);
          } else if (action.type === 'drag') {
            const bounds = await locator.boundingBox();
            if (!bounds) throw new Error('Cannot drag a control without a visible bounding box.');
            const y = bounds.y + bounds.height / 2;
            await page.mouse.move(bounds.x + bounds.width * action.fromX, y);
            await page.mouse.down();
            try {
              const steps = Math.max(4, Math.round(action.durationMs / 42));
              for (let step = 1; step <= steps; step++) {
                const x = action.fromX + (action.toX - action.fromX) * step / steps;
                await page.mouse.move(bounds.x + bounds.width * x, y);
                await page.waitForTimeout(action.durationMs / steps);
              }
            } finally {
              await page.mouse.up();
            }
          } else {
            await locator.press(action.key);
          }
        }
      }
      await settleMap();
      if (recipe.media !== 'video') await page.screenshot({ path: image, animations: 'disabled', scale: 'device' });
      if (recorder) await page.waitForTimeout(300);
    } finally {
      await recorder?.dispose();
    }
    const offset = (firstFrameEpoch ?? started) - started;
    const timed = actions.map((event) => ({ ...event, atMs: Math.max(0, event.atMs - offset) })).sort((a, b) => a.atMs - b.atMs);
    const proof = checkpoints.map(({ atMs, ...checkpoint }) => ({ ...checkpoint, atMs: Math.max(0, atMs - offset) }));
    await saveJson(eventsFile, eventsSchema.parse({
      width: recipe.width, height: recipe.height, theme: recipe.theme, events: timed,
      ...(proof.length ? { checkpoints: proof } : {}),
    }));
    console.log(take);
    return take;
  } finally {
    await browser.close();
  }
}
