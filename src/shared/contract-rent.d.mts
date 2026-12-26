export function periodRent(contract: Record<string, any>, period: string): number | null;
export function rentBasis(contract: Record<string, any>, period: string): string;
export function draftRentReview(contract: Record<string, any> | undefined, period: string, draft: Record<string, any> | undefined, rent: number | string): {basis:string; expected:number|null} | null;
export function afterCheckout(contract: Record<string, any>, period: string): boolean;
