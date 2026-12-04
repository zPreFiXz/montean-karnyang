const PillButton = ({
  active,
  onClick,
  className = "",
  children,
  ...props
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`font-athiti h-9.5 flex-1 cursor-pointer rounded-[20px] border text-lg font-semibold duration-300 md:text-xl ${
      active
        ? "bg-primary text-surface border-transparent"
        : "border-subtle-light text-subtle-dark bg-surface"
    } ${className}`}
    {...props}
  >
    {children}
  </button>
);

export default PillButton;
