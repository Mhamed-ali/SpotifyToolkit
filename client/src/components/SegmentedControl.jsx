/** Buttons of which one is on. `options` is a list of `{ value, label }`. */
function SegmentedControl({ options, value, onChange, label, isDisabled = false }) {
    return (
        <div className="segments" role="group" aria-label={label}>
            {options.map(option => (
                <button
                    type="button"
                    key={option.value}
                    disabled={isDisabled}
                    onClick={() => onChange(option.value)}
                    aria-pressed={option.value === value}
                    aria-label={option.name}
                    title={option.name}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

export default SegmentedControl;
