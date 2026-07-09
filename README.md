# atluxity.no

A small static personal website for Hans-Petter Fjeld / Atluxity.

## Goals

- Accessible semantic HTML.
- Local assets only.
- No cookies, analytics, or third-party embeds.
- Works without JavaScript.
- Optional canvas background that respects reduced-motion preferences.

## Files

- `index.html` - the homepage content.
- `experience.html` - the public experience timeline.
- `now.html` - a short current-focus page.
- `404.html` - custom not-found page.
- `styles.css` - layout, typography, color, and responsive styles.
- `assets/profile.png` - local profile image sourced from the user's Gravatar.
- `assets/og-image.png`, favicon files, and `site.webmanifest` - local social preview and icon assets.
- `hextrail.js` - optional clean-room canvas background inspired by XScreenSaver Hex Trail.
- `robots.txt`, `sitemap.xml`, `humans.txt`, `llms.txt`, `person.json`, `hans-petter-fjeld.vcf` - public metadata.
- `.well-known/security.txt` - vulnerability reporting contact metadata.

Open `index.html` directly in a browser, or serve the directory with any static file server.

## Deployment notes

- `_headers` contains security/privacy headers for static hosts that support Netlify-style header files.
- Ensure `404.html` is configured as the not-found page so missing URLs return HTTP 404, not HTTP 200.
