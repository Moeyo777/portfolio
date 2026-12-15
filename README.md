# Moeyo777 portfolio

My portfolio site: one project per screen, with a WebGL transition between project screenshots.

**Live:** [moeyo777.pages.dev](https://moeyo777.pages.dev)

## Projects shown

- [Wedget](https://github.com/Moeyo777/Wedget): a widget bar for the left edge of the Windows screen
- [DayFlip](https://github.com/Moeyo777/DayFlip): a browser start page shaped like a Korean tear-off calendar
- One unreleased project, shown as "?"

## Built with

- React and Vite
- GSAP for the title and panel motion
- Plain WebGL for the screenshot transition (one shader, no 3D library)
- Title fonts from [noonnu](https://noonnu.cc): Isamanru, Cafe24 Classic Type and Galmuri11

## Run it

```
npm install
npm run dev
```

`npm run build` writes the site to `dist/`.

## Deploy

Cloudflare Pages, connected to this repository:

- Framework preset: React (Vite)
- Build command: `npm run build`
- Build output directory: `dist`
- Node.js: pinned to 22 by `.node-version`
