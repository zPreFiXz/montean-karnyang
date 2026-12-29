import apiClient from "@/api/apiClient";

export const getVatSetting = async () => await apiClient.get("/vat-setting");

export const updateVatSetting = async (data) =>
  await apiClient.put("/vat-setting", data);

// month = "2027-01" นับเดือนตามเวลาไทยที่เซิร์ฟเวอร์
export const getSalesTaxReport = async (month) =>
  await apiClient.get("/reports/sales-tax", { params: { month } });
