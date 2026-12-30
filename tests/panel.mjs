import { build } from "esbuild";
import assert from "node:assert/strict";
import { dirname } from "node:path";
export async function mountPanel(c, browser, file, locale = "zh-CN", height = 1000) {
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
 import * as translations from "./node_modules/@getpaseo/plugin/dist/client/translations.js";
 const runtime=new translations.PluginTranslationRuntime({getLocale:()=>${JSON.stringify(locale)},subscribe:()=>()=>{}});

 const root=${JSON.stringify(dirname(file))};
 const modules={"react":React,"react/jsx-runtime":jsx,"zod":zod,"@getpaseo/plugin":{defineRpc:x=>x},
 "@getpaseo/plugin/client":{...translations,useWorkspace:(_,f)=>f({directory:root}),useRpc:contract=>async input=>{
  const result=await window.rpc(contract.name,input);
  const data=["audio.samples","audio.preview","audio.chunk"].includes(contract.name)?Uint8Array.fromBase64(result):result;
  return contract.output.parse(data);
 }}};
 const entry=${plugin.clientBundle}(id=>modules[id]);
 let filePanel;
 entry.default({addWorkspacePanel(){},addFilePanel(p){filePanel=p},addCommandCenterItem(){}});
 const panel=React.createElement(filePanel.Component,{host:{id:"test-host"},file:{path:${JSON.stringify(file)},watch:()=>()=>{}}});
 createRoot(document.getElementById("app")).render(React.createElement(translations.PluginTranslationProvider,{runtime},panel));
 `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: "browser",
    write: false,
  });
  const page = await browser.newPage({ viewport: { width: 1140, height } });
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
    return ["audio.samples", "audio.preview", "audio.chunk"].includes(name)
      ? Buffer.from(response).toString("base64")
      : response;
  });
  await page.setContent(
    '<style>body{margin:0}#app{display:flex;height:100vh}</style><div id="app"></div>',
  );
  await page.addScriptTag({ content: result.outputFiles[0].text });
  page.setDefaultTimeout(15000);
  return { page, errors };
}
