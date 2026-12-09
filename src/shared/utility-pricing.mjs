export const defaultUtilityRates = Object.freeze({
  electricMethod: 'meter', waterMethod: 'meter', electricRate: 3500, waterRate: 15000,
  electricPersonRate: 0, waterPersonRate: 0, electricFixedFee: 0, waterFixedFee: 0,
});

export function utilityRatesForPeriod(settings, period) {
  let selected;
  let latest = '';
  for (const entry of [...(settings?.rateHistory || []), ...(settings ? [settings] : [])]) {
    const from = entry.effectiveFrom || '0001-01-01';
    if (from.slice(0, 7) <= period && from >= latest) {
      selected = entry;
      latest = from;
    }
  }
  return Object.fromEntries(Object.entries(defaultUtilityRates).map(([key, fallback]) =>
    [key, selected?.[key] ?? fallback]));
}
