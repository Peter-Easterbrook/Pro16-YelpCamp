# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Campingplatz-Portal (formerly YelpCamp): a server-rendered Express 5 + MongoDB (Mongoose) campground review portal in German and English, which doubles as a demo site for clients, using EJS views (via `ejs-mate` layouts), Passport local auth, Cloudinary image uploads, and Mapbox geocoding/maps. Plain CommonJS JavaScript with no build step, no test suite and no linter configured.

## Commands

- `npm run dev` — start the server with `node --watch` (auto-restarts on file changes), default port 3002 (`PORT` overrides). Render runs `node app.js` directly.
- `node seeds/index.js` — **wipes** the `campgrounds` collection (and the reviews belonging to it) and inserts the 20 fictional campgrounds from `seeds/samples.js` with reviews and two local test accounts. It always connects to `mongodb://localhost:27017/yelp-camp` (ignores `MONGODB_URL`).
- `npm run build` — just `npm install`; there is nothing to compile.

## Environment

Outside `NODE_ENV=production`, `app.js` loads `.env` via dotenv and forces DNS servers to 8.8.8.8/1.1.1.1 (workaround for Node c-ares on Windows — needed to resolve Atlas/Mapbox hosts). Variables used:

- `MONGODB_URL` (falls back to local `yelp-camp`; the database name and the Cloudinary folder `YelpCamp` keep the old name because existing data uses them), `SECRET` (session secret)
- `CLOUDINARY_NAME`, `CLOUDINARY_KEY`, `CLOUDINARY_SECRET`
- `MAPBOX_TOKEN` — unrestricted, server-side geocoding only; never render it into a view
- `MAPBOX_PUBLIC_TOKEN` — URL-restricted (live site + `localhost:3002`), injected into the map views. Local testing on another port will show blank maps

## Architecture

Request flow: `app.js` → router (`routes/`) → middleware chain (`middleware.js`) → controller (`controllers/`) → model (`models/`) → EJS view (`views/`, wrapped by `views/layouts/boilerplate.ejs`).

- **Language**: `utils/i18n.js` runs before every route. German is the default; `?lang=en` on any address sets the `lang` cookie and redirects back. All visible text lives in `locales/de.json` and `locales/en.json` (same keys in both) and is read with `t('key', { vars })` in views or `req.t()` in controllers. It also provides `money()` (euros), `num()`, `season()`, `monthYear()` and `json()` (for data inside `<script>`). Reviews and descriptions stay in the language they were written in. Never hardcode visible text.
- **Search**: `utils/campgroundSearch.js` reads the query string (`q`, `price`, `rating`, `region`, `fac`, `sort`, `page`) and runs one aggregation that also averages the ratings, so nothing is stored twice. Country names match in German and English. `public/javascripts/campgroundList.js` fetches the same address and swaps the results in; the form also works without JavaScript.
- **Page behaviour without libraries**: `public/javascripts/site.js` (menu, messages, scroll-snap photo gallery, card photo growing into the page photo through cross-document view transitions) and `forms.js` (validation, delete dialog, show password, photo drop zone with previews). Controls that need JavaScript carry `cp-needs-js`; pages must stay usable without it. Icons: `views/partials/icon.ejs`.
- **Favourites and comparing**: work without an account. `public/javascripts/shortlist.js` keeps favourites in the `favs` cookie (ids joined with dots; read by `utils/shortlist.js`, so `/favourites` and the hearts are rendered by the server) and the comparison (up to three) in sessionStorage. `/favourites?ids=` is a shared list, `/compare?ids=` the comparison. Call `campShortlist.sync()` after swapping cards into a page.
- **Regions and distance**: `utils/geo.js` derives the part of the world and "nearby" from the stored coordinates; nothing extra is saved.
- **Visitors and the demo**: `utils/visitors.js`. `POST /demo` creates a guest account without a password for a day, with a campground of its own; accounts made through `/register` are visitors too (`visitor: true`). What visitors add carries `onlyFor` and only they see it, so every new query for campgrounds or reviews needs `visibleTo(req.user)`. Guests and their entries are removed on logout or, once expired, when the next demo starts. Accounts from before this (no `visitor`) publish as normal.
- **Before and after**: `/about` compares screenshots in `public/images/demo` (taken with the sample data).
- **Demo enquiry**: `POST /campgrounds/:id/enquiry` only checks the form and thanks the visitor. It stores and sends nothing.
- **Optional campground details**: `facilities`, `pitches`, `seasonFrom`/`seasonTo`, `addedBy`, `website` (keys in `utils/campOptions.js`). Campgrounds from before these existed don't have them, and pages must say "not stated".
- **Styles**: `public/stylesheets/app.css` is the only stylesheet (no framework, no CSS library); classes start with `cp-`, colours are the `--cp-*` variables. Fonts (Outfit, Inter) are self-hosted in `public/fonts`. **No bold text**: weight 400 everywhere, headings stand out by font and size. **No underlines and no outlines on hover**: links have their own colour (`--cp-link`) and fade to another, card photos grow slightly. Keep `:focus-visible` outlines for keyboard users. The name beside the tent in the header and footer is real text (`views/partials/logo.ejs`, weight 300); only the tent comes from the logo files. Buttons that finish a form are on the right (`cp-actions`). The contour lines run behind every page that shows campground cards and `/about`; `cp-band--contours` is the ivory-on-blue version. Shadows are only for the phone menu, the messages and the before/after comparison. Questions before deleting use the shared dialog (`data-confirm`), not `window.confirm`. Link styles and scripts with `asset('/path')`, which adds the release for long caching.
- **Route composition**: `routes/reviews.js` is mounted at `/campgrounds/:id/reviews` and uses `Router({ mergeParams: true })` to read `:id`. Users routes are mounted at `/`.
- **Middleware order on mutating routes** matters: `isLoggedIn` → `isAuthor`/`isReviewAuthor` → `upload.array('image')` (multer must run before validation so `req.body` is populated for multipart forms) → `validateCampground`/`validateReview` → `catchAsync(controller)`.
- **Validation**: Joi schemas in `schemas.js`, extended with a custom `escapeHTML()` string rule that rejects `<` and `>` (apostrophes, quotes and `&` are allowed; views escape them, and the map popups are built from DOM text, never HTML strings). Request bodies are namespaced (`campground[title]`, `review[body]`), so schemas validate `req.body.campground` / `req.body.review`.
- **Errors**: `validateCampground` shows the form again with the typed values (`rejectForm`) instead of an error page. Async handlers are wrapped in `utils/catchAsync`; throw `ExpressError(message, status)` for expected failures. A catch-all `app.use` produces 404s and the final error handler renders `views/error.ejs`.
- **Security middleware in `app.js`**: a hand-rolled mongo-sanitize (strips `$`/`.` keys from `req.body`/`req.params`, since `express-mongo-sanitize` isn't Express 5 compatible) and a Helmet CSP with explicit allowlists. **Any new external script/style/image/font host must be added to the CSP arrays in `app.js`**, or it will be blocked in the browser. Image/media sources are pinned to the `onestep-webdev` Cloudinary account.
- **Sessions/auth**: `express-session` stored in Mongo via `connect-mongo` (`app_sessions` collection); one review per person and campground (`reviews.create`), new passwords need 8 characters (`controllers/users.js`); Passport local strategy through `passport-local-mongoose` on `models/user.js`. `res.locals.currentUser`, `success`, `error` (flash) are available in every view.
- **Image uploads**: `cloudinary/index.js` defines a custom multer storage engine (`CloudinaryStorage`) that streams to Cloudinary and exposes `path` (secure URL) and `filename` (public_id) on `req.files`. Deleting images on edit uses the `deleteImages[]` form field (restricted to that campground's own images). Requests rejected after multer has run must call `deleteUploads(req.files)` so uploads aren't orphaned on Cloudinary.
- **Maps**: campgrounds store GeoJSON `geometry` (Point) from Mapbox forward geocoding at create/update time. If the location field holds a coordinate pair (`utils/parseCoordinates.js`: either order, bare numbers default to lat,lng, N/S/E/W letters override), that exact point is used and the stored `location` text is replaced by the reverse-geocoded place name. The new/edit forms preview the result live via `GET /campgrounds/locate?q=` (same `geocode()` as saving; `public/javascripts/locationPreview.js`), with a "Swap order" button for ambiguous pairs. Views set `locals.usesMap = true` to load Mapbox. The public token is restricted to our address, so the `Referrer-Policy` in `app.js` must keep sending the origin; with Helmet's default `no-referrer` Mapbox refuses uncached tiles (403) and maps stay partly or fully blank. `public/javascripts/maps.js` puts the names in the page's language itself, and fades every map in once its first tiles are there. Every new map must call `campMap.prepare()`. The globe (`views/partials/globe.ejs`, `public/javascripts/globe.js`) is on the start page and beside the list, gets GeoJSON features from `toFeatures()` and starts only once visible, as each map load counts towards the Mapbox quota. Pages must receive only the fields they show, never whole populated documents: those contain users' email addresses.
- **Cascade delete**: a `findOneAndDelete` post-hook on `Campground` deletes its reviews — so deletes must go through `findByIdAndDelete`/`findOneAndDelete` to trigger it.

## Deployment / maintenance

- Hosted on Render. The Node version (25.x) is set in Render's environment, not in the repo — don't add `.nvmrc`/`engines` pins.
- Dependabot (`.github/dependabot.yml`) opens one weekly grouped PR for minor/patch bumps; major bumps arrive as individual PRs.
