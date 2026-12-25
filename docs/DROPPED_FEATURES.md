# 🚫 Dropped Features, and Why

**Last Updated:** December 25, 2026

Features that were planned, built or asked for, and that the app does not have. Add a line here whenever a feature is dropped, so that nobody has to find out twice.

**The rule:** a feature must work for everyone who logs in, with what Spotify gives every user. What works for only one account, or only after someone sends for a personal file, is not built.

---

## Dropped because Spotify does not give the data to apps

| Feature | Why it was dropped | What the app does instead |
| :--- | :--- | :--- |
| **Import of the "Extended streaming history"** (planned for 3.1) | It is a personal file. Each user has to request their own from Spotify, wait up to weeks for it, and load it by hand. Without the file the feature is empty. | **Insights** uses the library and Spotify's own top lists, which every user has. |
| **Exact play counts, minutes listened, streaks, and songs you never played** (planned for 3.1) | Only that file has them. Spotify gives apps the order of the top songs without any counts, and only the last 50 plays. | **Top songs** shows the order, and what moved since the last visit. |
| **Most played songs of exactly 3 months, or of all time** | Spotify has three lists only: about 4 weeks, 6 months and 12 months. The list it calls "long term" was named "All time" here by mistake. | **Insights** uses the nearest list and names it. Everything about when songs were *added* is exact for every period. |
| **Sorting or grouping by mood, energy, danceability, tempo or key** ("Vibe Check", and the Danceability column in Excel) | Spotify closed Audio Features and Audio Analysis to newer apps on [November 27, 2024](https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api). | Grouping by genre, artist, decade, country and popularity. |
| **Recommendations, similar songs and similar artists** | Closed on the same day. | None. |
| **Spotify's own playlists, such as Discover Weekly and the charts** | Closed on the same day. | Playlists that people made can be opened by link. |
| **A genre for every song** | Spotify gives genres to artists, not to songs, and lists none for many artists. | A song without one gets the genre of the artist's other songs when those agree. The rest is shown as unknown, with the reason. |

## Dropped from the ideas taken from Trackify

[Trackify](https://trackify.am) has a dashboard that Insights learned from. These parts were left out on purpose.

| Feature | Why it was dropped | What the app does instead |
| :--- | :--- | :--- |
| **Counting plays from now on, by asking Spotify again and again** | It needs a server that watches every user day and night and keeps what they listen to. Spotify shares only the last 50 plays at a time, so plays between two questions get lost. This app stores nothing about its users on the server. | **Insights** shows the songs played last, with the time. Calendar and recaps use the days on which songs were *added*. |
| **Hours of the day, listening streaks and hours listened** | They need every play, see the line above. | The calendar shows on which days songs were added. |
| **A country for every song** | Spotify does not say where an artist is from. Wikidata does, but it does not know every artist. | Songs of artists it does not know are shown as "Unknown country". |
| **A map of the world** | It is hard to use on a phone, small countries disappear on it, and it is a large file to load. | A list of countries with the number of songs, which can be chosen and saved. |

## Dropped because Spotify does not allow the change

| Feature | Why it was dropped | What the app does instead |
| :--- | :--- | :--- |
| **Deleting or replacing songs in playlists of other people** | They are read-only. Only the owner, and people the owner invited, can change a playlist. | Says that the playlist is read-only, and offers to add a version that plays to Liked Songs. |
| **Removing local files from a playlist** | Spotify does not let apps do that. | Shows them, and leaves them out of the duplicates. |
| **Faster Undo, by replacing the whole playlist at once** | Every song would get today as the date it was added. | Undo puts back only what changed. |

## Dropped for other reasons

| Feature | Why it was dropped | What the app does instead |
| :--- | :--- | :--- |
| **Anghami** (built, then removed) | Its interface for developers is not open yet, and access needs a partnership. What is described can only read: it cannot save, remove or sort songs. | Spotify only. |
| **Friends, comparing taste with others, and public charts** | They need many users, and their data on a server. This app stores nothing about its users on the server. | None. |
| **A rewrite in Next.js** (the old branch that is still named `main`. The main branch is `production`) | The owner chose to continue with the current app, which already did more. | This app. |
