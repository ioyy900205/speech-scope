import type { PluginServerContext } from "@getpaseo/plugin/server";
import { openRpc, samplesRpc, measureRpc } from "./shared/audio";
import { open, samples, localized, measure } from "./server/audio";
export default function contribute(server: PluginServerContext) {
  server.handle(openRpc, localized(open));
  server.handle(samplesRpc, localized(samples));
  server.handle(measureRpc, localized(measure));
  return () => {};
}
