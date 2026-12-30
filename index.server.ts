import type { PluginServerContext } from "@getpaseo/plugin/server";
import { openRpc, samplesRpc } from "./shared/audio";
import { open, samples, localized } from "./server/audio";
export default function contribute(server: PluginServerContext) {
  server.handle(openRpc, localized(open));
  server.handle(samplesRpc, localized(samples));
  return () => {};
}
