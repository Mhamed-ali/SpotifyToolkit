import {
    ArrowLeftRight, ChartColumn, Copy, House, Inbox, ListMusic, MoonStar, Trophy, WandSparkles
} from 'lucide-react';

/**
 * The tools of the app. `usesScope` marks those that look at the playlists chosen in the sidebar;
 * the others look at the whole library or have their own choice. `isPhoneTab` puts a tool in the
 * bar at the bottom on phones.
 */
export const WORKFLOWS = [
    { id: 'home', icon: House, title: 'Home', isPhoneTab: true },
    { id: 'songs', icon: ListMusic, title: 'All songs', usesScope: true, newPlaylistName: 'My songs' },
    { id: 'arabic', icon: MoonStar, title: 'Arabic songs', shortTitle: 'Arabic', usesScope: true, isPhoneTab: true, newPlaylistName: 'My Arabic songs' },
    { id: 'duplicates', icon: Copy, title: 'Duplicates', usesScope: true, isPhoneTab: true, newPlaylistName: 'Duplicate songs' },
    { id: 'unsorted', icon: Inbox, title: 'Unsorted', newPlaylistName: 'Unsorted songs' },
    { id: 'smart', icon: WandSparkles, title: 'Smart playlists' },
    { id: 'compare', icon: ArrowLeftRight, title: 'Compare', newPlaylistName: 'Combined playlist' },
    { id: 'top50', icon: Trophy, title: 'Top songs', newPlaylistName: 'My top songs' },
    { id: 'insights', icon: ChartColumn, title: 'Insights', usesScope: true, isPhoneTab: true, newPlaylistName: 'My mix' }
];

export const findWorkflow = (id) => WORKFLOWS.find(workflow => workflow.id === id);

const START_WORKFLOW_KEY = 'pending_workflow';
const START_LINK_KEY = 'pending_playlist_link';

const saveStart = ({ workflow, link }) => {
    localStorage.removeItem(START_WORKFLOW_KEY);
    localStorage.removeItem(START_LINK_KEY);
    if (workflow) localStorage.setItem(START_WORKFLOW_KEY, workflow);
    if (link) localStorage.setItem(START_LINK_KEY, link);
};

/** Leaves for Spotify's login page. The tool or playlist link in `start` opens after it. */
export const goToSpotifyLogin = (start = {}) => {
    saveStart(start);
    window.location.href = '/login';
};

/** Reads and forgets what goToSpotifyLogin remembered. Both can be null. */
export const takeStart = () => {
    const workflow = findWorkflow(localStorage.getItem(START_WORKFLOW_KEY))?.id ?? null;
    const link = localStorage.getItem(START_LINK_KEY);
    saveStart({});
    return { link, workflow };
};
