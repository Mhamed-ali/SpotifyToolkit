import { TriangleAlert } from 'lucide-react';
import { goToSpotifyLogin } from '../config/workflows';
import Button from './Button';

const MAX_NAMES = 3;

const nameList = (problems) => {
    const names = problems.slice(0, MAX_NAMES).map(problem => `"${problem.name}"`).join(', ');
    return problems.length > MAX_NAMES ? `${names} and ${problems.length - MAX_NAMES} more` : names;
};

function Notice({ title, children, action, onAction }) {
    return (
        <div className="notice" role="status">
            <TriangleAlert size={20} aria-hidden="true" />
            <div className="grow">
                <strong>{title}</strong>
                <p>{children}</p>
            </div>
            <Button onClick={onAction}>{action}</Button>
        </div>
    );
}

/** Says what is missing from the lists below, so that nobody trusts a count that is wrong. */
function Notices({ status, isForbidden, isPartial, hasProfile, isUnsorted, problems, uncheckedCount, explainsUnreadable, onRefresh, onRetry, onCheckAgain }) {
    const unfinished = problems.filter(problem => problem.kind !== 'no-access');
    const missingSongs = unfinished.reduce((sum, problem) => sum + (problem.missing || 0), 0);
    const unreadable = problems.filter(problem => problem.kind === 'no-access');

    return (
        <>
            {isForbidden && (
                <Notice title="This Spotify account is not registered (403)" action="Switch account" onAction={() => goToSpotifyLogin()}>
                    While the app is in Spotify’s Personal tier, which used to be called Development Mode, Spotify only answers accounts whose email is added in the Spotify Developer Dashboard under User Management. Add this account there, or switch to one that is.
                </Notice>
            )}
            {status === 'failed' && (
                <Notice title="Your library could not be loaded" action="Try again" onAction={onRefresh}>
                    Spotify did not answer. Nothing was changed.
                </Notice>
            )}
            {!hasProfile && !isForbidden && status === 'ready' && (
                <Notice title="Your profile could not be loaded" action="Try again" onAction={onRefresh}>
                    Without it, the app does not know which playlists are yours, so it cannot change them.
                </Notice>
            )}
            {isPartial && !isForbidden && status === 'ready' && (
                <Notice title="Some playlists may be missing" action="Try again" onAction={onRefresh}>
                    Spotify did not return your whole library.
                </Notice>
            )}
            {unfinished.length > 0 && (
                <Notice title="Not everything could be loaded" action="Try again" onAction={onRetry}>
                    {nameList(unfinished)} {unfinished.length === 1 ? 'is' : 'are'} incomplete
                    {missingSongs > 0 && ` (${missingSongs.toLocaleString()} songs missing)`}, so {isUnsorted
                        ? `some of these songs may already be in ${unfinished.length === 1 ? 'it' : 'them'}.`
                        : 'the counts below may be wrong.'}
                </Notice>
            )}
            {uncheckedCount > 0 && (
                <Notice title="Some songs could not be checked" action="Check again" onAction={onCheckAgain}>
                    Spotify did not say whether {uncheckedCount.toLocaleString()} {uncheckedCount === 1 ? 'song still plays' : 'songs still play'}, so unavailable songs may be missing below.
                </Notice>
            )}
            {explainsUnreadable && unreadable.length > 0 && (
                <p className="note">
                    Spotify does not let this app read the songs in {nameList(unreadable)}. That is normal for playlists made by others.
                </p>
            )}
        </>
    );
}

export default Notices;
