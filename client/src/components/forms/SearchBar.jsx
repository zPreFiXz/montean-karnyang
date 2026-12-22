import { useSearchParams } from "react-router";
import { Search, X } from "lucide-react";
import { useDebouncedCallback } from "use-debounce";
import { useState, useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";

// คำค้นถูกเอาไปแสดงในข้อความ "ไม่พบรายการที่ตรงกับ ..." ด้วย จึงจำกัดความยาวไว้ที่ต้นทาง
const MAX_SEARCH_LENGTH = 40;

const SearchBar = ({
  placeholder,
  onSearch = null,
  value = null,
  autoFocus = false,
  inputMode = "text",
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [inputValue, setInputValue] = useState("");
  // ค่าที่ส่งไปแล้วแต่ URL ยังตามไม่ถึง (ล่าสุดอยู่ท้าย)
  const pendingRef = useRef([]);

  const isControlled = onSearch !== null && value !== null;
  const externalValue = isControlled ? value : searchParams.get("search") || "";

  // URL อัปเดตช้ากว่าการพิมพ์ ถ้ารับค่าที่ตัวเองส่งไปกลับมาจะทับตัวที่พิมพ์ต่อ
  useEffect(() => {
    const pending = pendingRef.current;
    const index = pending.indexOf(externalValue);
    if (index !== -1) {
      pendingRef.current = pending.slice(index + 1);
      return;
    }
    pendingRef.current = [];
    updateSearch.cancel();
    setInputValue(externalValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalValue]);

  const updateSearch = useDebouncedCallback((value) => {
    pendingRef.current = [...pendingRef.current, value];
    if (isControlled) {
      onSearch(value);
    } else {
      const params = new URLSearchParams(searchParams);
      if (value) {
        params.set("search", value);
      } else {
        params.delete("search");
      }
      // replace ไม่งั้นกดย้อนกลับจะถอยคำค้นทีละตัว
      setSearchParams(params, { replace: true });
    }
  }, 500);

  const handleSearch = (e) => {
    const value = e.target.value;
    setInputValue(value);
    updateSearch(value);
  };

  const handleClear = () => {
    updateSearch.cancel();
    pendingRef.current = [...pendingRef.current, ""];
    setInputValue("");
    if (isControlled) {
      onSearch("");
    } else {
      const params = new URLSearchParams(searchParams);
      params.delete("search");
      setSearchParams(params, { replace: true });
    }
  };

  return (
    <div className="relative flex items-center">
      <div className="text-subtle-dark pointer-events-none absolute left-4 flex h-full items-center">
        <Search size={20} />
      </div>

      <Input
        type="text"
        value={inputValue}
        onChange={handleSearch}
        placeholder={placeholder}
        autoFocus={autoFocus}
        inputMode={inputMode}
        maxLength={MAX_SEARCH_LENGTH}
        onTouchStart={(e) => {
          if (inputMode === "none") {
            e.target.inputMode = "text";
          }
        }}
        onClick={(e) => {
          if (inputMode === "none") {
            e.target.inputMode = "text";
          }
        }}
        className="font-athiti bg-surface h-[41px] w-full rounded-[20px] px-10 text-xl font-medium placeholder:text-lg placeholder:font-light focus:outline-none md:text-[22px] md:placeholder:text-xl"
        style={{
          "--tw-ring-color": "var(--color-primary)",
          "--tw-border-opacity": "1",
        }}
        onFocus={(e) => {
          e.target.style.borderColor = "var(--color-primary)";
          e.target.style.borderWidth = "2px";
          e.target.style.boxShadow = "0 0 0 3px rgba(25, 118, 210, 0.35)";
        }}
        onBlur={(e) => {
          e.target.style.borderColor = "";
          e.target.style.borderWidth = "";
          e.target.style.boxShadow = "";
        }}
      />

      {inputValue && (
        <button
          onClick={handleClear}
          className="text-subtle-dark absolute right-4 flex h-full items-center"
        >
          <X size={18} />
        </button>
      )}
    </div>
  );
};
export default SearchBar;
