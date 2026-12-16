import { translator } from '../../src/web/shared/i18n/test-message.ts';

import { expect, test } from '@playwright/test';
import { createWriteStream } from 'node:fs';
import { assertNoUnhandledCalls, installFakeHost, openApp } from './fixtures/tiktools-host.ts';
import { emptyState } from './fixtures/states.ts';
import { SEL } from './support/selectors.ts';
import { PAUSE_MS, TEST_BUDGET_MS } from './support/timeouts.ts';

const t = translator();

  // Serial: CDP heap measurements distort when another worker shares the CPU.
test.describe.serial('live lifecycle', () => {
  test('100 actual Vue root remounts return listeners, timers and DOM to baseline', async ({ page }, testInfo) => {
    test.setTimeout(TEST_BUDGET_MS.lifecycle);
    const capture = await installFakeHost(page, emptyState());
    await test.step('open the app and wait for the frontend', async () => {
      await openApp(page);
    });
    const cdp = await page.context().newCDPSession(page);
    await test.step('attach a heap profiler', async () => {
      await cdp.send('HeapProfiler.enable');
    });
    const memorySamples: Record<string, unknown> = {};
    const sampleMemory = async (name: string): Promise<void> => {
      // Disposed RPC chains need a browser turn to settle; fixture call
      // history is deliberately removed from retained-heap measurements.
      await page.waitForTimeout(PAUSE_MS.heapSettle);
      await page.evaluate(() => {
        window.__TIKTOOLS_E2E_STATE__.calls = [];
      });
      await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize, totalSize, embedderHeapUsedSize } = await cdp.send('Runtime.getHeapUsage');
      const dom = await cdp.send('Memory.getDOMCounters');
      memorySamples[name] = { usedSize, totalSize, embedderHeapUsedSize, ...dom };
      if (process.env.TIKTOOLS_E2E_HEAP_SNAPSHOTS !== '1') return;
      const path = testInfo.outputPath(`${name}.heapsnapshot`);
      const file = createWriteStream(path);
      const onChunk = ({ chunk }: { chunk: string }): void => { file.write(chunk); };
      cdp.on('HeapProfiler.addHeapSnapshotChunk', onChunk);
      await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
      cdp.off('HeapProfiler.addHeapSnapshotChunk', onChunk);
      await new Promise<void>((resolve, reject) => {
        file.on('error', reject);
        file.end(resolve);
      });
      await testInfo.attach(name, { path, contentType: 'application/json' });
    };
    // A remount removes the old root's diagnostics before the new root publishes its own.
    const diagnostics = async () => {
      await page.waitForFunction(() => typeof window.__tiktools_frontend_diagnostics__ === 'function');
      return page.evaluate(() => window.__tiktools_frontend_diagnostics__());
    };
    await test.step('wait for the first root to settle', async () => {
      await expect.poll(async () => (await diagnostics()).control.pending).toBe(0);
    });
    const baseline = await diagnostics();
    await test.step('remount the root 100 times and measure retained memory', async () => {
      await sampleMemory('warmup');
      const remountAndSettle = (count: number) => page.evaluate(async (cycles) => {
        for (let i = 0; i < cycles; i += 1) {
          const remount = window.__tiktools_remount__;
          if (!remount) throw new Error('Missing app root remount hook');
          const previous = window.__tiktools_frontend_diagnostics__;
          await remount();
          const current = window.__tiktools_frontend_diagnostics__;
          if (!current || current === previous) throw new Error(`Root did not remount at cycle ${i + 1}`);
          const deadline = performance.now() + 5_000;
          while (current().control.pending !== 0) {
            if (performance.now() >= deadline) throw new Error(`Root did not settle at cycle ${i + 1}`);
            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          }
        }
      }, count);
      await remountAndSettle(50);
      await sampleMemory('after-50-roots');
      await remountAndSettle(50);
      await sampleMemory('after-100-roots');
    });
    await test.step('compare the final state with the baseline', async () => {
      const final = await diagnostics();
      expect(final.control.topicSubscriptions).toBe(baseline.control.topicSubscriptions);
      expect(final.control.pushSubscriptions).toBe(baseline.control.pushSubscriptions);
      expect(final.domNodes).toBe(baseline.domNodes);
      expect(final.ownedTimers).toBe(0);
      expect(final.iframeCount).toBe(0);
      expect(final.live.frames).toBe(0);
      await testInfo.attach('diagnostics', { body: JSON.stringify({ baseline, final, memorySamples }), contentType: 'application/json' });
      await assertNoUnhandledCalls(page);
      capture.assertClean();
    });
  });

  test('100 Feed to Plugins navigation cycles actually mount both views and release presentation work', async ({ page }) => {
    test.setTimeout(TEST_BUDGET_MS.lifecycle);
    const capture = await installFakeHost(page, emptyState());
    await test.step('open the feed and wait for it to render', async () => {
      await openApp(page);
      await expect(page.locator(SEL.feedStream)).toBeVisible();
    });
    const read = () => page.evaluate(() => window.__tiktools_frontend_diagnostics__());
    await test.step('warm up the lazy plugins route before measuring', async () => {
      await expect.poll(async () => (await read()).control.pending).toBe(0);
      // Warm the lazy route's development styles before measuring retained DOM.
      await page.getByRole('link', { name: t('navigation.plugins'), exact: true }).click();
      await expect(page.locator(SEL.pluginsPage)).toBeVisible();
      await page.getByRole('link', { name: t('navigation.feed'), exact: true }).click();
      await expect(page.locator(SEL.feedStream)).toBeVisible();
      await expect.poll(async () => (await read()).control.pending).toBe(0);
    });
    const baseline = await read();
    await test.step('switch between the feed and plugins 100 times', async () => {
      await page.evaluate(async ({ plugins, feed }) => {
        const controls = window.__tiktools_benchmark_controls__;
        const diagnostics = window.__tiktools_frontend_diagnostics__;
        const visible = (selector: string): boolean => {
          const nodes = document.querySelectorAll(selector);
          const node = nodes.item(0);
          if (!node || nodes.length !== 1) return false;
          const rect = node.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && getComputedStyle(node).visibility === 'visible';
        };
        const assertMounted = async (show: string, hide: string, cycle: number) => {
          const deadline = performance.now() + 5_000;
          while (!visible(show) || document.querySelector(hide)) {
            if (performance.now() >= deadline) throw new Error(`Cycle ${cycle}: expected exactly one visible ${show} and no ${hide}`);
            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          }
        };
        for (let i = 1; i <= 100; i += 1) {
          controls.setTab('plugins');
          await assertMounted(plugins, feed, i);
          // Streams stay active on every tab; no chat history may be skipped.
          if (!diagnostics().live.presentationActive) throw new Error(`Live presentation stopped at cycle ${i}`);
          controls.setTab('feed');
          await assertMounted(feed, plugins, i);
        }
      }, { plugins: SEL.pluginsPage, feed: SEL.feedStream });
    });
    await test.step('compare the final state with the baseline', async () => {
      await expect.poll(async () => (await read()).control.pending).toBe(0);
      const final = await read();
      expect(final.control.topicSubscriptions).toBe(baseline.control.topicSubscriptions);
      expect(final.control.pushSubscriptions).toBe(baseline.control.pushSubscriptions);
      expect(final.domNodes).toBe(baseline.domNodes);
      expect(final.ownedTimers).toBe(0);
      expect(final.iframeCount).toBe(0);
      expect(final.live.frames).toBe(0);
      await assertNoUnhandledCalls(page);
      capture.assertClean();
    });
  });
});
