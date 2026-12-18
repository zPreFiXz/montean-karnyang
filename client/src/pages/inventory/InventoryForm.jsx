import { isPartLikeItem, canHaveServiceImage } from "@/constants/services";
import ToggleSwitch from "@/components/ui/ToggleSwitch";
import FormInput from "@/components/forms/FormInput";
import OilKitFields from "@/components/forms/OilKitFields";
import ServiceFields from "@/components/forms/ServiceFields";
import StockFields from "@/components/forms/StockFields";
import OemNumberInput from "@/components/forms/OemNumberInput";
import TireSizeFields from "@/components/forms/TireSizeFields";
import { useForm } from "react-hook-form";
import FormButton from "@/components/forms/FormButton";
import {
  checkPartNumber,
  createPart,
  listPartHints,
  updatePart,
} from "@/api/part";
import PartNameInput from "@/components/forms/PartNameInput";
import { brandOptionsOf } from "@/utils/partHints";
import { createService, updateService } from "@/api/service";
import { toast } from "sonner";
import { firstErrorMessage, focusTopmostInvalid } from "@/utils/formErrors";
import { useEffect, useRef, useState } from "react";
import { listCategories } from "@/api/category";
import ComboBox from "@/components/ui/ComboBox";
import FormUploadImage from "@/components/forms/FormUploadImage";
import { toUploadImage } from "@/utils/image";
import { deleteImage, uploadImage } from "@/api/image";
import VehicleCompatibilityInput from "@/components/forms/VehicleCompatibilityInput";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { partServiceSchema } from "@/utils/schemas";
import {
  TIRE_UNIT,
  useUnitOptions,
  invalidateUnitOptions,
} from "@/constants/units";
import {
  VEHICLE_INPUT_CATEGORIES,
  isTireCategoryName,
  PER_SIDE_CATEGORIES,
  tracksTireLots,
  getCategoryKind,
  OIL_CATEGORY,
  SERVICE_CATEGORY,
} from "@/constants/categories";
import { ChevronLeft, LoaderCircle } from "lucide-react";
import { getInventory } from "@/api/inventory";
import { getNextShopPartNumber } from "@/api/part";
import useAuthStore from "@/stores/useAuthStore";
import { toastError } from "@/utils/handleError";
import { withMinDuration } from "@/utils/withMinDuration";
import { SIDE_OPTIONS } from "@/utils/suspension";
import {
  itemToFormValues,
  toPartPayload,
  toServicePayload,
} from "@/utils/inventoryForm";

// /inventory/new = เพิ่ม (?category= เลือกหมวดให้ก่อน), /inventory/:id?type= = แก้ไข
const InventoryForm = () => {
  const { partUnitOptions } = useUnitOptions();
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    watch,
    reset,
    control,
    formState,
    trigger,
    clearErrors,
    setError,
  } = useForm({
    resolver: zodResolver(partServiceSchema),
    mode: "onChange",
    defaultValues: {
      categoryId: undefined,
    },
  });
  const { id } = useParams();
  const isEdit = !!id;
  const [searchParams] = useSearchParams();
  const type = searchParams.get("type");
  const presetCategory = searchParams.get("category");
  // เพิ่มรายการจากหน้าต่างของกลุ่มบริการ เลือกกลุ่มนั้นไว้ให้
  const presetGroup = searchParams.get("group");
  const [category, setCategory] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(isEdit);
  const [selectedImage, setSelectedImage] = useState(null);
  const [inventory, setInventory] = useState(null);
  const [vehicleKey, setVehicleKey] = useState(0);
  const navigate = useNavigate();
  // ยี่ห้อกับชื่อที่เคยใช้ในหมวดที่เลือก ไว้แนะนำในช่องกรอก
  const [partHints, setPartHints] = useState([]);
  const watchedCategoryId = watch("categoryId");
  useEffect(() => {
    if (!watchedCategoryId) {
      setPartHints([]);
      return;
    }
    let cancelled = false;
    listPartHints(watchedCategoryId)
      .then((res) => {
        if (!cancelled) setPartHints(res.data || []);
      })
      .catch(() => {
        // ไม่มีคำแนะนำก็ยังพิมพ์เองได้ตามปกติ
        if (!cancelled) setPartHints([]);
      });
    return () => {
      cancelled = true;
    };
  }, [watchedCategoryId]);
  const brandOptions = brandOptionsOf(partHints);
  const { errors } = formState;
  const { user } = useAuthStore();
  // ช่องราคาทุนตอนแก้ไขเห็นเฉพาะแอดมิน ตอนเพิ่มใหม่ขึ้นทุกคนเหมือนเดิม
  const showCostPrice = !isEdit || user?.role === "ADMIN";

  useEffect(() => {
    window.scrollTo(0, 0);
    fetchCategory();
  }, []);

  useEffect(() => {
    if (category.length > 0 && id && type) {
      fetchInventory(id, type);
    }
  }, [category, id, type]);

  // หมวดหมู่เป็น ComboBox ที่ไม่มี input ให้ onInvalid หาเจอ จึงพาขึ้นบนสุดแทน
  useEffect(() => {
    if (errors.categoryId) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [errors.categoryId]);

  const fetchCategory = async () => {
    try {
      const res = await listCategories();
      setCategory(res.data);

      const preset =
        !isEdit && res.data?.find((cat) => cat.name === presetCategory);
      if (preset) {
        setValue("categoryId", preset.id);
        setValue("categoryKind", getCategoryKind(preset.name));
        if (isTireCategoryName(preset.name)) setValue("unit", TIRE_UNIT);
        if (presetGroup) setValue("groupName", presetGroup);
      }
    } catch (error) {
      toastError(error);
    }
  };

  const fetchInventory = async (id, type) => {
    try {
      setIsLoading(true);
      const res = await getInventory(id, type);
      setInventory(res.data);

      if (res.data) {
        const item = res.data;

        const selectedCategory = category.find(
          (cat) => cat.name === item.category.name,
        );
        if (selectedCategory) {
          setValue("categoryId", selectedCategory.id);
        }

        const values = itemToFormValues(item);
        Object.entries(values).forEach(([field, value]) =>
          setValue(field, value),
        );
        if (item.type !== "service" && item.attributes) {
          setValue("suspensionType", values.suspensionType, {
            shouldValidate: true,
            shouldTouch: true,
          });
        }
        if (item.type !== "service" && item.secureUrl) {
          setSelectedImage(item.secureUrl);
        }
      }
    } catch (error) {
      toastError(error);
    } finally {
      setIsLoading(false);
    }
  };

  // รับเฉพาะเส้นทางภายใน กัน //ภายนอก ที่เบราว์เซอร์ตีความเป็นเว็บอื่น
  const inventoryPathFor = (categoryId) => {
    const name = category.find((cat) => cat.id === categoryId)?.name;
    const from = searchParams.get("from");
    if (from && from.startsWith("/") && !from.startsWith("//")) {
      // ย้ายหมวดแล้วกลับไปหมวดเดิมจะไม่เห็นรายการนี้ ไปหมวดใหม่แทน ตัวกรองของหมวดเดิมใช้ไม่ได้จึงทิ้ง
      const url = new URL(from, window.location.origin);
      const fromCategory = url.searchParams.get("category");
      if (
        url.pathname === "/inventory" &&
        name &&
        fromCategory &&
        fromCategory !== "ทั้งหมด" &&
        fromCategory !== name
      ) {
        const next = new URLSearchParams({ category: name });
        for (const key of ["search", "item"]) {
          const value = url.searchParams.get(key);
          if (value) next.set(key, value);
        }
        return `/inventory?${next}`;
      }
      return from;
    }

    return name
      ? `/inventory?category=${encodeURIComponent(name)}`
      : "/inventory";
  };

  const isServiceCategory = () => {
    if (inventory) {
      return inventory.type === "service";
    }

    const selectedCategoryId = watch("categoryId");
    const selectedCategory = category.find(
      (cat) => cat.id === selectedCategoryId,
    );
    return selectedCategory?.name === "บริการ";
  };

  const selectedCategoryName =
    category.find((cat) => cat.id === watch("categoryId"))?.name ??
    inventory?.category?.name;

  const isTireCategory = () => isTireCategoryName(selectedCategoryName);

  const isUsedTire = () => isTireCategory() && !isLotTracked();

  const isOilCategory = () =>
    category.find((item) => item.id === watch("categoryId"))?.name ===
    OIL_CATEGORY;
  const isOilKit = isOilCategory() && !!watch("oilSourceId");

  const isLotTracked = () => tracksTireLots(selectedCategoryName);

  const isSuspensionCategory = () => selectedCategoryName === "ช่วงล่าง";

  const allowsSideChoice = () =>
    PER_SIDE_CATEGORIES.includes(selectedCategoryName);

  const hasVehicleCompatibility = () =>
    VEHICLE_INPUT_CATEGORIES.includes(selectedCategoryName);

  // ตอนแก้ไข ย้ายได้เฉพาะอะไหล่ทั่วไปไปหมวดอะไหล่ทั่วไปด้วยกัน
  // บริการอยู่คนละตาราง ส่วนยางนับสต็อกเป็นล็อต ย้ายเข้าออกแล้วจำนวนสต็อกจะเพี้ยน
  const isMovablePart = (name) =>
    !!name && name !== SERVICE_CATEGORY && !isTireCategoryName(name);
  const canChangeCategory =
    !isEdit ||
    (inventory?.type !== "service" && isMovablePart(inventory?.category?.name));
  const categoryOptions = isEdit
    ? category.filter((cat) => isMovablePart(cat.name))
    : category;

  const handleCategoryChange = (value) => {
    const name = category.find((cat) => cat.id === value)?.name;
    setValue("categoryId", value);
    // ตัวตรวจข้อมูลดูจากชนิดหมวดหมู่ เพราะรหัสหมวดของแต่ละเครื่องไม่ตรงกัน
    setValue("categoryKind", getCategoryKind(name));

    // สลับออกจากยางต้องล้างหน่วยคืน ไม่งั้นอะไหล่จะติดหน่วย "เส้น" มา
    // ย้ายระหว่างหมวดอะไหล่ด้วยกัน หน่วยเดิมยังใช้ได้
    if (isTireCategoryName(name)) setValue("unit", TIRE_UNIT);
    else if (watch("unit") === TIRE_UNIT) setValue("unit", "");

    clearErrors([
      "name",
      "price",
      "partNumber",
      "brand",
      "costPrice",
      "sellingPrice",
      "unit",
      "stockQuantity",
      "minStockLevel",
      "width",
      "aspectRatio",
      "rimDiameter",
      "construction",
      "tireLots",
      "suspensionType",
    ]);
    trigger("categoryId");
  };

  const onInvalid = (errs) => {
    if (focusTopmostInvalid(errs)) return;
    toast.error(
      firstErrorMessage(errs) ||
        "กรอกข้อมูลไม่ครบ กรุณาตรวจสอบช่องที่ยังไม่ถูกต้อง",
    );
  };

  // ดูจากชื่อที่บันทึกไว้ ไม่ใช่ที่กำลังพิมพ์ หัวข้อจะได้ไม่เปลี่ยนไปมา
  const readsAsPart = isServiceCategory() && isPartLikeItem(inventory);
  const itemWord = !isServiceCategory() || readsAsPart ? "อะไหล่" : "บริการ";

  const canHaveImage =
    !isServiceCategory() || canHaveServiceImage(watch("name"));

  // รหัสซ้ำขึ้นแดงใต้ช่องเลย ไม่ต้องรอกดบันทึกแล้วเจอข้อความจากเซิร์ฟเวอร์ เช็กหลังหยุดพิมพ์ครู่หนึ่ง
  const watchedPartNumber = watch("partNumber");
  const autoPartNumber = !!watch("autoPartNumber");
  // รหัสที่พิมพ์ไว้ก่อนเปิด "ไม่มีรหัสอะไหล่" ปิดสวิตช์แล้วคืนให้ เผื่อกดพลาด
  const typedPartNumberRef = useRef("");

  const toggleAutoPartNumber = async () => {
    const next = !autoPartNumber;
    setValue("autoPartNumber", next);
    clearErrors("partNumber");
    if (!next) {
      setValue("partNumber", typedPartNumberRef.current);
      return;
    }
    typedPartNumberRef.current = getValues("partNumber") || "";
    setValue("partNumber", "");
    try {
      const res = await getNextShopPartNumber();
      if (getValues("autoPartNumber")) {
        setValue("partNumber", res.data.partNumber);
      }
    } catch {
      // โชว์เลขไม่ได้ก็บันทึกได้ เซิร์ฟเวอร์ออกเลขเองตอนบันทึก
    }
  };
  const duplicateMessageRef = useRef("");
  useEffect(() => {
    const partNumber = String(watchedPartNumber || "").trim();
    duplicateMessageRef.current = "";
    if (!partNumber || autoPartNumber || isServiceCategory()) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await checkPartNumber(
          partNumber,
          isEdit ? Number(id) : null,
        );
        const part = res.data?.part;
        if (cancelled || !part) return;
        const name = [part.brand, part.name].filter(Boolean).join(" ");
        duplicateMessageRef.current = `รหัสนี้ซ้ำกับ ${name}`;
        setError("partNumber", {
          type: "duplicate",
          message: duplicateMessageRef.current,
        });
      } catch {
        // เช็กไม่ได้ก็แค่ไม่เตือนล่วงหน้า กดบันทึกแล้วเซิร์ฟเวอร์ยังปฏิเสธรหัสซ้ำอยู่ดี
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // ฟังก์ชันหมวดหมู่สร้างใหม่ทุกเรนเดอร์ ดูจากรหัสที่พิมพ์กับหมวดที่เลือกแทน
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedPartNumber, selectedCategoryName, autoPartNumber]);

  const onSubmit = async (data) => {
    // ตัวตรวจในฟอร์มลบข้อความนี้ทุกครั้งที่กดบันทึก จึงต้องกันซ้ำที่นี่ (เซิร์ฟเวอร์ก็ปฏิเสธอีกชั้น)
    if (
      duplicateMessageRef.current &&
      !data.autoPartNumber &&
      !isServiceCategory()
    ) {
      setError(
        "partNumber",
        { type: "duplicate", message: duplicateMessageRef.current },
        { shouldFocus: true },
      );
      return;
    }
    setIsSubmitting(true);
    // รูปที่เพิ่งอัปโหลดในรอบนี้ บันทึกไม่ผ่านต้องลบทิ้ง ไม่งั้นค้างใน Cloudinary
    let uploadedPublicId = null;
    let isSaved = false;
    try {
      let image = null;

      if (!canHaveImage) {
        // ไม่ส่ง image = ไม่เปลี่ยนรูป
      } else if (selectedImage && typeof selectedImage !== "string") {
        const res = await uploadImage(await toUploadImage(selectedImage));

        image = {
          publicId: res.data?.publicId,
          secureUrl: res.data?.secureUrl,
        };
        uploadedPublicId = image.publicId;
        // รูปเก่าเซิร์ฟเวอร์ลบให้เองหลังบันทึกสำเร็จ ลบก่อนแล้วบันทึกไม่ผ่าน อะไหล่จะชี้ไปรูปที่ไม่มีแล้ว
      } else if (selectedImage && typeof selectedImage === "string") {
        // ไม่ได้เปลี่ยนรูป ไม่ส่งรูปไป ฟอร์มที่เปิดค้างจะได้ไม่เขียนรูปที่อีกเครื่องเปลี่ยนแล้ว (และถูกลบแล้ว) กลับมา
        image = undefined;
      } else if (selectedImage === null && isEdit) {
        image = {
          publicId: null,
          secureUrl: null,
        };
      }

      const payload = isServiceCategory()
        ? toServicePayload(data, canHaveImage ? image : undefined)
        : toPartPayload(data, image, {
            isUsedTire: isUsedTire(),
            isTire: isTireCategory(),
            lotTracked: isLotTracked(),
            isOilKit,
            hasSideChoice: isSuspensionCategory() || allowsSideChoice(),
            compatibleVehicles: hasVehicleCompatibility()
              ? watch("compatibleVehicles")
              : undefined,
          });

      const itemType = isServiceCategory() ? "service" : "part";

      if (!isEdit) {
        const created = await withMinDuration(() =>
          itemType === "service" ? createService(payload) : createPart(payload),
        );
        isSaved = true;
        invalidateUnitOptions();

        // เปิดรายละเอียดของชิ้นที่เพิ่งเพิ่ม ปิดแล้วรายการเลื่อนไปที่ชิ้นนั้น (ดู InventoryList)
        let openItem = null;
        try {
          if (created?.data?.id) {
            const res = await getInventory(created.data.id, itemType);
            openItem = res.data || null;
          }
        } catch {
          // ดึงไม่ได้ก็แค่ไม่เปิดไดอะล็อก การบันทึกสำเร็จไปแล้ว
        }

        navigate(inventoryPathFor(data.categoryId), {
          state: openItem ? { openItem, highlightItem: true } : undefined,
        });
        toast.success(`เพิ่ม${itemWord}เรียบร้อยแล้ว`);
        reset();
        setSelectedImage(null);
        setVehicleKey((prev) => prev + 1);
        return;
      }

      await withMinDuration(() =>
        itemType === "service"
          ? updateService(id, payload)
          : updatePart(id, payload),
      );
      isSaved = true;
      invalidateUnitOptions();

      // เปิดมาจากนอกหน้าคลัง ถอยกลับไปรายการเดิม หน้านั้นเปิดไดอะล็อกต่อเอง (ดู useReopenStockItem)
      const from = searchParams.get("from");
      if (
        from &&
        !from.startsWith("/inventory") &&
        window.history.state?.idx > 0
      ) {
        navigate(-1);
        toast.success(`แก้ไข${itemWord}เรียบร้อยแล้ว`);
        reset();
        setSelectedImage(null);
        return;
      }

      // ดึงข้อมูลหลังแก้ไว้ส่งไปกับหน้าถัดไป ไดอะล็อกจะเปิดได้ตั้งแต่เฟรมแรก
      let openItem = null;
      try {
        const res = await getInventory(Number(id), itemType);
        openItem = res.data || null;
      } catch {
        // ดึงไม่ได้ก็แค่ไม่เปิดไดอะล็อกต่อ การบันทึกสำเร็จไปแล้ว ไม่ต้องแจ้งซ้ำ
      }

      // ย้ายหมวดแล้ว ตำแหน่งที่จำไว้เป็นของหมวดเดิม ให้เลื่อนไปหาชิ้นนี้พร้อมไฮไลต์แบบตอนเพิ่มใหม่
      const movedCategory =
        !!inventory?.category?.name &&
        category.find((cat) => cat.id === data.categoryId)?.name !==
          inventory.category.name;
      navigate(inventoryPathFor(data.categoryId), {
        state: {
          restoreScroll: !movedCategory,
          ...(openItem ? { openItem, highlightItem: movedCategory } : {}),
        },
      });
      // แจ้งหลังเปลี่ยนหน้า ไม่งั้นจะขึ้นก่อนไดอะล็อกเกือบครึ่งวินาที
      toast.success(`แก้ไข${itemWord}เรียบร้อยแล้ว`);

      reset();
      setSelectedImage(null);
    } catch (error) {
      toastError(error);
      if (uploadedPublicId && !isSaved) {
        deleteImage(uploadedPublicId).catch(() => {});
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      // บริการไม่มีรูป ฟอร์มคอลัมน์เดียวจึงแคบกว่า อะไหล่แบ่งรูปไว้ซ้ายจึงกว้างกว่า
      className={`bg-gradient-primary shadow-primary flex min-h-svh w-full flex-col ${
        isServiceCategory() ? "desktop-column-narrow" : "desktop-column"
      }`}
    >
      <div className="flex items-center gap-2 px-5 pt-4">
        <button
          onClick={() => navigate(-1)}
          aria-label="ย้อนกลับ"
          className="bg-surface/20 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full"
        >
          <ChevronLeft className="text-surface" />
        </button>
        <p className="text-surface text-2xl font-semibold md:text-[26px]">
          {isEdit ? `แก้ไข${itemWord}` : "เพิ่มรายการ"}
        </p>
      </div>
      <div className="bg-surface shadow-primary mt-4 flex w-full flex-1 flex-col rounded-tl-2xl rounded-tr-2xl">
        {isLoading ? (
          <div className="flex flex-1 items-center justify-center">
            <LoaderCircle className="text-primary h-8 w-8 animate-spin" />
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit, onInvalid)}>
            <div className="px-5 pt-4">
              <ComboBox
                label="หมวดหมู่"
                color="text-subtle-dark"
                labelClass="text-xl"
                options={canChangeCategory ? categoryOptions : category}
                value={watch("categoryId")}
                onChange={handleCategoryChange}
                placeholder="-- เลือกหมวดหมู่ --"
                errors={errors}
                name="categoryId"
                disabled={!canChangeCategory}
              />
            </div>

            {isServiceCategory() && (
              <ServiceFields
                register={register}
                watch={watch}
                setValue={setValue}
                errors={errors}
                itemWord={itemWord}
                readsAsPart={readsAsPart}
                selectedImage={selectedImage}
                setSelectedImage={setSelectedImage}
                publicId={inventory?.publicId}
              />
            )}

            {!isServiceCategory() && (
              <div className="desktop-form">
                <FormUploadImage
                  label="รูปภาพอะไหล่"
                  setSelectedImage={setSelectedImage}
                  selectedImage={selectedImage}
                  publicId={inventory?.publicId}
                />

                <FormInput
                  register={register}
                  name="partNumber"
                  label="รหัสอะไหล่"
                  type="text"
                  placeholder={
                    isTireCategory()
                      ? "เช่น LL-1855515GMHP010"
                      : "เช่น VVL-STTCMR5W30"
                  }
                  color="subtle-dark"
                  errors={errors}
                  disabled={autoPartNumber}
                />
                {/* ของที่ไม่มีรหัสจากยี่ห้อ ไม่ต้องคิดรหัสเอง ระบบออกรหัสร้าน MT-0001 ต่อจากเลขล่าสุด */}
                <ToggleSwitch
                  checked={autoPartNumber}
                  onChange={toggleAutoPartNumber}
                  label="ไม่มีรหัสอะไหล่"
                  className="mt-3 px-5"
                />

                <OemNumberInput
                  control={control}
                  register={register}
                  errors={errors}
                />

                {!isUsedTire() && (
                  <>
                    {/* ยี่ห้อที่ใช้บ่อยในหมวดนี้ขึ้นก่อน พิมพ์ยี่ห้อใหม่ได้ ตัวสะกดจะได้ตรงกัน */}
                    <div className="mt-4 px-5">
                      <ComboBox
                        label="ยี่ห้อ"
                        color="text-subtle-dark"
                        options={brandOptions}
                        value={watch("brand") || ""}
                        onChange={(value) =>
                          setValue("brand", value, { shouldValidate: true })
                        }
                        placeholder="-- เลือกยี่ห้อ --"
                        name="brand"
                        errors={errors}
                        creatable
                        createLabel={(text) => `เพิ่มยี่ห้อ "${text}"`}
                        emptyText={
                          watch("categoryId")
                            ? "ไม่มียี่ห้อในหมวดนี้"
                            : "เลือกหมวดหมู่ก่อน"
                        }
                      />
                      <input type="hidden" {...register("brand")} />
                    </div>

                    <PartNameInput
                      register={register}
                      errors={errors}
                      setValue={setValue}
                      value={watch("name") || ""}
                      hints={partHints}
                      isTire={isTireCategory()}
                      brand={watch("brand") || ""}
                      label={isTireCategory() ? "รุ่น" : "ชื่ออะไหล่"}
                      placeholder={
                        isTireCategory()
                          ? "เช่น GREEN-Max HP010"
                          : "เช่น SYNTHETIC COMMONRAIL 5W-30"
                      }
                    />
                  </>
                )}

                {isTireCategory() && (
                  <TireSizeFields
                    register={register}
                    watch={watch}
                    setValue={setValue}
                    errors={errors}
                  />
                )}

                {(isSuspensionCategory() || allowsSideChoice()) && (
                  <div className="my-4 px-5">
                    <ComboBox
                      label="ข้าง"
                      color="text-subtle-dark"
                      labelClass="text-xl"
                      options={SIDE_OPTIONS}
                      value={
                        watch("suspensionType") ||
                        (isSuspensionCategory() ? undefined : "single")
                      }
                      onChange={(value) =>
                        setValue("suspensionType", value, {
                          shouldValidate: true,
                          shouldTouch: true,
                        })
                      }
                      placeholder="-- เลือกข้าง --"
                      errors={errors}
                      name="suspensionType"
                    />
                    <input
                      {...register("suspensionType")}
                      type="hidden"
                      value={watch("suspensionType") || ""}
                    />
                  </div>
                )}

                <div
                  className={`mt-4 grid gap-2 px-5 ${
                    showCostPrice ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  {showCostPrice && (
                    <FormInput
                      register={register}
                      name="costPrice"
                      label="ราคาต้นทุน (บาท)"
                      type="number"
                      placeholder="เช่น 2500"
                      color="subtle-dark"
                      customClass="w-full"
                      errors={errors}
                      inputMode="numeric"
                      onWheel={(e) => e.target.blur()}
                      onInput={(e) => {
                        e.target.value = e.target.value.replace(/[^0-9.]/g, "");
                      }}
                    />
                  )}

                  <FormInput
                    register={register}
                    name="sellingPrice"
                    label="ราคาขาย (บาท)"
                    type="number"
                    placeholder="เช่น 2850"
                    color="subtle-dark"
                    customClass="w-full"
                    errors={errors}
                    inputMode="numeric"
                    onWheel={(e) => e.target.blur()}
                    onInput={(e) => {
                      e.target.value = e.target.value.replace(/[^0-9.]/g, "");
                    }}
                  />
                </div>

                {!isTireCategory() && (
                  <div className="my-4 px-5">
                    <ComboBox
                      label="หน่วย"
                      color="text-subtle-dark"
                      labelClass="text-xl"
                      options={partUnitOptions}
                      creatable
                      createLabel={(text) => `เพิ่มหน่วย "${text}"`}
                      value={watch("unit")}
                      onChange={(value) =>
                        setValue("unit", value, {
                          shouldValidate: true,
                          shouldTouch: true,
                        })
                      }
                      placeholder="-- เลือกหน่วย --"
                      errors={errors}
                      name="unit"
                    />
                  </div>
                )}
                <input
                  {...register("unit")}
                  type="hidden"
                  value={watch("unit") || ""}
                />
                {isOilCategory() && (
                  <OilKitFields
                    register={register}
                    setValue={setValue}
                    watch={watch}
                    errors={errors}
                    selfId={inventory?.id}
                  />
                )}
                {!isOilKit && (
                  <StockFields
                    lotTracked={isLotTracked()}
                    unlimited={!!watch("unlimitedStock")}
                    onToggleUnlimited={
                      isTireCategory()
                        ? undefined
                        : () => {
                            setValue(
                              "unlimitedStock",
                              !watch("unlimitedStock"),
                              { shouldDirty: true },
                            );
                            clearErrors(["stockQuantity", "minStockLevel"]);
                          }
                    }
                    allowDecimal={isOilCategory()}
                    // หน้าแก้ไขยอมให้ไม่มีล็อต (ยางที่ขายหมดแล้ว backend ลบล็อตทิ้ง)
                    allowEmptyLots={isEdit}
                    control={control}
                    register={register}
                    watch={watch}
                    errors={errors}
                  />
                )}
                {hasVehicleCompatibility() && (
                  <VehicleCompatibilityInput
                    setValue={setValue}
                    watch={watch}
                    key={vehicleKey}
                    initialData={inventory?.compatibleVehicles}
                    name={watch("name")}
                  />
                )}
              </div>
            )}

            <FormInput
              register={register}
              name="description"
              label="รายละเอียด"
              type="text"
              placeholder="เช่น ของสั่งล่วงหน้า 3 วัน"
              color="subtle-dark"
              errors={errors}
            />

            {/* จอคอมปุ่มบันทึกติดขอบล่างระหว่างเลื่อน ฟอร์มยาวไม่ต้องเลื่อนลงไปหา */}
            <div className="xl:bg-surface mt-4 flex justify-center pb-28 xl:sticky xl:bottom-0 xl:z-10 xl:border-t xl:border-gray-100 xl:pt-4 xl:pb-4">
              <FormButton
                label={isEdit ? "บันทึก" : `เพิ่ม${itemWord}`}
                isLoading={isSubmitting}
              />
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default InventoryForm;
