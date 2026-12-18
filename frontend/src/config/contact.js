export const SUPPORT_PHONE = "+251777041477";
export const SUPPORT_PHONE_LABEL = "+251 777 041 477";

export const supportWhatsAppUrl = (message = "") =>
  `https://wa.me/${SUPPORT_PHONE.slice(1)}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
