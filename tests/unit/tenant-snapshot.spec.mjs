import {it, expect, vi} from 'vitest';
import {openStore} from '../../src/backend/db.mjs';
import {seedDemo} from '../../src/backend/seed.mjs';
import {dataFor, visible} from '../../src/backend/domain.mjs';

it('reads contracts once per snapshot and re-evaluates occupancy on the next request', () => {
  const s=openStore(':memory:');
  try {
    seedDemo(s);
    const user=s.db.prepare('SELECT * FROM users WHERE id=?').get('user_tenant');
    const list=vi.spyOn(s,'list');
    const scoped=vi.spyOn(s,'listForTenant');
    const snapshot=dataFor(s,user);
    expect(scoped.mock.calls.filter(([key])=>key==='contracts')).toEqual([['contracts',user.landlord_id,user.tenant_id]]);
    expect(list.mock.calls.some(([key])=>['contracts','invoices','tenants','rooms'].includes(key))).toBe(false);
    expect(snapshot.rooms.map(r=>r.id)).toEqual(['room_101']);
    for(const key of ['rooms','contracts','readings','documents','invoices','notifications','services','issues']){
      const ids=s.list(key,user.landlord_id).filter(row=>visible(s,user,key,row)).map(row=>row.id);
      expect(snapshot[key].map(row=>row.id)).toEqual(ids);
    }
    s.put('contracts',{...s.get('contracts','contract_01'),status:'ended'});
    s.put('rooms',{...s.get('rooms','room_101'),status:'vacant'});
    const after=dataFor(s,user);
    expect(after.rooms).toHaveLength(0);
    expect(after.services).toHaveLength(0);
    expect(after.invoices.length).toBeGreaterThan(0);
    expect(after.invoices.every(row=>row.tenantId===user.tenant_id)).toBe(true);
  }finally{s.close();}
});
