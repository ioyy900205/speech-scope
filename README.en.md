# <img src="assets/icon.png" width="36" alt=""> Speech Scope

English · [简体中文](README.md)

Review speech experiments in Paseo. Open a mixture, an enhanced recording and a reference on the same timeline. Loop a word, compare its spectrogram across tracks and listen for noise or missing consonants.

![Noisy speech and its reference with a shared selection](assets/compare-en.png)

## Install from GitHub

Run these commands on the Paseo daemon host after reviewing the plugin source. Use Paseo 0.23.0 or later with `ffmpeg` and `ffprobe` on the host PATH.

```bash
paseo plugin install git:ioyy900205/speech-scope
paseo plugin ls speech-scope
```

Once the plugin is running, open a recording in Explorer or search the workspace command center for **Speech Scope**. Desktop and web clients support the panel. The interface follows Paseo's language setting, with English and Simplified Chinese available.

## Compare recordings

1. Use **Add track** to open a host file or browse a directory. Relative paths start at the workspace root. WAV, FLAC, MP3, M4A, AAC, Ogg, Opus and AIFF are among the supported formats. For interleaved raw PCM, specify the encoding, sample rate and channel count.
2. Up to four channels per file open automatically. Choose **Show all channels** beside the file name to expand a larger array. All displayed channels start enabled. Click a speaker to mute it, or Shift-click to solo one track. Playback averages the enabled tracks. Opposite phases can cancel.
3. Click to seek or drag to select a region. Drag either edge on the shared ruler or click the time interval to enter start and end times in seconds within the current segment. Press **Space** to play or pause, **L** to loop and **A–F** to toggle the first six tracks. Use **+** and **−** to zoom, or **Esc** to reset the selection and zoom.
4. **Fixed scale** shows raw levels by default. **Linked auto** uses the highest peak across all displayed tracks in this segment, including muted tracks, to apply one common display gain. **Per track** adjusts each track independently. Both automatic modes target −1 dBFS with a maximum boost of 60 dB. Use **Display settings** for window length, frequency limit, dynamic range and track height. On narrow panels, click the speed button to adjust playback volume. **Original level** switches to peak matching for playback, targeting −6 dBFS per segment with at most 60 dB of gain. Lower your headphones first. Changing speed changes pitch.
5. Files start together at zero. Model delay is not compensated. Segments last up to 30 seconds and shorten at high sample rates. Enter a start time in seconds to inspect a passage spanning a boundary.

## Preview and sample accuracy

Segments over 48,000 samples per track show a low-resolution waveform and spectrogram first. Drag to select or zoom immediately. The selection loads first, followed by the visible interval. Short segments load directly.

The two progress indicators at the top average the displayed tracks, including muted tracks. Tracks that ended before this segment are excluded.

- **Segment loaded** shows how much of the current segment has arrived as decoded samples.
- **Full detail** shows how much of the visible interval has been drawn from those samples. A mint line beneath each plot marks the completed regions. The rest stays in preview until enough samples arrive, including neighbouring samples for each spectral window.
- **View complete 4/4** means all four tracks have finished drawing in the current view. A zoomed interval may reach 100% while the rest of the segment is still loading. Zooming or changing display settings updates the drawing progress.

Playback, level readings, numeric hover values and channel analysis use decoded samples. Pressing Play early queues playback until all enabled tracks have the selection, or the entire segment if nothing is selected. Press **Cancel play** to cancel pending playback while loading continues.

The host can read common 16-bit PCM and 32-bit float WAV files directly. FFmpeg handles other formats and unsupported WAV layouts. Blocks travel as signed 16-bit PCM only when every decoded sample can be restored exactly. Other blocks use float32. Client and host each cache up to 64 MiB of samples in memory, keyed by file revision, channel, segment and decoding settings. The plugin does not write this cache to disk.

## Inspect the same instant across tracks

Hover over a waveform, spectrogram or the shared ruler to show a cyan time guide on every displayed track. The active track adds a horizontal guide and local readings. The white line marks playback position. Hold **Ctrl** (or **⌘** on Mac) and scroll up to zoom in or down to zoom out. Trackpad pinch gestures also zoom around the pointer. Use the slider at the left of the ruler to pan, or **Fit segment** to restore the view without clearing the selection. Unmodified scrolling moves through the tracks.

## Compare arrival times and energy

Drag across at least 0.1 s of clear speech in a multichannel recording. The summary shows the earliest channel and the one with the highest energy. The right column aligns readings with the tracks. The delay bars share a zero line and scale to the largest absolute delay, with positive leads to the right. Energy bars span −60 to 0 dB relative to the maximum. Hide the column in **Display settings** to give the plots more space. Narrow panels show timing and RMS below the speaker switches and keep zoom controls in **Display settings**. Open **Channel details** (**Details** on narrow panels) to inspect all channels, including hidden ones. Drag on another recording or use the file selector to change the source. The host analyzes every original channel in that file, including muted and hidden channels, and returns statistics. Mixing, gain and display settings have no effect.

- **Lead and lag** are relative to CH 1 by default. Positive means earlier. In the example, CH 3 leads by 8 samples at 16 kHz, or 0.50 ms. Coherence-weighted GCC-PHAT estimates broadband arrival from windowed cross-spectra. Change the reference or the search range (default ±5 ms) as needed. Short selections can reduce the effective range. Channels within half a sample of the earliest estimate tie.
- **Phase** is the cross-spectrum angle relative to the reference at the nearest available FFT bin. The angle wraps at ±180°, so ordering angles at one frequency cannot establish broadband arrival order. Weak or incoherent bins show a dash. An inverted label indicates a negative correlation peak.
- **Energy** sums squared samples over the selection. The largest RMS corresponds to the largest energy for equal lengths. Δ dB is relative to that maximum. Channels within 0.05 dB of the maximum tie. A large instantaneous peak alone does not establish which channel has the most energy.
- **Uncertain estimates** can result from short, silent, narrowband or weakly correlated signals, competing peaks or a peak at the search limit. Only reliable pairs contribute to the ranking. Try one speaker and a clear reference. Reflections, microphone gain, noise and processing delays can complicate interpretation.

![Synthetic array with CH 3 arriving first and CH 2 carrying the most energy](assets/channels-en.png)

## Measurements and access

Peak, RMS and full-scale sample counts use the selection or the visible interval. Values with absolute amplitude at least 1 count as full scale. This count alone cannot establish clipping. The spectrogram uses an 8–128 ms periodic Hann window, 32 ms by default. Select a common frequency limit when comparing different sample rates.

The plugin requires `daemon.manage` and can list directories and read supported audio files accessible to the daemon account, including outside the workspace. FFprobe and FFmpeg run on the host. File information, previews and decoded samples travel over Paseo to the client for plotting and playback. The plugin does not write to recordings or send audio to an external analysis service.

## Develop locally

Use Node 24, npm and a running local Paseo daemon. For a directory installation, run the following in the cloned repository.

```bash
npm ci
paseo plugin install "$PWD"
npm run typecheck
npm test
CHROME=/path/to/chromium npm run test:browser
```

After editing the code, run `paseo plugin reload speech-scope`. The browser test mounts the installed client bundle in Chromium with a simulated panel host and calls the real daemon. Run `CHROME=/path/to/chromium npm run screenshots` with a Flite-enabled FFmpeg build to regenerate the icon and localized images using synthetic speech.
