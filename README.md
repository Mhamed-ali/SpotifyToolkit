# 🎧 Spotify Toolkit 3.0

Puts a Spotify library in order: finds Arabic songs, removes duplicates, sorts what you liked, replaces songs that no longer play, and keeps playlists up to date. It works with libraries of thousands of songs, and saves a backup before it changes a playlist, so its songs and their order can be put back.

🌐 **Live:** [https://toolify.ddns.net](https://toolify.ddns.net)

---

## ✨ Tools

| Tool | What it does |
| :--- | :--- |
| **Home** | The library at a glance: how much is Arabic, what needs tidying up (extra copies, songs that no longer play, liked songs in no playlist), songs added each year, and recent changes with **Undo**. |
| **All songs** | Every song in the chosen playlists, each of them once, with search, filters by date added, and sorting. One playlist can be sorted or shuffled for good: songs are only moved, so they keep the date they were added. |
| **Arabic songs** | Finds Arabic songs by script, Arabic words in Latin letters, known artists and Spotify's genres. Corrections are remembered, for a song or for everything by its artist. Strict mode leaves out English songs by Arabic artists. |
| **Duplicates** | Finds extra copies within each playlist or across playlists: the same track, or the same title, artist and length. You choose whether a remaster is a copy, and which copy stays: the first added, last added, most popular or original release. The copy that plays is always kept. Copies within each playlist are listed by playlist, and each playlist can be collapsed. One box selects all the extra copies in a playlist, or none. When every copy of a song is selected, Remove keeps one unless you say otherwise. |
| **Unsorted** | Liked songs that are in none of your own playlists, ready to be saved or moved into one. |
| **Smart playlists** | Playlists that remember what belongs in them, such as "Arabic songs, added this year". One tap adds the new songs that fit. A song that you take out does not come back. |
| **Compare** | What one playlist has and another does not, what both have, or both together. Adds what is missing with one tap. |
| **Top songs** | Your 50 most played songs and artists, and your top genres, of the last 4 weeks, 6 months or 12 months, with arrows for what moved since your last visit. Also what you played last. |
| **Insights** | A dashboard for all time, or the last year, 6, 3 or 1 months. One chart shows your songs by genre, decade, country of the artist, popularity, over time, or in a calendar of every day; choose a part of it to see only those songs, and save them as a playlist. Also the songs and artists you play most, what you played last, and a recap of every month. Every number explains itself. Finds playable versions of songs that no longer play and puts them in their place. |

**For the ticked songs, everywhere:** save to a new or existing playlist, **move** from one playlist to another, export to Excel, remove.

**Excel:** exports the ticked songs, the list you see, or from Home your whole library with an overview and a sheet for each playlist. The file has filters, real lengths and dates that Excel can sort and add up, and links to Spotify. You choose the columns.

**For every change:** the playlist is read again first, a backup is saved, only what Spotify confirmed is reported, and **Undo** puts it back. Undo does not delete playlists: a new playlist has no Undo, and one that a move made stays, without the songs that go back. The backups of the last 40 changes can be saved to a file and used in another browser.

**On every song:** the cover plays it, and the button at the end opens it in Spotify. A click anywhere else ticks it. With Shift, a click ticks all songs since the last one.

**Opening again is fast:** the browser remembers the songs of playlists that did not change since the last visit. Logging out removes them.

**Every tool has its own address,** with the chosen playlists in it. So Back and Forward work, a reload stays where you were, and a tool can be a bookmark. On phones, Back closes the menu or a dialog first.

**Look:** five themes (Classic, Hi-fi, Film poster, Mixtape and Gallery), each of them light, dark, or the same as the device. The app starts in Gallery, dark. Choose another under Settings, Theme. On phones there are tabs at the bottom, and the app can be added to the home screen. On big screens the lists use the whole width, and the tools in the menu can be folded to see more playlists.

**About the site:** below the login, and from the footer of Home, there are answers to frequent questions, a privacy policy and a contact form. The form is not shown until it has a key, see part 3.10 of the [Architecture](./docs/ARCHITECTURE.md).

---

## 🚀 Start

**The first time,** the server needs an app of your own at Spotify:

1. Create one in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), with `https://127.0.0.1:8888/callback` as its redirect URI. Spotify does not accept `localhost`.
2. Copy `server/.env.example` to `server/.env`, and fill in the client ID and secret of that app.
3. Run `npm run install:all`, for the server, the client and the screen tests.

**Every time:**

```bash
npm run server          # in one terminal
npm run client          # in another
```

On Windows, `start_app.bat` starts both. Then open `https://127.0.0.1:5173`. The browser warns about the certificate, because the computer made it itself.

To log in from a phone too, use the computer's address in the network instead of `127.0.0.1`, in the Dashboard and in both addresses in `server/.env`. Both must have the same host, or the login fails.

## ✅ Tests

```bash
npm test                      # the logic of the server and the client
npm run test:screens          # every screen, in a real browser, against a fake Spotify
cd client && npm run lint     # code style
cd client && npm run build    # the version that goes live
```

The screen tests (`e2e/`) use the app the way a person does, on a computer and on a phone, in light and dark. They also check that nothing sticks out of the screen, that all text has enough contrast, and that buttons are big enough for a finger. They never reach the real Spotify. They use the browser that Playwright downloads (`npx playwright install chromium`), or else Microsoft Edge.

**A new feature needs a test:** its logic in `client/tests`, and what the user does and sees in `e2e/tests`.

**A known bug can have a test too,** which says what should happen: with `test.fail` in the screen tests, and `todo` in the logic tests. It does not make a run fail. After a fix, the screen test turns red until its `test.fail` becomes `test`.

**On GitHub** all of them run for each push (`.github/workflows/tests.yml`). The result is under Actions, and next to the commit. A deploy runs only the tests of the logic, so look there first.

## 🌿 Branches

`production` is the main branch: it is what runs on the live site. Every new feature starts from `production` on its own branch, and is merged back into it when it is ready to go live.

---

## 📂 Documentation

- **[Requirements](./docs/REQUIREMENTS.md):** what the app must do.
- **[Architecture](./docs/ARCHITECTURE.md):** how it is built, and where it runs.
- **[Dropped features](./docs/DROPPED_FEATURES.md):** what the app does not do, and why.
- **[Deployment](./.agents/skills/vm-deploy/SKILL.md):** how a version goes live.
