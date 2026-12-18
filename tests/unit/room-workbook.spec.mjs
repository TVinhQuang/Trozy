import {it,expect} from 'vitest';
import {createRoomWorkbook} from '../../src/frontend/room-export.ts';

const row={
  propertyName:'Nhà A',code:'001',floor:1,area:28.5,capacity:2,status:'occupied',
  listedRent:3100000,contractRent:3000000,heldDeposit:2000000,reservationDeposit:400000,
  roomDebt:120000,overdueDebt:60000,tenantNames:['An','Bình'],tenantCount:2,
  contractStart:'2024-02-29',contractEnd:'2026-02-29',contractState:'Đang thuê',
  electricReading:0,waterReading:null,openIssues:2,amenities:'Bếp',description:'=3+3',
  identityNumber:'DO-NOT-EXPORT',
};

it('UC14 · giữ số phòng, tách tiền cọc, không biến ghi chú thành công thức',async()=>{
  const file=await createRoomWorkbook([row],{scopeLabel:'Nhà A · đang thuê',exportedAt:new Date('2026-12-13T01:00Z')});
  const sheet=file.worksheets[0];
  expect(sheet.getCell('B2').value).toBe('001');
  expect(sheet.getRow(2).values.slice(9,16)).toEqual([2000000,400000,2400000,120000,60000,'An; Bình',2]);
  expect(sheet.getCell('P2').value.toISOString()).toBe('2024-02-29T00:00:00.000Z');
  expect(sheet.getCell('Q2').value).toBeNull();
  expect(sheet.getCell('T2').value).toBe(0);
  expect(sheet.getCell('U2').value).toBeNull();
  expect(sheet.getCell('X2').value).toBe('=3+3');
  expect(sheet.getCell('X2').formula).toBeUndefined();
  expect(sheet.getRow(2).values).not.toContain(row.identityNumber);
  expect(file.worksheets[1].getCell('B2').value).toBe('Nhà A · đang thuê');
  expect(file.worksheets[1].getCell('B4').value).toBe(1);
});
it('UC14 · bộ lọc rỗng vẫn giữ tiêu đề và số lượng 0',async()=>{
  const file=await createRoomWorkbook([]);
  expect(file.worksheets[0].autoFilter.to).toEqual({row:1,column:24});
  expect(file.worksheets[1].getCell('B4').value).toBe(0);
});
it('UC14 · giới hạn chiều cao và giữ nguyên nội dung rất dài',async()=>{
  const description='Sàn cần sửa\n'.repeat(100);
  const file=await createRoomWorkbook([{...row,description,contractStart:null,contractEnd:'12/12/26',status:'unknown'}]);
  const sheet=file.worksheets[0];
  expect(sheet.getRow(2).height).toBeLessThanOrEqual(409);
  expect(sheet.getCell('X2').value).toBe(description);
  expect(sheet.getCell('F2').value).toBe('unknown');
  expect(sheet.getCell('Q2').value).toBeNull();
});
