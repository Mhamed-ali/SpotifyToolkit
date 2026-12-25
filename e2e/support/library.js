import { FakeSpotify, SOMEONE_ELSE, song } from './fakeSpotify.js';

export const THIS_YEAR = new Date().getFullYear();

const release = (year) => ({ album: { id: `album${year}`, name: 'Test Album', release_date: `${year}-01-01`, images: [] } });
const today = new Date().toISOString();

export const NOUR = song('Nour El Ain', 'Amr Diab', { ...release(1996), added: '2021-05-01T00:00:00Z' });
export const KIFAK = song('Kifak Inta', 'Fairuz', { ...release(1991), added: today });
export const NOSS = song('Ah W Noss', 'Nancy Ajram', { ...release(2004), added: today });
export const YELLOW = song('Yellow', 'Coldplay', { ...release(2000), added: '2021-03-01T00:00:00Z', popularity: 90 });
export const HELLO = song('Hello', 'Adele', { ...release(2015), added: '2022-03-01T00:00:00Z', popularity: 80 });
export const LEVITATING = song('Levitating', 'Dua Lipa', { ...release(2020), added: '2023-03-01T00:00:00Z' });
export const GONE = song('Clocks', 'Coldplay', { ...release(2002), added: '2020-03-01T00:00:00Z', is_playable: false });
export const PLAYABLE_CLOCKS = song('Clocks', 'Coldplay', { ...release(2002), id: 'clocksnew' });

/**
 * Seven songs: three Arabic, one of them ("Kifak Inta") liked but in no playlist, one that no longer
 * plays ("Clocks"), and one ("Yellow") that is twice in "Mix". "Top hits" belongs to someone else.
 */
export const library = (extra = {}) => new FakeSpotify({
    liked: [NOUR, YELLOW, HELLO, KIFAK],
    playlists: {
        'Mix': [NOUR, YELLOW, GONE, YELLOW],
        'Party': [HELLO, NOSS],
        'Top hits': { owner: SOMEONE_ELSE, songs: [YELLOW, LEVITATING] }
    },
    genres: { artistcoldplay: ['alternative rock'], artistadele: ['pop'], artistdualipa: ['dance pop'] },
    countries: { artistcoldplay: 'GB', artistadele: 'GB', artistamrdiab: 'EG', artistnancyajram: 'LB' },
    top: [HELLO, YELLOW],
    recent: [LEVITATING],
    ...extra
});
