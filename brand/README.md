# brand/: the product's mark and your agency's logo

- `moonshine.svg`: the logo file: the mark, then the word "Moonshine", in black.
- `mark-24.svg` and `mark-16.svg`: the mark alone (the first shape of the logo file) in a square box, for 24 px and up and for 16 px.
- `lockup.svg`: the mark and the word, in a box cut to the drawing, for a page head or a document.
- On a dark picture the same shapes are drawn in white.
- In the app the word beside the mark is the product's name from the settings, in Inter, weight 650.

The screens draw the mark through `public/app/_kit/brand.ts` (the same drawing); the files here are the source.

## Your own name, logo and colour

1. Put your logo file in this folder (an `.svg`, `.png` or `.webp`), for example `brand/my-agency-logo.svg`.
2. In `moonshine.settings.yaml`, under `product:`, set `name:` (your agency's name), `logo:` (the file's path, for
   example `logo: brand/my-agency-logo.svg`) and `colour:` (a colour as `#` and six hex digits).
3. Check the file: `node server/settings/check.ts`.
4. Restart to apply (pnpm run up). The settings are read once, at the start.

The name is the page title and stands beside the logo on every screen; the colour is the screens' accent; with no
logo set, the screens show the product's own mark.
The charts (funnels, bars, legend dots) draw in their own colour, `chart:` under `product:` (`#` and six hex digits; unset: `#0078d7`).
