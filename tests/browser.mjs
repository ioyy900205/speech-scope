import { chromium } from "playwright-core";
import { build } from "esbuild";
import { connect } from "./host.mjs";
import assert from "node:assert/strict";
import { resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
const dir = await mkdtemp(resolve(tmpdir(), "speech-scope-"));
const file = process.argv[2] ? resolve(process.argv[2]) : resolve(dir, "mic.wav");
if (!process.argv[2])
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "aevalsrc=0.4*sin(440*2*PI*t)|0.2*sin(880*2*PI*t):s=16000:d=35",
    file,
  ]);
const other = resolve(dir, "reference.flac");
execFileSync("ffmpeg", [
  "-v",
  "error",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=750:sample_rate=44100:duration=35",
  other,
]);
const c = await connect();
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
try {
  const plugin = (await c.getPluginCatalog()).find((p) => p.id === "speech-scope");
  assert(plugin?.clientBundle);
  // Mount the bundle served by Paseo. Emulate the workspace and route audio to the real plugin.
  const result = await build({
    stdin: {
      contents: `
 import * as React from "react";
 import * as jsx from "react/jsx-runtime";
 import {createRoot} from "react-dom/client";
 import * as zod from "zod";
 const root=${JSON.stringify(dirname(file))};
 const modules={"react":React,"react/jsx-runtime":jsx,"zod":zod,"@getpaseo/plugin":{defineRpc:x=>x},
 "@getpaseo/plugin/client":{useWorkspace:(_,f)=>f({directory:root}),useRpc:contract=>async input=>{
  const result=await window.rpc(contract.name,input);
  const data=contract.name==="audio.samples"?Uint8Array.fromBase64(result):result;
  return contract.output.parse(data);
 }}};
 const entry=${plugin.clientBundle}(id=>modules[id]);
 let filePanel;
 entry.default({addWorkspacePanel(){},addFilePanel(p){filePanel=p},addCommandCenterItem(){}});
 createRoot(document.getElementById("app")).render(React.createElement(filePanel.Component,{file:{path:${JSON.stringify(file)},watch:()=>()=>{}}}));
 `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: "browser",
    write: false,
  });
  const page = await browser.newPage({ viewport: { width: 1140, height: 1000 } });
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 300));
  });
  await page.exposeFunction("rpc", async (name, input) => {
    const response = await c.invokePluginRpc("speech-scope", name, input);
    return name === "audio.samples" ? Buffer.from(response).toString("base64") : response;
  });
  await page.setContent(
    '<style>body{margin:0}#app{display:flex;height:100vh}</style><div id="app"></div>',
  );
  await page.addScriptTag({ content: result.outputFiles[0].text });
  page.setDefaultTimeout(15000);
  const click = (t) => page.getByText(t, { exact: true }).first().click();
  await page.locator(".levels").first().waitFor();
  console.log("levels", await page.locator(".levels").first().innerText());
  await click("＋通道");
  await page.locator(".levels").nth(1).waitFor();
  const plot = await page.locator(".ss-plot").first().boundingBox();
  await page.mouse.move(plot.x + plot.width * 0.22, plot.y + 55);
  await page.mouse.down();
  await page.mouse.move(plot.x + plot.width * 0.37, plot.y + 55, { steps: 6 });
  await page.mouse.up();
  await click("原音量");
  await click("↻ 循环");
  await click("▶ 播放");
  await page.waitForTimeout(380);
  const before = await page.locator(".timer").innerText();
  await page.keyboard.press("b");
  await page.waitForTimeout(350);
  assert.notEqual(await page.locator(".timer").innerText(), before);
  assert.equal(await page.locator(".current .ss-label").innerText(), "B 监听");
  await page.mouse.move(0, 0);
  if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT });
  await page.keyboard.press("Space");
  await click("放大选区");
  assert.equal(await page.locator(".ss-selection").count(), 2);
  await click("下一段 ›");
  await page.locator(".levels").nth(1).waitFor();
  assert.match(await page.locator(".timer").innerText(), /00:30/);
  await page.setViewportSize({ width: 460, height: 860 });
  await page.waitForTimeout(240);
  if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT + ".small.png" });
  assert(await page.locator(".scope-app").evaluate((el) => el.scrollWidth <= el.clientWidth));
  await click("＋ 添加音轨");
  await page.locator(".ss-list").waitFor();
  await page.getByLabel("服务器路径").fill(other);
  await click("打开");
  await page.locator(".levels").nth(2).waitFor();
  await page.getByLabel("分段起点（秒）").fill("28.5");
  await click("跳转");
  await page.locator(".levels").nth(2).waitFor();
  await page.getByLabel("频率上限").selectOption("8000");
  await click("自适应");
  await click("▶ 播放");
  await page.waitForTimeout(300);
  await page.keyboard.press("c");
  await page.waitForTimeout(350);
  assert.match(await page.locator(".current .ss-meta").innerText(), /44,100 Hz/);
  assert.match(await page.locator(".timer").innerText(), /00:29/);
  await page.keyboard.press("Space");
  assert.deepEqual(errors, []);
  console.log("Paseo + Chromium passed");
} finally {
  await browser.close();
  await c.close();
  await rm(dir, { recursive: true, force: true });
}
