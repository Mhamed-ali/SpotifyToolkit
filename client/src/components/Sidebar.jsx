import { useState } from 'react';
import { Heart, LifeBuoy, Link, ListChecks, LogOut, Monitor, Moon, Music, RefreshCw, Settings, Sun, X } from 'lucide-react';
import { WORKFLOWS, findWorkflow } from '../config/workflows';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { isLikedSongs } from '../models/Playlist';
import Button from './Button';
import SegmentedControl from './SegmentedControl';

const SmartIcon = findWorkflow('smart').icon;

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

function ToolList({ active, counts, onSelect }) {
    return (
        <nav className="tools" aria-label="Tools">
            {WORKFLOWS.map(({ id, icon: Icon, title }) => (
                <button type="button" key={id} onClick={() => onSelect(id)} aria-current={id === active ? 'page' : undefined}>
                    <Icon size={18} aria-hidden="true" />
                    <span className="grow">{title}</span>
                    {counts[id] > 0 && <span className="tool-count">{counts[id].toLocaleString()}</span>}
                </button>
            ))}
        </nav>
    );
}

const describeCount = (count, problem) => {
    if (problem?.kind === 'no-access') return 'Not readable';
    if (problem?.kind === 'failed') return 'Not loaded';
    if (problem) return `${problem.missing.toLocaleString()} of ${count.toLocaleString()} missing`;
    return count.toLocaleString();
};

/** Chooses which playlists the tools look at. `scopeIds` is a Set of ids, or of 'ALL' alone. */
function PlaylistPicker({ playlists, problems, smartIds, scopeIds, isRefreshing, onChangeScope, onRefresh, onDone }) {
    const [search, setSearch] = useState('');
    const [isMultiSelect, setIsMultiSelect] = useState(false);
    const query = search.trim().toLowerCase();
    const shown = playlists.filter(p => (p.name || '').toLowerCase().includes(query));

    const select = (id) => {
        if (!isMultiSelect || id === 'ALL') {
            setIsMultiSelect(false);
            onChangeScope(new Set([id]));
            onDone();
            return;
        }
        const next = new Set(scopeIds);
        next.delete('ALL');
        if (!next.delete(id)) next.add(id);
        onChangeScope(next.size > 0 ? next : new Set(['ALL']));
    };

    const row = (id, Icon, name, note, problem) => (
        <button type="button" key={id} onClick={() => select(id)} aria-pressed={scopeIds.has(id)} title={name}>
            {isMultiSelect && id !== 'ALL'
                ? <span className={`tick ${scopeIds.has(id) ? 'on' : ''}`} aria-hidden="true" />
                : <Icon size={16} aria-hidden="true" />}
            <span className="grow ellipsis" dir="auto">{name}</span>
            <span className={`note ${problem ? 'warn' : ''}`}>{note}</span>
        </button>
    );

    return (
        <section className="playlists" aria-label="Playlists">
            <div className="playlists-head">
                <h2>Playlists</h2>
                <Button
                    kind="quiet"
                    icon={ListChecks}
                    label={isMultiSelect ? 'Done choosing' : 'Choose several playlists'}
                    aria-pressed={isMultiSelect}
                    onClick={() => setIsMultiSelect(prev => !prev)}
                />
                <Button
                    kind="quiet"
                    icon={RefreshCw}
                    label="Load again from Spotify"
                    className={isRefreshing ? 'is-turning' : ''}
                    disabled={isRefreshing}
                    onClick={onRefresh}
                />
            </div>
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
        </section>
    );
}

const THEME_OPTIONS = [
    { value: 'device', name: 'Same as this device', label: <Monitor size={16} aria-hidden="true" /> },
    { value: 'light', name: 'Light', label: <Sun size={16} aria-hidden="true" /> },
    { value: 'dark', name: 'Dark', label: <Moon size={16} aria-hidden="true" /> }
];

function Account({ profile, theme, onChangeTheme, onOpenLink, onOpenBackups, onLogOut }) {
    const [isOpen, setIsOpen] = useState(false);
    const name = profile?.display_name || 'Connected';
    const photo = profile?.images?.[0]?.url;
    return (
        <section className="account" aria-label="Account and settings">
            {isOpen && (
                <div className="account-menu">
                    <Button kind="quiet" icon={Link} onClick={onOpenLink}>Open a playlist link</Button>
                    <Button kind="quiet" icon={LifeBuoy} onClick={onOpenBackups}>Backups</Button>
                    <Button kind="quiet" icon={LogOut} onClick={onLogOut}>Log out</Button>
                    <div className="account-look">
                        <span>Look</span>
                        <SegmentedControl label="Look" options={THEME_OPTIONS} value={theme} onChange={onChangeTheme} />
                    </div>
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
 * The menu: beside the page on computers, and over it on phones while `isOpen`. Choosing something
 * calls `onClose`, which only matters on phones.
 */
function Sidebar({ isOpen, onClose, tools, picker, account }) {
    const ref = useDialogFocus(onClose, isOpen);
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
                    <Button kind="quiet" icon={X} label="Close the menu" className="phone-only" onClick={onClose} />
                </div>
                <ToolList {...tools} onSelect={thenClose(tools.onSelect)} />
                <PlaylistPicker {...picker} onDone={onClose} />
                <Account
                    {...account}
                    onOpenLink={thenClose(account.onOpenLink)}
                    onOpenBackups={thenClose(account.onOpenBackups)}
                />
            </aside>
        </>
    );
}

export default Sidebar;
