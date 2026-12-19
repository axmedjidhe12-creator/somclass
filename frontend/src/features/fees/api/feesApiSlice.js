import { apiSlice } from "@/app/api/apiSlice";
import { filled, saveAs } from "@/lib/download";

const CHANGED = ["Fees", "Dashboard", "Audit"];

export const feesApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => {
    const read = (url) =>
      builder.query({ query: (filters = {}) => ({ url: `/api/fees${url}`, params: filled(filters) }), providesTags: ["Fees"] });
    const mutation = (query) => builder.mutation({ query, invalidatesTags: CHANGED });
    const create = (url) => mutation((body) => ({ url: `/api/fees${url}`, method: "POST", body }));
    const update = (url) => mutation(({ id, ...body }) => ({ url: `/api/fees${url}/${id}`, method: "PATCH", body }));
    const remove = (url) => mutation((id) => ({ url: `/api/fees${url}/${id}`, method: "DELETE" }));
    const act = (url, action) =>
      mutation(({ id, ...body }) => ({ url: `/api/fees${url}/${id}/${action}`, method: "POST", body }));

    return {
      // Without a year: those of the active year
      getPeriods: read("/billing-periods"),
      createPeriod: create("/billing-periods"),
      generatePeriods: create("/billing-periods/generate"),
      updatePeriod: update("/billing-periods"),
      deletePeriod: remove("/billing-periods"),

      getFeeItems: read("/items"),
      createFeeItem: create("/items"),
      updateFeeItem: update("/items"),
      deleteFeeItem: remove("/items"),

      getDiscounts: read("/discounts"),
      createDiscount: create("/discounts"),
      stopDiscount: act("/discounts", "stop"),

      getInvoices: read("/invoices"),
      previewInvoices: read("/invoices/preview"),
      generateInvoices: create("/invoices/generate"),
      undoInvoices: create("/invoices/undo"),
      voidInvoice: act("/invoices", "void"),
      restoreInvoice: act("/invoices", "restore"),

      getStatement: builder.query({ query: (id) => `/api/students/${id}/statement`, providesTags: ["Fees"] }),
      getPayments: read("/payments"),
      getReceipt: builder.query({ query: (id) => `/api/fees/payments/${id}/receipt`, providesTags: ["Fees"] }),
      // The key lets the API recognise a payment that is sent twice
      createPayment: mutation(({ key, ...body }) => ({
        url: "/api/fees/payments",
        method: "POST",
        headers: { "Idempotency-Key": key },
        body,
      })),
      cancelPayment: act("/payments", "cancel"),

      getOutstanding: read("/outstanding"),
      getDailyReport: read("/reports/daily"),
      getPeriodReport: read("/reports/period"),
      getClassReport: read("/reports/by-class"),
      exportReport: builder.mutation({
        query: (params) => ({
          url: "/api/fees/reports/export",
          params: filled(params),
          responseHandler: saveAs(`somclass-${params.report}.xlsx`),
        }),
        invalidatesTags: ["Audit"],
      }),
    };
  },
});

export const {
  useGetPeriodsQuery,
  useCreatePeriodMutation,
  useGeneratePeriodsMutation,
  useUpdatePeriodMutation,
  useDeletePeriodMutation,
  useGetFeeItemsQuery,
  useCreateFeeItemMutation,
  useUpdateFeeItemMutation,
  useDeleteFeeItemMutation,
  useGetDiscountsQuery,
  useCreateDiscountMutation,
  useStopDiscountMutation,
  useGetInvoicesQuery,
  usePreviewInvoicesQuery,
  useGenerateInvoicesMutation,
  useUndoInvoicesMutation,
  useVoidInvoiceMutation,
  useRestoreInvoiceMutation,
  useGetStatementQuery,
  useGetPaymentsQuery,
  useGetReceiptQuery,
  useCreatePaymentMutation,
  useCancelPaymentMutation,
  useGetOutstandingQuery,
  useGetDailyReportQuery,
  useGetPeriodReportQuery,
  useGetClassReportQuery,
  useExportReportMutation,
} = feesApiSlice;
