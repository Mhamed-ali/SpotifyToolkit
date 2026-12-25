import { useState } from 'react';
import { readContactKey, sendContactMessage } from '../../services/contact.service';
import Button from '../Button';

const readFields = (form) =>
    Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, value.trim()]));

function ContactForm() {
    const [key] = useState(readContactKey);
    const [status, setStatus] = useState('writing'); // 'writing' | 'sending' | 'sent'
    const [error, setError] = useState(null);

    const send = async (event) => {
        event.preventDefault();
        const fields = readFields(event.currentTarget);
        // The browser checks for empty fields too, but it accepts spaces
        if (Object.values(fields).includes('')) {
            setError('Please fill in your name, your email and a message.');
            return;
        }
        setError(null);
        setStatus('sending');
        try {
            await sendContactMessage(key, fields);
            setStatus('sent');
        } catch (err) {
            setStatus('writing');
            setError(err.isRefused
                ? 'Your message was not sent. What you wrote is still here, so please try again later.'
                : 'No answer came back, so your message may not have arrived. What you wrote is still here. Check your connection and try again.');
        }
    };

    return (
        <section id="contact" className="welcome-section" aria-labelledby="contact-title">
            <div>
                <h2 id="contact-title">Contact</h2>
                <p className="note">Have a question or idea? Send me a message.</p>
            </div>
            {status === 'sent' ? (
                <p role="status">Thank you. Your message was sent.</p>
            ) : (
                <form onSubmit={send}>
                    {!key && <p className="contact-off">This form is not switched on yet, so it cannot send messages. Please come back soon.</p>}
                    <fieldset disabled={!key}>
                        <label className="field">
                            Name
                            <input type="text" name="name" placeholder="Your name" autoComplete="name" maxLength={100} required />
                        </label>
                        <label className="field">
                            Email
                            <input type="email" name="email" placeholder="your@email.com" autoComplete="email" maxLength={200} required />
                        </label>
                        <label className="field">
                            Message
                            <textarea name="message" placeholder="What's on your mind?" rows={5} maxLength={5000} required />
                        </label>
                        <Button type="submit" kind="primary" disabled={status === 'sending'}>
                            {status === 'sending' ? 'Sending...' : 'Send message'}
                        </Button>
                    </fieldset>
                    {error && <p className="error" role="alert">{error}</p>}
                </form>
            )}
        </section>
    );
}

export default ContactForm;
