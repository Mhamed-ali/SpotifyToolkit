import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Download, Link, Plus, RefreshCw } from 'lucide-react';
import Button from './components/Button';
import ComparePanel from './components/ComparePanel';
import HomePage from './components/HomePage';
import InfoScreen from './components/InfoScreen';
import InsightsPanel from './components/InsightsPanel';
import LoginScreen from './components/LoginScreen';
import MiniPlayer from './components/MiniPlayer';
import Notices from './components/Notices';
import { ArabicOptions, DuplicateOptions } from './components/OptionsPanel';
import PageHeader from './components/PageHeader';
import PhoneTabs from './components/PhoneTabs';
import PlaylistGroups from './components/PlaylistGroups';
import { ArtistRanking, GenreRanking } from './components/Ranking';
import ScanBar from './components/ScanBar';
import SelectionBar from './components/SelectionBar';
import Sidebar, { Logo } from './components/Sidebar';
import SmartPage from './components/SmartPage';
import SongList from './components/SongList';
import SongToolbar from './components/SongToolbar';
import Toast from './components/Toast';
import TopTracksPanel from './components/TopTracksPanel';
import SiteFooter from './components/welcome/SiteFooter';
import BackupsDialog from './components/dialogs/BackupsDialog';
import CorrectDialog from './components/dialogs/CorrectDialog';
import ExportDialog from './components/dialogs/ExportDialog';
import LinkDialog from './components/dialogs/LinkDialog';
import RemoveDialog from './components/dialogs/RemoveDialog';
import ReplaceDialog from './components/dialogs/ReplaceDialog';
import SaveDialog from './components/dialogs/SaveDialog';
import ThemeDialog from './components/dialogs/ThemeDialog';
import { readAddress, writeAddress } from './config/address';
import { restoreOptions } from './config/options';
import { INFO_HASHES, SITE_NAME } from './config/site';
import { findSkin } from './config/skins';
import { findWorkflow, takeStart } from './config/workflows';
import { useArtistCountries, useArtistGenres } from './hooks/useArtistLookup';
import { useCorrections } from './hooks/useCorrections';
import { useHash } from './hooks/useHash';
import { useIsPhone } from './hooks/useIsPhone';
import { explainLinkError, useLibrary } from './hooks/useLibrary';
import { usePlaylistActions } from './hooks/usePlaylistActions';
import { useReplacementSearch } from './hooks/useReplacementSearch';
import { useSavedState } from './hooks/useSavedState';
import { useSmartPlaylists } from './hooks/useSmartPlaylists';
import { useSongViews } from './hooks/useSongViews';
import { useSteps } from './hooks/useSteps';
import { useTheme } from './hooks/useTheme';
import { useTicks } from './hooks/useTicks';
import { useToast } from './hooks/useToast';
import { TOP_RANGES, songKey, useTopTracks } from './hooks/useTopTracks';
import { useTrackStore } from './hooks/useTrackStore';
import { PLAYLIST_IDS, canEditPlaylist, createLikedSongs, isAddedBy, isLikedSongs } from './models/Playlist';
import { getMusicProvider } from './providers/ProviderFactory';
import { calculateTopArtists, comparePlaylistTracks, describeGenre, isTrackUnplayableOrLocal } from './services/analysis.utils';
import { countCorrections } from './services/arabicCorrections';
import { findLastCopies, planRemoval, planReplacements } from './services/changePlans';
import { UNKNOWN_COUNTRY, countryName, mainArtistId } from './services/countries';
import { exportSongs, restoreExportFields } from './services/ExcelExporter';
import { ArabicDetector } from './services/filters/ArabicDetector';
import { findPeriod } from './services/insights';
import { listChanges } from './services/playlistBackups';
import { isShuffle } from './services/playlistOrder';
import { describeScan } from './services/scanStatus';
import { canBeRule, createRule, describeRule, findNewSongs, markUndone, markUpdated } from './services/smartPlaylists';
import { NO_FILTERS, groupByPlaylist } from './services/trackViews';
import { plural, toDay } from './utils/formatters';
import { createClientLogger } from './utils/logger';

const logger = createClientLogger('App');
const provider = getMusicProvider();

const WHOLE_LIBRARY = new Set(['ALL']);
const NO_PLAYLISTS = new Set();
const NOTHING = [];
const isAnyones = () => true;
const RECENT_CHANGES = 4;
// A random order is for the list it was made for
const withoutShuffle = (sort) => (isShuffle(sort) ? 'default' : sort);
// The name of these changes in the list of backups
const SMART_UPDATE = 'Update';

const PAGE_TEXT = {
    songs: 'Every song in the playlists you choose, each of them once.',
    arabic: 'Is a song in the wrong list? Tick it to correct it.',
    duplicates: 'The extra copies are ticked for you. Check them, then choose Remove.',
    unsorted: 'Songs you liked that are in none of your playlists. Tick some, then save them to a playlist.',
    smart: 'Playlists that remember what belongs in them.',
    compare: 'See what one playlist has and another does not.',
    insights: 'What your music is made of, and what you play.'
};

function App() {
    const [toast, showToast] = useToast();
    const appearance = useTheme();
    const isPhone = useIsPhone();
    const hash = useHash();
    const library = useLibrary({ provider, showToast });
    const { status, profile, load: loadLibrary, restoreLogin, logOut, addPlaylist } = library;
    const store = useTrackStore(provider);
    const genreLookup = useArtistGenres(provider);
    const countryLookup = useArtistCountries();
    const { values: genreMap, load: loadGenres } = genreLookup;
    const { values: countryMap, load: loadCountries } = countryLookup;
    const { corrections, mark, forgetAll: forgetCorrections } = useCorrections(profile?.id);
    const smart = useSmartPlaylists(profile?.id);

    // What the user is looking at
    const [workflow, setWorkflow] = useState(() => readAddress(window.location.hash)?.workflow ?? 'home');
    const [scopeIds, setScopeIds] = useState(() => readAddress(window.location.hash)?.scopeIds ?? WHOLE_LIBRARY);
    const [filters, setFilters] = useState(NO_FILTERS);
    const [chosenSort, setSortBy] = useState('default');
    const [compareChoice, setCompareChoice] = useState({ a: '', b: '', operation: 'diff' });
    const [topRange, setTopRange] = useState(TOP_RANGES[0].id);
    const [topChoice, setTopChoice] = useState('songs'); // 'songs' | 'artists' | 'genres'
    const [explorerView, setExplorerView] = useState('genre'); // a view of Explorer
    const [previewTrack, setPreviewTrack] = useState(null);
    // The open dialog, with the songs it is about: they stay the same if the view changes behind it
    const [dialog, setDialog] = useState(null);
    const [openMenuAt, setOpenMenuAt] = useState(null); // on phones: 'top' or 'playlists' while it is open
    const [isExporting, setIsExporting] = useState(false);
    const [updatingRuleId, setUpdatingRuleId] = useState(null);

    // Settings that this browser remembers
    const [options, setOptions] = useSavedState('toolkit_options', restoreOptions);
    const [exportFields, setExportFields] = useSavedState('toolkit_export_fields', restoreExportFields);

    const isArabicView = workflow === 'arabic';
    const isDuplicates = workflow === 'duplicates';
    // Nobody added the songs of a ranking, so they have no such order
    const sortBy = workflow === 'top50' && chosenSort.startsWith('added') ? 'default' : chosenSort;
    const { usesScope = false } = findWorkflow(workflow);
    const closeDialog = useCallback(() => setDialog(null), []);
    const closeMenu = useCallback(() => setOpenMenuAt(null), []);
    const closeWhatIsOpen = useCallback(() => {
        closeMenu();
        closeDialog();
    }, [closeMenu, closeDialog]);
    // Back and Forward lead to a tool as it opens, without the filters it had
    const showAddress = useCallback((address) => {
        const place = readAddress(address);
        if (!place) return;
        setWorkflow(place.workflow);
        if (place.scopeIds) setScopeIds(place.scopeIds);
        setFilters(NO_FILTERS);
        setSortBy(withoutShuffle);
    }, []);
    const goTo = useSteps({
        isCovered: openMenuAt !== null || dialog !== null,
        onUncover: closeWhatIsOpen,
        onArrive: showAddress
    });
    // A day belongs to the period it was chosen in
    const changeFilters = useCallback((changes) => setFilters(prev => ({ ...prev, ...(changes.added && { day: null }), ...changes })), []);
    const changeOptions = useCallback((changes) => setOptions(prev => ({ ...prev, ...changes })), [setOptions]);

    // =========================================================================
    // LOGIN & LIBRARY
    // =========================================================================
    // What to open first. Kept until the library is loaded, for "Try again"
    const startRef = useRef(null);
    const openLibrary = useCallback(() => {
        startRef.current ??= takeStart();
        const start = startRef.current;
        return loadLibrary({
            openLink: provider.extractPlaylistIdFromInput(start.link),
            onLoaded: ({ linked }) => {
                startRef.current = null;
                // What the user chose before the login comes before what the address says
                const workflow = linked ? 'songs' : start.workflow;
                if (!workflow) return;
                const scope = linked ? new Set([linked.id]) : WHOLE_LIBRARY;
                setWorkflow(workflow);
                setScopeIds(scope);
                goTo(writeAddress(workflow, scope), { isReplacing: true });
                if (linked) showToast(`Opened "${linked.name}".`);
            }
        });
    }, [loadLibrary, showToast, goTo]);

    // Once per page load, so that logging out does not start a new session
    const hasStartedRef = useRef(false);
    useEffect(() => {
        if (hasStartedRef.current) return;
        hasStartedRef.current = true;
        restoreLogin().then(isLoggedIn => isLoggedIn && openLibrary());
    }, [restoreLogin, openLibrary]);

    const { clear: clearStore } = store;
    const { clear: clearGenres } = genreLookup;
    const { clear: clearCountries } = countryLookup;
    useEffect(() => {
        if (status !== 'signed-out') return;
        clearStore();
        clearGenres();
        clearCountries();
        setDialog(null);
        setPreviewTrack(null);
        setOpenMenuAt(null);
    }, [status, clearStore, clearGenres, clearCountries]);

    // Liked Songs first, then the playlists, each with the best count known so far
    const playlists = useMemo(() => {
        const withCount = (playlist) => ({ ...playlist, count: store.totals[playlist.id] ?? playlist.tracks?.total ?? 0 });
        const liked = withCount(createLikedSongs(library.likedCount));
        return [...(liked.count > 0 ? [liked] : []), ...library.playlists.map(withCount)];
    }, [library.likedCount, library.playlists, store.totals]);

    const findPlaylist = useCallback(
        (id) => playlists.find(p => p.id === id) ?? (id === PLAYLIST_IDS.LIKED_SONGS ? createLikedSongs() : undefined),
        [playlists]
    );
    const canEdit = useCallback((playlist) => canEditPlaylist(playlist, profile?.id), [profile?.id]);

    const isMine = useCallback((copy) => isAddedBy(copy, profile?.id), [profile?.id]);

    const scopePlaylists = useMemo(() => {
        const chosen = playlists.filter(p => scopeIds.has(p.id));
        // The chosen playlists can disappear after a refresh
        return !usesScope || scopeIds.has('ALL') || chosen.length === 0 ? playlists : chosen;
    }, [playlists, scopeIds, usesScope]);
    // In playlists of others only, there are no days of the user to look at
    const isOnlyOfOthers = scopePlaylists.length > 0 && !scopePlaylists.some(canEdit);
    const countsAsMine = isOnlyOfOthers ? isAnyones : isMine;
    const isWholeLibrary = scopePlaylists === playlists;
    const shownScopeIds = isWholeLibrary ? WHOLE_LIBRARY : scopeIds;
    const scopeName = isWholeLibrary ? 'Everything' : scopePlaylists.map(p => p.name).join(' + ');

    // =========================================================================
    // LOADING SONGS, one playlist after another, then the genres of their artists
    // =========================================================================
    // Before the user chooses, and when a chosen playlist is gone, Compare takes the first ones
    const playlistA = playlists.find(p => p.id === compareChoice.a) ?? playlists.find(p => p.id !== compareChoice.b) ?? playlists[0];
    const playlistB = playlists.find(p => p.id === compareChoice.b) ?? playlists.find(p => p !== playlistA) ?? playlistA;
    const compare = useMemo(
        () => ({ a: playlistA?.id ?? '', b: playlistB?.id ?? '', operation: compareChoice.operation }),
        [playlistA?.id, playlistB?.id, compareChoice.operation]
    );

    const wantedPlaylists = useMemo(() => {
        const compared = workflow === 'compare' ? [playlistA, playlistB].filter(Boolean) : NOTHING;
        return [...new Set([...compared, ...scopePlaylists])];
    }, [workflow, playlistA, playlistB, scopePlaylists]);

    // Then the rest of the library, because the numbers in the menu are about all of it
    const isLoadingSongs = wantedPlaylists.some(p => !store.songs[p.id]);
    const nextToLoad = [...wantedPlaylists, ...playlists].find(p => !store.songs[p.id]);
    const { load: loadSongs } = store;
    useEffect(() => {
        if (status === 'ready' && nextToLoad) loadSongs(nextToLoad);
    }, [status, nextToLoad, loadSongs]);

    const scopeTracks = useMemo(
        () => scopePlaylists.flatMap(p => store.songs[p.id] || NOTHING),
        [scopePlaylists, store.songs]
    );
    const top = useTopTracks({
        provider,
        userId: profile?.id,
        isActive: status === 'ready' && (workflow === 'top50' || workflow === 'insights'),
        range: workflow === 'insights' ? findPeriod(filters.added).topRange : topRange
    });
    const lastPlayed = useTopTracks({
        provider,
        userId: profile?.id,
        isActive: status === 'ready' && workflow === 'insights',
        range: 'recent'
    });
    // There is no ranking of the songs played last
    const topView = workflow === 'top50' && topRange !== 'recent' ? topChoice : null;
    const songRanks = useMemo(() => (topView === null ? null : new Map(
        top.items.map((item, i) => [item._selectionKey, { place: i + 1, change: top.changes.get(songKey(item)) }])
    )), [topView, top]);
    const comparedTracks = useMemo(() => {
        const [a, b] = [store.songs[compare.a], store.songs[compare.b]];
        const canCompare = workflow === 'compare' && a && b && compare.a !== compare.b &&
            !store.problems[compare.a] && !store.problems[compare.b];
        return canCompare ? comparePlaylistTracks(a, b, compare.operation) : NOTHING;
    }, [workflow, compare, store.songs, store.problems]);

    // Compare and Top songs have a list of their own
    const ownTracks = { compare: comparedTracks, top50: top.items }[workflow] ?? null;
    const viewSource = ownTracks ?? scopeTracks;

    // The numbers in the menu need the genres of all songs, but those on the screen go first
    const otherTracks = useMemo(
        () => (nextToLoad ? NOTHING : playlists.flatMap(p => store.songs[p.id] || NOTHING)),
        [nextToLoad, playlists, store.songs]
    );
    // Starts before the browser draws, so that the loading bar stays between the songs and the genres
    useLayoutEffect(() => {
        if (status !== 'ready' || isLoadingSongs) return;
        loadGenres([...viewSource, ...otherTracks]
            .filter(ArabicDetector.needsGenres)
            .flatMap(item => (item.track.artists || []).map(a => a.id)));
    }, [status, isLoadingSongs, viewSource, otherTracks, loadGenres]);

    // =========================================================================
    // THE SONGS
    // =========================================================================
    const views = useSongViews({
        workflow,
        playlists,
        songs: store.songs,
        scopePlaylists,
        scopeTracks,
        ownTracks,
        filters,
        sortBy,
        options,
        genreMap,
        countryMap,
        corrections,
        canEdit,
        isMine: countsAsMine
    });
    const { detection, everySong, uniqueTracks, genreBuckets, genreGuesses, activeGenre, baseTracks } = views;
    const counts = { ...views.counts, smart: smart.rules.length };
    const songsByArtist = useMemo(() => (topView === 'artists'
        ? new Map(calculateTopArtists(everySong, true).map(({ name, count }) => [name, count]))
        : null), [topView, everySong]);

    // Wikidata is only asked when the user wants to see countries
    const wantsCountries = workflow === 'insights' && explorerView === 'country' && status === 'ready' && !isLoadingSongs;
    useEffect(() => {
        if (wantsCountries) loadCountries(uniqueTracks.map(mainArtistId));
    }, [wantsCountries, uniqueTracks, loadCountries]);
    const isMissingCountries = useMemo(() => wantsCountries && uniqueTracks.map(mainArtistId)
        .some(id => id && !countryMap.has(id) && !countryLookup.failedIds.has(id)), [wantsCountries, uniqueTracks, countryMap, countryLookup.failedIds]);

    const hasPopularity = useMemo(() => baseTracks.some(item => Number.isFinite(item.track.popularity)), [baseTracks]);

    const replacementSearch = useReplacementSearch({
        provider,
        tracks: { insights: uniqueTracks, home: isLoadingSongs ? NOTHING : everySong }[workflow] ?? NOTHING,
        songs: store.songs,
        canEdit,
        showToast
    });
    const { solvedIds } = replacementSearch;
    // What is solved needs no attention, although the old song is still in a playlist of someone else
    const shownTracks = useMemo(() => (filters.onlyUnavailable && solvedIds.size > 0
        ? views.shownTracks.filter(item => !solvedIds.has(item.track.id))
        : views.shownTracks), [filters.onlyUnavailable, solvedIds, views.shownTracks]);
    // Copies within each playlist are listed by playlist. One playlist alone needs no heading
    const isGrouped = isDuplicates && options.scope === 'per' && scopePlaylists.length > 1;
    const playlistGroups = useMemo(
        () => (isGrouped ? groupByPlaylist(shownTracks, scopePlaylists) : null),
        [isGrouped, shownTracks, scopePlaylists]
    );

    const duplicateStatus = isDuplicates ? views.duplicateStatus : null;
    const rows = useMemo(() => playlistGroups?.flatMap(group => group.tracks) ?? shownTracks, [playlistGroups, shownTracks]);
    const {
        isTicked, selected: selectedTracks, summarize: summarizeTicks, toggle: toggleTrack, toggleAll, untickAll, clear: clearTicks
    } = useTicks({ shownTracks, rows, duplicateStatus });
    const duplicateOptions = isDuplicates ? options : null;
    useEffect(clearTicks, [clearTicks, workflow, scopeIds, duplicateOptions, filters.arabicView]);

    const refresh = useCallback(() => (startRef.current ? openLibrary() : loadLibrary({
        onLoaded: () => {
            clearStore();
            clearTicks();
        }
    })), [openLibrary, loadLibrary, clearStore, clearTicks]);

    // On phones the songs are far below the charts, so a tap on a chart also goes to them
    const toolbarRef = useRef(null);
    const pageRef = useRef(null);
    const showSongs = () => toolbarRef.current.scrollIntoView({ behavior: 'smooth' });
    const filterFromChart = (changes) => {
        changeFilters(changes);
        const isFilterSet = Object.entries(changes).some(([key, value]) => !['includeCollabs', 'added'].includes(key) && value !== null && value !== false);
        // Songs to fix are hard to find below the charts, also on a computer. The charts may change size first
        if (changes.onlyUnavailable) requestAnimationFrame(() => toolbarRef.current?.scrollIntoView());
        else if (isFilterSet && isPhone) showSongs();
    };

    // =========================================================================
    // NAVIGATION
    // =========================================================================
    const openWorkflow = (id, startFilters = {}, ids = scopeIds) => {
        goTo(writeAddress(id, ids));
        setWorkflow(id);
        setScopeIds(ids);
        setSortBy(withoutShuffle);
        setFilters({ ...NO_FILTERS, ...startFilters });
        window.scrollTo({ top: 0 });
    };
    const openForEverything = (id, startFilters) => openWorkflow(id, startFilters, WHOLE_LIBRARY);

    const changeTopView = (view) => {
        // The ticked songs are not in view then
        clearTicks();
        setTopChoice(view);
    };

    /** `isStep` is false for a change that Back does not have to undo by itself. */
    const changeScope = (ids, { isStep = true } = {}) => {
        // The other tools do not show the chosen playlists
        if (!usesScope) {
            openWorkflow('songs', {}, ids);
            return;
        }
        const isSame = ids.size === scopeIds.size && [...ids].every(id => scopeIds.has(id));
        if (isSame) return;
        goTo(writeAddress(workflow, ids), { isReplacing: !isStep });
        setScopeIds(ids);
        setSortBy(withoutShuffle);
    };

    const openLink = async (text) => {
        const id = provider.extractPlaylistIdFromInput(text);
        if (!id) return 'That is not a Spotify playlist link. In Spotify, open the playlist and choose Share, then Copy link.';
        let playlist = findPlaylist(id);
        if (!playlist) {
            try {
                playlist = { ...await provider.fetchPlaylist(id), isOpenedByLink: true };
            } catch (err) {
                logger.warn('Could not open the playlist link', err);
                return `Could not open that playlist: ${explainLinkError(err)}.`;
            }
            addPlaylist(playlist);
        }
        changeScope(new Set([id]));
        closeDialog();
        showToast(`Opened "${playlist.name}".`);
        return null;
    };

    // =========================================================================
    // CHANGING PLAYLISTS
    // =========================================================================
    const actions = usePlaylistActions({
        provider,
        userId: profile?.id,
        findPlaylist,
        store,
        showToast,
        onChanged: clearTicks
    });
    const isBusy = actions.running !== null;
    // Without a login, or without this tab, a change stops halfway
    useEffect(() => {
        if (!isBusy) return undefined;
        const askFirst = (event) => event.preventDefault();
        window.addEventListener('beforeunload', askFirst);
        return () => window.removeEventListener('beforeunload', askFirst);
    }, [isBusy]);
    const logOutWhenDone = () => {
        if (isBusy) showToast('A change is still being saved. Log out when it is done.', 5000);
        else logOut();
    };
    const progressText = actions.progress && `Putting songs in order, ${actions.progress.done} of ${actions.progress.total}...`;

    const recentChanges = useMemo(
        () => (workflow === 'home' && profile && !isBusy ? listChanges(profile.id).slice(0, RECENT_CHANGES) : NOTHING),
        [workflow, profile, isBusy]
    );

    const closeDialogAfter = (action) => async (...args) => {
        // By then the user may have closed this dialog and opened another one
        if (await action(...args)) setDialog(current => (current === dialog ? null : current));
    };

    // Compare and Top songs show songs from elsewhere, so there is nothing to take them out of
    const canRemove = workflow !== 'compare' && workflow !== 'top50';
    // An extra copy is removed, not moved
    const canMove = canRemove && !isDuplicates;

    const nameNewPlaylist = () => {
        if (activeGenre) return activeGenre.playlistTitle;
        if (filters.country !== null && filters.country !== UNKNOWN_COUNTRY) return `Music from ${countryName(filters.country)}`;
        if (workflow === 'top50') return TOP_RANGES.find(r => r.id === topRange).playlistName;
        return findWorkflow(workflow).newPlaylistName;
    };
    const openSaveDialog = (items, { isMove = false, isWholeList = false, defaultName = nameNewPlaylist() } = {}) => {
        const rule = isWholeList && canBeRule(workflow, filters)
            ? { workflow, filters, scope: usesScope && !isWholeLibrary ? [...scopeIds] : null, scopeName }
            : null;
        setDialog({
            type: 'save',
            items,
            isMove,
            rule,
            sources: canMove ? planRemoval(items, { canEdit }).filter(group => group.isEditable) : NOTHING,
            defaultName
        });
    };

    const saveSongs = closeDialogAfter(async ({ target, from, isSmart }) => {
        const { items, rule } = dialog;
        const movable = items.filter(item => !item.track.is_local);
        const isNew = typeof target === 'string';
        let saved;
        if (from.length > 0) saved = await actions.move(target, movable, from);
        else if (isNew) saved = await actions.create(target, items);
        else saved = await actions.addTo(target, items, 'Add Songs') && { playlist: target };
        if (!saved) return false;

        const { playlist, missing = [] } = saved;
        if (isNew) addPlaylist(playlist);
        // Songs that did not arrive are offered again later
        const arrived = movable.filter(item => !missing.includes(item.track.uri));
        if (isSmart && !smart.put(createRule({ ...rule, playlist, items: arrived }))) {
            showToast('The songs are saved, but this browser could not remember to keep the playlist up to date.', 8000);
        }
        return true;
    });

    const openRemoveDialog = () => {
        const plan = planRemoval(selectedTracks, { canEdit, isPickedByCopy: isDuplicates });
        if (plan.length === 0) {
            showToast('Spotify does not let apps remove local files. Remove them in the Spotify app.', 6000);
            return;
        }
        const lastCopies = findLastCopies(selectedTracks, isDuplicates ? views.duplicateGroups : NOTHING);
        setDialog({ type: 'remove', plan, lastCopies });
    };

    const { toFix, replacements } = replacementSearch;
    const openReplaceDialog = useCallback((items, isBulk) => {
        const plan = planReplacements(items, { replacements, canEdit, isBulk });
        if (plan.length > 0) setDialog({ type: 'replace', plan });
    }, [replacements, canEdit]);
    const replaceOne = useCallback((item) => openReplaceDialog([item], false), [openReplaceDialog]);
    const replaceAll = () => openReplaceDialog(toFix, true);

    // Only one whole playlist has an order to save, and Liked Songs has none
    const orderPlaylist = usesScope && !isWholeLibrary && scopePlaylists.length === 1 &&
        !isLikedSongs(scopePlaylists[0]) && canEdit(scopePlaylists[0]) ? scopePlaylists[0] : null;
    const saveOrder = async () => {
        // Saving can take a while, so the sorting is only reset if it is still the one that was saved
        if (await actions.saveOrder(orderPlaylist, sortBy)) setSortBy(prev => (prev === sortBy ? 'default' : prev));
    };
    const orderLabel = () => {
        if (actions.running !== 'order') return 'Save this order';
        return actions.progress ? `Saving, ${actions.progress.done} of ${actions.progress.total}...` : 'Saving...';
    };

    const nameExport = () => {
        if (workflow === 'home') return 'library';
        const isOnePlaylist = usesScope && !isWholeLibrary && scopePlaylists.length === 1;
        if (!isOnePlaylist) return workflow;
        return workflow === 'songs' ? scopeName : `${scopeName}_${workflow}`;
    };
    const openExportDialog = (items) => setDialog({
        type: 'export',
        items,
        name: nameExport(),
        startsWithSheets: workflow === 'home',
        options: { playlists, duplicateStatus, genreOf: item => describeGenre(item, genreMap, genreGuesses) }
    });
    const runExport = closeDialogAfter(async (options) => {
        const fileName = `Toolkit_${dialog.name}_${toDay(new Date())}.xlsx`;
        setIsExporting(true);
        try {
            await exportSongs(dialog.items, fileName, options);
            showToast(`Downloaded ${fileName} (${plural(dialog.items.length, 'song')}).`);
            return true;
        } catch (err) {
            logger.error('Excel export failed', err);
            showToast('The Excel file could not be made. Check your connection, load the page again, and try once more.', 8000);
            return false;
        } finally {
            setIsExporting(false);
        }
    });

    const openCorrectDialog = () => setDialog({
        type: 'correct',
        items: selectedTracks,
        isArabic: filters.arabicView === 'other'
    });
    const correctSongs = ({ wholeArtists }) => {
        const isSaved = mark(dialog.items.map(item => item.track), dialog.isArabic, { wholeArtists });
        clearTicks();
        closeDialog();
        showToast(isSaved
            ? `Remembered. You can change it back under ${dialog.isArabic ? 'Arabic' : 'Not Arabic'}.`
            : 'This works until you close the page, but this browser could not save it.', 5000);
    };

    // =========================================================================
    // SMART PLAYLISTS
    // =========================================================================
    const smartEntries = useMemo(() => (workflow === 'smart'
        ? smart.rules.map(rule => {
            // Songs that seem to be in no playlist may be in one that did not load
            const isUnsure = rule.workflow === 'unsorted' && playlists.some(p => canEdit(p) && store.problems[p.id]);
            return {
                rule,
                playlist: playlists.find(p => p.id === rule.playlistId),
                isUnsure,
                newSongs: isUnsure ? NOTHING : findNewSongs(rule, { songs: store.songs, detection, genreGuesses, canEdit, isMine })
            };
        })
        : NOTHING), [workflow, smart.rules, playlists, store.songs, store.problems, detection, genreGuesses, canEdit, isMine]);

    const updateSmart = async (rule, playlist, newSongs) => {
        setUpdatingRuleId(rule.id);
        if (await actions.addTo(playlist, newSongs, SMART_UPDATE)) smart.update(rule.id, saved => markUpdated(saved, newSongs));
        setUpdatingRuleId(null);
    };
    const undo = async (change) => {
        const isUndone = await actions.undo(change);
        if (isUndone) {
            change.backups.filter(({ action }) => action === SMART_UPDATE)
                .forEach(({ playlistId, added }) => smart.update(playlistId, rule => markUndone(rule, added)));
        }
        return isUndone;
    };

    // =========================================================================
    // SCREENS
    // =========================================================================
    const isInLibrary = status !== 'restoring' && status !== 'signed-out' && !INFO_HASHES.includes(hash);
    const pageName = isInLibrary && workflow !== 'home' ? findWorkflow(workflow).title : null;
    useEffect(() => {
        document.title = pageName ? `${pageName} - ${SITE_NAME}` : SITE_NAME;
    }, [pageName]);

    const toastBox = toast && <Toast toast={toast} isBusy={isBusy} onUndo={undo} />;

    if (status === 'restoring') {
        return (
            <main className="login">
                <Logo />
                <p role="status">Checking your Spotify login...</p>
            </main>
        );
    }

    if (status === 'signed-out') {
        return (
            <>
                <LoginScreen provider={provider} />
                {toastBox}
            </>
        );
    }

    if (INFO_HASHES.includes(hash)) {
        return (
            <>
                <InfoScreen hash={hash} />
                {toastBox}
            </>
        );
    }

    const scan = describeScan({
        isListLoading: status === 'loading',
        playlists: wantedPlaylists,
        songs: store.songs,
        progress: store.progress,
        genreProgress: genreLookup.progress
    });
    const isCompareLoading = [playlistA, playlistB].some(p => p && !store.songs[p.id]);
    const isViewLoading = status === 'loading' || {
        compare: isCompareLoading,
        top50: top.isLoading
    }[workflow] || (workflow !== 'compare' && workflow !== 'top50' && scan !== null);
    const problems = wantedPlaylists.filter(p => store.problems[p.id]).map(p => ({ id: p.id, ...store.problems[p.id] }));

    const isFiltered = (allowed) => JSON.stringify({ ...filters, ...allowed }) !== JSON.stringify({ ...NO_FILTERS, ...allowed });
    const hasFilter = isFiltered({ arabicView: filters.arabicView }) && baseTracks.length > 0;
    const emptyText = hasFilter ? 'No songs match these filters.' : {
        arabic: filters.arabicView === 'arabic' ? `No Arabic songs in ${scopeName}.` : 'Every song here is Arabic.',
        duplicates: `No duplicates in ${scopeName}. Playlists you can't edit are not checked.`,
        unsorted: 'Every song you liked is in one of your playlists.'
    }[workflow] ?? 'No songs to show.';

    const isTopMissing = top.needsLogin || top.error !== null;
    const topCount = { artists: top.artists.length, genres: top.genres.length }[topView];
    const topRangeLabel = TOP_RANGES.find(r => r.id === topRange).label;
    const topNumber = top.items.length > 0 ? `${top.items.length} ` : '';
    const title = {
        songs: `Your top ${topNumber}songs`,
        artists: 'Your top artists',
        genres: 'Your top genres'
    }[topView] ?? (workflow === 'top50' ? topRangeLabel : findWorkflow(workflow).title);
    const topText = {
        songs: 'The songs you played most in the {range}. Number 1 is the one you played most.',
        artists: 'The artists you played most in the {range}. Number 1 is the one you played most.',
        genres: 'The genres of the artists you played most in the {range}.'
    }[topView]?.replace('{range}', topRangeLabel.toLowerCase()) ?? 'The last songs you played, newest first.';
    const pageText = workflow === 'top50' ? topText : PAGE_TEXT[workflow];
    const isSongPage = workflow !== 'home' && workflow !== 'smart' && (topView === null || topView === 'songs');
    // A new key starts the list again from the top
    const listKey = `${workflow} ${[...scopeIds].join()} ${filters.arabicView}`;
    const listProps = {
        isLoading: isViewLoading,
        emptyText,
        showReasons: isArabicView,
        isTicked,
        duplicateStatus,
        ranks: songRanks,
        replacementSearch,
        playingId: previewTrack?.id,
        isBusy,
        hasLargeCovers: findSkin(appearance.skin).hasLargeCovers,
        onToggle: toggleTrack,
        onPreview: setPreviewTrack,
        onReplace: replaceOne
    };

    const shownTicks = summarizeTicks(shownTracks);
    // The ranking has its number in the title. Duplicates counts what can go, as the menu does
    let count = topCount;
    if (isDuplicates) count = shownTicks.targets.length;
    else if (isSongPage && !(topView === 'songs' && shownTracks.length === top.items.length)) count = shownTracks.length;

    let defaultSort = 'Playlist order';
    if (workflow === 'top50') defaultSort = topView ? 'Ranking' : 'Last played';

    const saveButton = (
        <Button
            // In Duplicates, the button for the ticked copies matters most
            kind={isDuplicates ? 'quiet' : 'primary'}
            icon={Plus}
            // A playlist with only the songs so far would look complete
            disabled={isBusy || isViewLoading || shownTracks.length === 0}
            onClick={() => openSaveDialog(shownTracks, { isWholeList: true })}
        >
            {isPhone ? 'Save all' : 'Save to playlist'}
        </Button>
    );
    const exportButton = (
        <Button
            icon={Download}
            disabled={isViewLoading || shownTracks.length === 0}
            onClick={() => openExportDialog(shownTracks)}
        >
            Excel
        </Button>
    );
    const toolOptions = {
        arabic: (
            <ArabicOptions
                options={options}
                corrections={countCorrections(corrections)}
                onChange={changeOptions}
                onForgetCorrections={() => {
                    forgetCorrections();
                    showToast('Your corrections are forgotten.');
                }}
            />
        ),
        duplicates: <DuplicateOptions options={options} onChange={changeOptions} />
    }[workflow];

    const unavailableCount = (isLoadingSongs ? everySong : toFix).filter(item => isTrackUnplayableOrLocal(item) && !item.track.is_local).length;
    const homeTasks = [
        {
            id: 'duplicates',
            count: counts.duplicates,
            title: counts.duplicates === 1 ? 'extra copy' : 'extra copies',
            text: options.scope === 'cross' ? 'The same song more than once in your playlists.' : 'The same song more than once in one playlist.',
            action: 'Review',
            onAction: () => openForEverything('duplicates')
        },
        {
            id: 'unavailable',
            count: unavailableCount,
            title: unavailableCount === 1 ? 'song that no longer plays' : 'songs that no longer play',
            text: 'Taken off Spotify or blocked in your country. Many have a version that plays.',
            action: 'Replace',
            onAction: () => {
                openForEverything('insights', { onlyUnavailable: true });
                // The songs are below the charts
                requestAnimationFrame(() => toolbarRef.current?.scrollIntoView());
            }
        },
        {
            id: 'unsorted',
            count: counts.unsorted,
            title: counts.unsorted === 1 ? 'liked song in no playlist' : 'liked songs in no playlist',
            text: 'Put them where they belong.',
            action: 'Sort',
            onAction: () => openWorkflow('unsorted')
        }
    ];

    return (
        <div className={`app ${selectedTracks.length > 0 ? 'has-selection' : ''} ${previewTrack ? 'has-player' : ''}`}>
            {/* With the keyboard, the menu is a long way to the page */}
            <button type="button" className="button primary skip" onClick={() => (isSongPage ? toolbarRef : pageRef).current.focus()}>
                {isSongPage ? 'Skip to the songs' : 'Skip to the page'}
            </button>
            <Sidebar
                openAt={isPhone ? openMenuAt : null}
                onClose={closeMenu}
                tools={{ active: workflow, counts, onSelect: openWorkflow }}
                picker={{
                    playlists,
                    problems: store.problems,
                    smartIds: new Set(smart.rules.map(rule => rule.playlistId)),
                    // Only the tools that look at the chosen playlists show them as chosen
                    scopeIds: usesScope ? shownScopeIds : NO_PLAYLISTS,
                    isRefreshing: status === 'loading',
                    onChangeScope: changeScope,
                    onRefresh: refresh
                }}
                account={{
                    profile,
                    onOpenLink: () => setDialog({ type: 'link' }),
                    onOpenBackups: () => setDialog({ type: 'backups' }),
                    onOpenTheme: () => setDialog({ type: 'theme' }),
                    onLogOut: logOutWhenDone
                }}
            />

            <main ref={pageRef} className="page" tabIndex={-1}>
                <PageHeader
                    title={workflow === 'songs' && !isWholeLibrary ? scopeName : { home: 'Your library' }[workflow] ?? title}
                    count={count}
                    unit={isDuplicates ? (count === 1 ? 'extra copy' : 'extra copies') : undefined}
                    scope={usesScope ? scopeName : null}
                    onChangeScope={isPhone ? () => setOpenMenuAt('playlists') : null}
                    text={!isPhone && usesScope && workflow !== 'songs' && !isWholeLibrary ? `In ${scopeName}. ${pageText}` : pageText}
                    isImportant={isDuplicates && count > 0}
                >
                    {isSongPage && !isPhone && <>{saveButton}{exportButton}</>}
                    {workflow === 'home' && (
                        <>
                            <Button icon={Download} disabled={isViewLoading || everySong.length === 0} onClick={() => openExportDialog(everySong)}>
                                Excel
                            </Button>
                            <Button icon={Link} onClick={() => setDialog({ type: 'link' })}>Open a link</Button>
                            {/* On phones there is no room for three texts */}
                            <Button icon={RefreshCw} label={isPhone ? 'Refresh' : undefined} disabled={status === 'loading'} onClick={refresh}>
                                {isPhone ? null : 'Refresh'}
                            </Button>
                        </>
                    )}
                </PageHeader>
                <Notices
                    status={status}
                    isForbidden={library.isForbidden}
                    isPartial={library.isPartial}
                    hasProfile={profile !== null}
                    isUnsorted={workflow === 'unsorted'}
                    problems={problems}
                    uncheckedCount={workflow === 'home' || workflow === 'insights' ? store.uncheckedIds.size : 0}
                    explainsUnreadable={workflow === 'home' || !isWholeLibrary}
                    onRefresh={refresh}
                    onRetry={() => store.forget(problems.map(problem => problem.id))}
                    onCheckAgain={store.checkAgain}
                />
                {scan && status !== 'failed' && <ScanBar scan={scan} />}

                {workflow === 'home' && (
                    <HomePage
                        tracks={everySong}
                        isMine={isMine}
                        playlistCount={library.playlists.length}
                        arabicCount={counts.arabic}
                        isLoading={isViewLoading}
                        tasks={homeTasks}
                        onOpenYear={year => openForEverything('insights', { added: year })}
                        onOpenArabic={() => openForEverything('arabic')}
                        recentChanges={{
                            changes: recentChanges,
                            isBusy,
                            onUndo: undo,
                            onOpenBackups: () => setDialog({ type: 'backups' })
                        }}
                    />
                )}
                {workflow === 'home' && <SiteFooter />}
                {workflow === 'smart' && (
                    <SmartPage
                        entries={smartEntries}
                        isLoading={isViewLoading}
                        isBusy={isBusy}
                        updatingId={updatingRuleId}
                        onUpdate={updateSmart}
                        onOpen={playlist => openWorkflow('songs', {}, new Set([playlist.id]))}
                        onForget={(rule) => {
                            smart.remove(rule.id);
                            showToast(`"${rule.playlistName}" is a normal playlist again. Its songs stay.`, 5000);
                        }}
                    />
                )}
                {workflow === 'compare' && (
                    <ComparePanel
                        playlists={playlists}
                        compare={compare}
                        targetName={playlistB?.name || 'the second playlist'}
                        resultCount={comparedTracks.length}
                        isLoading={isCompareLoading}
                        incomplete={[playlistA, playlistB].filter(p => p && store.problems[p.id]).map(p => `"${p.name}"`)}
                        canSync={canEdit(playlistB)}
                        isBusy={isBusy}
                        isSyncing={actions.running === 'add'}
                        onChange={changes => setCompareChoice({ ...compare, ...changes })}
                        onSync={() => actions.addTo(playlistB, comparedTracks, 'Sync')}
                    />
                )}
                {workflow === 'top50' && (
                    <TopTracksPanel
                        range={topRange}
                        view={topView}
                        top={top}
                        onChangeRange={setTopRange}
                        onChangeView={changeTopView}
                    />
                )}
                {topView === 'artists' && !isTopMissing && (
                    <ArtistRanking
                        top={top}
                        songCounts={songsByArtist}
                        onOpenArtist={artist => openForEverything('songs', { artist, includeCollabs: true })}
                    />
                )}
                {topView === 'genres' && !isTopMissing && <GenreRanking top={top} />}
                {workflow === 'insights' && (
                    <InsightsPanel
                        tracks={views.periodTracks}
                        allTracks={uniqueTracks}
                        genres={{
                            buckets: genreBuckets,
                            failedIds: genreLookup.failedIds,
                            isLoading: isViewLoading,
                            onRetry: genreLookup.retry
                        }}
                        countries={{
                            map: countryMap,
                            progress: countryLookup.progress,
                            failedIds: countryLookup.failedIds,
                            isLoading: isLoadingSongs || isMissingCountries || countryLookup.progress !== null,
                            onRetry: countryLookup.retry
                        }}
                        explorer={{
                            view: explorerView,
                            onChangeView: setExplorerView,
                            // The period and the guests are choices of the whole page
                            results: isFiltered({ added: 'any', includeCollabs: false }) ? {
                                count: shownTracks.length,
                                onShow: showSongs,
                                onSave: isViewLoading ? null : () => openSaveDialog(shownTracks, { isWholeList: true }),
                                onClear: () => setFilters(prev => ({ ...NO_FILTERS, added: prev.added, includeCollabs: prev.includeCollabs }))
                            } : null
                        }}
                        top={top}
                        last={lastPlayed}
                        player={{ playingId: previewTrack?.id, onPreview: setPreviewTrack }}
                        onOpenMonth={(added) => {
                            setFilters({ ...NO_FILTERS, added });
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        onSaveMonth={isViewLoading ? null : ({ name, tracks }) => openSaveDialog(tracks, { defaultName: name })}
                        onOpenTop={(range) => {
                            setTopRange(range);
                            setTopChoice('songs');
                            openWorkflow('top50');
                        }}
                        showsPlaylists={scopePlaylists.length > 1}
                        isMine={countsAsMine}
                        isOnlyOfOthers={isOnlyOfOthers}
                        onOpenPlaylist={id => changeScope(new Set([id]))}
                        filters={filters}
                        onChangeFilters={filterFromChart}
                        onShowSongs={showSongs}
                        replacementSearch={replacementSearch}
                        isBusy={isBusy}
                        isReplacing={actions.running === 'replace'}
                        onReplaceAll={replaceAll}
                    />
                )}
                {!isPhone && toolOptions}

                {isSongPage && (
                    <>
                        <SongToolbar
                            key={workflow}
                            ref={toolbarRef}
                            isPhone={isPhone}
                            filters={filters}
                            onChangeFilters={changeFilters}
                            genreName={activeGenre?.name}
                            arabicCounts={views.arabicCounts}
                            sortBy={sortBy}
                            onChangeSort={setSortBy}
                            defaultSort={defaultSort}
                            hasDates={workflow !== 'top50'}
                            hasPopularity={hasPopularity}
                            canShuffle={workflow === 'songs' && orderPlaylist !== null}
                            order={orderPlaylist && { label: orderLabel(), onSave: saveOrder }}
                            replacementSearch={replacementSearch}
                            isBusy={isBusy}
                            isReplacing={actions.running === 'replace'}
                            onReplaceAll={replaceAll}
                            ticks={shownTicks}
                            onToggleAll={() => toggleAll(shownTracks)}
                            saveButton={isPhone && !isDuplicates && saveButton}
                            more={<>{exportButton}{isDuplicates && saveButton}{toolOptions}</>}
                        />
                        {playlistGroups
                            ? <PlaylistGroups key={listKey} groups={playlistGroups} summarizeTicks={summarizeTicks} onToggleAll={toggleAll} {...listProps} />
                            : <SongList key={listKey} tracks={shownTracks} {...listProps} />}
                    </>
                )}

                {selectedTracks.length > 0 && !dialog && (
                    <SelectionBar
                        count={selectedTracks.length}
                        isBusy={isBusy}
                        onSave={() => openSaveDialog(selectedTracks)}
                        onMove={canMove ? () => openSaveDialog(selectedTracks, { isMove: true }) : null}
                        onCorrect={isArabicView ? openCorrectDialog : null}
                        correctLabel={filters.arabicView === 'other' ? 'Arabic' : 'Not Arabic'}
                        onExport={() => openExportDialog(selectedTracks)}
                        onRemove={canRemove ? openRemoveDialog : null}
                        onClear={() => untickAll(shownTracks)}
                    />
                )}
                {previewTrack && <MiniPlayer track={previewTrack} onClose={() => setPreviewTrack(null)} />}
            </main>

            <PhoneTabs active={workflow} onSelect={openWorkflow} onOpenMenu={() => setOpenMenuAt('top')} />

            {dialog?.type === 'save' && (
                <SaveDialog
                    items={dialog.items}
                    defaultName={dialog.defaultName}
                    playlists={playlists.filter(canEdit)}
                    sources={dialog.sources}
                    startsAsMove={dialog.isMove}
                    ruleText={dialog.rule && describeRule(dialog.rule, activeGenre?.name)}
                    isBusy={isBusy}
                    progressText={progressText}
                    onSave={saveSongs}
                    onClose={closeDialog}
                />
            )}
            {dialog?.type === 'export' && (
                <ExportDialog
                    items={dialog.items}
                    options={dialog.options}
                    incomplete={ownTracks ? NOTHING : problems.map(problem => problem.name)}
                    startsWithSheets={dialog.startsWithSheets}
                    fields={exportFields}
                    onChangeFields={setExportFields}
                    isExporting={isExporting}
                    onExport={runExport}
                    onClose={closeDialog}
                />
            )}
            {dialog?.type === 'remove' && (
                <RemoveDialog
                    plan={dialog.plan}
                    lastCopies={dialog.lastCopies}
                    needsChoice={!isDuplicates && dialog.plan.filter(group => group.isEditable).length > 1}
                    isBusy={isBusy}
                    progressText={progressText}
                    onRemove={closeDialogAfter(actions.remove)}
                    onClose={closeDialog}
                />
            )}
            {dialog?.type === 'replace' && (
                <ReplaceDialog
                    plan={dialog.plan}
                    isBusy={isBusy}
                    progressText={progressText}
                    onReplace={closeDialogAfter(actions.replace)}
                    onClose={closeDialog}
                />
            )}
            {dialog?.type === 'backups' && (
                <BackupsDialog
                    userId={profile?.id}
                    running={actions.running}
                    progressText={progressText}
                    onUndo={closeDialogAfter(undo)}
                    onClose={closeDialog}
                />
            )}
            {dialog?.type === 'link' && <LinkDialog onOpen={openLink} onClose={closeDialog} />}
            {dialog?.type === 'theme' && <ThemeDialog appearance={appearance} onClose={closeDialog} />}
            {dialog?.type === 'correct' && (
                <CorrectDialog
                    items={dialog.items}
                    isArabic={dialog.isArabic}
                    onCorrect={correctSongs}
                    onClose={closeDialog}
                />
            )}
            {toastBox}
        </div>
    );
}

export default App;
