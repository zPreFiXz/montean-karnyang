import { useRef, useState } from "react";
import { useFieldArray } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import FieldErrorList from "@/components/forms/FieldErrorList";
import CollapsibleRow from "@/components/ui/CollapsibleRow";
import { scrollToNewRow } from "@/utils/scrollToNewRow";

// รหัสอะไหล่แท้ (รหัสศูนย์) กรอกกี่รหัสก็ได้หรือไม่กรอกเลย เริ่มที่ไม่มีแถว กดเพิ่มทีละรหัส
// แถวแบบเดียวกับช่องสัปดาห์/ปีผลิตของยาง (TireLotInput)
// ต้องตรงกับ oemNumbers ใน partSchema ฝั่งเซิร์ฟเวอร์ ครบแล้วปุ่มเพิ่มหายไป
const MAX_OEM_NUMBERS = 5;

const OemNumberInput = ({ control, register, errors }) => {
  const { fields, append, remove } = useFieldArray({
    control,
    name: "oemNumbers",
  });
  const [leavingId, setLeavingId] = useState(null);
  const rowRefs = useRef([]);
  const rowErrors = errors?.oemNumbers;
  // แถวที่กำลังยุบหายนับว่าไม่อยู่แล้ว ปุ่มเพิ่มจะได้เริ่มกางพร้อมกัน ไม่ต้องรอแถวหายก่อน
  const canAdd = fields.length - (leavingId ? 1 : 0) < MAX_OEM_NUMBERS;

  return (
    <div className="mt-4 px-5">
      <p className="text-subtle-dark mb-2 text-xl font-medium">รหัสอะไหล่แท้</p>

      {fields.length > 0 && (
        // ระยะห่างอยู่ในแถว (pt-3) ไม่ใช่ gap แถวที่ยุบหายจะได้พาระยะห่างหายไปด้วย ความสูงไม่กระตุกตอนลบจริง
        <div className="flex flex-col">
          {fields.map((field, index) => (
            <CollapsibleRow
              key={field.id}
              leaving={leavingId === field.id}
              onLeaveEnd={() => {
                remove(index);
                setLeavingId(null);
              }}
            >
              <div
                ref={(el) => (rowRefs.current[index] = el)}
                className={`flex flex-col gap-1 ${index > 0 ? "pt-3" : ""}`}
              >
                <div className="flex items-center gap-2">
                  <Input
                    {...register(`oemNumbers.${index}.number`)}
                    type="text"
                    placeholder="เช่น 48068-0K040"
                    aria-label={`รหัสอะไหล่แท้รายการที่ ${index + 1}`}
                    maxLength={50}
                    className={`bg-surface h-[41px] flex-1 rounded-[20px] px-3 text-xl font-medium placeholder:text-lg placeholder:font-light md:text-[22px] md:placeholder:text-xl ${
                      rowErrors?.[index]?.number
                        ? "border-destructive focus-visible:!border-destructive focus-visible:!ring-destructive/30 focus-visible:!border-2"
                        : "focus-visible:!border-primary focus-visible:!ring-primary/35 focus-visible:!border-2"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setLeavingId(field.id)}
                    aria-label={`ลบรหัสอะไหล่แท้รายการที่ ${index + 1}`}
                    className="text-destructive hover:bg-destructive/10 flex h-[41px] w-[41px] shrink-0 cursor-pointer items-center justify-center rounded-[20px] transition-colors duration-200"
                  >
                    <Trash2 className="h-5 w-5" />
                  </button>
                </div>
                <FieldErrorList
                  messages={[rowErrors?.[index]?.number?.message]}
                />
              </div>
            </CollapsibleRow>
          ))}
        </div>
      )}

      {/* ยุบ/กางแบบเดียวกับแถว (CollapsibleRow) ลบแถวที่ 5 แล้วปุ่มกางขึ้นพร้อมกับที่แถวยุบ ความสูงรวมจึงไม่กระโดด */}
      <div
        inert={!canAdd}
        className={`grid transition-all duration-150 motion-reduce:transition-none ${
          canAdd ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        {/* overflow-hidden ตลอด ไม่งั้นตอนกางเนื้อหาดันความสูงเต็มทันทีแทนที่จะค่อยๆ กาง */}
        <div className={`overflow-hidden ${fields.length > 0 ? "pt-3" : ""}`}>
          <button
            type="button"
            onClick={() => {
              append({ number: "" });
              scrollToNewRow(() => rowRefs.current[fields.length]);
            }}
            className="text-subtle-light flex h-[41px] w-full cursor-pointer items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-gray-300 text-lg font-medium transition-colors duration-200 hover:border-gray-400 hover:bg-gray-50 md:text-xl"
          >
            <Plus className="h-5 w-5" />
            เพิ่มรหัสอะไหล่แท้
          </button>
        </div>
      </div>
      <FieldErrorList className="mt-1.5" messages={[rowErrors?.message]} />
    </div>
  );
};

export default OemNumberInput;
