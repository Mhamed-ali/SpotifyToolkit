/** What is being loaded, and how far it is. */
function ScanBar({ scan }) {
    return (
        <div className="scan" role="status">
            <div className="scan-text">
                <strong className="ellipsis" dir="auto">{scan.title}</strong>
                <span className="note">{scan.detail}</span>
            </div>
            <progress max="100" value={scan.percent} aria-label="Loading">{scan.percent}%</progress>
        </div>
    );
}

export default ScanBar;
