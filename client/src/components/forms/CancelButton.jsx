const CancelButton = ({ ref, onClick, disabled, label = "ยกเลิก" }) => (
  <button
    ref={ref}
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="font-athiti bg-surface text-subtle-dark border-subtle-light flex h-[41px] flex-1 cursor-pointer items-center justify-center rounded-[20px] border text-lg font-semibold disabled:cursor-not-allowed disabled:opacity-70 md:text-xl"
  >
    {label}
  </button>
);

export default CancelButton;
