<p align="center">
  <img width="100%" src="https://repository-images.githubusercontent.com/1354190435/a6999f82-41f5-4cfc-a178-1936bd04d854" alt="Minimal Player · Anan Island pixel art">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Built%20with-HTML-32699a?style=flat-square&amp;labelColor=1e3553" alt="Built with · HTML">
  <img src="https://img.shields.io/badge/Playback-Local%20only-137768?style=flat-square&amp;labelColor=1e3553" alt="Playback · Local only">
</p>

<p align="center">
  <strong><a href="https://github.com/Anan-up/Minimal-Player/releases/download/v0.2/index.html">Download v0.2</a> · <a href="#user-content-guide">Guide</a> · <a href="index.html">Source</a> · <a href="LICENSE">License</a> · <a href="https://github.com/Anan-up#user-content-01-studio">Anan Island</a></strong><br>
  <sub>English · <a href="README_Simplified_Chinese.md">Simplified Chinese</a> · <a href="README_Classical_Chinese.md">Traditional Chinese</a></sub>
</p>

> **Design note** · The waveform doubles as the seek bar. Click a peak to jump straight to it, with no need to line it up against a separate timeline.

<a name="guide"></a>

# Minimal Player v0.2

Play local audio and video in a single HTML file. Your browser handles decoding and playback. **Your files stay on your device.**

[Download the player](https://github.com/Anan-up/Minimal-Player/releases/download/v0.2/index.html) · [Full project ZIP](https://github.com/Anan-up/Minimal-Player/releases/download/v0.2/Minimal-Player-v0.2.zip) · [Release notes](https://github.com/Anan-up/Minimal-Player/releases/tag/v0.2)

**[Latest changes on main](https://github.com/Anan-up/Minimal-Player/archive/refs/heads/main.zip)** · Fullscreen video now uses a slim seek bar over the picture. The controls fade out during playback. Move the pointer or tap once to bring them back. Audio and windowed playback keep the waveform.

### What's new in v0.2

- Drag the waveform to preview a timestamp. Playback jumps only when you release.
- Use keyboard shortcuts and keep playback controls available in fullscreen.
- Switch files without stacking up waveform decodes. Short peaks remain visible on narrow screens, and resizing preserves progress on long tracks.

## Quick Start

1. Save `index.html` and open it in a modern browser. If you downloaded the ZIP, extract it first. No server, build step or network connection is required.
2. Drop a file onto the play area, click the record, or use **选择文件** (Choose file) in the top right.
3. Click Play, the record or the video to start. Click again to pause.
4. Click the waveform to jump. Drag to preview a time and release to seek once.

![Minimal Player with the local file selector](player.png)

## Controls

| Action | How to use it |
| --- | --- |
| Play or pause | Space or K |
| Back or forward 5 seconds | ← or → |
| Volume | ↓ or ↑ in 5% steps, or drag the volume slider |
| Mute or restore | M or the speaker button. Muting hides the volume and boost controls. |
| Fullscreen | F toggles the player and its controls. Esc exits fullscreen. |
| Shortcut guide | Press ? or click **快捷键** |
| Speed | Choose 0.5× to 3×. The rate carries over to the next file. |
| Boost | The sliders button opens the 1× to 10× gain control and a separate limiter switch. |

Focused buttons, sliders and the speed selector keep their native keyboard actions. Use K to toggle playback while a button has focus. The player opens one local file at a time. Dropping files outside the play area leaves playback unchanged.

## Format support

Common video containers include MP4, WebM and MOV. Common audio formats include MP3, WAV, FLAC, M4A, AAC, OGG and Opus. Actual support depends on the browser and codecs. If a file fails to open, click the error message or drop a different file onto the play area.

## Playback and waveform details

- The player uses inline CSS and JavaScript and a local object URL. It revokes the previous URL when switching files. Video dimensions from the browser correct the initial MIME type or filename guess.
- The waveform shows the maximum amplitude from all channels, including the final samples. On small screens each bar keeps the highest peak in its range.
- Only one waveform decode runs at a time. A new selection replaces any queued request. The scan yields to the browser between batches. A stale result cannot replace the current waveform.
- The decoder waits for a valid duration and skips files over 256 MiB or 30 minutes. Long files and videos without audio retain a seekable timeline when their duration is known.
- Audio playback displays a live spectrum at up to about 30 frames per second. The animation stops on pause and in hidden tabs. The optional gain control uses Web Audio. The limiter starts enabled at −1 dB with a 20:1 ratio.

## Optional browser tests

The tests use Node.js and Playwright. They generate audio fixtures in memory. From the repository root, install the test tools once and run the suite.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node --test tests/player.cjs
```

To use an installed Microsoft Edge instead, set `BROWSER_CHANNEL=msedge` before running the tests and skip the Chromium installation.

## Earlier fixes

| # | Issue | Symptom |
| --- | --- | --- |
| 1 | `body` used flex centering with `height:100%` | When content exceeds the viewport, the overflow is pushed above the viewport and **cannot be scrolled to**; in short windows the brand and "+ Choose File" button become completely unreachable. Changed to `.app{margin:auto}` |
| 2 | Waveform progress passed seconds where a ratio was expected | If more than 1 second had played when decoding finished, the entire waveform was drawn as "played", and it stayed wrong while paused |
| 3 | File input didn't clear `value` | Selecting the **same file** again wouldn't fire `change`, and the UI did nothing |
| 4 | Icon out of sync after changing files during playback | `video.load()` doesn't fire `pause`, so the button stayed on the "pause" icon while it was actually paused |
| 5 | Waveform area couldn't seek when there were no peaks | The waveform area is the only progress bar; videos with no audio track or very long videos therefore **couldn't seek at all** |
| 6 | Full-track decoding of very long media hung | A 34-minute / 530MB video decoded for 75 seconds without returning; the waveform never appeared and hundreds of MB of memory were held |
| 7 | Unsupported formats left only a black screen | Previously no message at all; now the empty-state layer is reused to show the reason and suggested formats |
| 8 | Progress highlight lit the first bar at 0% | Changed the comparison from `i/n` to `(i+1)/n` (bar i covers `[i/n, (i+1)/n]`) |
| 9 | Canvas dimensions reset every frame under HiDPI | At non-integer dpr it reset 59 times per second (reallocate + clear); after rounding the comparison, 0 times |

## License

[MIT](LICENSE)
