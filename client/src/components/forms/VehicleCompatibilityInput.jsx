import { Label } from "@radix-ui/react-label";
import { useState, useEffect, useRef } from "react";
import { Trash, TriangleAlert, X } from "lucide-react";
import ComboBox from "@/components/ui/ComboBox";
import CollapsibleRow from "@/components/ui/CollapsibleRow";
import { scrollToNewRow } from "@/utils/scroll";
import { listVehicleModels } from "@/api/vehicleModel";
import { toastError } from "@/utils/handleError";
import { withOtherBrandLast } from "@/utils/vehicleBrand";
import { sortVehiclesByModelList } from "@/utils/vehicleOrder";
import AddRowButton from "@/components/forms/AddRowButton";
import { vehicleNameWarnings } from "@/utils/vehicleNameCheck";

// name = ชื่ออะไหล่ในฟอร์ม เตือนเมื่อชื่อกับรุ่นที่เลือกไม่ตรงกัน บันทึกได้ตามปกติ
const VehicleCompatibilityInput = ({
  setValue,
  initialData = null,
  name = "",
}) => {
  const [vehicles, setVehicles] = useState([{ brand: "", model: "" }]);
  const [isInitialized, setIsInitialized] = useState(false);
  const [vehicleModels, setVehicleModels] = useState([]);
  const [brands, setBrands] = useState([]);
  const vehicleRefs = useRef([]);
  const [leavingIndex, setLeavingIndex] = useState(null);

  useEffect(() => {
    fetchVehicleModels();
  }, []);

  useEffect(() => {
    if (initialData && Array.isArray(initialData) && !isInitialized) {
      setVehicles(initialData);
      setValue("compatibleVehicles", initialData);
      setIsInitialized(true);
    } else if (initialData === null && !isInitialized) {
      setVehicles([{ brand: "", model: "" }]);
      setValue("compatibleVehicles", null);
      setIsInitialized(true);
    }
  }, [setValue, initialData, isInitialized]);

  useEffect(() => {
    if (initialData && Array.isArray(initialData)) {
      setVehicles(initialData);
      setValue("compatibleVehicles", initialData);
    } else if (initialData === null) {
      setVehicles([{ brand: "", model: "" }]);
      setValue("compatibleVehicles", null);
    }
  }, [initialData, setValue]);

  const fetchVehicleModels = async () => {
    try {
      const res = await listVehicleModels();
      setVehicleModels(res.data);

      const uniqueBrands = withOtherBrandLast([
        ...new Set(res.data.map((item) => item.brand)),
      ]);
      setBrands(uniqueBrands.map((brand) => ({ id: brand, name: brand })));
    } catch (error) {
      toastError(error);
    }
  };

  const getAvailableModels = (brandName) => {
    if (!brandName || !vehicleModels.length) return [];

    const modelsForBrand = vehicleModels
      .filter((item) => item.brand === brandName)
      .map((item) => ({ id: item.model, name: item.model }));

    return modelsForBrand;
  };

  // ค่าที่ส่งไปบันทึกเรียงตามลิสต์รุ่นรถ แต่การ์ดบนจอคงที่เดิม ไม่งั้นจะสลับที่ใต้มือระหว่างกรอก
  const updateFormValue = (vehicleList) => {
    const validVehicles = sortVehiclesByModelList(
      vehicleList
        .filter((v) => v.brand.trim() && v.model.trim())
        .map((v) => ({ brand: v.brand.trim(), model: v.model.trim() })),
      vehicleModels,
    );

    setValue(
      "compatibleVehicles",
      validVehicles.length > 0 ? validVehicles : null,
    );
  };

  const handleAddVehicle = () => {
    const newVehicles = [...vehicles, { brand: "", model: "" }];
    setVehicles(newVehicles);
    scrollToNewRow(() => vehicleRefs.current[newVehicles.length - 1]);
  };

  const handleClearVehicle = (index) => {
    const newVehicles = vehicles.map((vehicle, i) =>
      i === index ? { brand: "", model: "" } : vehicle,
    );
    setVehicles(newVehicles);
    updateFormValue(newVehicles);
  };

  const handleRemoveVehicle = (index) => {
    if (vehicles.length <= 1) return;

    const newVehicles = vehicles.filter((_, i) => i !== index);
    setVehicles(newVehicles);
    updateFormValue(newVehicles);
    setLeavingIndex(null);
  };

  const handleUpdateVehicle = (index, field, value) => {
    const newVehicles = vehicles.map((vehicle, i) => {
      if (i === index) {
        if (field === "brand") {
          return { brand: value, model: "" };
        } else {
          return { ...vehicle, [field]: value };
        }
      }
      return vehicle;
    });
    setVehicles(newVehicles);
    updateFormValue(newVehicles);
  };

  return (
    <div className="space-y-4 px-5 pt-4">
      <Label className="text-subtle-dark text-xl font-medium">
        รุ่นรถที่ใส่ได้
      </Label>

      {vehicleNameWarnings(name, vehicles, vehicleModels).map((warning) => (
        <div
          key={warning}
          className="bg-status-progress/10 flex items-start gap-2 rounded-md px-2 py-1.5"
        >
          <TriangleAlert className="text-status-progress mt-0.5 h-5 w-5 shrink-0" />
          <p className="text-status-progress min-w-0 flex-1 text-base leading-snug font-semibold md:text-lg">
            {warning}
          </p>
        </div>
      ))}

      {vehicles.map((vehicle, index) => (
        <CollapsibleRow
          key={index}
          leaving={leavingIndex === index}
          onLeaveEnd={() => handleRemoveVehicle(index)}
        >
          <div
            ref={(el) => (vehicleRefs.current[index] = el)}
            className="mt-2 rounded-lg border p-4"
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="text-subtle-dark text-xl font-medium md:text-[22px]">
                รุ่นที่ {index + 1}
              </p>

              <div className="flex">
                {vehicles.length === 1 && (vehicle.brand || vehicle.model) && (
                  <button
                    type="button"
                    onClick={() => handleClearVehicle(index)}
                    className="text-destructive flex cursor-pointer items-center text-lg font-medium md:text-xl"
                  >
                    <X className="mr-1 h-4 w-4" />
                    ล้างข้อมูล
                  </button>
                )}

                {vehicles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setLeavingIndex(index)}
                    className="text-destructive flex cursor-pointer items-center text-lg font-medium md:text-xl"
                  >
                    <Trash className="mr-1 h-4 w-4" />
                    ลบ
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <ComboBox
                  label="ยี่ห้อรถ"
                  color="text-subtle-dark"
                  options={brands}
                  value={vehicle.brand}
                  onChange={(value) =>
                    handleUpdateVehicle(index, "brand", value)
                  }
                  placeholder="-- เลือกยี่ห้อรถ --"
                  name="brand"
                  customClass="text-lg md:text-xl"
                />
              </div>

              <div>
                <ComboBox
                  label="รุ่นรถ"
                  color="text-subtle-dark"
                  options={getAvailableModels(vehicle.brand)}
                  value={vehicle.model}
                  onChange={(value) =>
                    handleUpdateVehicle(index, "model", value)
                  }
                  placeholder="-- เลือกรุ่นรถ --"
                  name="model"
                  disabled={!vehicle.brand}
                  customClass="text-lg md:text-xl"
                />
              </div>
            </div>
          </div>
        </CollapsibleRow>
      ))}

      <AddRowButton
        onClick={handleAddVehicle}
        label="เพิ่มรถรุ่นอื่น"
        className="mb-4"
      />
    </div>
  );
};

export default VehicleCompatibilityInput;
