import { beforeEach, describe, expect, it } from 'vitest';
import { createRecord, performAction, updateRecord } from '../../src/backend/domain.mjs';
import { fixture, owner, revise, scope } from './fixture.mjs';
import { meterConsumption } from '../../src/shared/meter-consumption.mjs';

describe('Thay đồng hồ trong kỳ đang ghi chỉ số', () => {
  let store, original;
  const date = '2026-11-15';
  beforeEach(() => {
    store = fixture();
    original = createRecord(store,owner,'meters',{propertyId:'p1',roomId:'r1',utility:'electric',code:'D01',initialReading:1442,installedAt:'2026-10-01'});
    revise(store,'readings','m1',{confirmed:false,reviewedUtilities:['electric','water'],
      meterSubmissionIds:{electric:'old-photo',water:'water-photo'}});
    store.put('meterSubmissions',{...scope,id:'old-photo',utility:'electric',period:'2026-11',status:'approved',version:2});
  });
  function replace(id, extra={}) {
    return performAction(store,owner,'meter-replace',{id,newCode:'D02',finalReading:1500,initialReading:5,effectiveDate:date,...extra});
  }
  it('Thay hai lần trong một kỳ bảo toàn từng đoạn tiêu thụ và chỉ vô hiệu ảnh của đồng hồ cũ', () => {
    const first = replace(original.id);
    expect(first.old).toMatchObject({status:'replaced',replacedBy:first.replacement.id});
    expect(store.get('meterSubmissions','old-photo')).toMatchObject({status:'rejected',priorStatus:'approved',version:3});
    const second = replace(first.replacement.id,{newCode:'D03',finalReading:25,initialReading:2,effectiveDate:'2026-11-20'});
    expect(second.replacement.replacementSegments.map(s => [s.oldOpening,s.oldClosing,s.newOpening])).toEqual([[1442,1500,5],[5,25,2]]);
    const reading = updateRecord(store,owner,'readings','m1',{electricNew:12});
    expect(reading).toMatchObject({electricOld:2,electricNew:12,waterNew:132,reviewedUtilities:['water'],meterSubmissionIds:{water:'water-photo'}});
    expect(meterConsumption(reading,'electric')).toBe(88);
    expect(store.list('meters').filter(row => row.status==='active').map(row => row.id)).toEqual([second.replacement.id]);
  });
  it('Kỳ sau đã chốt hoặc số tháo thấp hơn số đầu đều giữ nguyên đồng hồ cũ', () => {
    store.put('readings',{...scope,id:'later',period:'2026-12',confirmed:true});
    expect(() => replace(original.id)).toThrow(/Kỳ sau/);
    store.remove('readings','later');
    expect(() => replace(original.id,{finalReading:1441})).toThrow(/nhỏ hơn/);
    expect(store.list('meters')).toEqual([original]);
    expect(store.get('meterSubmissions','old-photo').status).toBe('approved');
  });
});
