import { createHash } from 'crypto';

export class APIProtection {
  private static instance: APIProtection;
  private apiKey: string;
  private validDomains: string[];

  private constructor() {
    this.apiKey = import.meta.env.VITE_APP_KEY;
    this.validDomains = ['loonarr.studio', 'app.loonarr.studio'];
  }

  static getInstance(): APIProtection {
    if (!APIProtection.instance) {
      APIProtection.instance = new APIProtection();
    }
    return APIProtection.instance;
  }

  validateRequest(domain: string, timestamp: number, signature: string): boolean {
    // Validate domain
    if (!this.validDomains.includes(domain)) {
      return false;
    }

    // Check timestamp (within 5 minutes)
    const now = Date.now();
    if (Math.abs(now - timestamp) > 300000) {
      return false;
    }

    // Validate signature
    const expectedSignature = this.generateSignature(domain, timestamp);
    return signature === expectedSignature;
  }

  private generateSignature(domain: string, timestamp: number): string {
    const data = `${domain}:${timestamp}:${this.apiKey}`;
    return createHash('sha256').update(data).digest('hex');
  }
} 