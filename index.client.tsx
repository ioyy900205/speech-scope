import { messages } from "./client/i18n";
import {
  useWorkspace,
  useTranslation,
  useRpc,
  type PluginClientContext,
  type PluginWorkspacePanelProps,
  type PluginFilePanelProps,
} from "@getpaseo/plugin/client";
import { useEffect, useState } from "react";
import { extensions, openRpc, samplesRpc, measureRpc, previewRpc, chunkRpc } from "./shared/audio";
import { Studio } from "./client/studio";

function Panel(props: PluginWorkspacePanelProps | PluginFilePanelProps) {
  const root = useWorkspace(props.workspaceId, (w) => w.directory);
  const file = "file" in props ? props.file : undefined;
  const [revision, refresh] = useState(0);
  useEffect(() => file?.watch(() => refresh((v) => v + 1)), [file]);
  const { locale } = useTranslation(messages);
  const language = locale.startsWith("zh") ? "zh" : "en";
  const open = useRpc(openRpc),
    samples = useRpc(samplesRpc),
    preview = useRpc(previewRpc),
    chunk = useRpc(chunkRpc),
    measure = useRpc(measureRpc);
  if (typeof document === "undefined" || !root) return null;
  return (
    <Studio
      key={(file?.path ?? root) + revision}
      root={root}
      initial={file?.path}
      open={(input) => open({ ...input, language })}
      measure={(input) => measure({ ...input, language })}
      source={{
        host: props.host.id,
        samples: (input) => samples({ ...input, language }),
        preview: (input) => preview({ ...input, language }),
        chunk: (input) => chunk({ ...input, language }),
      }}
    />
  );
}
export default function contribute(client: PluginClientContext) {
  const panel = {
    title: messages.message("title"),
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
