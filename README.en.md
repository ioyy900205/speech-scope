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
2. Up to four channels per file open automatically. Choose **Show all channels** on the first track to expand a larger array. All displayed channels start enabled. Click a speaker to mute it, or Shift-click to solo one track. Playback averages the enabled tracks. Opposite phases can cancel.
3. Click to seek or drag to select a region. Press **Space** to play or pause, **L** to loop and **A–F** to toggle the first six tracks. Use **+** and **−** to zoom, or **Esc** to reset the selection and zoom.
4. Choose **Fixed scale** to compare signal levels directly. **Auto scale** adjusts each track's display independently. **Original level** switches to peak matching for playback, targeting −6 dBFS per segment with at most 60 dB of gain. Lower your headphones first. Changing speed changes pitch.
5. Files start together at zero. Model delay is not compensated. Segments last up to 30 seconds and shorten at high sample rates. Enter a start time in seconds to inspect a passage spanning a boundary.

![Four channels of a synthetic test recording](assets/channels-en.png)

## Measurements and access

Peak, RMS and full-scale sample counts use the selection or the visible interval. Values with absolute amplitude at least 1 count as full scale. This count alone cannot establish clipping. The spectrogram uses an 8–128 ms periodic Hann window, 32 ms by default. Select a common frequency limit when comparing different sample rates.

The plugin requires `daemon.manage` and can list directories and read supported audio files accessible to the daemon account, including outside the workspace. FFprobe and FFmpeg run on the host. File information and decoded float32 samples travel over Paseo to the client for plotting and playback. The plugin does not write to recordings or send audio to an external analysis service.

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
