# 🏗️ System Architecture — Spotify Toolkit 3.0

**Last Updated:** December 25, 2026  
**Live Deployment:** [https://toolify.ddns.net](https://toolify.ddns.net)

---

## 1. High-Level System Topology

Spotify Toolkit 3.0 follows a **Stateless Hybrid Client-Server Architecture**:
1. **Express OAuth & Token Broker (`server/`):** Handles Spotify OAuth 2.0 Authorization Code exchange (`/login`, `/callback`), CSRF state validation, an HttpOnly session cookie that holds the refresh token, short-lived access tokens issued from that cookie (`POST /api/auth/session`), and logout (`POST /api/auth/logout`). The browser keeps the access token in memory only. Zero user data or tokens are persisted on disk.
2. **React 18 + Vite Client (`client/`):** Communicates directly with `https://api.spotify.com/v1/*` using the user's bearer token, executing all multi-playlist caching, Arabic detection, duplicate clustering, playlist set-math, and dead-track replacement in memory.

```mermaid
flowchart LR
    subgraph Browser["Client Browser (React 18 + Vite)"]
        UI["App.jsx, hooks/ and components/"]
        PF["ProviderFactory\n(Strategy Pattern)"]
        SS["spotify.service.js\n(Retry + 401 Auto-Refresh)"]
        DOM["Domain Services\nArabicDetector • DuplicateDetector\nanalysis.utils • ExcelExporter"]
        UI --> PF
        UI --> DOM
        PF --> SS
    end

    subgraph VM["Oracle Cloud Ubuntu VM (toolify.ddns.net)"]
        NGX["Nginx Reverse Proxy & Static Server\n(Port 443 SSL / Let's Encrypt)"]
        PM2["Express Auth Server (PM2)\n(127.0.0.1:8888)"]
        NGX -->|"/login, /callback,\n/api/auth/*, /health"| PM2
        NGX -->|"Static Assets\n(client/dist)"| Browser
    end

    subgraph Spotify["Spotify Cloud"]
        ACCOUNTS["accounts.spotify.com\n(OAuth 2.0 Token Service)"]
        WEBAPI["api.spotify.com/v1\n(Playlists, Tracks, Artists, Search, Top)"]
    end

    WIKI["query.wikidata.org\n(Countries of artists)"]

    Browser -->|"/login, /api/auth/*"| NGX
    PM2 -->|"Client ID + Secret"| ACCOUNTS
    SS -->|"Bearer Token (Direct HTTPS)"| WEBAPI
    DOM -->|"Ids of artists, without a token"| WIKI
```

---

## 2. Frontend Domain & Service Architecture (`client/src/`)

`App.jsx` decides what is shown and connects the parts. The hooks hold state and run requests, the components only draw what they are given, and the services are plain functions with unit tests.

```
client/src/
├── App.jsx                       # The open tool, filters, ticks and dialogs
├── components/
│   ├── Sidebar.jsx, PhoneTabs.jsx        # The menu: tools, playlists, account. Tabs on phones
│   ├── HomePage, SmartPage, ComparePanel, TopTracksPanel, InsightsPanel, OptionsPanel
│   ├── InsightsNumbers, Explorer, Calendar, MostPlayed, LastPlayed, Recaps   # Parts of Insights
│   ├── Fact, ColumnChart, BarList, Shelf, PlayableCover   # A number with its explanation, charts, a row of pictures, a cover that plays
│   ├── Ranking, RankChange       # Top artists and genres, and what moved
│   ├── SongToolbar, SongList, SongRow, SelectionBar   # The list, and what to do with ticked songs
│   ├── PlaylistGroups            # The list by playlist, for duplicates within each playlist
│   ├── PageHeader, Notices, ScanBar, Toast, MiniPlayer, ChangeText   # Around the tools: titles, what did not load, progress, messages, the player
│   ├── LoginScreen, InfoScreen   # Before the login, and the pages about the site after it
│   ├── welcome/                  # Parts of those two: points, questions, contact form, privacy policy, footer
│   ├── Button, SegmentedControl, Modal                # Building blocks
│   └── dialogs/                  # Save (and Move), Export, Remove, Replace, Backups, Link, Correct, Theme
├── hooks/
│   ├── useLibrary.js             # Login, profile and the list of playlists
│   ├── useTrackStore.js          # The songs of every playlist loaded so far, and what is missing
│   ├── useSongViews.js           # The lists and counts that the screens show
│   ├── useTicks.js               # Which songs are ticked
│   ├── useArtistLookup.js        # Genres and countries by artist id
│   ├── usePlaylistActions.js     # Runs one change at a time, reports the result and offers Undo
│   ├── useSmartPlaylists.js      # The rules of smart playlists
│   ├── useReplacementSearch.js   # Playable versions of unavailable songs
│   ├── useTopTracks.js           # Top songs, artists and genres, and recently played
│   ├── useSteps.js               # What the Back button of the browser or phone goes through
│   ├── useTheme.js, useIsPhone.js, useIsStuck.js, useDialogFocus.js, usePopup.js, useHash.js
│   ├── useAccountStorage.js      # What the browser keeps for each account. Read again before each save, for a second tab
│   └── useCorrections.js, useSavedState.js, useToast.js
├── services/
│   ├── auth.service.js           # The access token, in memory only, and its renewal
│   ├── spotify.service.js        # All Spotify requests, with waiting, retries and time limits
│   ├── playlistChanges.js        # Remove, Replace, Add, Move, Create and Undo: re-read, back up, write, verify
│   ├── songCache.js              # Songs, genres and countries of the last visit, in IndexedDB
│   ├── countries.js              # Where artists come from, asked at Wikidata
│   ├── topCharts.js              # Genre ranking, and what moved since the last visit
│   ├── playlistOrder.js          # Sorting and shuffling. Save this order only ever moves songs
│   ├── playlistBackups.js        # Backups in the browser, grouped by change, and as a file
│   ├── changePlans.js            # What the Remove and Replace dialogs show, and then run
│   ├── tickSummary.js            # What "Select all", Shift and click, and the box of a playlist tick, and how much of it is ticked
│   ├── smartPlaylists.js         # Rules, and which new songs fit them
│   ├── trackViews.js             # Merging copies, marking Arabic songs, unsorted songs, filtering and sorting
│   ├── filters/ArabicDetector.js # Whether a song is Arabic, and why
│   ├── arabicCorrections.js      # What the user said about songs and artists
│   ├── genres.js                 # Genre names to genre families
│   ├── DuplicateDetector.js      # Duplicates, and which copy to keep
│   ├── insights.js               # The numbers of the dashboard, for any period
│   ├── analysis.utils.js         # Top artists, decades, genre groups, compare, replacement matching
│   ├── ExcelExporter.js          # What an Excel file holds: columns, sheets and their names
│   ├── excelFile.js              # Writes the .xlsx file. Holds the Excel library, so it loads only when it is needed
│   ├── contact.service.js        # Sends the contact form to Web3Forms
│   └── scanStatus.js             # The text and percentage of the loading bar
├── styles/                       # tokens (colors, light and dark), base, layout, components, welcome
│   └── themes/                   # What each theme changes: hifi, poster, mixtape, gallery
├── providers/ProviderFactory.js  # The Spotify functions the app uses, and link parsing
├── config/                       # Tools and their addresses (address.js), themes (skins.js), the maker and pages of the site (site.js), and the settings that the browser remembers
├── models/Playlist.js            # Liked Songs as a playlist, and who can edit what
└── utils/                        # Dates and durations, comparing titles, downloads, log
```

**What the page may load:** the build writes a content policy into `index.html` (`client/contentPolicy.js`). It allows the app's own scripts, requests to Spotify, Wikidata and Web3Forms, pictures over HTTPS, and Spotify's player. A browser refuses everything else, so a new site to load from has to be added there. Every screen test fails when something was refused.

**Look:** every color is a variable in `styles/tokens.css`, once for dark and once for light. `index.html` sets the look before the first paint, and `useTheme.js` keeps it up to date. The fonts are part of the build, so they are not loaded from other sites.

**Themes:** in the code a theme is a *skin*, because `theme` is light or dark. `<html>` has both as `data-skin` and `data-theme`. The default is Gallery in dark, set in `config/skins.js` and `index.html`. Classic is `styles/tokens.css` alone. Every other skin is one file in `styles/themes/` that replaces the colors and fonts and restyles what makes it different; the components are the same. A browser loads only the fonts of the chosen skin. To add one: a line in `config/skins.js`, a file in `styles/themes/`, and its imports in `main.jsx`. The screen tests then check it on every screen, light and dark.

**Sizes of screens:** the phone layout is for windows up to 860px wide, and for phones on their side: up to 1024px wide and at most 500px high. A media query cannot use a variable, so the same line is in `layout.css`, `base.css`, `components.css`, `welcome.css`, every skin and `useIsPhone.js`. Change them together. Computers get what `(min-width: 1025px), (min-width: 861px) and (min-height: 501px)` matches. The page grows to 2000px, and Gallery puts up to four songs beside each other.

**Addresses and Back:** the open tool and the chosen playlists are in the part of the address after `#`, such as `#duplicates` or `#songs/<playlist ids>` (`config/address.js`). A browser does not send that part to the server. `useSteps.js` adds a step to the history for every tool, and one for a menu or dialog over the page, so that Back closes it. Ticking one playlist more replaces the step. Filters, ticks and searches are not part of the address. After a reload, the chosen playlists load first and the rest of the library after them, for the counts in the menu.

**What the browser stores** (localStorage): options (`toolkit_options`), light or dark (`toolkit_theme`), the theme (`toolkit_skin`), whether the old default theme has given way to Gallery (`toolkit_gallery_default`), Excel columns (`toolkit_export_fields`), whether the tools in the menu are folded (`toolkit_tools_folded`), backups (`toolkit_backups_<user>`), smart playlist rules (`toolkit_smart_<user>`), corrections (`toolkit_arabic_corrections_<user>`) and the last rankings (`toolkit_rankings_<user>`). During a login, also the tool or playlist link to open after it (`pending_workflow`, `pending_playlist_link`). The songs of the last visit, whether they still play, and the genres and countries of their artists, are in IndexedDB (`toolkit_songs`) until the user logs out. Never tokens.

---

## 3. Core Engine Workflows & Algorithms

### 3.1 Loading the Library
Playlists load one after another, each with 5 requests at a time, and the list fills while they load. After the last playlist, the genres of artists that could change a result are looked up (50 per request).

- A page that fails is counted as missing. The app names the playlist, says how many songs are missing, and offers to try again. It does not compare or save the order of such a playlist.
- Playlists made by others that Spotify does not let the app read (403 or 404) are named in a separate note.
- Switching to a playlist that is already loaded is instant. **Refresh** forgets the songs and loads them again. Only the answers to "does this song still play" stay, until the page itself is loaded again.
- **The next visit** loads only what changed (`songCache.js`). Spotify gives a playlist a new `snapshot_id` with every change, so a playlist with the same `snapshot_id` and total comes from the browser. Liked Songs has no `snapshot_id`: a new song goes to the first page and removing one changes the total, so if both are the same, the rest is not loaded. A playlist is forgotten when the app changes it, songs are kept for at most a week, and incomplete playlists are never kept. Changes to playlists do not rely on this: they always read the playlist from Spotify first.
- Requests wait as long as Spotify asks (`429`), up to a minute. Reads are repeated after a lost connection or server error. A `POST` is never sent twice, because it could add songs twice.
- When the access token expires during a long job, it is renewed once for all requests. If the login itself has ended, the app stops and returns to the login screen.
- Artists whose genres could not be loaded are remembered (`failedIds` in `useArtistLookup.js`), so Insights can tell them from artists without a genre and load them again.

---

### 3.2 🌙 Arabic Detection Pipeline (`ArabicDetector.js`)
`ArabicDetector.detectTrack(item, { strictMode, genreMap })` returns the reason, or `null`. The user's own corrections come first (`markArabic` in `trackViews.js`). Then, in this order:
1. **Title:** Arabic letters, an Arabic word in Latin letters, or a known artist's full name.
2. **Artists:** a known artist, or a name that is common among Arabic artists. Names that artists elsewhere also use (`Ruby`, `Mohammed`) do not count when Spotify's genres for the artist are all from elsewhere. Outside strict mode also Arabic letters in the name.
3. **Album** (not in strict mode): Arabic letters, words or known artists.
4. **Genres** (not in strict mode): an Arabic genre of any of the artists, matched by whole words.
5. **Two weak signs** (not in strict mode): words that other languages use too, such as `Zaman` and `Shams`.

Titles with letters that only Persian, Urdu or Kurdish use are not counted as Arabic script, unless their spelling is Arabic.

---

### 3.3 🧹 Playable-First Duplicate Clustering (`DuplicateDetector.js`)
1. **Clustering (`DuplicateDetector.clusterTracks`):**
   - **Scope Partitioning:** In `per` mode (default), tracks are partitioned by `sourcePlaylist.id` so duplicates are only grouped within the same playlist. In `cross` mode, all tracks in the active scope share a single bucket namespace.
   - **Strict vs. Fuzzy Matching:**
     - `strict`: Groups by identical `track.id`.
     - `fuzzy`: Strips edition suffixes (`Remastered`, `Radio Edit`, `feat.`, etc.), groups by `normalizedTitle|normalizedPrimaryArtist`, and merges sub-clusters whose durations are within `±durationTolerance` seconds (default `±2s`). Live versions and remixes keep their own title, and so do remasters, with their year, when `remastersMatch` is off.
     - Local files are left out, because Spotify does not let apps remove them.
2. **Playable-First Keep Tie-Breaker:**
   - Before applying `oldest`, `newest`, `popular` or `original` (the earliest release that is not a remaster), the comparator checks `isTrackUnplayableOrLocal(a) !== isTrackUnplayableOrLocal(b)`.
   - Any playable copy automatically sorts ahead of any locked/unplayable copy, guaranteeing the working version is marked **`KEEP`** and the broken/delisted version is marked **`REMOVE`**.
3. **Occurrence-Safe Deletion:**
   - When deleting duplicates from a playlist where the `KEEP` and `REMOVE` copies share the exact same Spotify URI, `playlistChanges.js` adds the preserved copies back after each delete request and moves them to their old position. A backup is saved first (`playlistBackups.js`).
4. **Never the Last Copy by Accident:**
   - "Select all" and the box of a playlist tick only the extra copies (`tickSummary.js`). When the user ticked every copy of a song, `findLastCopies` (`changePlans.js`) finds the one to keep, and the Remove dialog leaves it out unless the user says otherwise.

---

### 3.4 🔄 3-Stage Unavailable / Locked Track Replacement Engine (`analysis.utils.js` + `useReplacementSearch.js`)

When Spotify regional licensing or distributor re-uploads cause a track to become locked (`is_playable === false`; songs with an empty `available_markets` list are checked with `fetchPlayability` first, because Spotify may play another copy), the toolkit locates and swaps in the working version using a 3-stage pipeline:

```mermaid
flowchart TD
    DEAD["🔒 Locked / Unavailable Track\n(isTrackUnplayableOrLocal === true)"]
    S1["Stage 1: Local Library Cross-Match (0 API Calls)\nScan all playable songs loaded so far"]
    S2["Stage 2: Spotify ISRC Master Search\nGET /v1/search?type=track&market=from_token&q=isrc:{isrc}"]
    S3["Stage 3: Title + Artist Search, up to 3 requests\nGET /v1/search?type=track&market=from_token&q=...\nTitle and artists, then title and guests, then the title alone"]
    MATCH["findBestPlayableReplacement()\nTier 3: Exact ISRC • Tier 2: Title+Artist ±3s\nTier 1: Similar Title+Shared Artist • Tier 0.5: Same Title, Other Artist"]
    SWAP["⚡ Replace, after the user approves\n1. Add new playable URI to Playlist / Liked Songs\n2. Remove dead URI from Playlist / Liked Songs"]

    DEAD --> S1
    S1 -->|"Found in Library"| MATCH
    S1 -->|"No Exact Match in Library"| S2
    S2 -->|"No ISRC or No Match"| S3
    S2 -->|"Candidate Tracks"| MATCH
    S3 -->|"Candidate Tracks"| MATCH
    MATCH --> SWAP
```

- **Only tiers 2 and 3 are the same song** (`isExact`). The user has to tick anything else in the Replace dialog, because it may be another version or another song.
- **A failed check is not "plays".** `useTrackStore.js` keeps the songs that Spotify could not be asked about in `uncheckedIds`, and the last answers in IndexedDB.
- **A failed search is not "no match".** `resolveSpotifyTrackReplacement` returns `null` only when Spotify answered and had nothing, and throws when a request failed.
- **Read-only playlists:** `planReplacements` keeps the playlists the user cannot edit apart (`lockedPlaylists`). A song that is in no editable playlist goes to Liked Songs, through the same checked and undoable change as any other song that is added.
- **Afterwards:** `sortUnavailable` (`changePlans.js`) takes out the unavailable songs that the user already has in a version that plays, so a replaced song does not come back in the count.

### 3.5 ↩️ Moving, and Undoing a Change (`playlistChanges.js` + `playlistBackups.js`)
- **Move** adds the songs to the new playlist first, reads it again, and only then takes them out of the old ones. If they did not all arrive, nothing is removed.
- **Undo:** a backup holds the songs a playlist had, and those the change was about to add. The backups of one change share a `changeId` and are undone together, the last one first. It stops when songs are missing, so undoing half of a move never loses a song. Songs added by the user in the meantime stay, at the end.

### 3.6 🔀 Sorting and Shuffling (`playlistOrder.js`)
Every order is a `sortBy` name, and a shuffle is one with a random part, such as `shuffle:k3x9`. The place of a song follows from that name and its URI, so the list on the screen and the playlist that is saved have the same order. Saving uses only move requests, which keep the date each song was added. Songs that are already in the right relative order are not moved. A long playlist can need one request per song, so the button shows how far it is.

### 3.7 🏆 Rankings (`topCharts.js`)
Spotify sends only the order of the top 50 songs and artists, for about 4 weeks, 6 months and 12 months, and no play counts. Genres are ranked by the places of their artists. The browser remembers the last ranking of an earlier day for each list, and the arrows compare with that one.

### 3.8 🪄 Smart Playlists (`smartPlaylists.js`)
A smart playlist is a normal playlist on Spotify, with a rule that the browser remembers: the tool, its filters and the playlists it looked at. New songs are those that fit the rule, are not in the playlist, and were never added by the rule before, so that a song the user took out does not come back.

### 3.9 📊 Insights (`insights.js`)
A period is a value of the "date added" filter, so the numbers, the charts and the list below them always show the same songs. A song in several playlists counts once, on the day the user first added it (`withOwnDates` in `trackViews.js`, `isAddedBy` in `Playlist.js`). Songs that only others added have no day, so they are in the numbers for all time but in no shorter period. `PERIODS` also names the top list of Spotify that fits each period best.

- **Explorer** is one chart with six views. What the user chooses in it is a normal filter of the list (`genreId`, `decade`, `country`, `popularity`, `day`), and a year or month becomes the period. A day is dropped when the period changes.
- **The calendar** (`calendarOf`) compares each day with the other days that have songs, in four levels, so that one day with hundreds of songs does not make the rest look empty.
- **Countries** (`countries.js`) are looked up in Wikidata, because Spotify does not say where an artist is from. The browser asks only when the user opens that view, 250 artists per request, and sends nothing but their Spotify ids. The country is the one of the band or its founding, or the citizenship of the person; with several, the one they were born in. A song counts for its main artist. The answers are kept with the genres. A group that fails can be asked again.
- **Smart playlists** cannot be made from a country or a day: countries are not known until that view is opened, and no songs are added to a day in the past.
- **Monthly recaps** (`monthlyRecaps`) cover every month with songs, whatever the period is.

### 3.10 👋 Before the Login, and About the Site (`LoginScreen.jsx`, `InfoScreen.jsx` + `components/welcome/`)
`LoginScreen.jsx` shows the login, and below it the points, questions, contact form and footer from `components/welcome/`. Their styles are in `styles/welcome.css`, and the name of the maker is in `config/site.js`.

- **After the login:** Home has the same footer. Its links open `InfoScreen.jsx` with the questions and contact form, or the privacy policy, for the addresses in `INFO_HASHES`. `App.jsx` keeps its state meanwhile, so the library does not load again.
- **Privacy policy:** the page changes with the part of the address after `#` (`useHash.js`), so `/#privacy` works without a change to Nginx. `PrivacyPage.jsx` describes what the app stores and sends, so it changes together with that.
- **Contact form:** the browser sends the message to [Web3Forms](https://web3forms.com), which emails it (`contact.service.js`). The key is in the `contact-form-key` tag of `client/index.html`. It is public, and does not show the address the messages go to. While it is empty, the form and the links to it are not shown, and the privacy policy leaves Web3Forms out.
- **Footer:** `SiteFooter.jsx` has only links to pages that exist. Add a link when its page is there.

---

## 4. Production Deployment Architecture (`https://toolify.ddns.net`)

| Layer | Specification |
| :--- | :--- |
| **Compute Instance** | Oracle Cloud `VM.Standard.E2.1.Micro` (`ubuntu@152.67.91.217`, Ubuntu 20.04, 1 GB RAM + 2 GB `/swapfile`) |
| **TLS & Reverse Proxy** | Nginx (`/etc/nginx/sites-available/toolify`) with Let's Encrypt Certbot SSL (`toolify.ddns.net`). Its settings are in the repository, in `.agents/skills/vm-deploy/nginx/toolify.conf`, and every deploy copies them |
| **Static Frontend (`Option A`)** | Nginx serves `/home/ubuntu/spotifytoolkit/client/dist` directly with `try_files $uri $uri/ /index.html`, compressed. A browser asks for the page again on every visit, and keeps the files in `/assets` for a year, because their names change with their content |
| **Protective Headers** | No showing inside other sites, no guessing of file types, only HTTPS, and other sites learn no more than the address of the site |
| **Backend Proxy Routes** | Nginx proxies `/login`, `/callback`, `/api/auth/*`, and `/health` to `http://127.0.0.1:8888` |
| **Login Hostnames** | `REDIRECT_URI` and `FRONTEND_URI` must use the same hostname, because the login cookies are set and read on it |
| **Process Manager** | PM2 (`spotify-toolkit`) running `server/index.js` (`PORT=8888`, `HOST=127.0.0.1`, `USE_HTTPS=false`) |
| **Automated Verification** | `npm test` runs the server tests (`server/tests`) and client tests (`client/tests`). `npm run test:screens` uses every screen in a real browser against a fake Spotify (`e2e/`). `npm run lint` in `client` checks the code style. GitHub runs all of them for each push (`.github/workflows/tests.yml`), and a deploy runs `npm test` |
