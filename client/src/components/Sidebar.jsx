import { useCallback, useEffect, useState } from 'react';
import {
    ChevronDown, ChevronsDownUp, ChevronsUpDown, Heart, LifeBuoy, Link, LogOut, Music, Palette, RefreshCw, Settings, X
} from 'lucide-react';
import { WORKFLOWS, findWorkflow } from '../config/workflows';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { usePopup } from '../hooks/usePopup';
import { useSavedState } from '../hooks/useSavedState';
import { isLikedSongs } from '../models/Playlist';
import { plural } from '../utils/formatters';
import Button from './Button';

const SmartIcon = findWorkflow('smart').icon;
// Without room for the tools and the playlists together, the tools start folded
const LOW_WINDOW = 640;

export function Logo() {
    return (
        <span className="logo">
            <svg viewBox="0 0 512 512" width="30" height="30" aria-hidden="true">
                <rect width="512" height="512" rx="128" fill="var(--accent)" />
                <g fill="var(--on-accent)">
                    <path d="M196 148 372 112v72L196 220z" />
                    <path d="M196 148h30v208h-30zM342 120h30v200h-30z" />
                    <ellipse cx="183" cy="356" rx="45" ry="36" transform="rotate(-18 183 356)" />
                    <ellipse cx="329" cy="320" rx="45" ry="36" transform="rotate(-18 329 320)" />
                </g>
            </svg>
            Toolkit
        </span>
    );
}

/** While `isFolded`, only the open tool shows. Choosing it opens the list, until the next choice. */
function ToolList({ active, counts, isFolded, onSelect }) {
    const [isPeeking, setIsPeeking] = useState(false);
    const isShort = isFolded && !isPeeking;
    const choose = (id) => {
        setIsPeeking(isShort);
        if (!isShort) onSelect(id);
    };
    return (
        <nav className="tools" aria-label="Tools">
            {WORKFLOWS.filter(({ id }) => !isShort || id === active).map(({ id, icon: Icon, title }) => (
                <button
                    type="button"
                    key={id}
                    onClick={() => choose(id)}
                    aria-current={id === active ? 'page' : undefined}
                    aria-expanded={isShort ? false : undefined}
                >
                    <Icon size={18} aria-hidden="true" />
                    <span className="grow">{title}</span>
                    {counts[id] > 0 && <span className="tool-count">{counts[id].toLocaleString()}</span>}
                    {isShort && <ChevronDown size={16} aria-hidden="true" />}
                </button>
            ))}
        </nav>
    );
}

const withoutAll = (ids) => new Set([...ids].filter(id => id !== 'ALL'));
const orEverything = (ids) => (ids.size > 0 ? ids : new Set(['ALL']));

const describeCount = (count, problem) => {
    if (problem?.kind === 'no-access') return 'Not readable';
    if (problem?.kind === 'failed') return 'Not loaded';
    if (problem) return `${problem.missing.toLocaleString()} of ${count.toLocaleString()} missing`;
    return count.toLocaleString();
};

/**
 * Chooses which playlists the tools look at. `scopeIds` is a Set of ids, or of 'ALL' alone, and empty in a tool
 * that does not use them. Beside the page, every tick counts at once. Over it (`isOverPage`), where the songs are
 * not in view, several playlists are chosen first and then shown with one button.
 */
function PlaylistPicker({ playlists, problems, smartIds, scopeIds, isRefreshing, isOverPage, onChangeScope, onRefresh, onDone }) {
    const [search, setSearch] = useState('');
    const [ticked, setTicked] = useState(null); // a Set of ids while the user chooses several
    const isUnused = scopeIds.size === 0;
    const chosen = ticked ?? scopeIds;
    const query = search.trim().toLowerCase();
    const shown = playlists.filter(p => (p.name || '').toLowerCase().includes(query));

    const finish = (ids) => {
        setTicked(null);
        onChangeScope(ids);
        onDone();
    };
    const select = (id) => {
        if (!ticked || id === 'ALL') {
            finish(new Set([id]));
            return;
        }
        const next = new Set(ticked);
        if (!next.delete(id)) next.add(id);
        setTicked(next);
        if (!isOverPage) onChangeScope(orEverything(next), { isStep: false });
    };

    const row = (id, Icon, name, note, problem) => (
        <button type="button" key={id} onClick={() => select(id)} aria-pressed={chosen.has(id)} title={name}>
            {ticked && id !== 'ALL'
                ? <span className={`tick ${chosen.has(id) ? 'on' : ''}`} aria-hidden="true" />
                : <Icon size={16} aria-hidden="true" />}
            <span className="grow ellipsis" dir="auto">{name}</span>
            <span className={`note ${problem ? 'warn' : ''}`}>{note}</span>
        </button>
    );

    return (
        <section className={`playlists ${isUnused ? 'is-unused' : ''}`} aria-label="Playlists">
            <div className="playlists-head">
                <h2>Playlists</h2>
                {ticked
                    ? <Button kind="quiet" onClick={() => setTicked(null)}>{isOverPage ? 'Cancel' : 'Done'}</Button>
                    : <Button kind="quiet" label="Choose several playlists" onClick={() => setTicked(withoutAll(scopeIds))}>Choose several</Button>}
                <Button
                    kind="quiet"
                    icon={RefreshCw}
                    label="Load again from Spotify"
                    className={isRefreshing ? 'is-turning' : ''}
                    disabled={isRefreshing}
                    onClick={onRefresh}
                />
            </div>
            {ticked && <p className="note">Tick playlists to see them together.</p>}
            {!ticked && isUnused && <p className="note">Choose one to see its songs.</p>}
            <input
                type="search"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Find a playlist"
                aria-label="Find a playlist"
            />
            <div className="playlist-rows">
                {!query && row('ALL', Music, 'Everything')}
                {shown.map(p => row(
                    p.id,
                    isLikedSongs(p) ? Heart : smartIds.has(p.id) ? SmartIcon : Music,
                    p.name || 'Untitled playlist',
                    describeCount(p.count, problems[p.id]),
                    problems[p.id]
                ))}
                {query && shown.length === 0 && <p className="note">No playlist has that name.</p>}
            </div>
            {ticked && isOverPage && (
                <Button kind="primary" onClick={() => finish(orEverything(ticked))}>
                    {ticked.size > 0 ? `Show ${plural(ticked.size, 'playlist')}` : 'Show everything'}
                </Button>
            )}
        </section>
    );
}

function Account({ profile, onOpenLink, onOpenBackups, onOpenTheme, onLogOut }) {
    const [isOpen, setIsOpen] = useState(false);
    const close = useCallback(() => setIsOpen(false), []);
    const ref = usePopup(isOpen, close);
    const thenClose = (action) => () => {
        close();
        action();
    };
    const name = profile?.display_name || 'Connected';
    const photo = profile?.images?.[0]?.url;
    return (
        <section ref={ref} className="account" aria-label="Account and settings">
            {isOpen && (
                <div className="account-menu">
                    <Button kind="quiet" icon={Link} onClick={thenClose(onOpenLink)}>Open a playlist link</Button>
                    <Button kind="quiet" icon={LifeBuoy} onClick={thenClose(onOpenBackups)}>Backups</Button>
                    <Button kind="quiet" icon={Palette} onClick={thenClose(onOpenTheme)}>Theme</Button>
                    <Button kind="quiet" icon={LogOut} onClick={thenClose(onLogOut)}>Log out</Button>
                </div>
            )}
            <button type="button" className="account-row" aria-expanded={isOpen} onClick={() => setIsOpen(prev => !prev)}>
                {photo
                    ? <img src={photo} alt="" className="avatar" />
                    : <span className="avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>}
                <span className="grow ellipsis">{name}</span>
                <Settings size={18} aria-hidden="true" />
                <span className="sr-only">Settings</span>
            </button>
        </section>
    );
}

/**
 * The menu: beside the page on computers. On phones it opens over the page while `openAt` is 'top' or
 * 'playlists', which is the part it shows first. Choosing something calls `onClose`, which only
 * matters on phones.
 */
function Sidebar({ openAt, onClose, tools, picker, account }) {
    const isOpen = openAt !== null;
    const [fold, setFold] = useSavedState('toolkit_tools_folded', saved => (typeof saved === 'boolean' ? saved : null));
    const isFolded = fold ?? window.innerHeight < LOW_WINDOW;
    const ref = useDialogFocus(onClose, isOpen);
    useEffect(() => {
        if (openAt) ref.current.scrollTop = openAt === 'playlists' ? ref.current.querySelector('.playlists').offsetTop : 0;
    }, [openAt, ref]);
    const thenClose = (action) => (...args) => {
        action(...args);
        onClose();
    };
    return (
        <>
            {isOpen && <div className="backdrop phone-only" onClick={onClose} />}
            <aside ref={ref} className={`sidebar ${isOpen ? 'open' : ''}`} tabIndex={-1} aria-label="Menu">
                <div className="sidebar-head">
                    <Logo />
                    <Button
                        kind="quiet"
                        icon={isFolded ? ChevronsUpDown : ChevronsDownUp}
                        label={isFolded ? 'Show all tools' : 'Fold the tools, for more playlists'}
                        className="computer-only"
                        onClick={() => setFold(!isFolded)}
                    />
                    <Button kind="quiet" icon={X} label="Close the menu" className="phone-only" onClick={onClose} />
                </div>
                <ToolList {...tools} isFolded={isFolded && !isOpen} onSelect={thenClose(tools.onSelect)} />
                {/* A new key, so that it forgets a search and half a choice when the menu closes */}
                <PlaylistPicker key={isOpen} {...picker} isOverPage={isOpen} onDone={onClose} />
                <Account
                    {...account}
                    onOpenLink={thenClose(account.onOpenLink)}
                    onOpenBackups={thenClose(account.onOpenBackups)}
                    onOpenTheme={thenClose(account.onOpenTheme)}
                />
            </aside>
        </>
    );
}

export default Sidebar;
