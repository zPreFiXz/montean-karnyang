const TONES = {
  primary: { track: "bg-primary", text: "text-primary" },
  progress: { track: "bg-status-progress", text: "text-status-progress" },
};

const ToggleSwitch = ({
  checked,
  onChange,
  label,
  tone = "primary",
  textClass = "text-lg font-medium md:text-xl",
  className = "",
  disabled,
}) => {
  const colors = TONES[tone];
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!checked}
      onClick={onChange}
      disabled={disabled}
      className={`font-athiti flex cursor-pointer items-center gap-2 text-left disabled:cursor-default ${className}`}
    >
      <span
        className={`flex h-5.5 w-9.5 shrink-0 items-center rounded-full p-[3px] transition-colors duration-300 ${
          checked ? colors.track : "bg-gray-300"
        }`}
      >
        <span
          className={`bg-surface h-4 w-4 rounded-full transition-transform duration-300 ${
            checked ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </span>
      <span
        className={`${textClass} ${checked ? colors.text : "text-subtle-dark"}`}
      >
        {label}
      </span>
    </button>
  );
};

export default ToggleSwitch;
