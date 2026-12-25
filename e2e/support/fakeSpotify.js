/**
 * A small Spotify that lives in the test: it holds playlists, answers the requests the app sends,
 * and changes its playlists the way the real one does. Nothing reaches the internet.
 */
export const ME = { id: 'me', display_name: 'Test User' };
export const SOMEONE_ELSE = { id: 'someone', display_name: 'Someone Else' };

const slug = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** A song. `extra` overrides any field that Spotify sends, or sets `added`, the date it was added. */
export const song = (name, artist = 'Coldplay', { added = '2021-03-01T00:00:00Z', ...extra } = {}) => {
    const id = extra.id ?? slug(`${name}${artist}`);
    return {
        id,
        uri: `spotify:track:${id}`,
        name,
        artists: [].concat(artist).map(one => ({ id: `artist${slug(one)}`, name: one })),
        album: { id: 'album', name: 'Test Album', release_date: '2010-01-01', images: [] },
        duration_ms: 200000,
        popularity: 50,
        explicit: false,
        is_playable: true,
        added,
        ...extra
    };
};

export const songs = (count, name, artist, extra) =>
    Array.from({ length: count }, (_, i) => song(`${name} ${i + 1}`, artist, extra));

const error = (status, message = 'Refused') => [status, { error: { status, message } }];

export class FakeSpotify {
    /** `playlists` maps names to lists of songs, or to `{ owner, songs, ... }`. */
    constructor({ liked = [], playlists = {}, catalog = [], genres = {}, countries = {}, top = [], recent = [] } = {}) {
        this.liked = [...liked];
        this.playlists = Object.entries(playlists).map(([name, value], i) => {
            const { songs: list, ...rest } = Array.isArray(value) ? { songs: value } : value;
            return { id: `list${i}`, name, owner: ME, songs: [...list], ...rest };
        });
        this.genres = genres;
        /** What Wikidata knows: artist ids and the codes of their countries */
        this.countries = countries;
        this.top = top;
        this.recent = recent;
        this.searchResults = [];
        this.known = new Map([...liked, ...this.playlists.flatMap(p => p.songs), ...catalog].map(s => [s.uri, s]));
        /** Every request that changes something, such as "POST /playlists/mix/items" */
        this.changes = [];
        /** Every request, also those that only read, such as "GET /playlists/mix/items" */
        this.requests = [];
        this.isLoggedIn = true;
        this.token = 1;
        /** Return `[status, body]` from this to replace the normal answer, or a promise to delay it. */
        this.intercept = () => null;
    }

    playlist(name) {
        return this.playlists.find(p => p.name === name);
    }

    /** The names of the songs in a playlist, in order. */
    names(name) {
        return (name === 'Liked Songs' ? this.liked : this.playlist(name).songs).map(s => s.name);
    }

    find(uri) {
        return this.known.get(uri) ?? song(uri, 'Unknown', { id: uri.split(':')[2] });
    }

    async answer(method, url, body) {
        const path = url.pathname.replace('/v1', '');
        this.requests.push(`${method} ${path}`);
        const intercepted = await this.intercept(method, path, url.searchParams, body);
        if (intercepted) return intercepted;
        if (method !== 'GET') this.changes.push(`${method} ${path}`);

        const { searchParams: query } = url;
        const list = (name) => query.get(name).split(',');
        const offset = Number(query.get('offset') ?? 0);
        const limit = Number(query.get('limit') ?? 50);
        const page = (items) => ({ items: items.slice(offset, offset + limit), total: items.length, limit, offset, next: null });

        switch (`${method} ${path}`) {
            case 'GET /me': return [200, ME];
            case 'GET /me/playlists': return [200, { items: this.playlists.map(p => this.describe(p)), next: null }];
            case 'POST /me/playlists': return this.create(body);
            case 'GET /me/tracks': return [200, page(this.liked.map(s => ({ added_at: s.added, track: s })))];
            case 'PUT /me/library':
                this.liked.push(...list('uris').map(uri => this.find(uri)).filter(s => !this.liked.includes(s)));
                return [200, {}];
            case 'DELETE /me/library':
                this.liked = this.liked.filter(s => !list('uris').includes(s.uri));
                return [200, {}];
            case 'GET /me/top/tracks': return [200, { items: this.top }];
            case 'GET /me/top/artists':
                return [200, { items: this.top.flatMap(s => s.artists).map(a => ({ ...a, genres: this.genres[a.id] ?? [], images: [] })) }];
            case 'GET /me/player/recently-played':
                return [200, { items: this.recent.map(track => ({ track, played_at: '2026-01-01T00:00:00Z' })) }];
            case 'GET /artists': return [200, { artists: list('ids').map(id => ({ id, genres: this.genres[id] ?? [] })) }];
            case 'GET /tracks': return [200, { tracks: list('ids').map(id => this.find(`spotify:track:${id}`)) }];
            case 'GET /search': return [200, { tracks: { items: this.searchResults } }];
        }

        const [, id, isItems] = path.match(/^\/playlists\/(\w+)(\/items)?$/) ?? [];
        const playlist = this.playlists.find(p => p.id === id);
        if (!playlist) return error(404, 'Not found');
        if (!isItems) return [200, this.describe(playlist)];
        if (method === 'GET') return [200, page(playlist.songs.map(s => ({ added_at: s.added, item: s })))];
        if (playlist.owner !== ME) return error(403, 'Forbidden');
        return this.change(method, playlist, body);
    }

    /** The answer of Wikidata, which the app asks for the countries of artists. */
    async answerWikidata(query) {
        this.requests.push('POST /wikidata');
        const intercepted = await this.intercept('POST', '/wikidata', query);
        if (intercepted) return intercepted;
        const known = Object.entries(this.countries).filter(([id]) => query.includes(`"${id}"`));
        const bindings = known.map(([id, code]) => ({ id: { value: id }, kind: { value: 'origin' }, code: { value: code } }));
        return [200, { results: { bindings } }];
    }

    change(method, playlist, body) {
        if (method === 'POST') {
            playlist.songs.push(...body.uris.map(uri => this.find(uri)));
        } else if (method === 'DELETE') {
            const uris = body.items.map(item => item.uri);
            playlist.songs = playlist.songs.filter(s => !uris.includes(s.uri));
        } else {
            const { range_start: start, range_length: length, insert_before: before } = body;
            const block = playlist.songs.splice(start, length);
            playlist.songs.splice(before > start ? before - length : before, 0, ...block);
        }
        playlist.version = (playlist.version ?? 1) + 1;
        return [method === 'POST' ? 201 : 200, { snapshot_id: `v${playlist.version}` }];
    }

    create({ name }) {
        const playlist = { id: `new${this.playlists.length}`, name, owner: ME, songs: [] };
        this.playlists.unshift(playlist);
        return [201, this.describe(playlist)];
    }

    describe({ id, name, owner, songs: list, version = 1 }) {
        return {
            id, name, owner,
            public: false,
            collaborative: false,
            items: { total: list.length },
            snapshot_id: `v${version}`
        };
    }
}
