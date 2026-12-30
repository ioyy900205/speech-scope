import type { PluginServerContext } from "@getpaseo/plugin/server";
import { openRpc, samplesRpc, measureRpc, previewRpc, chunkRpc } from "./shared/audio";
import { open, samples, localized, measure, preview, chunk } from "./server/audio";
export default function contribute(server: PluginServerContext) {
  server.handle(openRpc, localized(open));
  server.handle(samplesRpc, localized(samples));
  server.handle(measureRpc, localized(measure));
  server.handle(previewRpc, localized(preview));
  server.handle(chunkRpc, localized(chunk));
  return () => {};
}
