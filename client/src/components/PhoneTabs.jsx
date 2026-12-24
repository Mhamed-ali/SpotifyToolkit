import { Menu } from 'lucide-react';
import { WORKFLOWS } from '../config/workflows';

const TABS = WORKFLOWS.filter(workflow => workflow.isPhoneTab);

/** The bar at the bottom on phones: the tools used most, and the menu with the rest. */
function PhoneTabs({ active, onSelect, onOpenMenu }) {
    return (
        <nav className="phone-tabs phone-only" aria-label="Main tools">
            {TABS.map(({ id, icon: Icon, title, shortTitle }) => (
                <button type="button" key={id} onClick={() => onSelect(id)} aria-current={id === active ? 'page' : undefined}>
                    <Icon size={22} aria-hidden="true" />
                    {shortTitle ?? title}
                </button>
            ))}
            <button type="button" onClick={onOpenMenu} aria-current={TABS.every(tab => tab.id !== active) ? 'page' : undefined}>
                <Menu size={22} aria-hidden="true" />
                Menu
            </button>
        </nav>
    );
}

export default PhoneTabs;
