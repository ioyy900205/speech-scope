import { createLeanHostClient } from "@getpaseo/client/node/lean";
import { execFileSync } from "node:child_process";
export async function connect() {
  const socket = execFileSync("paseo", ["status"], { encoding: "utf8" }).match(/ownerEndpoint: (.*)/)[1];
  const c = createLeanHostClient(socket, {
    clientId: "speech-scope-check-" + process.pid,
    clientType: "cli",
    reconnect: { enabled: false },
  });
  await c.connect();
  return c;
}
