import { chromium } from "playwright-core";
import { mountPanel } from "./panel.mjs";
import { connect } from "./host.mjs";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const c = await connect();
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const dir = await mkdtemp(join(tmpdir(), "scope-progress-"));
const first = Promise.withResolvers(),
  background = Promise.withResolvers(),
  second = Promise.withResolvers();
try {
  const path = join(dir, "progress.wav");
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "aevalsrc=0.5*sin(440*2*PI*t)|0.25*sin(880*2*PI*t):s=16000:d=30",
    path,
  ]);
  const offsets = [[], []];
  let transfers = 0;
  const link = {
    getPluginCatalog: () => c.getPluginCatalog(),
    invokePluginRpc: async (id, method, input) => {
      if (["audio.preview", "audio.chunk", "audio.samples"].includes(method)) transfers++;
      if (method === "audio.chunk") {
        offsets[input.channel].push(input.offset);
        if (input.offset === 0) await first.promise;
        else if (input.offset !== 288000) {
          await background.promise;
          if (input.channel === 1) await second.promise;
        }
      }
      return c.invokePluginRpc(id, method, input);
    },
  };
  const { page, errors } = await mountPanel(link, browser, path);
  const click = (text) => page.getByText(text, { exact: true }).first().click();
  const badge = page.locator(".ss-preview");
  const levels = page.locator(".levels");
  const progress = async (loaded, displayed, done) => {
    await page.waitForFunction(
      ([loaded, displayed, done]) => {
        const bar = document.querySelector(".ss-progress");
        if (!bar) return false;
        const meters = [...bar.querySelectorAll('[role="progressbar"]')].map((el) =>
          Number(el.getAttribute("aria-valuenow")),
        );
        return (
          meters[0] === loaded &&
          meters[1] === displayed &&
          bar.innerText.includes(done + "/2") &&
          (bar.dataset.complete === "true") === (done === 2)
        );
      },
      [loaded, displayed, done],
    );
  };
  await badge.nth(1).waitFor();
  await progress(0, 0, 0);
  assert.equal(await levels.count(), 0);
  await page
    .locator(".ss-plot")
    .first()
    .hover({ position: { x: 80, y: 30 } });
  assert.match(await page.locator(".ss-tip").innerText(), /预览/);
  await page.getByLabel("设置选区").click();
  await page.getByLabel("选区起点（秒）").fill("19");
  await page.getByLabel("选区终点（秒）").fill("20");
  await click("应用");
  await click("↻ 循环");
  await click("▶ 播放");
  await click("取消待播");
  await click("▶ 播放");
  await page.getByText("取消待播").waitFor();
  assert.equal(await levels.count(), 0);
  first.resolve();
  await levels.nth(1).waitFor();
  await page.getByText("Ⅱ 暂停").waitFor();
  assert.deepEqual(
    offsets.map((a) => a.slice(0, 2)),
    [
      [0, 288000],
      [0, 288000],
    ],
  );
  assert.equal(await badge.count(), 2);
  assert.equal(await page.locator(".ss-peak b").first().innerText(), "-6.0");
  await click("Ⅱ 暂停");
  // Two blocks out of five have arrived. A few columns next to missing
  // samples must wait for the rest of their FFT windows.
  await progress(40, 39, 0);
  assert.equal(await page.locator(".ss-coverage i").count(), 4);
  const plot = page.locator(".ss-plot").first();
  const box = await plot.boundingBox();
  for (const [time, preview] of [
    [4, false],
    [10, true],
    [19, false],
    [27, true],
  ]) {
    await plot.hover({ position: { x: (box.width * time) / 30, y: 32 } });
    assert.equal((await page.locator(".ss-tip").innerText()).includes("预览"), preview);
  }
  await click("放大选区");
  await progress(40, 100, 2);
  assert.match(await page.locator(".ss-completion").innerText(), /已完整显示/);
  await badge.first().waitFor({ state: "detached" });
  await page
    .locator(".ss-plot")
    .first()
    .hover({ position: { x: 80, y: 30 } });
  assert.doesNotMatch(await page.locator(".ss-tip").innerText(), /预览/);
  await click("全段");
  await badge.nth(1).waitFor();
  await progress(40, 39, 0);
  background.resolve();
  await progress(70, 69, 1);
  assert.equal(await badge.count(), 1);
  second.resolve();
  await progress(100, 100, 2);
  await badge.first().waitFor({ state: "detached" });
  assert(offsets.every((a) => a.length === 5));
  // After the last block, incremental painting should match drawing from
  // complete PCM, even when the selection was rendered ahead of its neighbours.
  const snapshot = () =>
    page.locator(".ss-plot canvas").evaluateAll((nodes) => nodes.map((node) => node.toDataURL()));
  const incremental = await snapshot();
  for (const mode of ["波形", "频谱", "双视图"]) {
    await click(mode);
    await progress(100, 100, 2);
  }
  const redrawn = await snapshot();
  assert.equal(redrawn.length, 4);
  for (let i = 0; i < 4; i++) assert(redrawn[i] === incremental[i], "Inconsistent canvas " + i);
  const before = transfers;
  const channel = page.locator(".ss-head select").first();
  await channel.selectOption("1");
  await page.waitForFunction(() => document.querySelector(".ss-peak b")?.innerText === "-12.0");
  await channel.selectOption("0");
  await page.waitForFunction(() => document.querySelector(".ss-peak b")?.innerText === "-6.0");
  await progress(100, 100, 2);
  assert.equal(transfers, before);
  assert.deepEqual(errors, []);
  await page.close();

  let fallback = 0;
  const older = await mountPanel(
    {
      getPluginCatalog: link.getPluginCatalog,
      invokePluginRpc: async (id, name, input) => {
        if (name === "audio.preview") throw new Error("Unsupported preview");
        if (name === "audio.samples") fallback++;
        return c.invokePluginRpc(id, name, input);
      },
    },
    browser,
    path,
  );
  await older.page.locator(".levels").nth(1).waitFor();
  await older.page.locator('.ss-progress[data-complete="true"]').waitFor();
  assert.equal(fallback, 4);
  assert.deepEqual(older.errors, []);
  await older.page.close();

  const broken = await mountPanel(
    {
      getPluginCatalog: link.getPluginCatalog,
      invokePluginRpc: async (id, name, input) => {
        if (name === "audio.chunk" && input.channel === 1) throw new Error("Transfer interrupted");
        return c.invokePluginRpc(id, name, input);
      },
    },
    browser,
    path,
    "en",
  );
  await broken.page.locator(".ss-progress .warn").waitFor();
  await broken.page.locator('.ss-meter[aria-label="Full detail"][aria-valuenow="50"]').waitFor();
  assert.match(await broken.page.locator(".ss-progress").innerText(), /Failed 1\/2/);
  assert.equal(await broken.page.locator(".ss-progress").getAttribute("data-complete"), "false");
  assert.deepEqual(broken.errors, []);
  console.log("Progressive display, priority, playback, cache, fallback and failures passed");
} finally {
  first.resolve();
  background.resolve();
  second.resolve();
  await browser.close();
  await c.close();
  await rm(dir, { recursive: true, force: true });
}
