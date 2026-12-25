import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import '@fontsource-variable/alexandria'
import '@fontsource/ibm-plex-sans-arabic/400.css'
import '@fontsource/ibm-plex-sans-arabic/500.css'
import '@fontsource/ibm-plex-sans-arabic/600.css'
import '@fontsource-variable/changa'
import '@fontsource-variable/rubik'
import '@fontsource-variable/handjet'
import '@fontsource/rakkas'
import '@fontsource/almarai/400.css'
import '@fontsource/almarai/700.css'
import '@fontsource-variable/playpen-sans-arabic'
import '@fontsource-variable/cairo'
import '@fontsource-variable/readex-pro'
import './styles/tokens.css'
import './styles/base.css'
import './styles/layout.css'
import './styles/components.css'
import './styles/welcome.css'
import './styles/themes/hifi.css'
import './styles/themes/poster.css'
import './styles/themes/mixtape.css'
import './styles/themes/gallery.css'

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
)
