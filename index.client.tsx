import {
  useWorkspace,
  useRpc,
  type PluginClientContext,
  type PluginWorkspacePanelProps,
  type PluginFilePanelProps,
} from "@getpaseo/plugin/client";
import { useEffect, useState } from "react";
import { extensions, openRpc, samplesRpc } from "./shared/audio";
import { Studio } from "./client/studio";

function Panel(props: PluginWorkspacePanelProps | PluginFilePanelProps) {
  const root = useWorkspace(props.workspaceId, (w) => w.directory);
  const file = "file" in props ? props.file : undefined;
  const [revision, refresh] = useState(0);
  useEffect(() => file?.watch(() => refresh((v) => v + 1)), [file]);
  const open = useRpc(openRpc),
    samples = useRpc(samplesRpc);
  if (typeof document === "undefined" || !root) return null;
  return (
    <Studio
      key={(file?.path ?? root) + revision}
      root={root}
      initial={file?.path}
      open={open}
      samples={samples}
    />
  );
}
export default function contribute(client: PluginClientContext) {
  const panel = {
    title: "Speech Scope · 语音分析",
    icon: "AudioLines",
    minWidth: 520,
    Component: Panel,
  };
  client.addWorkspacePanel({ ...panel, id: "studio", locations: ["workspace", "explorer"] });
  client.addFilePanel({
    ...panel,
    id: "audio",
    files: { extensions: extensions.filter((ext) => ext !== "mp4" && ext !== "webm") },
  });
  client.addCommandCenterItem({
    id: "open",
    title: panel.title,
    icon: panel.icon,
    context: "workspace",
    keywords: ["音频", "语音", "频谱", "波形", "wav", "audio", "speech", "spectrogram"],
    onSelect({ workspace }) {
      client.openPanel("studio", { workspaceId: workspace.id });
    },
  });
  return () => {};
}
