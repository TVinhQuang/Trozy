type Service = { id: string; [key: string]: any };
type BillingScope = {
  propertyId?: string; roomId: string; contractId?: string; period: string;
  occupants: number; vehicleCount: number;
};
export function serviceRateForPeriod(service: Service, period: string): number | null;
export function servicePriceForPeriod(service: Service, period: string): { effectiveFrom: string; rate: number } | null;
export function vehicleAppliesInPeriod(vehicle: Service, period: string): boolean;
export function nextBillingPeriod(day: string): string;
export function defaultServiceItems(services: Service[], scope: BillingScope): {
  serviceId: string; name: string; unit: string; quantity: number; rate: number;
}[];
