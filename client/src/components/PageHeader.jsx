import { ChevronDown, Music } from 'lucide-react';

/**
 * The title of a tool. `unit` says what `count` counts, where that is not songs. On phones the text is left out,
 * except when it `isImportant`. `scope` names the playlists it looks at. On phones, where the playlists are
 * not in view, a button shows that name, and `onChangeScope` opens the menu to choose others.
 */
function PageHeader({ title, count, unit, scope, onChangeScope, text, isImportant = false, children }) {
    return (
        <header className="page-head">
            <div className="grow">
                <h1 dir="auto">
                    {title}
                    {count !== undefined && (
                        <span className="count" data-testid="count">
                            {count.toLocaleString()}
                            {unit && <span className="count-unit"> {unit}</span>}
                        </span>
                    )}
                </h1>
                {scope && onChangeScope && (
                    <button type="button" className="button scope" onClick={onChangeScope} title="Choose playlists">
                        <Music size={18} aria-hidden="true" />
                        <span className="scope-label">Playlist:</span>
                        <span className="grow ellipsis" dir="auto">{scope}</span>
                        <ChevronDown size={18} aria-hidden="true" />
                    </button>
                )}
                {text && <p className={`page-text ${isImportant ? 'important' : ''}`}>{text}</p>}
            </div>
            {children && <div className="page-actions">{children}</div>}
        </header>
    );
}

export default PageHeader;
