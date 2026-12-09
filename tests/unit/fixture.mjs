// The same synthetic tenancy is rebuilt for every case. Only the storage port
// is substituted. Prices, transitions, and permissions come from production.
export const owner = { id: 'owner', name: 'Chủ thử', role: 'landlord' };
export const renter = { id: 'user101', role: 'tenant', name: 'An', landlord_id: owner.id, tenant_id: 't1' };
export const scope = { ownerId: owner.id, propertyId: 'p1', roomId: 'r1', tenantId: 't1' };
export const billing = { roomId: 'r1', period: '2026-11' };

export function fixture() {
  let records = new Map();
  function table(name) {
    if (!records.has(name)) records.set(name, new Map());
    return records.get(name);
  }
  const store = {
    get: (name, id) => structuredClone(table(name).get(id)),
    list: (name, ownerId) => structuredClone([...table(name).values()].filter(row => !ownerId || row.ownerId === ownerId)),
    put(name, row) {
      table(name).set(row.id, structuredClone(row));
      return structuredClone(row);
    },
    remove: (name, id) => table(name).delete(id),
    changeFields: () => [],
    transaction(fn) {
      const before = structuredClone(records);
      try { return fn(); } catch (error) { records = before; throw error; }
    },
    attempt(fn) { return store.transaction(fn); },
    preview(fn) {
      const before = structuredClone(records);
      try { return fn(); } finally { records = before; }
    },
    fileInfo: id => store.get('files', id),
    account: id => [owner, renter].find(user => user.id === id),
  };
  store.put('properties', { id: 'p1', ownerId: owner.id, name: 'An Nhiên' });
  store.put('rooms', { id: 'r1', propertyId: 'p1', ownerId: owner.id, code: '101', status: 'occupied' });
  store.put('tenants', { ...scope, id: 't1', userId: renter.id, name: 'An', status: 'active' });
  store.put('contracts', { ...scope, id: 'c1', status: 'active', rent: 3500000, deposit: 3500000,
    version: 1, startDate: '2026-01-01', endDate: '2026-12-31' });
  store.put('readings', { ...scope, id: 'm1', period: billing.period, confirmed: true,
    electricOld: 1442, electricNew: 1522, waterOld: 126, waterNew: 132 });
  return store;
}

export function revise(store, collection, id, changes) {
  store.put(collection, { ...store.get(collection, id), ...changes });
}
