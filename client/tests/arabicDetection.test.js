import test from 'node:test';
import assert from 'node:assert/strict';
import {
    NO_CORRECTIONS,
    correct,
    countCorrections,
    findCorrection,
    loadCorrections,
    saveCorrections
} from '../src/services/arabicCorrections.js';
import { ArabicDetector } from '../src/services/filters/ArabicDetector.js';
import { findArabicGenre, matchGenre } from '../src/services/genres.js';
import { memoryStorage } from './helpers.js';

const item = (name, artist = 'Someone', { album = 'Album', artistId = 'a1' } = {}) => ({
    track: { id: `${name}-${artist}`, name, artists: [{ id: artistId, name: artist }], album: { name: album } }
});
const detect = (songItem, { genres, ...options } = {}) =>
    ArabicDetector.detectTrack(songItem, { genreMap: new Map(genres ? [['a1', genres]] : []), ...options });

test('Arabic detection: says why a song counts as Arabic', () => {
    const cases = [
        [item('البخت'), 'Arabic script in title'],
        [item('Song', 'مغني جديد'), 'Arabic script in artist'],
        [item('My Habibi Song'), 'Keyword: Habibi (title)'],
        [item('Track', 'Band', { album: 'Layali Chill' }), 'Keyword: Layali (album)'],
        [item('Roma', 'Cairokee'), 'Known artist: Cairokee'],
        [item('A Tribute to Amr Diab', 'Band'), 'Artist match: Amr Diab (in title)'],
        [item('Song', 'فرقة كايروكي'), 'Known artist: كايروكي'],
        [item('Song', 'Ruby'), 'Artist match: Ruby'],
        [item('Ghareeb', 'Mahmoud Something'), 'Artist match: Mahmoud'],
        [item('Zaman ya shams'), 'Keywords: zaman + shams']
    ];
    cases.forEach(([songItem, reason]) => assert.equal(detect(songItem), reason, reason));
    assert.equal(detect(item('Midnight', 'Indie Singer'), { genres: ['indie', 'egyptian pop'] }), 'Genre Match ("egyptian pop")');
});

test('Arabic detection: songs from elsewhere are left out', () => {
    const cases = [
        item('Happy Anniversary', 'John', { album: 'Love' }),
        item('Hiya', 'Band'),
        item('Egypt Station', 'Paul McCartney', { album: 'Egypt Station' }),
        item('Straight Up', 'Paula Abdul'),
        item('Poinciana', 'Ahmad Jamal'),
        item('Zaman', 'Tarkan'),
        item('Song', 'Various Artists'),
        // Persian and Urdu share the alphabet
        item('پیار ہوا', 'Someone'),
        item('دلم گرفته ژ', 'Someone')
    ];
    cases.forEach(songItem => assert.equal(detect(songItem), null, songItem.track.name));
});

test('Arabic detection: genres settle names that are common in several countries', () => {
    const rafi = item('Chaudhvin Ka Chand', 'Mohammed Rafi');
    assert.equal(detect(rafi, { genres: ['filmi', 'ghazal'] }), null);
    assert.equal(detect(item('Song', 'Ruby'), { genres: ['dance pop'] }), null);
    assert.equal(detect(item('Song', 'Ruby'), { genres: ['egyptian pop', 'arab pop'] }), 'Artist match: Ruby');
    // So the app must look these genres up, but not those of a song that is Arabic anyway
    assert.equal(ArabicDetector.needsGenres(rafi), true);
    assert.equal(ArabicDetector.needsGenres(item('Midnight', 'Indie Singer')), true);
    assert.equal(ArabicDetector.needsGenres(item('حبيبي', 'Indie Singer')), false);
});

test('Arabic detection: strict mode uses titles and known artists only', () => {
    const strict = { strictMode: true };
    assert.equal(detect(item('Song', 'فرقة كايروكي'), strict), 'Known artist: كايروكي');
    assert.equal(detect(item('Song', 'مغني جديد'), strict), null);
    assert.equal(detect(item('Track', 'Band', { album: 'Layali' }), strict), null);
    assert.equal(detect(item('Midnight', 'Singer'), { ...strict, genres: ['egyptian pop'] }), null);
});

test('Genres: matched by whole words', () => {
    assert.equal(findArabicGenre(['indie rock', 'arabesk', 'samurai', null]), null);
    assert.equal(findArabicGenre(['pop', 'raï']), 'raï');
    const families = {
        therapy: 'chill',
        'k-pop': 'pop',
        'dance pop': 'pop',
        'progressive house': 'electronic',
        metalcore: 'rock',
        'film score': 'chill',
        'hip hop': 'hiphop',
        'egyptian hip hop': 'arabic'
    };
    Object.entries(families).forEach(([genre, family]) => assert.equal(matchGenre([genre]), family, genre));
    assert.equal(matchGenre([]), 'unknown');
});

test('Corrections: the answer for a song wins over the one for its artist, and both are remembered', () => {
    const [one, two] = [item('One').track, item('Two').track];
    let corrections = correct(NO_CORRECTIONS, [one], true);
    assert.equal(findCorrection(corrections, one), true);
    assert.equal(findCorrection(corrections, two), undefined);

    corrections = correct(corrections, [two], false, { wholeArtists: true });
    assert.equal(findCorrection(corrections, one), true);
    assert.equal(findCorrection(corrections, two), false);
    assert.deepEqual(countCorrections(corrections), { songs: 1, artists: 1 });

    // Asking for the whole artist also replaces the earlier answer for the ticked song
    corrections = correct(corrections, [one], false, { wholeArtists: true });
    assert.equal(findCorrection(corrections, one), false);
    assert.deepEqual(NO_CORRECTIONS, { tracks: {}, artists: {} });

    const storage = memoryStorage();
    saveCorrections('me', corrections, storage);
    assert.deepEqual(loadCorrections('me', storage), corrections);
    assert.deepEqual(loadCorrections('other', storage), NO_CORRECTIONS);
    storage.setItem('toolkit_arabic_corrections_me', '{broken');
    assert.deepEqual(loadCorrections('me', storage), NO_CORRECTIONS);
});
