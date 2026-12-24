/** `kind` is 'primary', 'plain', 'quiet' or 'danger'. `icon` is a Lucide icon. */
function Button({ kind = 'plain', icon: Icon, label, className = '', children, ...props }) {
    return (
        <button type="button" className={`button ${kind} ${children ? '' : 'icon-only'} ${className}`} aria-label={label} title={label} {...props}>
            {Icon && <Icon size={18} aria-hidden="true" />}
            {children && <span>{children}</span>}
        </button>
    );
}

export default Button;
