import { Label } from "@radix-ui/react-label";
import { Input } from "@/components/ui/input";
import { useEffect, useState, useId, useCallback } from "react";
import { ImageIcon, ImageOff, X, Upload } from "lucide-react";
import { toast } from "sonner";
import ImageCropDialog from "@/components/dialogs/ImageCropDialog";
import { imageSizeOf, isSquareSize, localImageOf } from "@/utils/image";

// เพดานของไฟล์ต้นฉบับ รูปถูกย่อเหลือ 720x720 ก่อนส่ง
// เซิร์ฟเวอร์มีเพดาน ~5MB ที่วัดหลังย่อ จึงเป็นคนละค่ากันโดยตั้งใจ
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp"];

const FormUploadImage = ({
  label,
  setSelectedImage,
  selectedImage,
  publicId,
  placeholder = "เลือกรูปภาพ",
}) => {
  const [previewImage, setPreviewImage] = useState(null);
  // รูปเดิมที่ถูกลบออกจาก Cloudinary ไปแล้วโหลดไม่ได้ บอกให้เลือกรูปใหม่แทนการขึ้นรูปเสีย
  const [brokenSrc, setBrokenSrc] = useState(null);
  const isBroken = !!previewImage && brokenSrc === previewImage;
  const [isDeleting] = useState(false);
  const [, setIsMarkedForDeletion] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  // รูปที่ไม่เป็นจัตุรัส ครอปก่อนใช้ { file, url }
  const [cropSource, setCropSource] = useState(null);
  const inputId = useId();

  useEffect(() => {
    if (selectedImage === null && previewImage) {
      URL.revokeObjectURL(previewImage);
      setPreviewImage(null);

      const input = document.getElementById(inputId);
      if (input) {
        input.value = "";
      }
    } else if (
      typeof selectedImage === "string" &&
      selectedImage !== previewImage
    ) {
      setPreviewImage(selectedImage);
    }
  }, [selectedImage, previewImage, inputId]);

  useEffect(() => {
    return () => {
      if (previewImage && previewImage.startsWith("blob:")) {
        URL.revokeObjectURL(previewImage);
      }
    };
  }, [previewImage]);

  const validateFile = (file) => {
    if (!file) return false;

    if (!ACCEPTED_TYPES.includes(file.type)) {
      toast.error("รองรับเฉพาะไฟล์ PNG, JPG และ WEBP");
      return false;
    }

    if (file.size > MAX_FILE_SIZE) {
      toast.error("ไฟล์ใหญ่เกิน 10MB กรุณาเลือกไฟล์ที่เล็กกว่า");
      return false;
    }

    return true;
  };

  const acceptFile = useCallback(
    (file) => {
      if (previewImage && previewImage.startsWith("blob:")) {
        URL.revokeObjectURL(previewImage);
      }

      setIsMarkedForDeletion(false);

      const newBlobUrl = URL.createObjectURL(file);
      setPreviewImage(newBlobUrl);

      if (setSelectedImage) {
        setSelectedImage(file);
      }
    },
    [previewImage, setSelectedImage],
  );

  const clearInput = () => {
    const input = document.getElementById(inputId);
    if (input) input.value = "";
  };

  // รูปจัตุรัสใช้ได้เลย รูปอื่นเปิดหน้าต่างครอบตัดก่อน ไม่ต้องมาแก้ทีหลังในรายการที่ต้องตรวจสอบ
  const processFile = async (file) => {
    if (!validateFile(file)) return;
    const url = URL.createObjectURL(file);
    try {
      const { width, height } = await imageSizeOf(url);
      if (isSquareSize(width, height)) {
        URL.revokeObjectURL(url);
        acceptFile(file);
        return;
      }
      setCropSource({ file, url });
    } catch {
      URL.revokeObjectURL(url);
      clearInput();
      toast.error("เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปอื่น");
    }
  };

  const closeCrop = () => {
    if (cropSource) URL.revokeObjectURL(cropSource.url);
    setCropSource(null);
  };

  const handleOnChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDeleting) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (isDeleting) return;

    const file = e.dataTransfer.files[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDelete = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (previewImage && previewImage.startsWith("blob:")) {
      URL.revokeObjectURL(previewImage);
    }

    if (publicId && typeof selectedImage === "string") {
      setIsMarkedForDeletion(true);
    }

    setPreviewImage(null);

    if (setSelectedImage) {
      setSelectedImage(null);
    }

    const input = document.getElementById(inputId);
    if (input) {
      input.value = "";
    }
  };

  return (
    <div className="w-full px-5 pt-4">
      <Label htmlFor={inputId} className="text-subtle-dark text-xl font-medium">
        {label}
      </Label>

      <div className="mt-2 flex items-center justify-center">
        <Input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleOnChange}
          className="hidden"
          id={inputId}
          disabled={isDeleting}
        />

        <label
          htmlFor={isDeleting ? undefined : inputId}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          className={`group bg-surface relative flex aspect-square w-full max-w-70 flex-col items-center justify-center overflow-hidden rounded-[20px] border-2 transition-colors ${
            isDragging
              ? "border-primary bg-primary/5 border-dashed"
              : previewImage
                ? "border-input border-solid"
                : "border-dashed border-gray-300 hover:border-gray-400"
          } ${isDeleting ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
        >
          {previewImage ? (
            <div className="h-full w-full">
              {isBroken ? (
                <div className="flex h-full w-full flex-col items-center justify-center px-4 text-center">
                  <ImageOff className="text-subtle-light mb-2 h-12 w-12" />
                  <p className="text-subtle-dark text-lg font-semibold md:text-xl">
                    โหลดรูปเดิมไม่ได้
                  </p>
                  <p className="text-subtle-light text-base md:text-lg">
                    กดเพื่อเลือกรูปใหม่
                  </p>
                </div>
              ) : (
                <img
                  src={localImageOf(previewImage)}
                  alt="รูปภาพอะไหล่"
                  className="h-full w-full object-contain"
                  onError={() => setBrokenSrc(previewImage)}
                />
              )}
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="text-subtle-dark bg-surface absolute top-2 right-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-black/5 text-lg font-medium shadow-lg backdrop-blur-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center">
              {isDragging ? (
                <>
                  <Upload className="text-primary mb-2 h-12 w-12" />
                  <p className="text-primary mb-1 text-lg font-semibold md:text-xl">
                    วางรูปภาพที่นี่
                  </p>
                </>
              ) : (
                <>
                  <ImageIcon className="text-primary mb-2 h-12 w-12" />
                  <p className="text-primary mb-1 text-lg font-semibold md:text-xl">
                    {placeholder}
                  </p>
                  <p className="text-subtle-light text-sm md:text-base">
                    รองรับไฟล์ PNG, JPG และ WEBP
                  </p>
                </>
              )}
            </div>
          )}
        </label>
      </div>

      <ImageCropDialog
        source={cropSource}
        onCancel={() => {
          closeCrop();
          // ยกเลิกแล้วเลือกไฟล์เดิมซ้ำได้ ไม่งั้นช่องเลือกไฟล์ไม่แจ้งว่าเปลี่ยน
          clearInput();
        }}
        onDone={(cropped) => {
          closeCrop();
          acceptFile(cropped);
        }}
      />
    </div>
  );
};
export default FormUploadImage;
