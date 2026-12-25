import { Monitor, Moon, Sun } from 'lucide-react';
import { SKINS } from '../../config/skins';
import Button from '../Button';
import Modal from '../Modal';
import SegmentedControl from '../SegmentedControl';

const iconLabel = (Icon, text) => <><Icon size={16} aria-hidden="true" />{text}</>;

const THEME_OPTIONS = [
    { value: 'device', name: 'Same as this device', label: iconLabel(Monitor, 'Device') },
    { value: 'light', label: iconLabel(Sun, 'Light') },
    { value: 'dark', label: iconLabel(Moon, 'Dark') }
];

/** A small picture of a skin, in its own colors and type. */
function Scene({ skin, look }) {
    return (
        <span className="scene" data-skin={skin} data-theme={look} aria-hidden="true">
            <span className="scene-side"><i /><i /><i /></span>
            <span className="scene-page">
                <span className="scene-title">أغاني <span>24%</span></span>
                <span className="scene-bar" />
                <span className="scene-song" />
                <span className="scene-song" />
            </span>
        </span>
    );
}

/** Every choice is applied at once, so the page behind the dialog shows it. `appearance` comes from useTheme. */
function ThemeDialog({ appearance, onClose }) {
    const { theme, setTheme, skin, setSkin, look } = appearance;
    return (
        <Modal title="Theme" isWide onClose={onClose} actions={<Button kind="primary" onClick={onClose}>Done</Button>}>
            <div className="skins" role="radiogroup" aria-label="Theme">
                {SKINS.map(({ id, name, text }) => (
                    <label key={id} className="skin">
                        <Scene skin={id} look={look} />
                        <span className="check">
                            <input type="radio" name="skin" value={id} checked={id === skin} onChange={() => setSkin(id)} />
                            <span>
                                <strong>{name}</strong>
                                <span className="note">{text}</span>
                            </span>
                        </span>
                    </label>
                ))}
            </div>
            <div className="skins-look">
                <h3>Light or dark</h3>
                <SegmentedControl label="Light or dark" options={THEME_OPTIONS} value={theme} onChange={setTheme} />
            </div>
        </Modal>
    );
}

export default ThemeDialog;
