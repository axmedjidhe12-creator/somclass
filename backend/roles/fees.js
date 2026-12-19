module.exports = {
    fee_structureViewRoles: ["fees.structure.view"],
    fee_structureSaveRoles: ["fees.structure.manage"],
    fee_discountRoles: ["fees.discounts.manage"],
    fee_invoiceViewRoles: ["fees.invoices.view"],
    fee_generateRoles: ["fees.invoices.generate"],
    fee_paymentViewRoles: ["fees.payments.view"],
    fee_payRoles: ["fees.payments.create"],
    // Taking back money or invoices: by default only the School Admin
    fee_cancelRoles: ["fees.payments.cancel"],
    fee_reportRoles: ["fees.reports.view"],
};
