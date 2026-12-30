import type { PluginServerContext } from "@getpaseo/plugin/server";
import { openRpc, samplesRpc } from "./shared/audio";
import { open, samples } from "./server/audio";
export default function contribute(server: PluginServerContext) {
  server.handle(openRpc, open);
  server.handle(samplesRpc, samples);
  return () => {};
}
