import { findArabicGenre } from '../genres.js';

/**
 * Decides whether a song is Arabic, and says why. In order:
 * 1. Arabic letters in the title, artist or album. Persian, Urdu and Kurdish share the alphabet, so
 *    a title with their own letters needs another sign as well.
 * 2. Arabic words in Latin letters ("Habibi"). Words other languages use too need a second sign.
 * 3. Artists known to be Arabic, by their full name. Common Arabic given names count too, unless
 *    Spotify's genres say the artist is from somewhere else.
 * 4. The Spotify genres of the artists.
 * Strict mode uses the title and known artists only.
 */

const ARABIC_LETTERS = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
// گ, چ, ڤ and پ are left out: Iraqi, Gulf and Egyptian titles use them
const OTHER_LANGUAGE_LETTERS = /[ٹڈڑںےہۂژکیەڕڵۆێ]/;
const ARABIC_SPELLING = /ة|(?:^|\s)ال[ء-ي]{3,}(?=\s|$)/;

/** Matches any of the words or phrases, but not inside a longer word. The match is in group 1. */
const anyOf = (terms) => {
    const longestFirst = [...terms].sort((a, b) => b.length - a.length);
    return new RegExp(`(?:^|[^\\p{L}\\p{N}])(${longestFirst.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
};

const KEYWORDS = anyOf([
    'Habibi', 'Hayati', 'Arabic', 'Arab', 'Shaabi', 'Tarab', 'Dabke', 'Mahraganat', 'Mawal',
    'Khaleeji', 'Khaliji', 'Baladi', 'Mizmar', 'Maghreb', 'Layali', 'Gharam', 'Ashqan', 'Albi', 'Ahlan', 'Ya Leil',
    'Omri', 'Fi Hagat', 'Yamma', 'Yallah', 'Bint', 'Rouh', 'Ahwak', 'Enta', 'Warda', '3liya', 'Habaytak'
]);

const SHARED_KEYWORDS = anyOf([
    'MENA', 'Middle East', 'Orient', 'Andalusian', 'Hob', 'Hiya', 'Yaba', 'Samra', 'Sahar', 'Shams', 'Zaman'
]);

// Full names. Those of two words or more also count inside a title ("Tribute to Amr Diab").
const FULL_NAMES = [
    'amr diab', 'mohamed mounir', 'tamer hosny', 'hamo bika', 'abdel halim hafez', 'umm kulthum', 'om kalthoum',
    'mostafa amar', 'hisham abbas', 'ehab tawfik', 'nancy ajram', 'haifa wehbe', 'wael kfoury', 'fares karam',
    'carole samaha', 'majida el roumi', 'ragheb alama', 'melhem zein', 'myriam fares', 'joseph attieh',
    'assi el hallani', 'julia boutros', 'ziad rahbani', 'marwan khoury', 'saber rebai', 'assala nasri',
    'george wassouf', 'samira tawfik', 'omar souleyman', 'faia younan', 'ibrahim tatlises', 'sahar taha',
    'lena chamamyan', 'fayrouz karawya', 'kazem al saher', 'saif nabeel', 'hatem al iraqi', 'rahma riad',
    'majid al mohandis', 'ali jassim', 'mohammed al salim', 'aseel hameem', 'hossam al rassam', 'cheb khaled',
    'cheb mami', 'cheb hasni', 'zina daoudia', 'saad lamjarred', 'hamid bouchnak', 'reda taliani', 'samira said',
    'abdul majeed abdullah', 'rashed al majed', 'hussain al jassmi', 'talal maddah', 'nawal el kuwaitia',
    'dalia mubarak', 'shamma hamdan', 'omar al-abdallat', 'diana karazon', 'zade dirani', 'mohamed wardi',
    'abdel karim al kabli', 'sharhabil ahmed', 'amir eid', 'marwan pablo', 'zap tharwat', 'telecom egypt',
    'mahmoud el esseily', 'hamza namira', 'racha rizk', 'dina el wedidi', 'ahmed mekky'
];

// Rare enough that the word alone says who it is, wherever it stands in the artist's name
const ONE_WORD_NAMES = anyOf([
    'cairokee', 'sharmoofers', 'wegz', 'shahyn', 'mozmin', 'laboudi', 'mekky', 'wedidi', 'chemix', 'dartro',
    'esseily', 'namira', 'ghaliaa', 'doumet', 'eljoee', 'chaama', 'ghizlane', 'lubany', 'hamaki', 'mahragan',
    'fairuz', 'fairouz', 'fayrouz', 'sherine', 'balqees', 'fnaire', 'soolking', 'faudel', 'legecy', 'ma3iz', 'daboor',
    'cheb', 'cheikha', 'tharwat', 'racha', 'marwan'
]);

// Common among Arabic artists, but also among Pakistani, Turkish and other ones
const GIVEN_NAMES = anyOf([
    'ahmed', 'mohamed', 'mohammed', 'mahmoud', 'mostafa', 'moustafa', 'saad', 'saeed', 'emad', 'hany',
    'hossam', 'kamel', 'samer', 'abd[eu]l(?=[\\s-]\\p{L})', 'abdallah', 'abdullah'
]);

// Names that artists elsewhere also use, so they count only as the whole name
const SHARED_NAMES = new Set([
    'ruby', 'sandy', 'dina', 'muslim', 'nour', 'elissa', 'hakim', 'latifa', 'amina', 'ahlam', 'ayed', 'balti', 'douzi',
    "l'artiste", 'hamza', 'zena', 'sary', 'perrie', 'melih', 'ramadan'
]);

const ARABIC_SCRIPT_NAMES = [
    'كايروكي', 'شارموفرز', 'ويجز', 'زاب ثروت', 'أنغام', 'مروان بابلو', 'شاهين', 'العسيلي', 'حمزة نمرة', 'غالية',
    'رشا رزق', 'عمرو دياب', 'محمد منير', 'تامر حسني', 'شيرين', 'حمو بيكا', 'عبد الحليم حافظ', 'أم كلثوم', 'حكيم',
    'حماقي', 'مصطفى قمر', 'هشام عباس', 'إيهاب توفيق', 'فيروز', 'إليسا', 'نانسي عجرم', 'هيفاء وهبي', 'وائل كفوري',
    'فارس كرم', 'كارول سماحة', 'ماجدة الرومي', 'راغب علامة', 'ملحم زين', 'ميريام فارس', 'جوزيف عطية', 'عاصي الحلاني',
    'جوليا بطرس', 'زياد الرحباني', 'مروان خوري', 'صابر الرباعي', 'أصالة نصري', 'جورج وسوف', 'سميرة توفيق',
    'عمر سليمان', 'فايا يونان', 'بلقيس', 'كاظم الساهر', 'سيف نبيل', 'حاتم العراقي', 'رحمة رياض', 'ماجد المهندس',
    'الشاب خالد', 'الشاب مامي', 'الشاب حسني', 'زينة الداودية', 'سعد لمجرد', 'دوزي', 'فناير', 'بلطي', 'لارتيست',
    'سولكينغ', 'سميرة سعيد', 'لطيفة', 'أحلام', 'راشد الماجد', 'حسين الجسمي', 'طلال مداح', 'نوال الكويتية',
    'ليجي-سي', 'ليجي سي', 'ماعيز', 'روبي', 'ساندي', 'دينا', 'مسلم', 'نور', 'احمد كامل', 'أحمد كامل', 'جدل',
    'أحمد سعد', 'احمد سعد', 'ميمز', 'مميز'
];

const FULL_NAME = anyOf(FULL_NAMES);
const ARABIC_SCRIPT_NAME = anyOf(ARABIC_SCRIPT_NAMES);
const ANY_ARTISTS = /various artists|فنانون متنوعون/i;

const matchIn = (pattern, text) => text?.match(pattern)?.[1] ?? null;

const isArabicScript = (text) =>
    ARABIC_LETTERS.test(text) && (!OTHER_LANGUAGE_LETTERS.test(text) || ARABIC_SPELLING.test(text));

const findKnownArtist = (text) =>
    matchIn(FULL_NAME, text) ?? matchIn(ONE_WORD_NAMES, text) ?? matchIn(ARABIC_SCRIPT_NAME, text);

/** A name that suggests an Arabic artist, unless Spotify's genres for the artist all say otherwise. */
const findLikelyName = (name) =>
    SHARED_NAMES.has(name.toLowerCase().trim()) ? name : matchIn(GIVEN_NAMES, name);

/** A sign that is enough by itself in a title or album name. */
const findInText = (text, field) => {
    if (!text) return null;
    if (isArabicScript(text)) return `Arabic script in ${field}`;
    const keyword = matchIn(KEYWORDS, text);
    if (keyword) return `Keyword: ${keyword} (${field})`;
    const artist = findKnownArtist(text);
    return artist ? `Artist match: ${artist} (in ${field})` : null;
};

const findInArtistName = (name, { strictMode, genres }) => {
    const known = findKnownArtist(name);
    if (known) return `Known artist: ${known}`;
    const likely = findLikelyName(name);
    if (likely && (genres.length === 0 || findArabicGenre(genres))) return `Artist match: ${likely}`;
    if (!strictMode && isArabicScript(name)) return 'Arabic script in artist';
    const keyword = matchIn(KEYWORDS, name);
    return keyword ? `Keyword: ${keyword} (artist)` : null;
};

const EVERY_SHARED_KEYWORD = new RegExp(SHARED_KEYWORDS, 'giu');

/** Different signs that are too weak alone. Two that agree are enough. */
const findWeakSigns = (texts) => {
    const signs = texts.filter(Boolean).flatMap(text => [
        ...[...text.matchAll(EVERY_SHARED_KEYWORD)].map(match => match[1].toLowerCase()),
        ...(ARABIC_LETTERS.test(text) ? ['Arabic letters'] : [])
    ]);
    return [...new Set(signs)];
};

const artistsOf = (track) => (track?.artists || []).filter(a => a?.name && !ANY_ARTISTS.test(a.name));

export class ArabicDetector {
    /**
     * Returns why the song counts as Arabic, or null. `genreMap` holds the Spotify genres that are
     * known so far, by artist id.
     */
    static detectTrack(item, { strictMode = false, genreMap = new Map() } = {}) {
        const track = item?.track || item;
        if (!track) return null;

        const inTitle = findInText(track.name, 'title');
        if (inTitle) return inTitle;

        const artists = artistsOf(track);
        for (const { id, name } of artists) {
            const inArtist = findInArtistName(name, { strictMode, genres: genreMap.get(id) || [] });
            if (inArtist) return inArtist;
        }
        if (strictMode) return null;

        const album = track.album?.name;
        const inAlbum = findInText(album, 'album');
        if (inAlbum) return inAlbum;

        const genre = findArabicGenre(artists.flatMap(a => genreMap.get(a.id) || []));
        if (genre) return `Genre Match ("${genre}")`;

        const weakSigns = findWeakSigns([track.name, ...artists.map(a => a.name), album]);
        return weakSigns.length > 1 ? `Keywords: ${weakSigns.join(' + ')}` : null;
    }

    /** Whether knowing the genres of this song's artists could change the answer. */
    static needsGenres(item) {
        const track = item?.track || item;
        return artistsOf(track).some(a => findLikelyName(a.name)) || !ArabicDetector.detectTrack(track);
    }
}
