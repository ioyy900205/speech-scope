Speech Scope lets you listen to the same moment in a noisy recording, an enhanced output and a clean reference. Open audio from Explorer or the Speech Scope workspace panel. Drag across a waveform or spectrogram to select a phrase, loop it, then Shift-click a speaker button to hear one track on its own.

Each file opens with up to four channels visible and enabled. Expand the first track to show all channels. Enabled tracks play together with equal weights. Use a shared level scale to compare amplitudes, or scale each display independently to inspect quiet sounds. Peak and RMS readings always use the original samples.

Drag to select speech in a multichannel file to see which channel arrives first and which has the most energy. Open **Channel details** for relative delay, phase at a chosen frequency and RMS. The host compares all original channels, including muted and hidden ones.

## Requirements and access

Use Paseo 0.23.0 or later on desktop or web with a Linux or macOS daemon. The host needs `ffmpeg` and `ffprobe` on its PATH. No additional account, API key or port is needed. Native mobile views are unsupported.

The plugin requires `daemon.manage`. It can list directories and read supported recordings wherever the daemon account has access, including outside the workspace. The host runs FFprobe and FFmpeg locally and sends file metadata and decoded samples to the connected client through Paseo. The plugin does not modify audio, send it to an AI provider or contact a separate service.

## Playback limits

Files align at time zero. Model latency is not corrected automatically. Playback and loops stay within a segment of up to 30 seconds, shorter at high sample rates. Enter a start time to inspect a phrase across a segment boundary.
