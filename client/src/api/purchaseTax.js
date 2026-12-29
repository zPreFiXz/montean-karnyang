import apiClient from "@/api/apiClient";

// month = "2027-01" เดือนภาษีที่นำใบไปยื่น
export const getPurchaseTaxReport = async (month) =>
  await apiClient.get("/reports/purchase-tax", { params: { month } });

export const createPurchaseTaxInvoice = async (data) =>
  await apiClient.post("/purchase-tax-invoices", data);

export const updatePurchaseTaxInvoice = async (id, data) =>
  await apiClient.put(`/purchase-tax-invoices/${id}`, data);

export const deletePurchaseTaxInvoice = async (id) =>
  await apiClient.delete(`/purchase-tax-invoices/${id}`);
