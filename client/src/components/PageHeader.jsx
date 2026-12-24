import { ChevronDown } from 'lucide-react';

/**
 * The title of a tool. `scope` names the playlists it looks at. On phones, where the playlists are
 * not in view, `onChangeScope` opens the menu to choose others.
 */
function PageHeader({ title, count, scope, onChangeScope, text, children }) {
    return (
        <header className="page-head">
            <div className="grow">
                <h1 dir="auto">
                    {title}
                    {count !== undefined && <span className="count" data-testid="count">{count.toLocaleString()}</span>}
                </h1>
                {scope && onChangeScope && (
                    <button type="button" className="scope" onClick={onChangeScope} title="Choose playlists">
                        <span className="ellipsis" dir="auto">{scope}</span>
                        <ChevronDown size={16} aria-hidden="true" />
                    </button>
                )}
                {text && <p className="page-text">{text}</p>}
            </div>
            {children && <div className="page-actions">{children}</div>}
        </header>
    );
}

export default PageHeader;
