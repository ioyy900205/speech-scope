Speech Scope lets you listen to the same moment in a noisy recording, an enhanced output and a clean reference. Open audio from Explorer or the Speech Scope workspace panel. Drag across a waveform or spectrogram to select a phrase, loop it, then Shift-click a speaker button to hear one track on its own.

Each file opens with up to four channels visible and enabled. Expand the recording beside its file name to show all channels. Enabled tracks play together with equal weights. Fixed scale shows original levels. Linked auto keeps the relative amplitudes intact while scaling all displayed tracks together. Per-track scaling helps inspect quiet sounds. Peak and RMS readings always use the original samples.

Drag to select speech in a multichannel file to see which channel arrives first and which has the most energy. Adjust the selection edges on the shared ruler. Open **Channel details** (or **Details** on narrow panels) for relative delay, phase at a chosen frequency and RMS. The host compares all original channels, including muted and hidden ones.

Longer segments open with a preview. Drag to select a phrase or zoom with Ctrl and the mouse wheel (Command also works on Mac). Speech Scope loads the selection and visible interval first. **Segment loaded** shows how much audio has arrived. **Full detail** shows how much of the current view has been drawn from the original samples. A mint line under each plot marks the regions already at full detail.

## Requirements and access

Use Paseo 0.23.0 or later on desktop or web with a Linux or macOS daemon. The host needs `ffmpeg` and `ffprobe` on its PATH. No additional account, API key or port is needed. Native mobile views are unsupported.

The plugin requires `daemon.manage`. It can list directories and read supported recordings wherever the daemon account has access, including outside the workspace. The host reads common PCM and float WAV files directly and uses FFprobe and FFmpeg for other formats and channel analysis. It sends metadata, previews, decoded samples and measurements to the connected client through Paseo. The host and client each cache up to 64 MiB of samples in memory. The plugin does not modify audio, send it to an AI provider or contact a separate service.

## Playback limits

Files align at time zero. Model latency is not corrected automatically. Playback and loops stay within a segment of up to 30 seconds, shorter at high sample rates. Enter a start time to inspect a phrase across a segment boundary.
