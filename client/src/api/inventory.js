import apiClient from "@/api/apiClient";

export const listInventory = async (category, search, filterParams) => {
  return await apiClient.get("/inventory", {
    params: { category, search, ...(filterParams || {}) },
  });
};

export const getInventory = async (id, type) => {
  return await apiClient.get(`/inventory/${id}`, {
    params: type ? { type } : {},
  });
};

// บิลที่เคยใช้อะไหล่หรือบริการตัวนี้ (type = "part" | "service")
export const listInventoryRepairs = async (type, id) => {
  return await apiClient.get(`/inventory/${type}/${id}/repairs`);
};

// หน่วยที่เคยใช้แล้ว { partUnits, serviceUnits } ใช้เติมรายการในช่องเลือกหน่วย
export const listUnits = async () => {
  return await apiClient.get("/inventory/units");
};

// อะไหล่ที่เคยลงบิลกับรถรุ่นที่ยังไม่อยู่ในรุ่นรถที่ใส่ได้ [{ partId, brand, model, repairCount, lastUsedAt }]
export const listVehicleSuggestions = async () => {
  return await apiClient.get("/inventory/vehicle-suggestions");
};

// อะไหล่/บริการที่รูปถูกลบออกจาก Cloudinary แล้ว [{ type, id }]
export const listBrokenImages = async () => {
  return await apiClient.get("/inventory/broken-images");
};

// ลิตรน้ำมันเครื่องที่รถรุ่นนี้เคยใช้ต่อบิล { min, max, billCount } ไม่เคยมี = billCount 0
export const getOilUsage = async (brand, model) => {
  return await apiClient.get("/inventory/oil-usage", {
    params: { brand, model },
  });
};
