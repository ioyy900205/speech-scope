// Capture the installed plugin with synthetic audio only. Requires FFmpeg with flite.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { connect } from "./host.mjs";
import { mountPanel } from "./panel.mjs";

const c = await connect();
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const dir = await mkdtemp(join(tmpdir(), "scope-preview-"));
try {
  await mkdir("assets", { recursive: true });
  const icon = await browser.newPage({ viewport: { width: 256, height: 256 } });
  await icon.setContent(`<style>body{margin:0}</style>
  <svg viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x2=".8" y2="1"><stop stop-color="#12343e"/><stop offset="1" stop-color="#090f21"/></linearGradient>
      <linearGradient id="wave" x1="0" y1="0" x2="1" y2=".4"><stop stop-color="#89f9cd"/><stop offset=".52" stop-color="#51e1c7"/><stop offset="1" stop-color="#70baff"/></linearGradient>
    </defs>
    <rect x="1" y="1" width="254" height="254" rx="56" fill="url(#bg)"/>
    <path d="M48 106v44 M80 80v96 M112 47v162 M144 91v74 M176 62v132 M208 106v44" fill="none" stroke="url(#wave)" stroke-linecap="round" stroke-width="18"/>
  </svg>`);
  await icon.screenshot({ path: "assets/icon.png", omitBackground: true });
  await icon.close();
  const reference = join(dir, "reference.wav"),
    noisy = join(dir, "noisy-input.flac"),
    array = join(dir, "array-demo.wav");
  const ff = (...args) => execFileSync("ffmpeg", ["-v", "error", ...args]);
  ff(
    "-f",
    "lavfi",
    "-i",
    "flite=text='Listen for the quiet sounds between words. Compare the first and second channels.':voice=slt",
    "-ar",
    "16000",
    reference,
  );
  ff(
    "-i",
    reference,
    "-f",
    "lavfi",
    "-i",
    "anoisesrc=sample_rate=16000:amplitude=0.028:color=pink:seed=99",
    "-filter_complex",
    "amix=duration=first:normalize=0",
    noisy,
  );
  ff(
    "-i",
    reference,
    "-filter_complex",
    "[0:a]asplit=4[a][b][c][d];[a]adelay=8S,volume=0.6[x];[b]adelay=15S,volume=1.5[y];[c]volume=.8[z];[d]adelay=5S,volume=.45[w];[x][y][z][w]join=inputs=4:channel_layout=quad:map=0.0-FL|1.0-FR|2.0-BL|3.0-BR",
    array,
  );
  for (const locale of ["en", "zh-CN"]) {
    const en = locale === "en";
    for (const multi of [false, true]) {
      const { page, errors } = await mountPanel(
        c,
        browser,
        multi ? array : noisy,
        locale,
        multi ? 800 : 850,
      );
      await page.locator(".levels").first().waitFor();
      const click = (text) => page.getByText(text, { exact: true }).first().click();
      if (!multi) {
        await click(en ? "＋ Add track" : "＋ 添加音轨");
        await page.locator(".ss-list").waitFor();
        await page.getByLabel(en ? "Host path" : "服务器路径").fill(reference);
        await click(en ? "Open" : "打开");
      }
      await page
        .locator(".levels")
        .nth(multi ? 3 : 1)
        .waitFor();

      const plot = await page.locator(".ss-plot").first().boundingBox();
      await page.mouse.move(plot.x + plot.width * 0.32, plot.y + 32);
      await page.mouse.down();
      await page.mouse.move(plot.x + plot.width * 0.49, plot.y + 32, { steps: 6 });
      await page.mouse.up();
      await click(en ? "↻ Loop" : "↻ 循环");
      if (multi) {
        await page.locator(".ss-readout").nth(3).waitFor();
        assert.equal(await page.locator(".ss-first b").innerText(), "CH 3");
        assert.equal(await page.locator(".ss-max b").innerText(), "CH 2");
      }
      await page.mouse.move(0, 0);
      await page.waitForTimeout(850);
      const body = await page.locator("body").innerText();
      assert(!body.includes(dir));
      if (en) assert(!/\p{Script=Han}/u.test(body), body);
      else assert(body.includes("播放"));
      assert.deepEqual(errors, []);
      async function checkTracks() {
        const bounds = await page
          .locator(".ss-plot")
          .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
        assert.equal(bounds.length, multi ? 4 : 2);
        assert(
          bounds.every(
            (b) =>
              b.x === bounds[0].x &&
              b.width === bounds[0].width &&
              b.bottom <= page.viewportSize().height,
          ),
        );
        assert(await page.locator(".scope-app").evaluate((el) => el.scrollWidth <= el.clientWidth));
      }
      await checkTracks();
      await page.screenshot({
        path: "assets/" + (multi ? "channels" : "compare") + "-" + locale + ".png",
      });
      if (multi) {
        await page.setViewportSize({ width: 520, height: 800 });
        await page.waitForTimeout(600);
        await checkTracks();
        if (process.env.NARROW_SCREENSHOTS)
          await page.screenshot({
            path: join(process.env.NARROW_SCREENSHOTS, "scope-520-" + locale + ".png"),
          });
        await page.getByLabel(en ? "Display settings" : "显示设置").click();
        await page.locator(".ss-settings .ss-zooms button").last().click();
        await page.locator(".ss-ruler>span").first().waitFor();
        assert.equal(await page.locator(".ss-selection").count(), 4);
        assert.deepEqual(errors, []);
      }
      await page.close();
    }
  }
} finally {
  await c.close();
  await browser.close();
  await rm(dir, { recursive: true, force: true });
}
