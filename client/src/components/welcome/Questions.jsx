import { MAKER } from '../../config/site';

const QUESTIONS = [
    {
        question: 'Can I undo a change?',
        answer: 'Yes, every change to the songs in a playlist or in your Liked Songs, because the toolkit saves a backup first. Choose Undo in the message after the change, on Home, or later under Settings, Backups. The backups of your last 40 changes stay in the browser you used, and you can save them to a file. Songs that were removed and put back get a new "date added".'
    },
    {
        question: 'Does it change my Liked Songs?',
        answer: 'Only when you ask it to. You can remove liked songs, move them to a playlist, or add songs to them. Looking around in your library changes nothing.'
    },
    {
        question: 'What do you store?',
        answer: <>There is no account to make and no database. Your own browser keeps your login, the songs of your last visit, your backups and your settings. The <a href="#privacy">privacy policy</a> lists all of it.</>
    },
    {
        question: 'Why does it ask for permission to change my playlists?',
        answer: 'Spotify asks you once, for everything the tools can do. Removing extra copies, moving songs and saving playlists all need that permission. The toolkit uses it only for the changes you choose.'
    },
    {
        question: 'Who can log in?',
        answer: 'Only a few people for now. Spotify lets a small app like this one work only for accounts that its owner has added. If you see that your account is not registered, it is not on that list.'
    },
    {
        question: 'Is this made by Spotify?',
        answer: `No. It is an independent project by ${MAKER}. It uses Spotify's official Web API, but Spotify did not make it and is not responsible for it.`
    }
];

function Questions() {
    return (
        <section id="questions" className="welcome-section" aria-labelledby="questions-title">
            <h2 id="questions-title">Frequently asked questions</h2>
            <div className="questions">
                {QUESTIONS.map(({ question, answer }) => (
                    <details key={question}>
                        <summary>{question}</summary>
                        <p>{answer}</p>
                    </details>
                ))}
            </div>
        </section>
    );
}

export default Questions;
