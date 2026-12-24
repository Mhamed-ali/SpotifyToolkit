/** What a change did, where and when. `change` comes from listChanges. */
function ChangeText({ change }) {
    const names = [...new Set(change.backups.map(backup => backup.playlistName))].join(', ');
    const when = new Date(change.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    return (
        <span className="grow">
            <strong dir="auto">{names}</strong>
            <span className="note">{change.action}, {when}</span>
        </span>
    );
}

export default ChangeText;
