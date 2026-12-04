import { Plus } from "lucide-react";

const AddRowButton = ({ onClick, label, className = "" }) => (
  <button
    type="button"
    onClick={onClick}
    className={`text-subtle-light flex h-[41px] w-full cursor-pointer items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-gray-300 text-lg font-medium transition-colors duration-200 hover:border-gray-400 hover:bg-gray-50 md:text-xl ${className}`}
  >
    <Plus className="h-5 w-5" />
    {label}
  </button>
);

export default AddRowButton;
