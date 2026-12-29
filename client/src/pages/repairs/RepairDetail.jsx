import EmptyItemsText from "@/components/bill/EmptyItemsText";
import PageSpinner from "@/components/ui/PageSpinner";
import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, useLocation } from "react-router";
import {
  getRepair,
  updateRepairStatus,
  deleteRepair,
  cancelRepair,
  setRepairDeposit,
  setRepairDueDate,
} from "@/api/repair";
import { withMinDuration } from "@/utils/withMinDuration";
import { formatCurrency } from "@/utils/formats";
import {
  ChevronLeft,
  ClipboardList,
  Printer,
  LoaderCircle,
  Wrench,
  ShoppingBag,
  Trash2,
  Ban,
  ChevronRight,
  PiggyBank,
  Undo2,
} from "lucide-react";
import BrandIcons from "@/components/icons/BrandIcons";
import OutlineCardIcon from "@/components/icons/OutlineCardIcon";
import { onKeyActivate } from "@/utils/a11y";
import OrganizationTypeDialog from "@/components/dialogs/OrganizationTypeDialog";
import { creditPathFor } from "@/constants/organizations";
import FormButton from "@/components/forms/FormButton";
import ReceiptPreviewDialog from "@/components/dialogs/ReceiptPreviewDialog";
import { asIssued, depositTermsOf, receiptDocNo } from "@/utils/receipt";
import { repairToForm } from "@/utils/repairForm";
import {
  DEFAULT_STATUS_INFO,
  getNextStatus,
  getNextStatusButtonClass,
  getStatusInfo,
} from "@/constants/repairStatus";
import ConfirmDialog from "@/components/dialogs/ConfirmDialog";
import PartPreviewDialog from "@/components/dialogs/PartPreviewDialog";
import {
  isPartLikeItem,
  isNoCategoryItem,
  hasTypedUnit,
} from "@/constants/services";
import { toast } from "sonner";
import { getInventory } from "@/api/inventory";
import { useReopenStockItem } from "@/hooks/useReopenStockItem";
import RepairItemDetailDialog from "@/components/dialogs/RepairItemDetailDialog";
import RepairDetailCustomer from "@/components/repairDetail/RepairDetailCustomer";
import RepairDetailPayment from "@/components/repairDetail/RepairDetailPayment";
import { invalidateChequeBanks } from "@/hooks/useChequeBankOptions";
import RepairDetailTimeline from "@/components/repairDetail/RepairDetailTimeline";
import RepairDetailItems from "@/components/repairDetail/RepairDetailItems";
import { toastError } from "@/utils/handleError";
import { countDisplayedItems } from "@/utils/repairItemGroups";
import {
  CHEQUE_METHOD_ID,
  chequeErrorsOf,
  CREDIT_OPTION_ID,
} from "@/constants/paymentMethods";
import DepositDialog from "@/components/dialogs/DepositDialog";
import StatusRevertDialog from "@/components/dialogs/StatusRevertDialog";
import useAuthStore from "@/stores/useAuthStore";
import {
  getRepairDialogSubtitle,
  revertTargetsOf,
  isSaleRepair,
  isNoVehicleRepair,
  getRepairTitle,
  getVehicleSubtitle,
} from "@/utils/repairDisplay";
import { usePrefetchPages } from "@/routes/pageImports";
import { useCreditOrganizationPrompt } from "@/hooks/useCreditOrganizationPrompt";

const RepairDetail = () => {
  usePrefetchPages(["RepairList", "RepairCreate"]);

  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [repair, setRepair] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isUpdatingSkip, setIsUpdatingSkip] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState("");
  const [paymentMethodError, setPaymentMethodError] = useState("");
  // date เก็บเป็น ปปปป-ดด-วว เหมือนที่ส่งไปเซิร์ฟเวอร์
  const [cheque, setCheque] = useState({ bank: "", no: "", date: "" });
  const [chequeErrors, setChequeErrors] = useState({});
  const [isEditingPaidMethod, setIsEditingPaidMethod] = useState(false);
  const [isSavingPaidMethod, setIsSavingPaidMethod] = useState(false);
  const [isSavingEstimate, setIsSavingEstimate] = useState(false);
  const [isEstimateConfirmOpen, setIsEstimateConfirmOpen] = useState(false);
  const [isDepositOpen, setIsDepositOpen] = useState(false);

  const handleSaveDeposit = async ({ amount, method }) => {
    await setRepairDeposit(repair.id, { amount, method });
    // ยอดบนใบกำกับภาษีแก้ตามมัดจำ หน้าตัวอย่างพิมพ์ต้องได้ข้อมูลใหม่
    refreshTaxInvoice();
    setRepair((prev) => ({
      ...prev,
      depositAmount: amount || null,
      depositMethod: amount ? method : null,
      depositPaidAt: amount
        ? (prev.depositPaidAt ?? new Date().toISOString())
        : null,
    }));
    const terms = depositTermsOf(repair);
    toast.success(amount ? terms.saved : terms.deleted);
  };
  const [isSavingDueDate, setIsSavingDueDate] = useState(false);
  const handleDueDateChange = async (dueDate) => {
    const previous = String(repair.paymentDueDate || "").slice(0, 10);
    setIsSavingDueDate(true);
    try {
      await setRepairDueDate(repair.id, dueDate || null);
      setRepair((prev) => ({ ...prev, paymentDueDate: dueDate || null }));
      if (dueDate) {
        toast.success("บันทึกกำหนดชำระเรียบร้อยแล้ว");
      } else {
        // ลบทันทีไม่ถามยืนยัน กดกากบาทพลาดจึงเอาวันเดิมคืนได้จากแจ้งเตือน
        toast.success("ลบกำหนดชำระเรียบร้อยแล้ว", {
          duration: 6000,
          action: previous && {
            label: (
              <>
                <Undo2 className="h-4 w-4" />
                เลิกทำ
              </>
            ),
            onClick: () => handleDueDateChange(previous),
          },
        });
      }
    } catch (error) {
      toastError(error);
    } finally {
      setIsSavingDueDate(false);
    }
  };
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);
  const isCreditSelected = selectedPaymentMethod === CREDIT_OPTION_ID;
  const orgPrompt = useCreditOrganizationPrompt(repair);
  const paymentSectionRef = useRef(null);

  useEffect(() => {
    window.scrollTo(0, 0);

    fetchRepairDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const [isStatusEditOpen, setIsStatusEditOpen] = useState(false);
  const { user } = useAuthStore();

  // หลังพิมพ์ใบกำกับภาษี เลขที่ออกแล้วกับคำว่าสำเนาต้องตามมา ไม่ต้องหมุนทั้งหน้า
  const refreshTaxInvoice = async () => {
    try {
      const res = await getRepair(id);
      setRepair((prev) =>
        prev
          ? {
              ...prev,
              taxInvoice: res.data.taxInvoice,
              hasTaxInvoice: res.data.hasTaxInvoice,
            }
          : prev,
      );
    } catch {
      // ไม่ได้ก็ไม่เป็นไร เปิดหน้านี้ใหม่ก็ได้ข้อมูลล่าสุด
    }
  };

  const fetchRepairDetail = async () => {
    setIsLoading(true);
    try {
      const res = await getRepair(id);
      // สิทธิ์ตั้งศูนย์ที่ค้างในบิลนี้ถูกใช้ไปแล้ว ติดไว้กับบรรทัดที่ค้าง การ์ดจะได้บอกว่าใช้ในบิลไหน
      const usedIn = res.data?.alignmentRedeems?.[0]?.repair || null;
      setRepair({
        ...res.data,
        repairItems: (res.data?.repairItems || []).map((item) =>
          item.alignmentDeferred && usedIn
            ? { ...item, alignmentUsedIn: usedIn }
            : item,
        ),
      });
      setSelectedPaymentMethod(res.data.paymentMethod || "");
      setCheque({
        bank: res.data.chequeBank || "",
        no: res.data.chequeNo || "",
        date: res.data.chequeDate ? res.data.chequeDate.slice(0, 10) : "",
      });
    } catch (error) {
      toastError(error);
    } finally {
      setIsLoading(false);
    }
  };

  const getNextStatusText = (currentStatus) => {
    switch (currentStatus) {
      case "ESTIMATE":
        return "ยืนยันการเริ่มซ่อม";
      case "IN_PROGRESS":
        return "ยืนยันการซ่อมเสร็จสิ้น";
      case "COMPLETED":
        return isCreditSelected ? "ยืนยันการลงเครดิต" : "ยืนยันการรับเงิน";
      case "CREDIT":
        return "ยืนยันการรับเงิน";
    }
  };

  // ตัดช่องว่างหน้าหลังก่อนเทียบ พิมพ์เว้นวรรคเกินมาไม่นับว่าแก้
  const hasPaidMethodChanged =
    !!repair &&
    (selectedPaymentMethod !== (repair.paymentMethod || "") ||
      (selectedPaymentMethod === CHEQUE_METHOD_ID &&
        (cheque.bank.trim() !== (repair.chequeBank || "") ||
          cheque.no.trim() !== (repair.chequeNo || "") ||
          cheque.date !==
            (repair.chequeDate ? repair.chequeDate.slice(0, 10) : ""))));

  // เช็คต้องมีธนาคารกับเลขที่ คืน null ถ้ากรอกไม่ครบ (ขึ้นกรอบแดงให้แล้ว)
  const chequeFieldsFor = (method) => {
    if (method !== CHEQUE_METHOD_ID) return {};
    const errors = chequeErrorsOf(cheque);
    if (Object.keys(errors).length > 0) {
      setChequeErrors(errors);
      paymentSectionRef.current?.scrollIntoView({
        block: "center",
        behavior: "smooth",
      });
      return null;
    }
    // ธนาคารใหม่ต้องโผล่ในตัวเลือกครั้งหน้า
    invalidateChequeBanks();
    return {
      chequeBank: cheque.bank.trim(),
      chequeNo: cheque.no.trim(),
      chequeDate: cheque.date,
    };
  };

  // ส่งสถานะเดิมไปด้วย เพราะเซิร์ฟเวอร์รับเป็นคำสั่งอัปเดตสถานะตัวเดียว
  // เช็คแก้ธนาคารหรือเลขที่ได้ แม้วิธีจ่ายจะเป็นเช็คอยู่แล้ว วิธีอื่นที่ไม่ได้เปลี่ยนแค่ออกจากโหมดแก้ไข
  const handleChangePaidMethod = async (value) => {
    if (!repair || !value || isSavingPaidMethod) return;
    const isCheque = value === CHEQUE_METHOD_ID;
    const isUnchanged = !isCheque && value === repair.paymentMethod;
    const chequeFields = chequeFieldsFor(value);
    if (!chequeFields) return;

    try {
      setIsSavingPaidMethod(true);
      // ไม่ได้เปลี่ยนก็หมุนให้เห็นสักครู่ ไม่งั้นกดแล้วเหมือนปุ่มไม่ติด
      await withMinDuration(() =>
        isUnchanged
          ? Promise.resolve()
          : updateRepairStatus(repair.id, {
              status: "PAID",
              paymentMethod: value,
              ...chequeFields,
            }),
      );
      if (isUnchanged) {
        setIsEditingPaidMethod(false);
        return;
      }
      setRepair((prev) => ({
        ...prev,
        paymentMethod: value,
        chequeBank: chequeFields.chequeBank ?? null,
        chequeNo: chequeFields.chequeNo ?? null,
        chequeDate: chequeFields.chequeDate
          ? `${chequeFields.chequeDate}T00:00:00.000Z`
          : null,
      }));
      setIsEditingPaidMethod(false);
      toast.success("แก้ไขการชำระเงินเรียบร้อยแล้ว");
    } catch (error) {
      // คงโหมดแก้ไขไว้ ที่กรอกไว้จะได้ไม่หาย แก้แล้วกดบันทึกใหม่ได้เลย
      toastError(error);
    } finally {
      setIsSavingPaidMethod(false);
    }
  };

  const handleSaveAsEstimate = async () => {
    if (!repair || isSavingEstimate) return;

    try {
      setIsSavingEstimate(true);
      await withMinDuration(() =>
        updateRepairStatus(repair.id, { status: "ESTIMATE" }),
      );
      setIsEstimateConfirmOpen(false);
      toast.success("บันทึกเป็นใบเสนอราคาเรียบร้อยแล้ว");
      // replace: บิลย้ายกองแล้ว กดย้อนกลับครั้งเดียวต้องถึงรายการที่มาแต่แรก
      navigate("/repairs?status=estimate", { replace: true });
    } catch (error) {
      toastError(error);
    } finally {
      setIsSavingEstimate(false);
    }
  };

  const handleUpdateStatus = async (skipToCompleted = false) => {
    if (!repair) return;

    if (skipToCompleted && isUpdatingSkip) return;
    if (!skipToCompleted && isUpdating) return;

    const nextStatus = skipToCompleted
      ? isCreditSelected
        ? "CREDIT"
        : "PAID"
      : repair.status === "COMPLETED" && isCreditSelected
        ? "CREDIT"
        : getNextStatus(repair.status);
    if (!nextStatus) return;

    const needsPaymentMethod = nextStatus === "PAID";

    if (orgPrompt.askBeforeCredit(nextStatus, skipToCompleted)) return;

    try {
      if (skipToCompleted) {
        setIsUpdatingSkip(true);
      } else {
        setIsUpdating(true);
      }

      // เซิร์ฟเวอร์ไม่บังคับวิธีชำระเงิน จึงต้องกันตรงนี้
      if (needsPaymentMethod && !selectedPaymentMethod) {
        await withMinDuration(() => Promise.resolve());
        setPaymentMethodError("กรุณาเลือกวิธีชำระเงิน");
        paymentSectionRef.current?.scrollIntoView({
          block: "center",
          behavior: "smooth",
        });
        return;
      }

      const updateData = { status: nextStatus };

      if (needsPaymentMethod) {
        const chequeFields = chequeFieldsFor(selectedPaymentMethod);
        if (!chequeFields) {
          await withMinDuration(() => Promise.resolve());
          return;
        }
        updateData.paymentMethod = selectedPaymentMethod;
        Object.assign(updateData, chequeFields);
      }

      await withMinDuration(() => updateRepairStatus(repair.id, updateData));

      if (nextStatus === "CREDIT") {
        toast.success("ลงเครดิตเรียบร้อยแล้ว");
      } else if (skipToCompleted) {
        toast.success("ซ่อมเสร็จและรับเงินเรียบร้อยแล้ว");
      } else if (nextStatus === "COMPLETED") {
        toast.success("ซ่อมเสร็จเรียบร้อยแล้ว");
      } else if (nextStatus === "IN_PROGRESS") {
        toast.success("เริ่มซ่อมเรียบร้อยแล้ว");
      } else if (nextStatus === "PAID") {
        toast.success("รับเงินเรียบร้อยแล้ว");
      }

      if (
        location.state?.from === "vehicle-detail" &&
        location.state?.vehicleId
      ) {
        navigate(`/vehicles/${location.state.vehicleId}`);
        return;
      }

      if (nextStatus === "CREDIT") {
        navigate(creditPathFor(orgPrompt.creditType()), { replace: true });
        return;
      }

      const statusSlug = nextStatus.toLowerCase().replace("_", "-");
      navigate(`/repairs?status=${statusSlug}`, { replace: true });
    } catch (error) {
      toastError(error);
    } finally {
      setIsUpdating(false);
      setIsUpdatingSkip(false);
    }
  };

  // บิลขายที่จ่ายตอนสร้าง เกิดและจบพร้อมกัน มีแค่เวลาเดียว
  const isSale = isSaleRepair(repair);
  // ถอยสถานะยกเลิกการรับเงินได้ด้วย จึงให้เฉพาะแอดมิน (เซิร์ฟเวอร์ตรวจซ้ำ)
  const revertTargets = user?.role === "ADMIN" ? revertTargetsOf(repair) : [];

  const handleRevertStatus = async (status) => {
    try {
      const res = await withMinDuration(() =>
        updateRepairStatus(repair.id, { status }),
      );
      toast.success(res.data?.message || "เปลี่ยนสถานะเรียบร้อยแล้ว");
      await fetchRepairDetail();
    } catch (error) {
      toastError(error);
      throw error;
    }
  };
  // ต้องตรงกับ DEPOSIT_STATUSES ฝั่งเซิร์ฟเวอร์
  const canEditDeposit =
    !isSale &&
    ["ESTIMATE", "IN_PROGRESS", "COMPLETED"].includes(repair?.status);
  const paidOnCreate =
    isSale &&
    !!repair?.paidAt &&
    Math.abs(new Date(repair.paidAt) - new Date(repair.createdAt)) < 60 * 1000;

  const statusInfo =
    getStatusInfo(repair?.status, repair?.type) ?? DEFAULT_STATUS_INFO;
  // บิลที่ยกเลิกยังถือเลขของใบเดิมก่อนยกเลิก
  // จดภาษีแล้วเลข RE คือเลขใบกำกับภาษี ยังไม่ออกใบหัวบิลเป็นเลข JO ของงานซ่อม
  const docNo = receiptDocNo(asIssued({ ...repair, taxInvoice: null }));
  const earlierDocNos = [
    repair?.jobNo,
    repair?.deliveryNo,
    repair?.quotationNo,
  ].filter((no) => no && no !== docNo);
  const StatusIcon = statusInfo?.icon;

  const handleEditRepair = () => {
    if (!repair) return;
    const { path, repairData, repairItems } = repairToForm(repair);

    navigate(path, {
      state: {
        repairData,
        repairItems,
        scrollToItems: true,
        editRepairId: repair.id,
        // เฉพาะสิทธิ์ที่บิลนี้ยังไม่ได้ใช้ ที่ใช้ไปแล้วไม่ต้องขึ้นแถวให้กดอีก
        pendingAlignments: (repair.pendingAlignments || []).filter(
          (source) =>
            !repairItems.some(
              (item) => item.alignmentFromRepairId === source.id,
            ),
        ),
        // หลังบันทึกถอยกลับไปหน้าที่มาแต่แรกทีเดียว
        backIdx:
          typeof window.history.state?.idx === "number"
            ? window.history.state.idx - 1
            : null,
        // ใบเสนอราคายังไม่เคยเบิกของ ห้ามบวกของในบิลคืนตอนคิดว่าเบิกได้เท่าไหร่
        stockNotDeducted: repair.status === "ESTIMATE",
        from: location.state?.from,
        statusSlug: location.state?.statusSlug,
        vehicleId: location.state?.vehicleId,
        // ต้องติดไปตลอดทางแก้ไข ไม่งั้นย้อนกลับแล้วจะเด้งไปหน้าสรุป
        returnTo: location.state?.returnTo,
        currentDate: location.state?.currentDate,
        hideMoreFields: !repairData.name?.trim(),
      },
    });
  };

  const deleteTargetName =
    repair?.status === "ESTIMATE"
      ? "ใบเสนอราคา"
      : isSaleRepair(repair)
        ? "รายการขาย"
        : "งานซ่อม";

  const confirmItemDetail = getRepairDialogSubtitle(repair);

  // ลบได้เฉพาะบิลเลขล่าสุด บิลอื่นยกเลิกแทน เลขจะได้ไม่ขาดช่วง
  const isCancelled = repair?.status === "CANCELLED";
  // ลบบิลที่รับมัดจำ เงินจะหายจากรายงานวันที่รับ จึงต้องยกเลิกแทน (ต้องตรงกับ deleteRepair ฝั่งเซิร์ฟเวอร์)
  // ออกใบกำกับภาษีแล้ว เลขต้องอยู่ในรายงานภาษีขาย (ต้องตรงกับ deleteRepair ฝั่งเซิร์ฟเวอร์)
  const canDelete =
    !repair?.docNosSkippedOnDelete?.length &&
    !repair?.depositAmount &&
    !repair?.hasTaxInvoice;
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);
  // บิลที่จ่ายแล้วหักมัดจำไปในยอดแล้ว ที่ยังไม่จ่ายต้องเลือกว่าคืนหรือริบ
  const hasOpenDeposit = !!repair?.depositAmount && repair?.status !== "PAID";
  const [depositAction, setDepositAction] = useState("");

  const handleCancelRepair = async () => {
    try {
      await withMinDuration(() =>
        cancelRepair(repair.id, hasOpenDeposit ? { depositAction } : {}),
      );
      toast.success("ยกเลิกบิลเรียบร้อยแล้ว");
      setIsCancelConfirmOpen(false);
      fetchRepairDetail();
    } catch (error) {
      toastError(error);
    }
  };

  const handleDeleteRepair = async () => {
    await withMinDuration(() => deleteRepair(repair.id));
    toast.success(`ลบ${deleteTargetName}เรียบร้อยแล้ว`);
    setIsDeleteConfirmOpen(false);
    handleGoBack();
  };

  // อะไหล่อื่นๆ บริการที่พิมพ์ชื่อเอง และส่วนลด ไม่มีของในคลังให้เปิดดู
  const stockTargetOf = (item) => {
    if (item.part?.id) return { type: "part", id: item.part.id };
    if (item.service?.id && !isNoCategoryItem(item) && !hasTypedUnit(item)) {
      return { type: "service", id: item.service.id };
    }
    return null;
  };

  // ดึงข้อมูลปัจจุบันจากคลัง ไม่ใช้ของที่ติดมากับบิล เพราะสต็อกกับราคาเปลี่ยนไปแล้วได้
  const [stockItem, setStockItem] = useState(null);
  useReopenStockItem(setStockItem);
  const handleOpenStock = async (target) => {
    try {
      const res = await getInventory(target.id, target.type);
      if (!res.data) return;
      setPreviewItem(null);
      setStockItem(res.data);
    } catch (error) {
      toastError(error);
    }
  };

  // ใช้ชื่อและราคาตามที่บันทึกในบิล ไม่ใช่ของปัจจุบันในคลัง
  const toPreviewItem = (item) => ({
    name: item.itemName,
    // ชื่อในบิลถูกพิมพ์ทับได้ จึงดูจากบริการต้นทาง
    isPartLine: isPartLikeItem(item),
    category: item.part?.category || item.service?.category || null,
    partNumber: item.part?.partNumber || null,
    description: item.part?.description || item.service?.description || null,
    secureUrl: item.part?.secureUrl || item.service?.secureUrl || null,
    sellingPrice: Number(item.unitPrice),
  });

  // มาจากหน้าประวัติรถคันเดียวกันไม่ให้กดไปอีก ไม่งั้นประวัติจะซ้อนวนไปมา
  const cameFromThisVehicle =
    location.state?.from === "vehicle-detail" &&
    String(location.state?.vehicleId) === String(repair?.vehicle?.id);
  const canOpenVehicle = !!repair?.vehicle?.id && !cameFromThisVehicle;

  const handleOpenVehicle = () => {
    if (!canOpenVehicle) return;
    navigate(`/vehicles/${repair.vehicle.id}`);
  };

  // หลังกดลงเครดิตข้อมูลในมือยังเป็นสถานะเดิม กล่องจึงต้องเรียกได้ตลอด
  const hasCustomer = !!repair?.customer;
  const canSetOrganization = repair?.status === "CREDIT" && hasCustomer;

  const handleGoBack = () => {
    // เปลี่ยนประเภทระหว่างเปิดบิล = กองเดิมไม่มีบิลนี้แล้ว พาไปกองใหม่แทน
    const cameFromCreditPage =
      location.state?.from !== "vehicle-detail" && !location.state?.returnTo;

    if (
      orgPrompt.changedType() !== undefined &&
      repair?.status === "CREDIT" &&
      cameFromCreditPage
    ) {
      navigate(creditPathFor(orgPrompt.changedType()), { replace: true });
      return;
    }

    if (
      location.state?.returnTo &&
      location.state.returnTo.includes("/admin/reports/sales")
    ) {
      navigate(location.state.returnTo, {
        // สั่งไปหน้าเดิม ไม่ใช่ถอยประวัติ จึงต้องบอกเองว่าเป็นการย้อนกลับ
        state: { currentDate: location.state.currentDate, restoreScroll: true },
      });
    } else {
      navigate(-1);
    }
  };

  return (
    <div className="bg-gradient-primary shadow-primary desktop-page flex min-h-svh w-full flex-col">
      <div className="flex items-center gap-2 px-5 pt-4">
        <button
          onClick={handleGoBack}
          aria-label="ย้อนกลับ"
          className="bg-surface/20 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full"
        >
          <ChevronLeft className="text-surface" />
        </button>
        <p
          className={`text-surface min-w-0 flex-1 truncate font-semibold sm:text-2xl md:text-[26px] ${
            repair?.status === "IN_PROGRESS" ? "text-xl" : "text-2xl"
          }`}
        >
          {isSaleRepair(repair) ? "รายละเอียดการขาย" : "รายละเอียดการซ่อม"}
        </p>
        {/* รอข้อมูลก่อนค่อยขึ้นทั้งแถว ไม่งั้นปุ่มที่แทรกทีหลังจะดันปุ่มลบมาอยู่ใต้นิ้ว */}
        {!isLoading && (
          <>
            <button
              onClick={() => setIsReceiptOpen(true)}
              aria-label="พิมพ์ใบเสร็จ"
              className="bg-surface/20 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full"
            >
              <Printer className="text-surface h-5 w-5" />
            </button>

            {/* ของที่จองไว้ในบิลจะถูกคืนเข้าคลัง */}
            {repair?.status === "IN_PROGRESS" && (
              <button
                onClick={() => setIsEstimateConfirmOpen(true)}
                disabled={isSavingEstimate}
                aria-label="บันทึกเป็นใบเสนอราคา"
                className="bg-status-estimate flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full disabled:opacity-60"
              >
                {isSavingEstimate ? (
                  <LoaderCircle className="text-surface h-5 w-5 animate-spin" />
                ) : (
                  <ClipboardList className="text-surface h-5 w-5" />
                )}
              </button>
            )}
            {canDelete ? (
              <button
                onClick={() => setIsDeleteConfirmOpen(true)}
                aria-label={`ลบ${deleteTargetName}`}
                className="bg-destructive flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full"
              >
                <Trash2 className="text-surface h-5 w-5" />
              </button>
            ) : (
              !isCancelled && (
                <button
                  onClick={() => setIsCancelConfirmOpen(true)}
                  aria-label={`ยกเลิก${deleteTargetName}`}
                  className="bg-destructive flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full"
                >
                  <Ban className="text-surface h-5 w-5" />
                </button>
              )
            )}
          </>
        )}
      </div>
      <div className="bg-surface shadow-primary mt-4 flex flex-1 flex-col rounded-tl-2xl rounded-tr-2xl pt-4 pb-28 xl:pb-4">
        {isLoading ? (
          <PageSpinner />
        ) : (
          // จอคอมแบ่งซ้ายขวาแบบหน้างานซ่อมใหม่: ซ้ายรถกับรายการ ขวาการชำระเงินกับปุ่มยืนยัน
          <div className="xl:grid xl:grid-cols-2 xl:items-start xl:gap-2">
            <div>
              <div className="mb-4 flex items-center justify-between gap-2 px-5">
                {docNo !== repair.id ? (
                  <div className="min-w-0">
                    <p
                      className={`truncate text-[22px] leading-tight font-semibold md:text-2xl ${statusInfo.color}`}
                    >
                      {docNo}
                    </p>
                    {earlierDocNos.map((no) => (
                      <p
                        key={no}
                        className="text-subtle-dark truncate text-base leading-tight font-medium md:text-lg"
                      >
                        {no}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p
                    className={`text-[22px] leading-tight font-semibold md:text-2xl ${statusInfo.color}`}
                  >
                    รหัสการซ่อม: {repair.id}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <div className={`rounded-full p-1 ${statusInfo.bg}`}>
                    <StatusIcon size={18} className="text-surface" />
                  </div>
                  <p
                    className={`text-xl font-semibold md:text-[22px] ${statusInfo.color}`}
                  >
                    {statusInfo.text}
                  </p>
                </div>
              </div>
              <div
                {...(canOpenVehicle
                  ? {
                      role: "button",
                      tabIndex: 0,
                      onClick: handleOpenVehicle,
                      onKeyDown: onKeyActivate(handleOpenVehicle),
                      "aria-label": "ดูประวัติรถคันนี้",
                      className:
                        "my-4 flex cursor-pointer items-center gap-2 px-5",
                    }
                  : {
                      className: "my-4 flex items-center gap-2 px-5",
                    })}
              >
                <div
                  className={`flex aspect-square h-[45px] w-[45px] items-center justify-center rounded-full ${statusInfo.bg}`}
                >
                  {isSaleRepair(repair) ? (
                    <OutlineCardIcon
                      icon={ShoppingBag}
                      color={statusInfo.iconColor}
                    />
                  ) : isNoVehicleRepair(repair) ? (
                    <OutlineCardIcon
                      icon={Wrench}
                      color={statusInfo.iconColor}
                    />
                  ) : (
                    <BrandIcons
                      brand={repair.vehicle?.vehicleModel?.brand}
                      color={statusInfo.iconColor}
                    />
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <p
                    className={`text-[22px] font-semibold md:text-2xl ${statusInfo.color} leading-tight`}
                  >
                    {getRepairTitle(repair)}
                  </p>
                  {!isSaleRepair(repair) && !isNoVehicleRepair(repair) && (
                    <p className="text-subtle-dark text-lg leading-tight font-medium md:text-xl">
                      {getVehicleSubtitle(repair?.vehicle)}
                    </p>
                  )}
                </div>
                {canOpenVehicle && (
                  <span className="bg-subtle-light/15 flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
                    <ChevronRight className="text-subtle-dark h-5 w-5" />
                  </span>
                )}
              </div>
              {repair.customer && (
                <RepairDetailCustomer
                  customer={repair.customer}
                  statusInfo={statusInfo}
                  onSetOrganization={canSetOrganization ? orgPrompt.open : null}
                />
              )}
              {repair.mileage != null && (
                <div className="mb-4 px-5">
                  <div className="flex items-center justify-between rounded-lg bg-gray-50 p-4">
                    <p className="text-subtle-dark text-lg font-medium md:text-xl">
                      เลขกิโลเมตร:
                    </p>
                    <p className="text-normal text-lg font-semibold md:text-xl">
                      {Number(repair.mileage).toLocaleString()} กม.
                    </p>
                  </div>
                </div>
              )}
              {repair.repairItems && (
                <RepairDetailItems
                  repair={repair}
                  canEdit={!isCancelled}
                  onEdit={handleEditRepair}
                  onItemClick={setPreviewItem}
                />
              )}
              {repair.repairItems?.length === 0 ? (
                <EmptyItemsText className="mb-4" />
              ) : (
                <div
                  className={`${statusInfo.softBorder} ${statusInfo.softBg} mx-5 mb-4 rounded-lg border bg-gradient-to-r p-4`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex flex-col">
                      <p className="text-subtle-dark text-xl font-semibold md:text-[22px]">
                        รวม {countDisplayedItems(repair.repairItems)} รายการ
                      </p>
                    </div>
                    <div className="flex flex-col items-end">
                      <p
                        className={`text-2xl font-semibold md:text-[26px] ${statusInfo.color}`}
                      >
                        {formatCurrency(Number(repair.totalPrice))}
                      </p>
                    </div>
                  </div>
                </div>
              )}
              {repair.description && (
                <div className="mb-4 px-5">
                  <p className="text-normal mb-4 text-[22px] font-semibold md:text-2xl">
                    {isSaleRepair(repair) ? "หมายเหตุ" : "รายละเอียดการซ่อม"}
                  </p>
                  <div className="rounded-lg bg-gray-50 p-4">
                    <p className="text-normal text-lg leading-relaxed font-medium md:text-xl">
                      {repair.description}
                    </p>
                  </div>
                </div>
              )}
            </div>
            <div className="desktop-sticky">
              <RepairDetailPayment
                ref={paymentSectionRef}
                repair={repair}
                statusInfo={statusInfo}
                isCancelled={isCancelled}
                isEditingPaidMethod={isEditingPaidMethod}
                onEditPaidMethod={() => setIsEditingPaidMethod(true)}
                onCancelEditPaidMethod={() => {
                  // กลับไปค่าที่บันทึกไว้ ที่เลือกหรือกรอกค้างไว้ทิ้งหมด
                  setIsEditingPaidMethod(false);
                  setSelectedPaymentMethod(repair.paymentMethod || "");
                  setCheque({
                    bank: repair.chequeBank || "",
                    no: repair.chequeNo || "",
                    date: repair.chequeDate
                      ? repair.chequeDate.slice(0, 10)
                      : "",
                  });
                  setChequeErrors({});
                  setPaymentMethodError("");
                }}
                selectedMethod={selectedPaymentMethod}
                onSelectMethod={(value) => {
                  setSelectedPaymentMethod(value);
                  setPaymentMethodError("");
                }}
                error={paymentMethodError}
                cheque={cheque}
                onChequeChange={(field, value) => {
                  setCheque((prev) => ({ ...prev, [field]: value }));
                  const key = {
                    bank: "chequeBank",
                    no: "chequeNo",
                    date: "chequeDate",
                  }[field];
                  setChequeErrors((prev) => {
                    const next = { ...prev };
                    delete next[key];
                    return next;
                  });
                }}
                chequeErrors={chequeErrors}
                onEditDeposit={
                  canEditDeposit ? () => setIsDepositOpen(true) : undefined
                }
                onDueDateChange={handleDueDateChange}
                onEditStatus={
                  revertTargets.length > 0
                    ? () => setIsStatusEditOpen(true)
                    : undefined
                }
                isSavingDueDate={isSavingDueDate}
                isSavingPaidMethod={isSavingPaidMethod}
                canSavePaidMethod={hasPaidMethodChanged}
                onSavePaidMethod={() =>
                  handleChangePaidMethod(selectedPaymentMethod)
                }
              />
              <RepairDetailTimeline
                repair={repair}
                isSale={isSale}
                paidOnCreate={paidOnCreate}
              />
              {repair.user && (
                <div className="px-5">
                  <p className="text-normal mb-2 text-[22px] font-semibold md:text-2xl">
                    {isSale ? "ผู้ขาย" : "ผู้รับงานซ่อม"}
                  </p>
                  <div className="rounded-lg bg-gray-50 p-4">
                    <p className="text-normal text-lg font-medium md:text-xl">
                      {repair.user.name}
                    </p>
                  </div>
                </div>
              )}
              {getNextStatus(repair.status) && (
                <div className="mt-4 flex flex-col gap-4 pr-10">
                  {/* กำลังซ่อม: เลือกวิธีชำระเงินแล้ว = รับเงินพร้อมปิดงาน ยังไม่เลือก = ปิดงานอย่างเดียว */}
                  {!(
                    repair.status === "IN_PROGRESS" && selectedPaymentMethod
                  ) && (
                    <FormButton
                      label={getNextStatusText(repair.status)}
                      isLoading={isUpdating}
                      disabled={isUpdating}
                      onClick={() => handleUpdateStatus(false)}
                      className={getNextStatusButtonClass(repair.status)}
                    />
                  )}
                  {repair.status === "IN_PROGRESS" && selectedPaymentMethod && (
                    <FormButton
                      label={
                        isCreditSelected
                          ? "ยืนยันการซ่อมเสร็จสิ้นและลงเครดิต"
                          : "ยืนยันการซ่อมเสร็จสิ้นและรับเงิน"
                      }
                      isLoading={isUpdatingSkip}
                      disabled={isUpdatingSkip}
                      onClick={() => handleUpdateStatus(true)}
                      className="bg-status-paid mt-0"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <PartPreviewDialog
        part={previewItem ? toPreviewItem(previewItem) : null}
        price={previewItem ? Number(previewItem.unitPrice) : undefined}
        open={!!previewItem}
        onOpenChange={(open) => !open && setPreviewItem(null)}
        onOpenStock={
          previewItem && stockTargetOf(previewItem)
            ? () => handleOpenStock(stockTargetOf(previewItem))
            : undefined
        }
      />

      <RepairItemDetailDialog
        item={stockItem}
        open={!!stockItem}
        onOpenChange={(open) => !open && setStockItem(null)}
      />

      <ReceiptPreviewDialog
        repair={repair}
        open={isReceiptOpen}
        onOpenChange={setIsReceiptOpen}
        onDepositNoteSaved={(depositNote) =>
          setRepair((prev) => ({ ...prev, depositNote }))
        }
        onPrinted={refreshTaxInvoice}
      />

      {hasCustomer && (
        <OrganizationTypeDialog
          {...orgPrompt.dialogProps({
            onResume: handleUpdateStatus,
            onChanged: (type) => {
              // เปิดมาจากแท็บลูกค้าทั่วไป ย้ายกองแล้วบิลนี้ไม่อยู่ในแท็บเดิม พาไปแท็บใหม่ทันที
              if (
                repair?.status === "CREDIT" &&
                location.state?.statusSlug === "credit"
              ) {
                navigate(creditPathFor(type), { replace: true });
                return;
              }
              fetchRepairDetail();
            },
          })}
        />
      )}

      <ConfirmDialog
        isOpen={isEstimateConfirmOpen}
        onClose={() => setIsEstimateConfirmOpen(false)}
        onConfirm={handleSaveAsEstimate}
        title="บันทึกเป็นใบเสนอราคา"
        itemName={getRepairTitle(repair)}
        itemDetail={confirmItemDetail}
        confirmLabel="บันทึก"
        confirmClass="bg-gradient-primary"
        requireHold={false}
      />

      <ConfirmDialog
        isOpen={isDeleteConfirmOpen}
        onClose={() => setIsDeleteConfirmOpen(false)}
        onConfirm={handleDeleteRepair}
        title={`ยืนยันการลบ${deleteTargetName}`}
        itemName={getRepairTitle(repair)}
        itemDetail={confirmItemDetail}
      />

      <ConfirmDialog
        isOpen={isCancelConfirmOpen}
        onClose={() => {
          setIsCancelConfirmOpen(false);
          setDepositAction("");
        }}
        onConfirm={handleCancelRepair}
        title="ยืนยันการยกเลิกบิล"
        itemName={getRepairTitle(repair)}
        itemDetail={confirmItemDetail}
        confirmLabel="ยกเลิกบิล"
        confirmDisabled={hasOpenDeposit && !depositAction}
      >
        {/* ตัวเลือกแบบการ์ดเหมือนเลือกประเภทลูกค้า (OrganizationTypeDialog) */}
        {hasOpenDeposit && (
          <div className="mt-4 w-full">
            <div className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 p-4">
              <p className="text-subtle-dark text-lg font-medium md:text-xl">
                {depositTermsOf(repair).row}
              </p>
              <p className="text-normal text-lg font-semibold md:text-xl">
                {formatCurrency(Number(repair.depositAmount))}
              </p>
            </div>
            <div className="mt-4 flex gap-2">
              {[
                {
                  id: "REFUND",
                  label: depositTermsOf(repair).refund,
                  Icon: Undo2,
                },
                {
                  id: "KEEP",
                  label: depositTermsOf(repair).keep,
                  Icon: PiggyBank,
                },
              ].map(({ id, label, Icon }) => {
                const isActive = depositAction === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDepositAction(id)}
                    aria-pressed={isActive}
                    className={`flex h-13 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border px-2 duration-300 ${
                      isActive
                        ? "border-primary bg-primary/5"
                        : "border-gray-200 bg-gray-50"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full duration-300 ${
                        isActive ? "bg-primary" : "bg-subtle-light/25"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 ${
                          isActive ? "text-surface" : "text-subtle-dark"
                        }`}
                      />
                    </span>
                    <span
                      className={`text-lg font-semibold md:text-xl ${
                        isActive ? "text-primary" : "text-subtle-dark"
                      }`}
                    >
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </ConfirmDialog>

      <StatusRevertDialog
        isOpen={isStatusEditOpen}
        onClose={() => setIsStatusEditOpen(false)}
        repair={repair}
        targets={revertTargets}
        onConfirm={handleRevertStatus}
      />

      <DepositDialog
        isOpen={isDepositOpen}
        onClose={() => setIsDepositOpen(false)}
        repair={repair}
        onSave={handleSaveDeposit}
      />
    </div>
  );
};

export default RepairDetail;
