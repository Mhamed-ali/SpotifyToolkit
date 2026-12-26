# 📋 Requirements Specification — Spotify Toolkit 3.0

**Last Updated:** December 25, 2026  
**Production Environment:** [https://toolify.ddns.net](https://toolify.ddns.net)

---

## 1. Product Vision & Scope

**Spotify Toolkit 3.0** is a stateless, privacy-first web application that empowers Spotify users to deeply analyze, deduplicate, split, compare, and repair their music library (including `♥ Liked Songs` and all personal/collaborative playlists) using **100% real, non-deprecated Spotify Web APIs**. The only other source of music data is Wikidata, for the countries of artists.

What was left out, and why, is in **[Dropped Features](./DROPPED_FEATURES.md)**.

---

## 2. Functional Requirements (FR)

### FR-1: Authentication & Session Management
- **FR-1.1 (OAuth 2.0 Authorization Code Flow):** The backend (`server/controllers/auth.controller.js`) shall authenticate users against `accounts.spotify.com/authorize` with CSRF state cookie verification (`spotify_auth_state`). A callback whose state is missing, or whose cookie is missing or different, shall be rejected. A cancelled login shall be reported as cancelled. Tokens shall never appear in a page address or request URL, and requests to Spotify shall have a time limit.
- **FR-1.2 (Required OAuth Scopes):** The application shall request:
  - `user-read-private`, `user-read-email`
  - `playlist-read-private`, `playlist-read-collaborative`
  - `playlist-modify-public`, `playlist-modify-private`
  - `user-library-read`, `user-library-modify`
  - `user-top-read`, `user-read-recently-played`
- **FR-1.3 (Automatic 401 Token Refresh):** The client (`client/src/services/spotify.service.js`) shall transparently intercept `401 Unauthorized` responses, request a fresh access token via `POST /api/auth/session`, keep it in memory only, and retry the failed request without losing user state. When the login itself has ended, the client shall say so and return to the login screen.
- **FR-1.4 (External Playlist Link Loader):** Users shall be able to paste a playlist link in any form Spotify gives, a URI or an ID, before or after login. Anything else shall be refused with an explanation.
- **FR-1.5 (Page Before the Login):** Below the login, the tools and the playlist link, visitors shall see what the toolkit does, how their songs stay safe, that they log in at Spotify, and answers to frequent questions. What it says about storage and safety shall match what the app does.
- **FR-1.6 (Privacy Policy):** The address `/#privacy` shall say what the browser keeps, what the server sees, who else receives something, and how to delete it. A change to what is stored or sent shall change this page too.
- **FR-1.7 (Contact Form):** Visitors shall be able to send a name, an email address and a message. The form shall say that a message was sent only after the mail service confirmed it. Otherwise it shall keep the text and say what happened. Without a key for the mail service, neither the form nor its link shall be shown.
- **FR-1.8 (Only What Exists):** The footer shall link only to pages that exist.
- **FR-1.9 (After the Login):** Home shall end with the same footer. For people who are logged in, its links shall open the questions, the contact form and the privacy policy, with a way back to the library as they left it.
- **FR-1.10 (Address and Back):** Every tool shall have an address of its own, with the chosen playlists in it, so that a reload, a bookmark and a new tab open what was open. After a login too. The Back button of the browser or phone shall close an open menu or dialog first, and then lead to the tool before.

---

### FR-2: Scope Selection & Progressive Library Loading
- **FR-2.1 (Menu):** The menu shall list the tools, and below them:
  - `Everything`: all songs across `♥ Liked Songs` and all user playlists, each of them once.
  - `♥ Liked Songs`: virtual playlist (`LIKED_SONGS`) backed by `/v1/me/tracks`.
  - All user-owned and followed playlists with real-time search filtering.
- **FR-2.2 (Multi-Select Scope Mode):** Users shall be able to choose several playlists in the menu to combine any arbitrary subset of playlists into a single analysis scope. On phones, where the menu covers the songs, they shall tick the playlists first and then show them with one button.
- **FR-2.2a (Playlist Button on Phones):** On phones, where the menu is hidden, every tool that looks at the chosen playlists shall have a button under its title that looks like the other controls and names them, such as `Playlist: Everything`. It opens the menu at the playlists.
- **FR-2.2b (Room for Playlists):** On computers the tools in the menu can be folded, which the browser shall remember. In a window too low for both lists they shall start folded. A tool that does not look at the chosen playlists shall show them dimmed and none of them as chosen; choosing one there opens its songs.
- **FR-2.3 (Progressive Loading):** Playlists shall load one after another while the list fills, then the artist genres in batches of `50`. A bar shall show what is loading and how far it is.
- **FR-2.4 (Source Playlist Attribution & Hover Popover):** Each song shall display its primary source playlist and a `+N` badge (e.g., `Liked Songs +3`). Hovering over the badge, or tapping it on a phone, shall display a rich popover listing every playlist containing that track. That tap shall not select the song.

- **FR-2.5 (Honest Counts):** When Spotify does not return all songs of a playlist, the app shall name the playlist, say how many are missing, and offer to try again. It shall not compare such a playlist, or save its order.
- **FR-2.6 (Refresh):** Users shall be able to load their library again without logging out.
- **FR-2.7 (Fast Return):** On the next visit the app shall load only the playlists that changed, and show the others from the browser. It shall keep songs for at most a week, and remove them when the user logs out.
- **FR-2.8 (Open in Spotify):** Each song in a list shall have a link that opens it in Spotify, in a new tab, without selecting the song. A local file has no page there, so it gets no link.
- **FR-2.9 (Finding and Selecting):** While the songs scroll, the search, the filters and "Select all" shall stay in view on computers. Shift and click shall select all songs between two clicks, in Duplicates only the extra copies.

---

### FR-3: Workflow 1 — 🌙 Arabic Track Extractor (`arabic`)
- **FR-3.1 (Detection):** `ArabicDetector.js` shall classify tracks by Arabic script, Arabic words in Latin letters, known artists, and Spotify's artist genres, matched by whole words. Persian, Urdu and Kurdish titles shall not count as Arabic script. Words and names that other languages use too shall need a second sign or a genre that fits.
- **FR-3.2 (Strict Arabic Extraction Toggle):** When enabled, detection shall ignore artist name script and Spotify artist genres, relying strictly on Track Title or explicitly curated Arabic artists so purely English songs by Arabic artists are excluded.
- **FR-3.3 (Counts):** The menu shall always show the counts for the whole library, and the title of a tool the count for the chosen playlists. In Duplicates both shall count the extra copies, and the title shall say so.
- **FR-3.4 (Accurate Empty-Playlist State):** When a selected playlist finishes loading with `0` Arabic matches, the workspace shall say so and name the playlist, and **Not Arabic** shall show the number of songs that were looked at.
- **FR-3.5 (Corrections):** Users shall be able to see the songs that were left out, and mark a song, or everything by its artist, as Arabic or not. The browser shall remember this per user, and it shall win over the detection.

---

### FR-4: Workflow 2 — 🧹 1-Click Duplicate Cleaner (`duplicates`)
- **FR-4.1 (Options):** Each tool shall show only its own options. For duplicates: how songs match, how much their length may differ, whether a remaster is a copy, where to look, and which copy to keep.
- **FR-4.2 (Strict vs. Fuzzy Clustering):**
  - **Strict:** Clusters tracks with identical Spotify Track IDs.
  - **Fuzzy (`±0s` to `±5s`):** Normalizes track titles (stripping `Remastered`, `Radio Edit`, `feat.`, etc.) and groups recordings by the same primary artist whose duration difference is within `durationTolerance` seconds (default `±2s`).
- **FR-4.3 (Per-List vs. Cross-List Scope):**
  - **Per-List (`per` — Default):** Detects duplicates only within the same playlist.
  - **Cross-List (`cross`):** Detects duplicates across all playlists in the active scope.
  - With `per` and more than one playlist in scope, the list shall be grouped by playlist, in the order of the menu. Each group can be collapsed, and all of them at once. Collapsing changes no ticks, so the heading of a group shall always say how many of its extra copies are selected. A box in the heading selects all extra copies of the group that are shown, or none.
- **FR-4.4 (Playable-First Smart Keep Strategy):**
  - Within every duplicate cluster, playable tracks (`!isTrackUnplayableOrLocal(item)`) **must always take precedence over unplayable/locked tracks**, regardless of the chosen strategy.
  - Among equally playable copies, the user's chosen strategy (first added, last added, most popular, or the original release, which is the earliest one that is not a remaster) determines which single copy is marked `KEEP` (green badge **Keep**) and which copies are marked `REMOVE` (red badge **Extra copy**, ticked from the start).
- **FR-4.5 (Safe Same-URI Deletion):** Spotify deletes every copy of a URI. The client shall add the preserved `KEEP` copies back right after each delete request, check that they are there, and move them to their old position. If that fails, it shall say so and offer the backup. Playlists the user cannot edit shall not take part in duplicate detection.
- **FR-4.6 (Safe Changes):** Every change to a playlist shall read it again first, save a backup before writing, and report only what Spotify confirmed. Remove, Replace and **Save this order** shall stop if the playlist differs from what was loaded. Add, Move and Sync shall add only what the playlist does not have by then. Liked Songs has no order and no copies, so songs can be taken out of it without that check. Nothing shall be ticked by default outside Duplicates, and a song in several playlists shall be removed only from the ones the user picks.
- **FR-4.7 (Never the Last Copy by Accident):** In Duplicates, "Select all" and the box of a playlist shall select only the extra copies. The `KEEP` copy can only be selected by itself, and the count shall then name it. When every copy of a duplicate song is selected, the remove dialog shall say for how many songs that is so, and keep the `KEEP` copy of each unless the user unticks that.

---

### FR-5: Workflow 3 — 🔀 Playlist Compare & Sync (`compare`)
- **FR-5.1 (Dual Playlist Selectors):** Users shall select any **Playlist A (Source)** and **Playlist B (Target)** (including `♥ Liked Songs`) and switch between:
  - **Missing from second (`A − B`):** Tracks in A missing from B.
  - **In both (`A ∩ B`):** Tracks present in both A and B.
  - **Combined (`A ∪ B`):** Deduplicated union of A and B.
- **FR-5.2 (1-Click Sync & Export):** Users shall be able to push selected `A − B` tracks directly into Playlist B (if editable) or save any comparison result to a new or existing playlist. Liked Songs can be the target too. The button shall say how many songs go to which playlist.

---

### FR-6: Workflow 4 — 🏆 Top 50 & Listening History (`top50`)
- **FR-6.1 (Live Time-Range Selector):** Users shall switch between:
  - `Last 4 Weeks` (`short_term` Top 50 Tracks & Top Artists)
  - `Last 6 Months` (`medium_term` Top 50 Tracks & Top Artists)
  - `Last 12 Months` (`long_term` Top 50 Tracks & Top Artists. Spotify calculates it from about a year, so it shall not be called all time)
  - `Recently Played` (Last 50 played tracks with playback timestamps)
- **FR-6.2 (Artists, Genres and Arrows):** The title and text shall say that these are the songs the user played most. Users shall see their top 50 artists, with how many of their songs they have, and their top genres. Songs, artists and genres shall show how many places they moved since the last visit on an earlier day.
- **FR-6.3 (1-Click Top 50 Playlist Snapshot):** Users shall be able to save any Top 50 or Recently Played view to a new or existing playlist.
- **FR-6.4 (Its Own Order):** The list shall start in the order of the ranking, or of when songs were played. It shall not offer the date a song was added, which Spotify does not give here.

---

### FR-7: Workflow 5 — 📊 Insights, Health & Smart Genre Splitter (`insights`)
- **FR-7.1 (Dashboard):** For the chosen period, Insights shall show four numbers at the top: songs, playing time, artists and the top genre. Below the charts it shall show Average Popularity (or that Spotify did not share it), Arabic share, average length, the middle release year, the busiest month and the explicit share. It shall chart the artists and the playlists the songs went to, show the ten songs and artists the user played most as pictures, and the last songs they played with the time.
- **FR-7.1a (Period):** Users shall choose all time, the last year, 6, 3 or 1 months. The period counts the day the user added a song: what other people added to their own or shared playlists has no part in it, unless only such playlists are chosen. A playing time of a day or more shall also be given in days, months and years. What was played most comes from the nearest list Spotify has (12 months, 6 months or 4 weeks), and shall be labelled with it.
- **FR-7.1b (Explanations):** Every number shall say briefly what it is and what it means for the user, on hover, with the keyboard, and by tap on a phone.
- **FR-7.2 (🎸 Genre Splitter):** Sort the songs in scope into `🌙 Arabic & MENA`, `🎤 Hip-Hop & R&B`, `✨ Pop & Dance`, `🎸 Rock & Indie`, `🎹 Electronic & House`, `☕ Chill, Acoustic & Other` and `❔ Unknown Genre`, using their artists' Spotify genres. A song whose artists have none shall get the genre of most of the main artist's other songs, if there is one. The app shall say how many songs got theirs that way, and why the rest is unknown: Spotify lists no genre, or the request failed, which can be tried again. Clicking a group shall filter the list, so that **Save to playlist** saves that group.
- **FR-7.3 (📊 One Chart to Explore):** One chart shall show the songs of the period by genre, release decade, country, popularity, over time, or in a calendar with every day. Choosing a part shall filter the list, and offer to save those songs as a playlist. Choosing a year or month shall make it the period of the whole page, with a way back. A bar chart of the top artists shall filter the list in the same way.
- **FR-7.3a (🌍 Countries):** The country of a song is the one its main artist comes from, according to Wikidata. The app shall ask Wikidata only when the user opens the countries, send only the Spotify ids of artists, and say so. It shall show how many songs have no known country, and offer to try again when Wikidata did not answer.
- **FR-7.3b (🗓️ Monthly Recaps):** For every month in which the user added songs, Insights shall show the number of songs, the playing time and the main artists. A month can be opened, and saved as a playlist.
- **FR-7.4 (🔄 3-Stage Unavailable / Locked Track Replacement Engine):**
  - **Detection (`isTrackUnplayableOrLocal`):** Flags tracks where `is_local === true`, `is_playable === false`, or `!id && !uri`. An empty `available_markets` list is not proof, because Spotify may play another copy of the song, so the client shall ask Spotify (`GET /v1/tracks?market=from_token`) before it calls such a song unavailable. When Spotify does not answer, the client shall use the answer of the last visit, or else say how many songs could not be checked and offer to check again. Insights shall show the unavailable songs of every period.
  - **Stage 1 (Automatic Local Library Cross-Match — `0` API calls):** Automatically cross-matches every dead/locked track against all playable tracks cached across the user's playlists and `Liked Songs`.
  - **Stage 2 (Spotify ISRC Master Lookup):** When the user clicks **Show and find replacements** or **Find replacements on Spotify**, queries `GET /v1/search?type=track&market=from_token&q=isrc:{isrc}` for any dead track carrying an ISRC code (`external_ids.isrc`).
  - **Stage 3 (Title + Artist Search):** Queries `GET /v1/search?type=track&market=from_token&q={title} {artists}`, then the title with the guest artists, then the title alone, until a match of Tier 1 or better is found. It scores playable candidates via `findBestPlayableReplacement`:
    - **Tier 3:** Exact ISRC studio master match.
    - **Tier 2:** Normalized Title (edition suffixes stripped) + Primary Artist + Duration within `±3,000ms`, and not live versus studio.
    - **Tier 1:** Shared Artist + the same Title, also without what is in brackets or after a dash, or when one title contains the other. The same Title with a Duration within `±5,000ms` goes first.
    - **Tier 0.5:** The same Title by another artist, for songs whose uploader is gone. The Duration may differ by `2.5` seconds in the user's own library, and by `15` seconds on Spotify.
  - **1-Click Preview & Swap:**
    - Songs are marked `Unavailable`, `No match on Spotify` when nothing was found, or `Search failed` when Spotify did not answer, which can be tried again. When a playable version is found, **Hear new** plays it and **Replace** puts it in place after the user confirms (adds the playable replacement and removes the dead track across editable playlists and `♥ Liked Songs`).
    - **Review N found** lists every pair for approval. Only exact matches start ticked: the same ISRC, or the same title and artist within 3 seconds and not live versus studio. It shall say for each song what will happen.
    - **Read-only playlists:** when a song is only in playlists of other people, the app shall say that they are read-only and that the song cannot be deleted or replaced there. The new version can be added to Liked Songs instead, and is never ticked for that by default.
    - **Afterwards:** an unavailable song that the user already has in a version that plays shall not be listed as unavailable again. Its row in the playlist shall say so.

---

### FR-8: Permanent Playlist Reordering, Excel Export & Mini-Player
- **FR-8.1 (Save this order):** When one editable playlist is open and sorted, a **Save this order** button shall permanently sort the whole playlist, including songs hidden by filters, using only Spotify's move request (`PUT /v1/playlists/{id}/items` with `range_start` / `insert_before`), which cannot remove songs. It shall refuse to save when the playlist is not fully loaded.
- **FR-8.2 (Sorting and Shuffling):** Lists shall sort by title, artist, album, date added, release year, length and popularity, or in a random order. A playlist that the user can edit shall have a **Shuffle** button, and the order on the screen shall be the one that is saved.
- **FR-8.3 (Rich Excel Export — `ExcelExporter.js`):** Users shall export the ticked tracks, all shown, or from Home the whole library to `.xlsx`, with the columns they choose. Names from Spotify shall never be read as formulas.
  - **Columns:** the main ones are chosen from the start, and the browser remembers the choice. A column that would be empty for these songs shall not be offered. In Duplicates the file shall say which copies are extra, and a genre that is only likely (FR-7.2) shall be named as such.
  - **Readable:** the heading shall stay in view and have filters, and the columns shall fit their text. Lengths and dates shall be real ones that Excel can sort and add up. A release date shall show only what Spotify knows, which can be just the year.
  - **A sheet for each playlist:** when the songs are in several playlists, users can add an overview of them, and a sheet for each with every copy in the order of the playlist. From Home this is on from the start.
  - **Complete:** the whole list can be exported once it has loaded, and the dialog shall name the playlists that did not load.
- **FR-8.4 (Backups):** The browser shall keep a playlist's songs and order from before each change (the last `40` changes, each with all of its playlists, or fewer when the browser has no room), undo a change on request with visible progress, and save them to a file that can be loaded on another device. A file from another account, or one that is not a backup, shall be refused.
- **FR-8.5 (Embedded Spotify Mini-Player):** Playing a song or a replacement shall open the small Spotify player at the bottom (`https://open.spotify.com/embed/track/{id}`).

### FR-9: Home, Unsorted, Smart Playlists, Move & Undo
- **FR-9.1 (Home):** The first screen shall show how many songs the library has and how many are Arabic, and count extra copies, songs that no longer play, and liked songs in no playlist, each with a button that opens the right tool. It shall chart the songs added each year, and list the last changes with **Undo**.
- **FR-9.2 (Unsorted):** Shall list the liked songs that are in none of the playlists the user can edit.
- **FR-9.3 (Smart Playlists):** Users shall be able to save a view (All songs, Arabic songs, Unsorted or Insights, with its filters and playlists, except a country or a single day) as a playlist that stays up to date. The app shall show how many new songs fit, and add them with one tap. A song that the user took out shall not come back.
- **FR-9.4 (Move):** Users shall be able to move the ticked songs to a new or existing playlist, and choose where they are taken out. Nothing shall be taken out before Spotify confirms that the songs arrived.
- **FR-9.5 (Undo):** After every change to songs or their order the message shall offer **Undo**, which puts all playlists of that change back, takes out only what the change added, and keeps songs added since. It shall not delete a playlist: a new one has no Undo, and one that a move made stays, without the songs that go back.
- **FR-9.6 (Look):** The app shall be dark until the user chooses light, or the look of the device.
- **FR-9.7 (Themes):** Users shall be able to choose between five themes under Settings, each light and dark. A choice shall be applied at once, remembered by the browser, and be there before the first paint. Gallery is the theme until the user chooses another. A browser that still had the old default, Classic, shall change to Gallery once.

---

## 3. Non-Functional Requirements (NFR)

- **NFR-1 (100% Real Spotify APIs — Zero Mocks):** Everything about music must come from live, non-deprecated Spotify Web API endpoints. The one exception is the country of an artist, which Spotify does not have and Wikidata does (FR-7.3a). Deprecated endpoints (`/v1/audio-features`, `/v1/recommendations`) and simulated/fake fallbacks are strictly prohibited. Spotify removed the popularity of songs from its answers in February 2026. What uses it shall work without it, and stay hidden when no song has one. The one estimate, a genre taken from the artist's other songs, shall be named as such.
- **NFR-9 (Works for Every User):** A feature shall work for everyone who logs in. What needs a personal file or one special account shall not be built.
- **NFR-2 (UI Responsiveness):** Long lists shall show the first `120` songs and more on request, so switching between playlists stays instant.
- **NFR-3 (Rate-Limit Resilience):** All Spotify API calls in `spotify.service.js` shall automatically respect `429 Too Many Requests` (`Retry-After` / exponential backoff) and retry reads up to `3` times after a network failure or server error. A request that may have added songs shall not be sent again before the playlist is checked. Every request shall have a time limit.
- **NFR-4 (Security & Log Redaction):** Neither the Express backend nor the client logger shall ever log raw OAuth tokens (`Bearer ...`, `access_token=...`, `refresh_token=...`); all sensitive tokens are automatically redacted as `[REDACTED]`. The page shall run no scripts but its own and send data only to the sites it needs, the live site shall not be shown inside another site, and an error shall not tell visitors anything about the server.
- **NFR-5 (Production VM Stability):** The Oracle Cloud Ubuntu VM (`152.67.91.217` / `https://toolify.ddns.net`) shall maintain a persistent `2 GB` `/swapfile`, serve static frontend assets directly via Nginx (`Option A`), and run the Express OAuth server under PM2 (`spotify-toolkit` on `127.0.0.1:8888`).
- **NFR-6 (Every Size of Screen):** Every screen shall fit a width of `330` px without sideways scrolling, buttons shall be at least `40` px high, fields shall not make iPhones zoom in, and the actions for ticked songs shall stay in reach while scrolling. On phones the first song shall be in view when a list opens, also when the phone is on its side, so date, order and export wait behind a **Filter** button. On big screens the page shall use the width, up to `2000` px.
- **NFR-7 (Readable for everyone):** Text shall have enough contrast in every theme, light and dark, every control shall have a name for screen readers and work with the keyboard, the keyboard shall be able to skip the menu, and movement shall stop when the device asks for less motion.
- **NFR-8 (Tests):** Every feature shall have automated tests: its logic in `client/tests` or `server/tests`, and what the user does and sees in `e2e/tests`. All of them shall run on GitHub for each push.
