/** Saves text as a file on the user's device. */
export const downloadTextFile = (fileName, text, type = 'text/plain') => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = Object.assign(document.createElement('a'), { href: url, download: fileName });
    link.click();
    // Some browsers start the download only after the click has been handled
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};
