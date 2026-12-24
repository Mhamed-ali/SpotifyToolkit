import test from 'node:test';
import assert from 'node:assert/strict';
import {
    findBestPlayableReplacement,
    isTrackUnplayableOrLocal,
    matchLocalLibraryReplacements,
    needsPlayabilityCheck,
    resolveSpotifyTrackReplacement
} from '../src/services/analysis.utils.js';
import { song } from './helpers.js';

test('Unavailable songs: an empty country list is a question for Spotify, not an answer', () => {
    assert.equal(isTrackUnplayableOrLocal(null), true);
    assert.equal(isTrackUnplayableOrLocal({ track: { is_local: true, id: '1' } }), true);
    assert.equal(isTrackUnplayableOrLocal({ track: { is_playable: false, id: '1' } }), true);
    assert.equal(isTrackUnplayableOrLocal({ track: { available_markets: [], id: '1' } }), false);
    assert.equal(isTrackUnplayableOrLocal({ track: { available_markets: ['EG'], id: '1' } }), false);
    assert.equal(needsPlayabilityCheck({ available_markets: [], id: '1' }), true);
    assert.equal(needsPlayabilityCheck({ available_markets: [], id: '1', is_playable: true }), false);
    assert.equal(needsPlayabilityCheck({ available_markets: ['EG'], id: '1' }), false);
});

test('Replacements: found by recording code, then by title, artist and length, then by looser matches', async () => {
    const deadItem = {
        track: {
            id: 'dead_1',
            uri: 'spotify:track:dead_1',
            name: 'Roma - Remastered',
            duration_ms: 244000,
            is_playable: false,
            artists: [{ id: 'a1', name: 'Cairokee' }, { id: 'a2', name: 'Marwan Pablo' }],
            external_ids: { isrc: 'EG1234567890' }
        }
    };
    const isrcCandidate = {
        id: 'live_isrc',
        uri: 'spotify:track:live_isrc',
        name: 'Roma',
        duration_ms: 244100,
        popularity: 80,
        available_markets: ['EG', 'US'],
        artists: [{ id: 'a1', name: 'Cairokee' }],
        external_ids: { isrc: 'EG1234567890' }
    };
    const fuzzyCandidate = {
        id: 'live_fuzzy',
        uri: 'spotify:track:live_fuzzy',
        name: 'Roma',
        duration_ms: 245500,
        popularity: 75,
        available_markets: ['EG'],
        artists: [{ id: 'a1', name: 'Cairokee' }],
        external_ids: { isrc: 'EG9999999999' }
    };
    const sharedArtistCandidate = {
        id: 'live_shared',
        uri: 'spotify:track:live_shared',
        name: 'Roma',
        duration_ms: 248000,
        popularity: 65,
        available_markets: ['EG'],
        artists: [{ id: 'a2', name: 'Marwan Pablo' }]
    };
    const unplayableCandidate = {
        id: 'still_dead',
        uri: 'spotify:track:still_dead',
        name: 'Roma',
        duration_ms: 244000,
        is_playable: false,
        artists: [{ id: 'a1', name: 'Cairokee' }],
        external_ids: { isrc: 'EG1234567890' }
    };

    const tier3Match = findBestPlayableReplacement(deadItem, [unplayableCandidate, fuzzyCandidate, isrcCandidate]);
    assert.ok(tier3Match);
    assert.equal(tier3Match.track.id, 'live_isrc');
    assert.equal(tier3Match.tier, 3);
    assert.match(tier3Match.matchReason, /ISRC/);

    const tier2Match = findBestPlayableReplacement(deadItem, [unplayableCandidate, sharedArtistCandidate, fuzzyCandidate]);
    assert.ok(tier2Match);
    assert.equal(tier2Match.track.id, 'live_fuzzy');
    assert.equal(tier2Match.tier, 2);
    assert.match(tier2Match.matchReason, /Exact Title, Artist & Duration/);

    const tier1Match = findBestPlayableReplacement(deadItem, [unplayableCandidate, sharedArtistCandidate]);
    assert.ok(tier1Match);
    assert.equal(tier1Match.track.id, 'live_shared');
    assert.equal(tier1Match.tier, 1);
    assert.match(tier1Match.matchReason, /Title & Artist Match/);

    assert.equal(findBestPlayableReplacement(deadItem, [unplayableCandidate]), null);
    assert.equal(findBestPlayableReplacement(null, [isrcCandidate]), null);

    // Test Stage 1 (matchLocalLibraryReplacements) and Stage 2/3 (resolveSpotifyTrackReplacement)
    const stage1Map = matchLocalLibraryReplacements([deadItem], [{ track: isrcCandidate }]);
    assert.equal(stage1Map.dead_1.track.id, 'live_isrc');
    assert.deepEqual(matchLocalLibraryReplacements([], []), {});

    const stage2Resolved = await resolveSpotifyTrackReplacement(deadItem, async (query) => {
        if (query.startsWith('isrc:')) return [isrcCandidate];
        return [];
    });
    assert.equal(stage2Resolved.track.id, 'live_isrc');

    const stage3FallbackResolved = await resolveSpotifyTrackReplacement(deadItem, async (query) => {
        if (query.startsWith('isrc:')) throw new Error('ISRC failed');
        return [fuzzyCandidate];
    });
    assert.equal(stage3FallbackResolved.track.id, 'live_fuzzy');

    // Test Arabic orthography + secondary co-artist fallback (e.g. "اغنية اقوى ميكس من وي" -> "أقوى ميكس" by Wegz)
    const deadArabicSponsor = {
        track: {
            id: 'dead_we',
            uri: 'spotify:track:dead_we',
            name: 'اغنية اقوى ميكس من وي',
            duration_ms: 190000,
            is_playable: false,
            artists: [{ name: 'Telecom Egypt' }, { name: 'Ahmed Mekky' }, { name: 'Wegz' }]
        }
    };
    const playableWegzCandidate = {
        id: 'live_wegz',
        uri: 'spotify:track:live_wegz',
        name: 'أقوى ميكس',
        duration_ms: 198000,
        popularity: 72,
        available_markets: ['EG'],
        artists: [{ name: 'Ahmed Mekky' }, { name: 'Wegz' }]
    };
    const resolvedArabicFallback = await resolveSpotifyTrackReplacement(deadArabicSponsor, async (query) => {
        // Primary query includes "Telecom Egypt" and returns empty; secondary fallback query omits sponsor and succeeds
        if (query.includes('Telecom')) return [];
        return [playableWegzCandidate];
    });
    assert.ok(resolvedArabicFallback);
    assert.equal(resolvedArabicFallback.track.id, 'live_wegz');
    assert.equal(resolvedArabicFallback.tier, 1);
    assert.match(resolvedArabicFallback.matchReason, /Same Artist & Title/);

    // Test alternative/original artist fallback (Tier 0.5) when cover uploader is delisted
    const deadCoverItem = {
        track: {
            id: 'dead_cover',
            uri: 'spotify:track:dead_cover',
            name: 'Just A Boy - Japanese Rap',
            duration_ms: 205000,
            is_playable: false,
            artists: [{ name: 'elude' }]
        }
    };
    const altArtistCandidate = {
        id: 'live_diivane',
        uri: 'spotify:track:live_diivane',
        name: 'Just a Boy',
        duration_ms: 195000,
        popularity: 64,
        available_markets: ['EG'],
        artists: [{ name: 'DIIVANE' }]
    };
    const exactDurAltCandidate = {
        id: 'live_exact_dur_alt',
        uri: 'spotify:track:live_exact_dur_alt',
        name: 'Just a Boy',
        duration_ms: 204000,
        popularity: 70,
        available_markets: ['EG'],
        artists: [{ name: 'Hozier' }]
    };
    const resolvedAlt = await resolveSpotifyTrackReplacement(deadCoverItem, async (query) => {
        if (query.includes('elude')) return [];
        return [altArtistCandidate];
    });
    assert.ok(resolvedAlt);
    assert.equal(resolvedAlt.track.id, 'live_diivane');
    assert.equal(resolvedAlt.tier, 0.5);
    assert.match(resolvedAlt.matchReason, /Alternative Version \(DIIVANE\)/);

    const exactDurAltMatch = findBestPlayableReplacement(deadCoverItem, [exactDurAltCandidate], 'Spotify Search');
    assert.equal(exactDurAltMatch.tier, 0.5);
    assert.match(exactDurAltMatch.matchReason, /Same Title & Duration \(Hozier\)/);

    assert.equal(await resolveSpotifyTrackReplacement(null, null), null);
});

test('Replacement matching: only the same song is exact', () => {
    const dead = { track: song('dead', { name: 'Hello', artists: [{ name: 'Adele' }], is_playable: false }) };
    const isExact = (extra) =>
        findBestPlayableReplacement(dead, [song('new', { name: 'Hello', artists: [{ name: 'Adele' }], ...extra })])?.isExact;
    assert.equal(isExact({ duration_ms: 202000 }), true);
    assert.equal(isExact({ name: 'Hello (Live at Wembley)', duration_ms: 201000 }), false);
    assert.equal(isExact({ duration_ms: undefined }), false);
    assert.equal(isExact({ name: 'Hello Goodbye Again', duration_ms: 400000 }), false);
    assert.equal(isExact({ artists: [{ name: 'Lionel Richie' }], duration_ms: 201000 }), false);
});

test('Replacement search: a failed search is not the same as no match', async () => {
    const dead = { track: song('dead', { name: 'Hello', artists: [{ name: 'Adele' }], is_playable: false, external_ids: { isrc: 'X1' } }) };
    const down = async () => { throw new Error('Search down'); };
    await assert.rejects(resolveSpotifyTrackReplacement(dead, down), /Search down/);
    assert.equal(await resolveSpotifyTrackReplacement(dead, async () => []), null);
    // One search failed and the other found nothing, so nobody knows
    const byCode = async (query) => (query.startsWith('isrc:') ? down() : []);
    await assert.rejects(resolveSpotifyTrackReplacement(dead, byCode), /Search down/);
    // One search failed, but the other found the song
    const found = song('new', { name: 'Hello', artists: [{ name: 'Adele' }] });
    const byTitle = async (query) => (query.startsWith('isrc:') ? down() : [found]);
    assert.equal((await resolveSpotifyTrackReplacement(dead, byTitle)).track.id, 'new');
});
