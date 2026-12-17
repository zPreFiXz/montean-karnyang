import apiClient from "@/api/apiClient";

export const listParts = async () => {
  return await apiClient.get("/parts");
};

export const createPart = async (data) => {
  return await apiClient.post("/parts", data);
};

export const updatePart = async (id, data) => {
  return await apiClient.put(`/parts/${id}`, data);
};

export const updatePartStock = async (id, data) => {
  return await apiClient.patch(`/parts/${id}/stock`, data);
};

export const deletePart = async (id) => {
  return await apiClient.delete(`/parts/${id}`);
};

// อะไหล่ที่ใช้รหัสนี้อยู่แล้ว { part: { id, brand, name } | null } excludeId = ตัวที่กำลังแก้
export const checkPartNumber = async (partNumber, excludeId) => {
  return await apiClient.get("/parts/check-number", {
    params: { partNumber, ...(excludeId ? { excludeId } : {}) },
  });
};

// รหัสร้าน MT-xxxx ถัดไป { partNumber }
export const getNextShopPartNumber = async () => {
  return await apiClient.get("/parts/next-number");
};

// ยี่ห้อกับชื่อของอะไหล่ในหมวดนี้ ไว้แนะนำตอนกรอกฟอร์ม
export const listPartHints = async (categoryId) => {
  return await apiClient.get("/parts/hints", { params: { categoryId } });
};

// ฉลากสติกเกอร์ติดอะไหล่ (เครื่องพิมพ์ความร้อนในร้าน) รูปตัวอย่างวาดจากข้อมูลเดียวกับที่พิมพ์
export const previewPartLabel = async (id, options) => {
  return await apiClient.post(`/parts/${id}/label/preview`, options);
};

export const printPartLabel = async (id, options) => {
  return await apiClient.post(`/parts/${id}/label/print`, options);
};
