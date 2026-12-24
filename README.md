# SNOWDAY

An interactive digital winter playground. A little winter, whenever you need it.

SNOWDAY is a small snowy valley that lives in your browser. Walk in through the letters, then build something, throw something, or just change the weather and watch.

## What you can do

- **Build a snowman.** Roll snowballs to grow them, stack them, dress them from the shelf, and save a postcard.
- **Start a snowball fight.** Pull back like a slingshot. The targets move, and the rivals throw back.
- **Make a snow angel.** Sweep the arms and legs, stand up, then draw in the snow around it.
- **Create a snowstorm.** A weather machine for snowfall, wind, fog and time of day. The whole valley responds.
- **Explore the snow globe.** Turn it, shake it, and wait for the village to settle.

Weather, settings, your best score and your snowman are kept in local storage. There is no account and no server.

## Run it

```bash
npm install
npm run dev
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Type-check, then build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | Type-check only |

## Controls

Everything works with a mouse or a finger. On a keyboard:

| Key | Action |
| --- | --- |
| `1` to `5` | Jump to an activity |
| `Esc` | Step back |
| `M` | Sound on or off (it is always off until you ask) |
| Arrow keys, `Space` | Aim and throw snowballs |
| Arrow keys | Move the snow angel's arms and legs |
| `←` `→`, `Space` | Turn and shake the snow globe |

The motion button in the top corner turns off camera flights and drifting. It follows your system's reduced motion setting until you change it.

## How it is built

React, TypeScript, Vite, Tailwind CSS, Three.js with React Three Fiber, Framer Motion and Zustand.

There is one 3D world and it never unmounts. Each page is a camera position plus a thin layer of HTML controls, which is why moving between activities is a flight and not a page load.

```
src/
  pages/                  Landing, playground, activity shell, closing, loader
  components/
    WinterEnvironment/    Terrain, sky, forest, village, camera, shared materials
    SnowParticles/        Snowfall, bursts, cursor, frost on the lens
    Navigation/           The string of lights and the valley hotspots
    SnowmanBuilder/  SnowballFight/  SnowAngel/  WeatherSimulator/  SnowGlobe/
    AudioControls/        Sound and motion toggles
  hooks/  state/  utilities/  styles/
```

Every model, texture and sound is generated in code. There are no image, model or audio files to download. Resolution and particle counts adapt to the device.
