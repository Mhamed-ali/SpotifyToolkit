/**
 * Sends the contact form through Web3Forms, which emails it to the owner of the key. That way this app
 * needs no mail server, and the page does not show the address of the owner.
 */
const CONTACT_URL = 'https://api.web3forms.com/submit';
const TIMEOUT_MS = 20000;

/** The key in index.html. It is public. Without one, no message can be sent, and the site shows no form. */
export const readContactKey = () => document.querySelector('meta[name="contact-form-key"]')?.content.trim() ?? '';

/**
 * Resolves only when Web3Forms confirmed the message. An error with `isRefused` means that it was not
 * sent. After any other error nobody knows, because the answer never came.
 */
export const sendContactMessage = async (key, { name, email, message }) => {
    const response = await fetch(CONTACT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ access_key: key, name, email, message }),
        signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    const answer = await response.json().catch(() => null);
    if (!response.ok || answer?.success !== true) {
        throw Object.assign(new Error(`The contact form was refused (${response.status})`), { isRefused: true });
    }
};
