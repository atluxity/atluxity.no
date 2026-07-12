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

## Deployment notes

This is a static site. Deploy the repository root as the web root; there is no build step and no server-side runtime.

For local preview:

```sh
python3 -m http.server 8000
```

Then open `http://127.0.0.1:8000/`.

Deployment requirements:

- Serve `index.html`, `experience.html`, `now.html`, `404.html`, and the metadata files from the site root.
- Serve the `assets/` directory and `favicon.ico` unchanged.
- Serve `.well-known/security.txt` from `https://atluxity.no/.well-known/security.txt`.
- Configure `404.html` as the not-found page and make sure missing URLs return HTTP 404, not HTTP 200.
- Preserve clean URLs exactly as written in `sitemap.xml`; the site currently uses explicit `.html` page URLs.
- Keep all assets local. Do not add third-party analytics, fonts, scripts, iframes, or hotlinked profile images.

Headers:

- `_headers` contains Netlify-style security and privacy headers. Static hosts that support this format should use it directly.
- If the host does not support `_headers`, configure equivalent headers in the web server or CDN:
  - `Content-Security-Policy` should restrict scripts, styles, images, and connections to `self` as defined in `_headers`.
  - `Referrer-Policy` should be `no-referrer`.
  - `X-Content-Type-Options` should be `nosniff`.
  - `Permissions-Policy` should disable unused browser features.
- Ensure these text files are served as `text/plain; charset=utf-8`: `.well-known/security.txt`, `llms.txt`, and `humans.txt`.
- Serve `hans-petter-fjeld.vcf` as `text/vcard; charset=utf-8`.

DNS and canonical URL:

- The canonical public origin is `https://atluxity.no/`.
- Redirect `http://` to `https://`.
- Redirect any secondary hostnames, such as `www.atluxity.no`, to the canonical origin if they are enabled.
- Update `sitemap.xml`, `person.json`, `site.webmanifest`, and `_headers` if the canonical origin changes.

Post-deploy checks:

```sh
curl -I https://atluxity.no/
curl -I https://atluxity.no/does-not-exist
curl -I https://atluxity.no/.well-known/security.txt
curl -I https://atluxity.no/hans-petter-fjeld.vcf
```

Expected results:

- `/` returns `200`.
- A missing URL returns `404`.
- `.well-known/security.txt` is reachable and has a plain text content type.
- The vCard is reachable and has a vCard content type.
- The CSP does not block local CSS, local JavaScript, local images, or the optional hextrail canvas.
