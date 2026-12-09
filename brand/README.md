# brand/: the product's mark and your agency's logo

- `mark-24.svg`: the Jar, the full form, for 24 px and up (a black line #141414, a yellow crescent #F2B33D inside).
- `mark-16.svg`: the Jar, the small form, for 16 px (the jar filled, the moon a full disc, nothing under 2 px).
- The word beside the mark is the product's name in Inter, weight 650.

The screens draw the mark through `public/app/_kit/brand.js` (the same two drawings); the files here are the source.

## Your own name, logo and colour

1. Put your logo file in this folder (an `.svg`, `.png` or `.webp`), for example `brand/my-agency-logo.svg`.
2. In `moonshine.settings.yaml`, under `product:`, set `name:` (your agency's name), `logo:` (the file's path, for
   example `logo: brand/my-agency-logo.svg`) and `colour:` (a colour as `#` and six hex digits).
3. Check the file: `node server/settings/check.mjs`.
4. Restart to apply (npm run up). The settings are read once, at the start.

The name is the page title and stands beside the logo on every screen; the colour is the screens' accent; with no
logo set, the screens show the Jar.
