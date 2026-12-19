import Stripe from "stripe";

export class StripeAmountConfigurationError extends Error {}

let stripeClient: Stripe | undefined;

export const getStripe = (): Stripe => {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();

  if (!secretKey) {
    throw new Error("STRIPE_SECRET_KEY is not configured");
  }

  if (!secretKey.startsWith("sk_test_")) {
    throw new Error("Only Stripe test-mode secret keys are allowed");
  }

  if (!stripeClient) {
    stripeClient = new Stripe(secretKey);
  }

  return stripeClient;
};

export const getStripeWebhookSecret = (): string => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();

  if (!webhookSecret) {
    throw new Error("STRIPE_WEBHOOK_SECRET is not configured");
  }

  return webhookSecret;
};

export const getStripeCheckoutConfiguration = () => {
  const currency = (process.env.STRIPE_CURRENCY ?? "usd").trim().toLowerCase();
  const successUrl = process.env.STRIPE_CHECKOUT_SUCCESS_URL?.trim();
  const cancelUrl = process.env.STRIPE_CHECKOUT_CANCEL_URL?.trim();

  if (!/^[a-z]{3}$/.test(currency)) {
    throw new Error("STRIPE_CURRENCY must be a three-letter currency code");
  }

  if (!successUrl || !cancelUrl) {
    throw new Error("Stripe Checkout success and cancel URLs are required");
  }

  return { currency, successUrl, cancelUrl };
};

export const toStripeMinorAmount = (
  amount: number,
  currency: string
): number => {
  let fractionDigits: number | undefined;

  try {
    fractionDigits = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits;
  } catch {
    throw new StripeAmountConfigurationError();
  }

  if (fractionDigits === undefined) {
    throw new StripeAmountConfigurationError();
  }

  const multiplier = 10 ** fractionDigits;
  const minorAmount = Math.round((amount + Number.EPSILON) * multiplier);

  if (
    !Number.isSafeInteger(minorAmount) ||
    minorAmount <= 0 ||
    Math.abs(minorAmount / multiplier - amount) > 1e-8
  ) {
    throw new StripeAmountConfigurationError();
  }

  return minorAmount;
};
