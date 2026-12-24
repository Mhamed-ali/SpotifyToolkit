/**
 * Spotify's genre names are matched by whole words, so "therapy" is not rap, "arabesk" (Turkish)
 * is not Arabic and "samurai" is not raï.
 */
const words = (pattern) => new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, 'iu');

const ARABIC = words([
    'arab', 'arabic', 'arabe', 'egyptian', 'egypt', 'sha+bi', 'cha+bi', 'mahragan(?:at)?', 'khaliji', 'khaleeji',
    'ra[iï]', 'levantine', 'levant', 'lebanese', 'maghreb', 'maghrebi', 'moroccan', 'algerian', 'tunisian', 'libyan',
    'sudanese', 'iraqi', 'syrian', 'jordanian', 'palestinian', 'saudi', 'kuwaiti', 'emirati', 'yemeni', 'nubian',
    'dabke', 'belly dance', 'middle eastern', 'mena', 'tarab', 'gnawa', 'bedouin'
].join('|'));

// The first family that matches wins
const FAMILIES = [
    ['arabic', ARABIC],
    ['hiphop', words('hip[ -]?hop|rap|trap|drill|grime|r&b|rnb|urban')],
    ['electronic', words('edm|electro\\w*|\\w*house|\\w*techno|\\w*trance|dubstep|drum and bass|dnb|jungle|synthwave|downtempo|club')],
    ['rock', words('\\w*rock|\\w*metal|(?:hard|metal|death|grind|math)core|\\w*punk|indie|alternative|grunge|shoegaze|emo|screamo')],
    ['pop', words('\\w*pop|\\w*dance|disco|latin\\w*|reggaeton')]
];

/** Returns the first genre in the list that is an Arabic one, or null. */
export const findArabicGenre = (genres = []) => genres.find(genre => typeof genre === 'string' && ARABIC.test(genre)) ?? null;

/** The genre family for an artist's genres: 'unknown' without any, 'chill' when none of the families fit. */
export const matchGenre = (genres = []) => {
    if (genres.length === 0) return 'unknown';
    return FAMILIES.find(([, pattern]) => genres.some(genre => pattern.test(genre)))?.[0] ?? 'chill';
};
