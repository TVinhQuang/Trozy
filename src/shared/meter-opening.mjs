// Old records may have two accepted move-ins but only the later one cached
// on the lease. The first acceptance remains authoritative for this stay.
export function roomOpening(contracts, handovers, roomId, period) {
  let opening;
  for (const c of contracts) {
    if (c.roomId!==roomId || !c.openingReadings) continue;
    let candidate=c.openingReadings;
    const accepted=handovers.filter(h=>h.contractId===c.id && h.roomId===roomId &&
      h.type==='move_in' && h.status==='confirmed' && h.tenantAcceptedAt &&
      (!c.currentRoomFrom || h.date>=c.currentRoomFrom));
    if (accepted.length>1) {
      const first=accepted.sort((a,b)=>a.tenantAcceptedAt.localeCompare(b.tenantAcceptedAt)||a.date.localeCompare(b.date))[0];
      candidate={date:first.date,electric:first.electricReading,water:first.waterReading};
    }
    if (candidate.date.slice(0,7)<=period && (!c.currentRoomFrom || candidate.date>=c.currentRoomFrom) &&
      (!opening || candidate.date>opening.date)) opening=candidate;
  }
  return opening;
}
