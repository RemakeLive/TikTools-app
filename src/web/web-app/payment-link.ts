// Only accept a bare PayPal payment link for a preconfigured product. The
// operator verifies the merchant, US$5 price and one-time terms before publishing.
const paymentUrl = /^https:\/\/www\.paypal\.com\/ncp\/payment\/(?:[A-Z0-9]{13}|PLB-[A-Z0-9]{12})$/;

export function paypalPaymentLink(value: unknown): string | undefined {
  if (typeof value === 'string' && paymentUrl.test(value)) return value;
}
