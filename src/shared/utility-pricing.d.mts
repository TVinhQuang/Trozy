type UtilityRates = Record<string, string | number>;
export const defaultUtilityRates: Readonly<UtilityRates>;
export function utilityRatesForPeriod(settings: Record<string, any> | undefined, period: string): UtilityRates;
