/** Saves a Blob as a file on the user's device. */
export const downloadFile = (fileName, blob) => {
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: fileName });
    link.click();
    // Some browsers start the download only after the click has been handled
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Saves text as a file on the user's device. */
export const downloadTextFile = (fileName, text, type = 'text/plain') => downloadFile(fileName, new Blob([text], { type }));
