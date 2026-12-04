import { useEffect, useState } from "react";
import Cropper from "react-easy-crop";
import { ZoomIn, ZoomOut } from "lucide-react";
import DialogTitleBar from "@/components/dialogs/DialogTitleBar";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import FormButton from "@/components/forms/FormButton";
import { cropToSquareFile } from "@/utils/image";
import CancelButton from "@/components/forms/CancelButton";

// ซูมออกต่ำกว่า 1 ได้ รูปยาวๆ จะเห็นครบทั้งชิ้น ส่วนที่เกินรูปเติมพื้นขาว
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
// ลากมาใกล้กึ่งกลางไม่เกินเท่านี้ (px บนจอ) ดูดเข้ากลางให้เอง
const SNAP_DISTANCE = 8;
const snapToCenter = (value) => (Math.abs(value) <= SNAP_DISTANCE ? 0 : value);

// วาดแถบเองทุกเครื่องหน้าตาเท่ากัน ส่วนที่ผ่านมาแล้วเป็นสีน้ำเงิน ปุ่มกลมขาวขอบน้ำเงิน
// ต้องเขียนคลาสเต็มทุกตัว Tailwind หาคลาสที่ประกอบจากตัวแปรไม่เจอ
const SLIDER_CLASS =
  "h-2 w-full cursor-pointer appearance-none rounded-full outline-none focus-visible:ring-4 focus-visible:ring-primary/35 " +
  "[&::-webkit-slider-thumb]:h-6 [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-primary [&::-webkit-slider-thumb]:bg-surface [&::-webkit-slider-thumb]:shadow-md " +
  "[&::-moz-range-thumb]:h-6 [&::-moz-range-thumb]:w-6 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-primary [&::-moz-range-thumb]:bg-surface [&::-moz-range-thumb]:shadow-md";

// ครอบตัดรูปเป็นสี่เหลี่ยมจัตุรัสก่อนใช้ รูปในการ์ดและหน้ารายละเอียดจะได้ไม่ถูกตัดหรือมีขอบ
// source = { file, url } ของรูปที่เลือก onDone(ไฟล์ที่ครอบตัดแล้ว)
const ImageCropDialog = ({ source, onCancel, onDone }) => {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!source) return;
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setArea(null);
  }, [source]);

  const handleConfirm = async () => {
    if (!area || isSaving) return;
    setIsSaving(true);
    try {
      onDone(await cropToSquareFile(source, area));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={!!source} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent
        className="flex max-h-[90svh] w-full flex-col p-0"
        showCloseButton={false}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogTitleBar
          title="ครอบตัดรูปภาพ"
          description="เลื่อนและซูมรูปให้อยู่ในกรอบสี่เหลี่ยมจัตุรัส"
          onClose={onCancel}
        />

        <div className="font-athiti flex flex-1 flex-col overflow-y-auto px-5">
          <div className="relative mx-auto aspect-square w-full max-w-80 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-white">
            {source && (
              <Cropper
                image={source.url}
                crop={crop}
                zoom={zoom}
                minZoom={MIN_ZOOM}
                maxZoom={MAX_ZOOM}
                aspect={1}
                // ซูมออกจนเห็นทั้งรูปแล้วต้องลากได้อิสระ ไม่งั้นรูปถูกดึงกลับมาชิดขอบกรอบ
                restrictPosition={zoom >= 1}
                // กรอบครอปเต็มกล่อง รูปเต็มกรอบตั้งแต่แรก ซูมออกแล้วเห็นพื้นขาวเท่ากับรูปที่ได้จริง
                objectFit="cover"
                showGrid={false}
                onCropChange={({ x, y }) =>
                  setCrop({ x: snapToCenter(x), y: snapToCenter(y) })
                }
                onZoomChange={setZoom}
                onCropComplete={(_, pixels) => setArea(pixels)}
              />
            )}
            {/* เส้นกึ่งกลาง กรอบครอบตัดเต็มกล่องจึงวางที่กลางกล่องได้เลย ดูดเข้ากลางแล้วเส้นเข้มขึ้น */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 left-1/2 z-10 border-l ${
                crop.x === 0
                  ? "border-primary border-solid"
                  : "border-primary/60 border-dashed"
              }`}
            />
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-0 top-1/2 z-10 border-t ${
                crop.y === 0
                  ? "border-primary border-solid"
                  : "border-primary/60 border-dashed"
              }`}
            />
          </div>

          <div className="mt-4 flex shrink-0 items-center gap-3 rounded-lg bg-gray-50 p-4">
            <ZoomOut className="text-subtle-dark h-5 w-5 shrink-0" />
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              aria-label="ซูมรูป"
              className={SLIDER_CLASS}
              style={{
                background: `linear-gradient(to right, var(--color-primary) ${
                  ((zoom - MIN_ZOOM) / (MAX_ZOOM - MIN_ZOOM)) * 100
                }%, var(--color-gray-200) 0)`,
              }}
            />
            <ZoomIn className="text-subtle-dark h-5 w-5 shrink-0" />
          </div>
        </div>

        <div className="flex-shrink-0 px-5 py-4">
          <div className="flex gap-4">
            <CancelButton onClick={onCancel} disabled={isSaving} />
            <FormButton
              label="ใช้รูปนี้"
              isLoading={isSaving}
              disabled={isSaving || !area}
              onClick={handleConfirm}
              className="font-athiti bg-gradient-primary mr-0 ml-0 flex-1"
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ImageCropDialog;
