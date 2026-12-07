import "server-only";

/**
 * Online payment provider interface. Konnect, Flouci and ClicToPay are stubs:
 * implement `createCheckout` + `verifyCallback` with the provider's API, set
 * PAYMENT_PROVIDER=<id> and its credentials, and the "online" option appears
 * at checkout / on the payment page.
 */
export interface PaymentProvider {
  id: "konnect" | "flouci" | "clictopay";
  label: string;
  isConfigured(): boolean;
  /** Returns the hosted payment page URL for a pending payment. */
  createCheckout(input: {
    paymentId: string;
    amountMillimes: number;
    orderNumber: string;
    customer: { name: string; email: string; phone: string };
    successUrl: string;
    failUrl: string;
    webhookUrl: string;
  }): Promise<{ redirectUrl: string; providerRef: string }>;
  /** Validates a webhook / return callback and reports the payment outcome. */
  verifyCallback(request: Request): Promise<{ providerRef: string; status: "paid" | "failed" | "pending" }>;
}

class NotImplementedProvider implements PaymentProvider {
  constructor(
    public id: PaymentProvider["id"],
    public label: string,
    private envKeys: string[],
  ) {}
  isConfigured() {
    return this.envKeys.every((k) => !!process.env[k]);
  }
  async createCheckout(): Promise<{ redirectUrl: string; providerRef: string }> {
    throw new Error(`${this.label} integration is not implemented yet`);
  }
  async verifyCallback(): Promise<{ providerRef: string; status: "paid" | "failed" | "pending" }> {
    throw new Error(`${this.label} integration is not implemented yet`);
  }
}

const providers: Record<PaymentProvider["id"], PaymentProvider> = {
  // Konnect: https://docs.konnect.network — POST /payments/init-payment (amount in millimes)
  konnect: new NotImplementedProvider("konnect", "Konnect", ["KONNECT_API_KEY", "KONNECT_WALLET_ID"]),
  // Flouci: https://flouci.com/developers — POST /api/generate_payment (amount in millimes)
  flouci: new NotImplementedProvider("flouci", "Flouci", ["FLOUCI_APP_TOKEN", "FLOUCI_APP_SECRET"]),
  // ClicToPay (SMT): register.do / getOrderStatus.do
  clictopay: new NotImplementedProvider("clictopay", "ClicToPay", ["CLICTOPAY_USERNAME", "CLICTOPAY_PASSWORD"]),
};

/** The active provider (PAYMENT_PROVIDER env) when configured, else null. */
export function activeProvider(): PaymentProvider | null {
  const id = process.env.PAYMENT_PROVIDER as PaymentProvider["id"] | undefined;
  if (!id || !(id in providers)) return null;
  const p = providers[id];
  return p.isConfigured() ? p : null;
}

export function getProvider(id: PaymentProvider["id"]) {
  return providers[id];
}
