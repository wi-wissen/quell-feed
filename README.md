# Quell Feed

> **Quell the noise.**

An offline-first RSS reader and bookmark keeper for Android (iOS prepared). No trackers and
no account needed — everything lives on the device. Two optional parts go with it:

- a **[server](apps/server/README.md)** you run yourself, which keeps all devices in sync,
  offers one AI key to everyone on it and serves the app as a website;
- a **[browser extension](apps/extension/README.md)** for Firefox and Chrome, which saves
  the page you are looking at.

The name carries two meanings, both intended: the German **Quelle** — the source you
subscribe to; and the English **to quell** — to put the noise down.

- **App ID:** `de.quellfeed` · **Domain:** quellfeed.de
- **Store listing:** "Quell Feed – RSS und Lesezeichen" · **Launcher:** "Quell Feed"

## Built with AI

This app was written with **Claude** (Anthropic), working from the author's direction and
review. That is stated plainly here rather than buried, because you deserve to know what
you are installing and reading the code of. Every architectural decision in this file was
made deliberately and is defended in the code comments; where something is unverified, the
code says so instead of pretending.

## Stack

| Layer | Technology |
|---|---|
| UI | Vue 3 (**Options API**, no TypeScript) + Vue Router + Pinia, styled with [Tailwind CSS](https://tailwindcss.com) v4 |
| Native shell | Capacitor v8 (Android; minSdk 26, target 36 · iOS 15) |
| Icons | [Tabler Icons](https://tabler.io/icons), inlined as SVG |
| i18n | vue-i18n (de/en, picked from `navigator.language`) |
| HTTP (native) | `CapacitorHttp` — no CORS to fight |
| HTTP (dev web) | same-origin proxy as Vite middleware |
| Feed parsing | own `DOMParser`-based parser (RSS + Atom) |
| Article extraction | `@mozilla/readability` + `dompurify` |
| Persistence | `@capacitor/filesystem` (articles), `@capacitor/preferences` (feeds, settings), `@aparajita/capacitor-secure-storage` (keys, passwords) |
| Tests | Vitest (jsdom) |

## Getting started

```bash
npm install
npm run dev      # Vite, dev proxy included — one single process
npm test         # Vitest (watch); npm run test:run for a single run
npm run lint     # ESLint
npm run format   # Prettier
npm run build    # production build into apps/mobile/dist/

npm run build:web && npm run test:server             # needs more, see apps/server
npm run build:extension && npm run test:extension    # see apps/extension

cd apps/mobile
npx cap sync android
cd android && ./gradlew assembleDebug
```

Vite picks its own free port, and that is fine: the dev proxy runs as **middleware inside
the Vite server**, so it is same-origin by construction. A different port changes nothing.

## The dev proxy

In a browser, CORS blocks fetching foreign feeds and article pages. Natively it does not —
everything goes through `CapacitorHttp`. So the dev web build has proxy middleware in
[vite.config.mjs](apps/mobile/vite.config.mjs):

```
GET /__proxy?url=https%3A%2F%2Fexample.com%2Ffeed     # feeds and articles
    /__dav?url=…                                      # WebDAV, forwards PUT bodies and ETags
```

[`http.js`](apps/mobile/src/utils/http.js) decides: `import.meta.env.DEV` → proxy. Otherwise it
depends on where the build runs ([`target.js`](apps/mobile/src/utils/target.js), set by the Vite
mode): the native apps use `CapacitorHttp`, the website asks its server to fetch the page, the
extension fetches itself after the browser has asked its user.

> **History.** This used to be `cors-anywhere` as a separate process on port 8080, with an
> origin whitelist pinned to `localhost:5173`. Whenever either port was taken (Docker and
> WSL like both), the proxy died silently and *every* feed search failed. The middleware
> has neither a port of its own nor a whitelist, so it cannot break that way.

## Icons

All icons, in the app and in the extension, are [Tabler Icons](https://tabler.io/icons) and
come from one list: [`icons.js`](packages/core/src/icons.js). [`AppIcon.vue`](apps/mobile/src/components/AppIcon.vue)
draws them inline, so nothing is loaded from the network. `tests/icons.test.js` fails the build
if a name is used that the list does not know.

## Navigation

Three tabs: **reading list** (where the app opens), **feeds**, **settings**. Favorites,
quotes and archive are lines of their own in a wide window; on a phone the title of the reading
list opens them. The app looks the same
everywhere and behaves like the device it is on: a tab bar at the bottom on a phone, a list on
the left in a window from 960 px, the system's own font, back gesture and back button.

There is no UI framework. [`components/ui`](apps/mobile/src/components/ui) holds the few parts
every page is made of, on top of what the browser already does: menus, sheets and questions are
one [`AppDialog`](apps/mobile/src/components/ui/AppDialog.vue), a native `<dialog>` that is a sheet
on a phone and opens beside its button in a window. Pages open them with `openMenu()`,
`askUser()` and `showToast()` from [`ui.js`](apps/mobile/src/utils/ui.js). The routes are in
[`router.js`](apps/mobile/src/router.js); each has a `depth`, which tells
[`PageStack`](apps/mobile/src/components/ui/PageStack.vue) the direction to slide in, and a `parent`,
where "back" leads when a page was opened by its address.

Archiving, from a card or from the article, shows an undo toast
([`archiveUndo.js`](apps/mobile/src/utils/archiveUndo.js)).

## Adding feeds and links

**Add** is at the top right of both lists and opens [one page](apps/mobile/src/pages/AddPage.vue) with
a switch between saving links and subscribing to a feed. Long-pressing or right-clicking an
article card opens every quick action it has, for anyone who does not know the card can be
swiped.

**Subscribing** ([AddFeed](apps/mobile/src/components/AddFeed.vue)) takes any URL and
`discoverFeeds()` looks, in order: is this already a feed → `<link rel="alternate">` in the
HTML → known paths (`/feed`, `/rss`, `/atom.xml`, …). The HTML is parsed with `DOMParser`,
not a regex — spektrum.de writes `type=application/rss+xml` **without quotes**, and a regex
that expected them found nothing.

**Saving a link** ([AddLinks](apps/mobile/src/components/AddLinks.vue)) keeps a single article without
subscribing to the site. Such articles have `feedId: null`, are saved by definition, and
appear **only** on the reading list — never in the Feeds tab. Since no feed can bring them back,
unsaving one *deletes* it.

## Sharing into the app (Android)

Quell Feed registers for `ACTION_SEND` / `text/plain`. What arrives is rarely a bare URL —
Chrome sends "Page title https://example.com/article" — so the text is mined for a URL.

A shared **article** is saved silently, confirmed with a **native** toast (a
toast of the app lives in the WebView and would die with it) and the app puts itself back in the
background: you never wanted to leave the browser. A shared **feed** — a bare domain, or a
`/feed`, `/rss`, `.xml` path — opens the subscribe screen, because that is a decision.

The native half is [`ShareIntentPlugin.java`](apps/mobile/android/app/src/main/java/de/quellfeed/ShareIntentPlugin.java),
written by hand: Capacitor's `BridgeActivity.onNewIntent()` never calls `setIntent()`, so
any plugin reading the activity's intent keeps seeing the original launch intent and
concludes nothing was shared. The plugin repairs that, and **consumes** the intent when it
hands the text over, so a later resume cannot re-save the same link.

## Reading: font, size, width, theme

The reading view renders in a sandboxed iframe with no JavaScript. Font, font size
(five steps, 100 % exactly in the middle), line width (in `ch`, so the column grows with
the font) and colour theme are all configurable.

A trap that is solved here and easy to reintroduce: the iframe is a **`srcdoc`**, so its
document URL is `about:srcdoc` — and **`'self'` cannot be resolved against that**. A CSP of
`font-src 'self'` therefore blocks *our own* bundled fonts: the `@font-face` rule applies, the
family changes, but the woff2 never loads and the text silently falls back. The CSP names our
origin explicitly.

## Reading aloud

The reading view speaks the article through the **OS speech engine**, skipping images and
captions. The currently spoken paragraph is highlighted and scrolls into view; tapping a
paragraph continues from there.

The plugin has **no pause/resume** — only `speak()` and `stop()`. Pause is built on the
`onRangeStart` event (character offsets into the string we handed over): we remember the
offset, stop, and on resume speak the remainder of that paragraph. Long gaps between
paragraphs came from two things, both fixed: blank lines in the extracted text (which the
engine renders as a long silence), and the plugin's default `QUEUE_FLUSH`, which restarts
the engine at every utterance boundary. The first utterance flushes, every following one is
queued with `QUEUE_ADD`, with one chunk always preloaded.

## AI (bring your own key, or your server's)

There is **no shipped API key** — anything in the bundle is extractable, native app or not. So
the user brings their own, or signs in to a Quell Feed server whose operator provides one ([`ai.js`](packages/core/src/ai.js), OpenAI-compatible
`/chat/completions`):

| Preset | Base URL |
|---|---|
| OpenRouter | `https://openrouter.ai/api/v1` |
| OpenAI | `https://api.openai.com/v1` |
| Custom | anything — Ollama, LM Studio, Groq … |

Summaries sit collapsed above the article; translation is a button in the article toolbar.
Long articles are **chunked, not truncated** — a truncated translation hands the reader an
article that stops mid-sentence.

The key goes only to the chosen provider and appears in **no** log line and **no** error
message. There are regression tests for exactly that.

## Sync

Four targets, all of them direct between the device and a server the **user** chose.

**Quell Feed's own server** ([`serverSync.js`](packages/core/src/serverSync.js)) is the most
complete one: feeds and articles in both directions, row by row, a few seconds after every
change, plus the pages the browser extension has saved.

**WebDAV** ([`sync.js`](apps/mobile/src/utils/sync.js)) carries the same: feeds *and* articles, both
directions, deletions included, in **one JSON file** in our own format. Two constraints
shape it:

- **`CapacitorHttp` cannot do `PROPFIND` on Android.** `HttpURLConnection` only allows the
  standard methods and throws `ProtocolException` otherwise. So the sync uses **GET and PUT
  only** — no PROPFIND, no MKCOL (which is why the folder must already exist).
- **Conflicts via `ETag` / `If-Match`** (HTTP 412), verified against sabre/dav
  (Nextcloud, ownCloud). Synology and mailbox.org are unverified, so there is a
  content-based fallback.

Both use the same merge ([`syncState.js`](packages/core/src/syncState.js)). Identity is the **URL**, never the local `id` (a `crypto.randomUUID()`, different on every
device). Deletions leave tombstones. `cachedHtml` is never synced — it is a cache, can be
megabytes, and is locally rebuildable.

**Highlights** ([`highlights.js`](packages/core/src/highlights.js)) are marked passages, some with
a note. They live in their article and sync through the server and WebDAV, each on its own: two
devices can mark the same article at the same time. They do not go to Instapaper, Karakeep or
Linkwarden.

The server and Instapaper sync by themselves, WebDAV whenever the app starts. Pulling down the reading
list asks all connected services at once, KaraKeep and Linkwarden included, and loads texts that are
still missing.

**Setup by QR code** ([`setupLink.js`](packages/core/src/setupLink.js)): quellfeed.de/setup turns the AI key
and the logins of the server, WebDAV, Instapaper, KaraKeep and Linkwarden into a QR code, inside the browser. The
app reads it with its own scanner ([`QrScanner.vue`](apps/mobile/src/components/QrScanner.vue), [jsQR](https://github.com/cozmo/jsQR) on the
pictures of the camera, nothing native) or is opened by the camera app, shows what would change and asks before it applies anything.

**Instapaper** ([`instapaper.js`](apps/mobile/src/utils/instapaper.js)) carries the reading list,
the archive and the favorites, both directions, deletions included. It stamps no time on a
change, so the app remembers what Instapaper looked like after the last sync and compares both
sides with that. People connect it with an access token of their own, or, if the build was given
an application (see [Releases](#releases)), by signing in there.

**KaraKeep** and **Linkwarden** are bookmark services: the server holds the truth, and only
saved articles travel. Both were tested against live servers, which corrected several
assumptions that would have destroyed data — the details are in the code comments, because
that is where the next person will need them. Two things worth knowing up front:

- KaraKeep's `POST /bookmarks` dedupes **only on a byte-identical URL**, and then it is a
  **pure no-op**: title, note and flags are all discarded. Only a PATCH ever changes an
  existing bookmark.
- Linkwarden's `collection: { name }` is an **unconditional CREATE**, not find-or-create —
  twenty syncs would leave twenty identical collections. And it can store **no publication
  date** and has **no read state** at all; the settings page says so up front rather than
  letting you discover it after 300 articles.

## Logged-in sites (paywalls)

If you subscribe to a newspaper, you can log in to it inside the app's own browser and then
read the full article. Your credentials go to the newspaper's own login page and **never
leave the device** — we never see them, and there is nowhere for them to go.

It works because Capacitor installs `CapacitorCookies` as the global `java.net.CookieHandler`,
delegating to Android's `CookieManager`. Cookies set in the in-app WebView therefore reach
`CapacitorHttp` automatically, HttpOnly ones included. (Chrome Custom Tabs would **not**
share that jar — which is why the in-app browser is a WebView.)

## Import and export

OPML for the **feeds**. Individually saved articles (`feedId: null`) go out and come in as
**Netscape bookmarks** — the format every browser reads and writes.

## Favicons

From the site itself: `https://<host>/favicon.ico`, and whatever the page declared in
`<link rel="icon">` when we had its HTML in hand anyway. Never fetched just for an icon.

This used to be Google's `s2/favicons`, which meant that merely scrolling the feed list told
Google which sites you read — the one place the "nothing leaves your device" promise was
quietly broken. `icons.duckduckgo.com` is kept as a **fallback** for the few hosts that keep
no favicon of their own: it answers a plain 404 where Google hands back a generic globe that
looks like a real icon and is worse than nothing.

## Local data model

```
feeds[]     id, url, title, favicon, lastFetched, updatedAt
articles[]  id, feedId, source?, url, title, description, image,
            isRead, isSaved, isArchived, isFavorite, highlights?, publishedAt, savedAt?, updatedAt,
            cachedHtml?
tombstones  deletions, so a sync cannot resurrect what you removed
settings    language, theme, reading{font,size,width},
            ai, server, speech, webdav, instapaper, karakeep, linkwarden, paywall
```

`source` is only set on link articles; for feed articles the feed title is the source name.
`savedAt` is when an article was put on the reading list, and what the list is sorted by.
`cachedHtml` exists only for saved articles and is what makes them readable offline.

### Where it lives

| What | Where | Why |
|---|---|---|
| Articles | `quell/articles.json` in the app's files dir, **without** `cachedHtml` | Small; rewritten on every change |
| Offline copies | `quell/html/<id>.html`, one per article | Written only when they change; excluded from cloud backup |
| Feeds, settings, tombstones | `@capacitor/preferences` | Small key/value data — what it is made for |
| API keys, passwords | Android Keystore / iOS Keychain | Never in the settings blob, never in a backup |

The articles used to be a single Preferences entry — SharedPreferences on Android, read and
rewritten as a whole on every tap, offline HTML included. [`articleStorage.js`](apps/mobile/src/utils/articleStorage.js)
moves an old entry over on first start. Saves are serialised and collapse, so a burst of taps
causes one or two writes.

**Retention.** Unsaved feed articles older than 60 days are pruned after each refresh
([`retention.js`](packages/core/src/retention.js)), unless the feed still carries them — otherwise
they would return as "new". Saved, archived and link articles are never pruned. The WebDAV
merge applies the same rule, so the shared file shrinks too.

## Reading a page

[`articleParser.js`](apps/mobile/src/utils/articleParser.js) turns a web page into an article:

1. Pictures become plain ([`articleImages.js`](apps/mobile/src/utils/articleImages.js)): from
   `<noscript>`, lazy attributes, `srcset`, `<picture>` and elements like `<a-img>`. Datawrapper
   charts come as a picture, YouTube videos as a link.
2. Clutter goes: newsletter boxes, comments, cards for other articles.
3. The text comes from the domain config's container, else from Readability, else from
   `<article>`, `<main>` or `<body>`.
4. Pictures that got lost on the way go back to their place, with their captions, as does the
   lead paragraph. The same picture in two sizes appears once.
5. Always DOMPurify, then the reading view: a sandboxed iframe without JavaScript.

An article that opens with its own headline shows that one, otherwise the stored title
([`headline.js`](apps/mobile/src/utils/headline.js)).

Some publishers show nothing but a cookie question at first. The app offers to open the page,
closes it again after the reader's own answer and reads the article. Whoever turns on "Always
accept cookies" leaves the answer to the app: it opens the page behind itself and presses the
page's own button ([`acceptConsent.js`](apps/mobile/src/utils/acceptConsent.js), Android only).
A cookie banner in front of an article does not matter, because the article is read anyway.

### Domain configs

Where the general rules are not enough, a JSON file per domain names what to remove, or which
element holds the article (`container` may be empty):

```json
{
  "presentation": { "showFeedImage": false },
  "selectors": {
    "container": [],
    "remove": [".related", ".ad"]
  }
}
```

A site's custom elements become plain ones with their name as a class: `<app-teaser>` is
`.app-teaser`. More selectors are for what a site does in a way of its own:

- `caption` names texts that are captions without saying so.
- `images` maps a box to the address of its picture, for example
  `{ ".pic[data-id]": "https://img.example.com/{data-id}.webp" }`.
- `consent` names what only the site's page with the cookie question has.
- `wholeArticle` names the link from the first page of an article to all of it on one page.

They live in **`docs/configs/<domain>.json`** — inside the GitHub-Pages folder,
next to the website, because that is what they are: published content, not app assets.
The app fetches them remotely with a 28-day TTL ([`domainConfig.js`](apps/mobile/src/utils/domainConfig.js));
**there is no bundled copy** — a saved article reads from its cached HTML and never asks
for a config, so there is no moment where you hold an article but lack its rules. In dev,
a small Vite middleware serves the same `/configs/*` paths from `docs/configs/`.

## Project layout

One repository, npm workspaces, one `npm install` at the top. Commands run from the root.

```
apps/mobile/         the app
  src/
    main.js          app bootstrap
    router.js        the pages and the way back
    store/index.js   the one Pinia store (options style), global as $store
    pages/           Feed · Saved · ReadingView · AddPage · settings/
    components/      ArticleCard (swipe + hold actions) · ArticleSummary ·
                     ReadingDisplaySheet · AppIcon …
    components/ui/   the parts every page is made of
    utils/           what needs a device or the interface: http · feedParser ·
                     articleParser · speech · mediaSession · sync · shareTarget · theme …
    i18n/            de · en
    css/app.css      Tailwind and the colours it knows
  android/           native Android project — committed on purpose, see below
  ios/               native iOS project — built unsigned in CI, for sideloading
  public/            app assets that ship inside the APK (favicons)
apps/server/         the optional server: TrailBase plus a small Rust module, one container
apps/extension/      the browser extension for Firefox and Chrome
packages/core/       what app and extension share: AI client, sync, server client,
                     sanitizing, article text, OPML, bookmarks, retention …
docs/                the GitHub-Pages site: landing page + domain configs — NOT app code
branding/            master SVGs of the logo — the only lossless sources
```

**What belongs in `packages/core`:** plain JavaScript that imports neither Vue
nor Capacitor. Everything else stays in the app until a second user of it exists. Tests sit
next to the code they test (`apps/mobile/tests`, `packages/core/tests`).

`docs/` deploys straight from the branch (Settings → Pages → Deploy from a branch →
`/docs`); there is no build step and no workflow. `docs/CNAME` pins quellfeed.de.
Links leave out `.html` and `index.html`: GitHub finds `setup.html` under `/setup`. The
imprint and privacy pages are the author's existing ones and are linked, not duplicated.

`apps/mobile/android/` is **in** the repository. It holds hand-written configuration — the share intent
filter, the launcher icons, the splash, the app name, `ShareIntentPlugin.java` — none of
which `npx cap add android` would restore.

## Releases

Pushing a tag like `v0.2.0` runs [release.yml](.github/workflows/release.yml): tests
first, then a **signed Android APK**, an **unsigned iOS IPA** and the **extension** (signed by
Mozilla for Firefox, as a zip for Chrome) are built and attached to a GitHub Release, and the **server** is pushed to
`ghcr.io/wi-wissen/quell-feed-server`. The website links straight to the apps.

```bash
git tag v0.2.0
git push origin v0.2.0
```

The version inside the APK comes from the tag (`versionName = 0.2.0`) and the workflow
run number (`versionCode`), so it only ever grows — nothing to bump by hand.

### One-time setup: the Android signing key

Android refuses to install an unsigned APK, so releases need a key. You create it
**once** and keep it **forever** — updates must be signed with the same key, or Android
treats them as a different app. The setup follows the standard Android convention
(a `keystore.properties` file the build reads, never committed), so it works the same
as in any other Capacitor or plain Android project.

**Step 1: Create the keystore**

Open a terminal in the project directory and run (`keytool` ships with every JDK):

Linux/macOS:

```bash
keytool -genkeypair -v -keystore apps/mobile/android/app/quellfeed-release.jks \
  -keyalg RSA -keysize 4096 -validity 10000 -alias quellfeed
```

Windows (if `keytool` is not on PATH, use the Android Studio JBR):

```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -genkeypair -v `
  -keystore apps/mobile/android/app/quellfeed-release.jks `
  -keyalg RSA -keysize 4096 -validity 10000 -alias quellfeed
```

You will be asked for the following information:
- **Keystore password**: choose a secure one (at least 6 characters)
- **Key password**: you can use the same (just press Enter)
- **Name, organization, etc.**: fill in or leave blank

⚠️ **Important**: back the passwords and the `.jks` file up somewhere safe! Without
them you will never be able to publish app updates again.

**Step 2: Create the keystore.properties file**

Create a file `apps/mobile/android/keystore.properties` with the following content:

```properties
storePassword=YOUR_KEYSTORE_PASSWORD
keyPassword=YOUR_KEY_PASSWORD
keyAlias=quellfeed
storeFile=quellfeed-release.jks
```

Replace `YOUR_KEYSTORE_PASSWORD` and `YOUR_KEY_PASSWORD` with your actual passwords.

⚠️ **Security**: `apps/mobile/android/keystore.properties` and `*.jks` are already in `.gitignore`
and will never be checked into the repository.

**Step 3: Build a signed release APK locally**

```bash
npm run build
cd apps/mobile
npx cap sync android
cd android && ./gradlew assembleRelease
```

(on Windows: `.\gradlew assembleRelease`)

The signed APK can be found at:

```
apps/mobile/android/app/build/outputs/apk/release/app-release.apk
```

Without `-PquellVersionName`/`-PquellVersionCode` a local build stamps itself
`0.0.0-dev` — fine for testing on a device; real version numbers come from the tag in CI.

**Step 4: Hand the same key to CI**

CI signs with the same keystore, passed as four repository secrets. Encode it first
(secrets are text, the keystore is binary):

Linux/macOS:

```bash
base64 -w0 apps/mobile/android/app/quellfeed-release.jks > encoded.txt
```

Windows:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("apps/mobile/android/app/quellfeed-release.jks")) | Set-Clipboard
```

Then store four secrets under *GitHub → repo → Settings → Secrets and variables →
Actions → New repository secret*:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | the base64 text from above |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `quellfeed` |
| `ANDROID_KEY_PASSWORD` | the key password |

Or with the CLI: `gh secret set ANDROID_KEYSTORE_BASE64 < encoded.txt` etc.

### Optional: signing in to Instapaper

Without these two secrets the app offers only a token of one's own. With them there is a button
to sign in, for everybody:

| Secret | Value |
|---|---|
| `INSTAPAPER_CLIENT_ID` | the client id of [your application](https://www.instapaper.com/developers/applications) |
| `INSTAPAPER_CLIENT_SECRET` | its client secret |

Register `https://quellfeed.de/instapaper.html` there as the callback address. Until Instapaper
has approved the application, it works for the account of its owner only.

⚠️ Both end up in the app and in the extension, where anybody can read them. Instapaper's
documentation says the secret must never be shipped to a browser, so ask them about it when you
apply for the approval.

### iOS: why the IPA is unsigned

Signing an iOS app for distribution needs a paid Apple Developer account. Sideloading
does not: **AltStore/SideStore re-sign the IPA with the user's own free Apple ID** on
installation. So CI builds the archive with `CODE_SIGNING_ALLOWED=NO` and ships the raw
IPA. If the app ever goes to the App Store, that release path gets a signed lane — the
unsigned one stays for sideloaders.

The IPA contains the **QuellShare share extension** (the app's entry in the iOS share
sheet) plus an **App Group** (`group.de.quellfeed`) through which the extension hands
shared links to the app. Two honest caveats for sideloaders, from AltStore's own FAQ:
every embedded extension consumes an extra "App ID" (a free Apple ID gets 10 per
week), so AltStore asks on install whether to keep the extension — **stripping it
keeps the app fully working, only the share-sheet entry disappears**. And app-group
identifiers are rewritten during re-signing to the signer's own team namespace; app
and extension are rewritten together, so the handover keeps working. One caveat on
top, unverified without a device: our IPA is built **unsigned**, and entitlements
normally travel inside the signature — whether AltStore reconstructs the app-group
entitlement from the `.entitlements` files in an unsigned archive is exactly the part
CI cannot prove. If it does not, the failure is quiet: the share sheet still confirms,
but the link never reaches the app. The
project files for all of this live in `apps/mobile/ios/` and are wired into the Xcode project by
[scripts/add-ios-targets.mjs](apps/mobile/scripts/add-ios-targets.mjs) (idempotent, no Mac
needed).

## Conventions

- **Vue Options API** (`data` / `computed` / `methods`). Never the Composition API.
- JavaScript. No TypeScript.
- Colours go through the `--q-*` tokens in [`app.css`](apps/mobile/src/css/app.css) and
  [`theme.js`](apps/mobile/src/utils/theme.js). Tailwind knows them by name (`bg-surface`, `text-muted`,
  `border-line` …) and knows no others, so there are no hardcoded colours in components. There is a test that every palette defines the same keys
  — and that a palette's accent is not merely a shade of its own text colour, which is how
  sepia ended up with a "primary" nobody could see.
- Tailwind classes in the template; a `<style>` block only for what a class cannot say. What
  two pages need becomes a part in `components/ui`.
- A comment explains a constraint the code cannot show. If something is unverified, it says
  so.
