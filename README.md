# Co-Stargaze

A browser-based sky for two people. Use Node 22.12+ and a WebGL 2 browser.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. For a second device on the same network, run `npm run dev -- --host` and open the network URL on both devices. A localhost invite only works on that computer. For remote friends, run `npm run build` and serve the contents of `dist/` at the root of a public HTTPS origin. Camera, location, motion and clipboard access generally require HTTPS or localhost. No application server or API keys are needed.

## Exploring

- Drag to pan and pinch or scroll to zoom. Tap a catalog object to inspect it and ping your friend. The crosshair in the card centers it. The side crosshair resets to the Summer Triangle.
- The initial observer is Greenwich. Tap the location to use your device coordinates. The clock uses device time. This is a full-sphere atlas, including objects below the horizon at negative altitude. No observer coordinates or camera frames are sent to the other user.
- In AR Mode, enable motion and optionally the rear camera. Compass precision, field of view and absolute north depend on the device. Drag for manual control. The Moon shows its surface map without modeling illumination phases.
- Choose Invite and create a room. Send the link or four digits to one friend. Keep the creator's tab open. The friend opens the link and presses Join Room. PeerJS Cloud handles signaling. Restricted networks can block WebRTC. No private TURN server is configured. Codes are temporary and guessable.
- Cyan marks your selection. Amber marks your friend's. Tap an edge arrow to follow. Sync View centers both telescopes. Double-tap or choose Meteor for a shared celestial path. Friends looking elsewhere may need to sync first.
- Draw connects tapped stars in order. The creator orders shared edits. Enter a name, then use the download icon for a PNG of the current sky without the camera feed. Drawings live in memory.
- Saved CelesTrak elements load immediately. The app attempts a live update on startup and hourly. Predicted positions become less reliable as elements age. Replace `public/data/visual.txt` periodically with the [visual group in three-line format](https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=tle). TLEs provide orbital state, not measured visual magnitudes.

## Assets and credits

The original asset bundle was absent. Replace the included files under `public/assets` using the same names, then restart Vite or rebuild. Inline icons are compiled from the trusted SVG files. The reticle uses outer-ring and inner-ring group IDs. Optional constellation art should fit its constellation's bounding box. Add `constellations/art_orion.svg`, `art_ursa_major.svg`, `art_cassiopeia.svg` and/or `og_preview.jpg` under the requested paths as needed.

- [The Milky Way panorama](https://www.eso.org/public/images/eso0932a/) by ESO/S. Brunier, resized and tinted in the sky shader. [ESO usage terms](https://www.eso.org/public/outreach/copyright/).
- [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/), NASA/GSFC/Arizona State University, LRO/LROC color map.
- [D3-Celestial](https://github.com/ofrohn/d3-celestial) 0.7.35 by Olaf Frohn. XHIP stars to magnitude 6 with names, constellation labels and lines. BSD license in public/data/LICENSE.
- [Lucide](https://lucide.dev/) icons and original HUD artwork. License in public/assets/icons/LICENSE.
- Positions computed with Astronomy Engine and satellite.js. [CelesTrak](https://celestrak.org/) visual group fallback from December 2026.

## Verification

Run `npm run build` and `npm run preview` to check the static build. Run `npm test` with Chrome installed for a headless mobile smoke test. Set BROWSER_CHANNEL to msedge to use Edge instead.
