/**
 * Reduces a name to its letters and digits, and writes Arabic letters that are often swapped the
 * same way (أ and ا, ة and ه). Returns '' for a name made of symbols only.
 */
export const normalizeText = (text) =>
    String(text ?? '')
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/ؤ/g, 'و')
        .replace(/ئ/g, 'ي')
        .replace(/[^\p{L}\p{N}]/gu, '');

const EDITION = [
    '(?:\\d{4}\\s+)?(?:digital(?:ly)?\\s+)?remaster(?:ed)?(?:\\s+(?:version|\\d{4}))*',
    'radio edit',
    'single version',
    'album version',
    'original mix',
    'bonus track'
].join('|');
const GUESTS = '(?:feat\\.?|ft\\.?|featuring|with)\\s[^)\\]]*';
const IN_BRACKETS = new RegExp(`\\s*[([]\\s*(?:${GUESTS}|(?:${EDITION})[^)\\]]*)[)\\]]`, 'gi');
const AFTER_DASH = new RegExp(`\\s+-\\s+(?:${EDITION})\\s*$`, 'i');
const LIVE = /\s*[([]\s*live\b[^)\]]*[)\]]/gi;

/** A song title without its edition or guest artists: "Yellow - Remastered 2011" becomes "yellow". */
export const normalizeRecordingTitle = (title) => {
    const stripped = String(title ?? '').replace(IN_BRACKETS, '').replace(AFTER_DASH, '');
    return normalizeText(stripped) || normalizeText(title);
};

/** Like normalizeRecordingTitle, but a live version also counts as the same song. */
export const normalizeTitle = (title) => normalizeRecordingTitle(String(title ?? '').replace(LIVE, ''));

const REMASTER = /(?:[([]|\s-\s)([^()[\]]*\bremaster(?:ed)?\b[^()[\]]*)/i;

/** 'remaster' with its year for a title such as "Yellow - 2011 Remaster", or '' for any other title. */
export const remasterOf = (title) => {
    const [, label] = REMASTER.exec(String(title ?? '')) ?? [];
    return label ? `remaster${label.match(/\d{4}/)?.[0] ?? ''}` : '';
};
