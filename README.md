# Audio Orb

A music-reactive 3D orb built with three.js. It comes in two forms that share one visualiser:

- **Web demo**: drop in a track, use your microphone, or play the built-in synthesised beat.
- **Chrome extension**: on YouTube, a button in the player controls swaps the video for the orb. It's handy for music playlists, where you don't need the picture.

**Live demo:** https://jackgill89.github.io/audio-orb/

## Install the extension (unpacked)

```sh
npm install
npm run build
```

Then open `chrome://extensions`, switch on **Developer mode**, click **Load unpacked**, and choose `dist/extension`. Open a YouTube video or playlist and click the orb button on the right of the player controls. Your choice is remembered, so the orb stays on as the playlist moves to the next track.

CI also builds the extension zip on every push (see the workflow's artifacts).

## How the extension works

- A content script finds YouTube's `<video>` and routes its audio through a Web Audio `AnalyserNode` (`createMediaElementSource`), then on to the speakers, so you hear no difference.
- The FFT is split into bass, mid and treble levels (`src/levels.js`). Those drive vertex displacement, colour and a particle halo in the shaders (`src/orb.js`).
- A transparent-to-clicks canvas is placed over the video, which is hidden with `opacity: 0` but keeps playing. YouTube's own controls, seeking and playlist behaviour are untouched.
- YouTube is a single-page app, so a light poll plus the `yt-navigate-finish` event re-attach the button and orb when the player is rebuilt.
- three.js is bundled with esbuild because Manifest V3 forbids remotely hosted code.

### Things to know

- Once an element has been wrapped by `createMediaElementSource` it stays routed through the analyser until the page reloads. Turning the orb off just hides the canvas; audio carries on normally.
- Browsers start an `AudioContext` suspended until the page has seen a user gesture, and a suspended context would silence the video. So the orb only auto-starts after you have interacted with the page. Clicking the button always works.
- Ads are visualised too.
- Only `www.youtube.com` is supported at the moment. YouTube Music has a different player structure and is a good next step.

## Develop

```sh
npm test         # unit tests for the audio-band maths
npm run build    # builds dist/demo and dist/extension
npm run dev      # builds and serves the demo
npm run icons    # regenerate the extension icons
```

Layout:

```
src/levels.js      pure FFT -> bass/mid/treble helpers (tested)
src/orb.js         the three.js orb: createOrb(canvas) -> { update, resize, dispose }
demo/              web demo (file, mic, synthesised beat)
extension/         Manifest V3 content script, styles and icons
```

## Licence

MIT
