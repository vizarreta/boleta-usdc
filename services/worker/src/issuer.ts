export interface ReceiptIssuer {
  issue(paymentId: string): { reference: string } | Promise<{ reference: string }>;
}

export const mockIssuer: ReceiptIssuer = {
  issue(paymentId) {
    return { reference: `MOCK-${paymentId}` };
  },
};
