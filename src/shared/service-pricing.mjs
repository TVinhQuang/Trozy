/** Select the last price effective in the billing month. An undated legacy
 * price applies from the beginning. A zero price is an active, free service. */
export function servicePriceForPeriod(service, period) {
  let latest = null;
  for (const entry of [...(service.rateHistory || []), service]) {
    const date = entry.effectiveFrom || '0001-01-01';
    if (date.slice(0, 7) <= period && (!latest || date >= latest.effectiveFrom)) {
      latest = { effectiveFrom: date, rate: Number(entry.rate ?? service.rate) };
    }
  }
  return latest;
}

export function serviceRateForPeriod(service, period) {
  return servicePriceForPeriod(service, period)?.rate ?? null;
}

export function vehicleAppliesInPeriod(vehicle, period) {
  return vehicle.status === 'active' && (!vehicle.billingFrom || vehicle.billingFrom <= period)
    && (!vehicle.discontinuedFrom || period < vehicle.discontinuedFrom);
}

export function nextBillingPeriod(day) {
  const [year, month] = day.split('-').map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
}

export function defaultServiceItems(services, { propertyId, roomId, contractId, period, occupants, vehicleCount }) {
  const lines = [];
  for (const service of services) {
    if (service.propertyId !== propertyId || !service.active ||
        (service.discontinuedAt && service.discontinuedAt.slice(0, 7) <= period) ||
        (service.roomIds?.length && !service.roomIds.includes(roomId)) ||
        (service.contractIds?.length && !service.contractIds.includes(contractId))) continue;
    const rate = serviceRateForPeriod(service, period);
    if (rate === null) continue;
    const quantities = { person: occupants, vehicle: vehicleCount, usage: 0 };
    lines.push({ serviceId: service.id, name: service.name, unit: service.unit,
      quantity: quantities[service.unit] ?? 1, rate });
  }
  return lines;
}
