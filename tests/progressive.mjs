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
  background = Promise.withResolvers();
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
        else if (input.offset !== 288000) await background.promise;
      }
      return c.invokePluginRpc(id, method, input);
    },
  };
  const { page, errors } = await mountPanel(link, browser, path);
  const click = (text) => page.getByText(text, { exact: true }).first().click();
  const badge = page.locator(".ss-preview");
  const levels = page.locator(".levels");
  await badge.nth(1).waitFor();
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
  await click("放大选区");
  await badge.first().waitFor({ state: "detached" });
  await page
    .locator(".ss-plot")
    .first()
    .hover({ position: { x: 80, y: 30 } });
  assert.doesNotMatch(await page.locator(".ss-tip").innerText(), /预览/);
  await click("全段");
  await badge.nth(1).waitFor();
  background.resolve();
  await badge.first().waitFor({ state: "detached" });
  assert(offsets.every((a) => a.length === 5));
  const before = transfers;
  const channel = page.locator(".ss-head select").first();
  await channel.selectOption("1");
  await page.waitForFunction(() => document.querySelector(".ss-peak b")?.innerText === "-12.0");
  await channel.selectOption("0");
  await page.waitForFunction(() => document.querySelector(".ss-peak b")?.innerText === "-6.0");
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
  assert.equal(fallback, 4);
  assert.deepEqual(older.errors, []);
  console.log("Progressive loading, priority, playback, cache and fallback passed");
} finally {
  first.resolve();
  background.resolve();
  await browser.close();
  await c.close();
  await rm(dir, { recursive: true, force: true });
}
