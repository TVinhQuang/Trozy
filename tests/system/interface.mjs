import {scenario,run} from './harness.mjs';
import assert from 'node:assert/strict';
const groups={
  tenants:[15,'Chi tiết','Lưu trú / chuyển phòng','Thêm mới','Chỉnh sửa Nguyễn Hoàng Nam'],
  transactions:[42,'Thêm giao dịch'],properties:[8,'Xem cơ sở','Thêm mới','Chỉnh sửa Nhà trọ An Nhiên','Lưu trữ','Xóa'],
  invoices:[33,'Chi tiết','Lập hóa đơn','Tạo hóa đơn theo kỳ','Ghi thu'],
  contracts:[21,'Chi tiết','Gia hạn / lập phụ lục','Thêm mới'],
  services:[30,'Phạm vi áp dụng','Chỉnh sửa Internet','Thêm khoản','Thêm mới'],
  vehicles:[60,'Thêm mới','Ngừng gửi xe'],amenities:[61,'Đặt lịch','Thêm mới'],handovers:[50,'Xem biên bản','Thêm mới'],
  issues:[47,'Chi tiết'],notifications:[53,'Gửi thông báo'],documents:[58,'Xem','Tạo mẫu','Thêm tài liệu','Sửa','Xóa'],
  assets:[49,'Lịch sử','Ảnh','Chỉnh sửa Máy lạnh Daikin 1 HP','Thêm mới'],deposits:[40,'Ghi nhận cọc']
};
const tenants={invoices:[34,'Chi tiết'],contracts:[24,'Chi tiết'],vehicles:groups.vehicles,amenities:[61,'Đặt lịch'],
  handovers:[50,'Xem biên bản'],issues:[45,'Chi tiết','Gửi yêu cầu sửa chữa'],documents:[59,'Xem'],assets:[49,'Lịch sử']};
const button=(p,name)=>p.getByRole('button',{name,exact:true}).first();
const dialog=p=>p.getByRole('dialog').last();
for(const role of ['chu','thue']){
 for(const [route,[uc,...actions]] of Object.entries(role==='chu'?groups:tenants)){
  scenario(uc,'Mở và hủy biểu mẫu '+route+' · '+role,async({page,call})=>{
    const p=await page(role,route,role==='chu'?1440:390);
    const count=async()=> (await call('bootstrap',undefined,role)).data[route].length;
    const before=await count();
    for(const name of actions){
      await button(p.locator('#main-content'),name).click();
      await dialog(p).waitFor();
      assert.equal(await dialog(p).getAttribute('aria-modal'),'true');
      assert.ok((await dialog(p).getByRole('heading').first().innerText()).trim());
      for(const el of await dialog(p).locator('input:not([type=file]):not([type=hidden]),textarea,select').all()){
        if(!await el.isVisible()||!await el.isEditable())continue;
        const type=await el.evaluate(x=>x.type);
        if(['text','textarea','search','email','tel'].includes(type))await el.fill('Đối chiếu bản nháp');
        if(type==='number')await el.fill('42');
        if(type==='month')await el.fill('2026-11');
        if(type==='date')await el.fill('2026-11-15');
      }
      await p.keyboard.press('Escape');
      await dialog(p).waitFor({state:'hidden'});
    }
    assert.equal(await count(),before);
  });
 }
}
for(const [route,uc] of Object.entries({settings:65,profile:6,insights:69,notifications:55,readings:27,rooms:14,tickets:57,payments:37,dashboard:10,reports:62,assistant:72})){
 for(const role of ['chu','thue']){
  if(role==='thue'&&['rooms','reports','settings'].includes(route))continue;
  scenario(uc,'Phạm vi và bộ lọc '+route+' '+role,async({page})=>{
    const p=await page(role,route,role==='chu'?1440:390);
    const main=p.locator('#main-content');
    assert.ok((await main.locator('h1').first().innerText()).length);
    if(role==='thue')assert.ok(!(await main.innerText()).includes('Trần Thu Hà'));
    const tabs={settings:['Nhắc lịch','Dữ liệu','Lịch sử hoạt động','Nhật ký truy cập','Điện nước & hóa đơn'],insights:['Nước','Điện']};
    for(const name of tabs[route]||[]){
      const tab=button(main,name);
      await tab.click();
      assert.match(await tab.getAttribute('class'),/active/);
    }
    for(const input of await main.locator('input[type=search],input[placeholder*="Tìm"]').all()){
      if(!await input.isVisible())continue;
      await input.fill('Không-khớp-QA');
      assert.equal(await input.inputValue(),'Không-khớp-QA');await input.clear();
    }
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  });
 }
}
for(const role of ['chu','thue']){
 for(const width of [320,390,1440]){
  scenario(34,'Nội dung dài '+role+' '+width,async({page,store})=>{
    for(const [k,id,fields] of [['rooms','room_101',{code:'AA-1234567890-QA'}],['tenants','tenant_01',{name:'Nguyễn Hoàng '+ 'M'.repeat(70)}]]){
      store.put(k,{...store.get(k,id),...fields});
    }
    const p=await page(role,'invoices',width);
    await p.locator('.bill-list tbody tr').first().waitFor();
    const sizes=await p.locator('.bill-list .table-scroll').evaluate(el=>[document.documentElement.scrollWidth-innerWidth,el.scrollWidth-el.clientWidth]);
    assert.deepEqual(sizes,[0,0]);
  });
 }
}
scenario(62,'In báo cáo dọc giữ đủ bảy cột và không tạo vùng cuộn',async({page})=>{
  const p=await page('chu','reports',740);
  await p.emulateMedia({media:'print'});
  const region=p.locator('.report-print .table-scroll');
  await region.locator('tbody tr').first().waitFor();
  const sizes=await region.evaluate(el=>{
    const bounds=el.getBoundingClientRect();
    const cells=[...el.querySelectorAll('tr:first-child th,td')];
    return {
      columns:el.querySelectorAll('thead th').length,
      overflow:el.scrollWidth-el.clientWidth,
      clipped:cells.filter(c=>c.getBoundingClientRect().right>bounds.right+1||c.scrollWidth>c.clientWidth+1).length,
    };
  });
  assert.deepEqual(sizes,{columns:7,overflow:0,clipped:0});
});
await run('interface');
