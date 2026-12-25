/**
 * The themes that the user can choose in Settings. In the code a theme is a skin, because `theme` is
 * light or dark. The colors, type and shapes of a skin are in styles/themes, and those of the first
 * one in styles/tokens.css.
 */
export const SKINS = [
    { id: 'classic', name: 'Classic', text: 'Calm and green' },
    { id: 'hifi', name: 'Hi-fi', text: 'A stereo with LED lights' },
    { id: 'poster', name: 'Film poster', text: 'Old Egyptian cinema' },
    { id: 'mixtape', name: 'Mixtape', text: 'A home-made cassette' },
    { id: 'gallery', name: 'Gallery', text: 'Black, white and big covers', hasLargeCovers: true }
];

/** The look until the user chooses one. index.html has it too, for the first paint. */
export const DEFAULT_SKIN = 'gallery';
export const DEFAULT_THEME = 'dark';

export const findSkin = (id) => SKINS.find(skin => skin.id === id);
