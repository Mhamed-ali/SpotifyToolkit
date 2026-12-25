import test from 'node:test';
import assert from 'node:assert/strict';
import { sendContactMessage } from '../src/services/contact.service.js';

const FIELDS = { name: 'Mona', email: 'mona@example.com', message: 'أهلا, a question' };

const sendWith = async (answer) => {
    const realFetch = global.fetch;
    const requests = [];
    global.fetch = async (url, options) => {
        requests.push({ url, body: JSON.parse(options.body) });
        return answer();
    };
    try {
        await sendContactMessage('key-1', FIELDS);
        return { requests };
    } catch (error) {
        return { requests, error };
    } finally {
        global.fetch = realFetch;
    }
};

test('A confirmed message is sent once, with the key and what the visitor wrote', async () => {
    const { requests, error } = await sendWith(() => Response.json({ success: true }));
    assert.equal(error, undefined);
    assert.deepEqual(requests, [{
        url: 'https://api.web3forms.com/submit',
        body: { access_key: 'key-1', ...FIELDS }
    }]);
});

test('Only a clear yes counts as sent', async () => {
    const answers = {
        'refused': () => Response.json({ success: false }, { status: 400 }),
        'too many': () => Response.json({ success: false }, { status: 429 }),
        'refused with status 200': () => Response.json({ success: false }),
        'a page instead of an answer': () => new Response('<html></html>'),
        'an error that says success': () => Response.json({ success: true }, { status: 500 })
    };
    for (const [name, answer] of Object.entries(answers)) {
        const { error } = await sendWith(answer);
        assert.equal(error?.isRefused, true, name);
    }
});

test('Without an answer it is not called refused, because the message may have arrived', async () => {
    const { requests, error } = await sendWith(() => { throw new TypeError('Failed to fetch'); });
    assert.equal(requests.length, 1);
    assert.ok(error);
    assert.ok(!error.isRefused);
});
