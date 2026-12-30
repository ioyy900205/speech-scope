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
const dir = await mkdtemp(join(tmpdir(), "scope-array-"));
try {
  const path = join(dir, "microphones.wav");
  const args = [8, 16, 12, 4, 0, 20]
    .map(
      (delay, i) =>
        "[s" + i + "]adelay=" + delay + "S,volume=" + [0.6, 0.9, 0.4, 0.7, 0.5, 1][i] + "[v" + i + "]",
    )
    .join(";");
  const graph =
    "[0:a]asplit=6[s0][s1][s2][s3][s4][s5];" +
    args +
    ";[v0][v1][v2][v3][v4][v5]join=inputs=6:channel_layout=5.1:map=0.0-FL|1.0-FR|2.0-FC|3.0-LFE|4.0-BL|5.0-BR";
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "anoisesrc=sample_rate=16000:amplitude=0.4:color=pink:seed=42:d=3",
    "-filter_complex",
    graph,
    path,
  ]);
  const rpc = (name, body) => c.invokePluginRpc("speech-scope", "audio." + name, body);
  const { stamp } = await rpc("open", { path });
  const params = { path, stamp, reference: 0, start: 0.4, count: 16000, lagMs: 5, frequency: 1000 };
  const r = await rpc("measure", params);

  assert.deepEqual(
    r.rows.map((t) => Math.round(t.lead)),
    [0, -8, -4, 4, 8, -12],
  );
  for (const [channel, row] of r.rows.entries()) {
    const bytes = await rpc("samples", { path, stamp, channel, start: 0.4, count: 16000 });
    const samples = new Float32Array(new Uint8Array(bytes).buffer);
    assert.equal(
      row.energy,
      samples.reduce((sum, v) => sum + v * v, 0),
    );
  }
  await assert.rejects(rpc("measure", { ...params, stamp: "wrong" }));
  const { page, errors } = await mountPanel(c, browser, path, "zh-CN", 1000);
  await page.locator(".levels").nth(3).waitFor();
  const plot = await page.locator(".ss-plot").first().boundingBox();
  await page.mouse.move(plot.x + plot.width * 0.2, plot.y + 40);
  await page.mouse.down();
  await page.mouse.move(plot.x + plot.width * 0.6, plot.y + 40, { steps: 5 });
  await page.mouse.up();
  const check = async () => {
    await page.locator(".ss-first b").waitFor();
    assert.equal(await page.locator(".ss-first b").textContent(), "CH 5");
    assert.equal(await page.locator(".ss-max b").textContent(), "CH 6");
  };
  await check();
  const gains = () =>
    page.locator(".ss-strip").evaluateAll((els) => els.map((el) => Number(el.dataset.gain)));
  assert.deepEqual(await gains(), [0, 0, 0, 0]);
  const scale = page.getByLabel("幅度刻度");
  await scale.selectOption("joint");
  const shared = await gains();
  assert(shared[0] > 0 && new Set(shared).size === 1);
  await scale.selectOption("auto");
  assert.equal(new Set(await gains()).size, 4);
  await check();
  await scale.selectOption("fixed");
  const ruler = page.locator(".ss-ruler");
  assert.equal(await ruler.count(), 1);
  const time = await ruler.boundingBox();
  assert.equal(plot.x, time.x);
  assert.equal(plot.width, time.width);
  await page.mouse.move(time.x + time.width * 0.2, time.y + 6);
  await page.mouse.down();
  await page.mouse.move(time.x + time.width * 0.3, time.y + 6, { steps: 4 });
  await page.mouse.up();
  assert.match(await page.locator(".ss-range").innerText(), /00:00.90/);
  await page.getByLabel("设置选区").click();
  await page.getByLabel("选区起点（秒）").fill("0.4");
  await page.getByLabel("选区终点（秒）").fill("1.4");
  await page.getByText("应用", { exact: true }).click();
  await check();
  assert.equal(await page.locator(".ss-readout").count(), 4);
  assert.equal(await page.locator(".ss-selection").count(), 4);
  // Hover an off-centre point so a zoom centred on the playhead cannot pass.
  const active = page.locator(".ss-plot").nth(1);
  const bounds = await active.boundingBox();
  const px = Math.round(bounds.x + bounds.width * 0.31);
  const fraction = (px - bounds.x) / bounds.width;
  const lines = page.locator(".ss-hair");
  async function verifyLines(x, count) {
    const positions = await lines.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().x));
    assert.equal(positions.length, count + 1);
    assert(
      positions.every((v) => Math.abs(v - x) < 1),
      JSON.stringify(positions),
    );
  }
  await page.mouse.move(px, bounds.y + 98);
  await verifyLines(px, 4);
  assert.equal(await page.locator(".ss-horizontal").count(), 1);
  const hoverTime = async () => (await page.locator(".ss-tip").innerText()).split(" ")[0];
  const anchor = await hoverTime();
  const selected = await page.locator(".ss-range").innerText();
  const sendWheel = (target, props) =>
    target.evaluate(
      (el, props) => {
        const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...props });
        el.dispatchEvent(event);
        return event.defaultPrevented;
      },
      { clientX: px, ...props },
    );
  const pan = page.locator(".ss-pan input");
  assert.equal(await sendWheel(active, { deltaY: -100 }), false);
  assert.equal(await sendWheel(page.locator(".ss-tools"), { deltaY: -100, ctrlKey: true }), false);
  assert.equal(await pan.count(), 0);
  const wheel = async (modifier, delta, mode = 0) => {
    assert.equal(await sendWheel(active, { [modifier]: true, deltaY: delta, deltaMode: mode }), true);
    await page.evaluate(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
  };
  await wheel("ctrlKey", -100);
  await pan.waitFor();
  const extent = async () => pan.evaluate((el) => Number(el.max));
  const firstZoom = await extent();
  assert(firstZoom > 0);
  assert(Math.abs(Number(await pan.inputValue()) - fraction * firstZoom) < 0.0001);
  assert.equal(await hoverTime(), anchor);
  assert.deepEqual(await active.boundingBox(), bounds);
  await verifyLines(px, 4);
  await wheel("metaKey", -3, 1);
  assert((await extent()) > firstZoom);
  assert.equal(await hoverTime(), anchor);
  await wheel("metaKey", 3, 1);
  assert(Math.abs((await extent()) - firstZoom) < 0.0001);
  await wheel("ctrlKey", 100);
  await pan.waitFor({ state: "detached" });
  assert.equal(await page.locator(".ss-range").innerText(), selected);
  // Safari/WebKit sends a sequence of cumulative gesture scales.
  await active.evaluate((el, clientX) => {
    for (const [type, scale] of [
      ["gesturestart", 1],
      ["gesturechange", 1.5],
      ["gesturechange", 2],
      ["gestureend", 2],
    ]) {
      const e = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX, scale });
      if (el.dispatchEvent(e)) throw new Error(type + " was not intercepted");
    }
  }, px);
  await pan.waitFor();
  assert(Math.abs((await extent()) - 1.5) < 0.002);
  assert.equal(await hoverTime(), anchor);
  await page.getByText("全段", { exact: true }).click();
  await page.mouse.move(time.x + 155, time.y + 10);
  await verifyLines(time.x + 155, 4);
  await page.mouse.move(5, 5);
  assert(
    await lines.evaluateAll((els) =>
      els.every(
        (el) => el.getBoundingClientRect().right <= el.parentElement.getBoundingClientRect().left,
      ),
    ),
  );
  assert.equal(await page.locator(".ss-tip").count(), 0);
  await page.locator(".ss-summary button").click();
  assert.equal(await page.locator(".ss-table tbody tr").count(), 6);
  await page.locator(".ss-report select").first().selectOption("1");
  await check();
  const timing = await page.locator(".ss-table tbody tr").nth(4).locator("td").first().innerText();
  assert(Math.abs(parseFloat(timing) - 1) < 0.01);
  const hz = page.locator(".ss-report input");
  await hz.fill("");
  assert.equal(await hz.inputValue(), "");
  await hz.fill("8000");
  assert.equal(await hz.getAttribute("aria-invalid"), "true");
  assert.equal(await page.locator(".ss-first").count(), 0);
  await hz.fill("500");
  await check();
  assert.match(await page.locator(".ss-table tbody tr").nth(3).innerText(), /13[45]\.\d°/);
  await page.keyboard.press("Escape");
  await page
    .getByRole("switch")
    .first()
    .click({ modifiers: ["Shift"] });
  await check();
  await page.setViewportSize({ width: 460, height: 860 });
  await page.waitForTimeout(300);
  assert(await page.locator(".scope-app").evaluate((el) => el.scrollWidth <= el.clientWidth));
  await page.evaluate(() => window.getSelection().removeAllRanges());
  if (process.env.ARRAY_SCREENSHOT) await page.screenshot({ path: process.env.ARRAY_SCREENSHOT });
  // A second recording has two identical channels and a different rate.
  await page.setViewportSize({ width: 1140, height: 1000 });
  const pair = join(dir, "pair.flac");
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "anoisesrc=sample_rate=44100:seed=923:d=3",
    "-af",
    "pan=stereo|c0=c0|c1=c0",
    pair,
  ]);
  await page.getByText("＋ 添加音轨", { exact: true }).click();
  await page.locator(".ss-list").waitFor();
  await page.getByLabel("服务器路径").fill(pair);
  await page.getByText("打开", { exact: true }).first().click();
  await page.locator(".ss-plot").nth(5).waitFor();
  await page.mouse.move(px, (await active.boundingBox()).y + 22);
  await verifyLines(px, 6);
  const choose = page.getByLabel("分析文件");
  await choose.selectOption({ label: "pair.flac" });
  await page.locator(".ss-first b").waitFor();
  assert.equal(await page.locator(".ss-first b").textContent(), "CH 1 / CH 2");
  assert.equal(await page.locator(".ss-max b").textContent(), "CH 1 / CH 2");
  await page.locator(".ss-summary button").click();
  assert.equal(await page.locator(".ss-table tbody tr").count(), 2);
  await choose.selectOption({ label: "microphones.wav" });
  await check();
  await page.getByLabel("清除", { exact: true }).click();
  assert.equal(await page.locator(".ss-first").count(), 0);
  assert.deepEqual(errors, []);
  console.log("All-channel analysis passed");
} finally {
  await c.close();
  await browser.close();
  await rm(dir, { recursive: true, force: true });
}
