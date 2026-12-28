// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {createElement as h} from 'react';
import {LiveNotices,freshNotices,noticePage} from '../../src/frontend/live-notices.tsx';

const tenant={id:'t',role:'tenant'},landlord={id:'o',role:'landlord'};
const row=(id,second,more={})=>({id,title:'Tin '+id,body:'Nội dung '+id,createdAt:`2026-12-28T05:00:0${second}.000Z`,readBy:[],...more});
const ids=(rows,user,since='')=>freshNotices(rows,user,since).map(item=>item.id);
afterEach(()=>{cleanup();vi.useRealTimers();});

it('chỉ báo việc do bên kia vừa làm',()=>{
  const rows=[row('cu',1),row('moi',3,{actorId:'o'}),row('da-doc',4,{readBy:['t','o']}),row('nhac',5,{automatic:true})];
  expect(ids(rows,tenant,'2026-12-28T05:00:02.000Z')).toEqual(['moi']);
  // The landlord keeps a copy of what went to a tenant, but caused it.
  expect(ids(rows,landlord,'2026-12-28T05:00:02.000Z')).toEqual([]);
  expect(ids([row('gui',3,{createdBy:'o'}),row('anh',3,{tenantId:'x'})],landlord)).toEqual([]);
  expect(ids([row('rieng',3,{recipientUserId:'o',actorId:'t'}),row('dat-lich',2,{tenantId:'x',actorId:'t'})],landlord)).toEqual(['rieng','dat-lich']);
  expect(ids([row('cua-nguoi-khac',3,{recipientUserId:'o'})],tenant)).toEqual([]);
});

it('hiện ngay khi có tin mới và tự tắt sau 7 giây',()=>{
  vi.useFakeTimers();const onOpen=vi.fn(),old=[row('cu',1)];
  const view=render(h(LiveNotices,{user:tenant,notices:old,onOpen}));
  expect(screen.queryByText('Tin cu')).toBeNull();
  view.rerender(h(LiveNotices,{user:tenant,notices:[...old,row('a',2)],onOpen}));
  expect(screen.getByRole('status').textContent).toContain('Tin a');
  act(()=>vi.advanceTimersByTime(3000));
  view.rerender(h(LiveNotices,{user:tenant,notices:[...old,row('a',2),row('b',3)],onOpen}));
  act(()=>vi.advanceTimersByTime(3999));expect(screen.getByText('Tin a')).toBeTruthy();
  act(()=>vi.advanceTimersByTime(1));expect(screen.queryByText('Tin a')).toBeNull();expect(screen.getByText('Tin b')).toBeTruthy();
  act(()=>vi.advanceTimersByTime(3000));expect(screen.queryByText('Tin b')).toBeNull();
  // The same data arriving again must not bring them back.
  view.rerender(h(LiveNotices,{user:tenant,notices:[...old,row('a',2),row('b',3)],onOpen}));
  expect(screen.getByRole('status').textContent).toBe('');
});

it('không báo lại tin cũ khi đăng nhập, và báo tin đầu tiên của tài khoản chưa có tin nào',()=>{
  const view=render(h(LiveNotices,{user:tenant,notices:[],onOpen:()=>{}}));
  view.rerender(h(LiveNotices,{user:tenant,notices:[row('dau',1)],onOpen:()=>{}}));
  expect(screen.getByText('Tin dau')).toBeTruthy();
});

it('giữ tối đa ba tin mới nhất, đóng được từng tin và mở đúng trang',()=>{
  const onOpen=vi.fn(),view=render(h(LiveNotices,{user:tenant,notices:[],onOpen}));
  view.rerender(h(LiveNotices,{user:tenant,notices:[1,2,3,4].map(n=>row('n'+n,n)),onOpen}));
  expect(screen.getAllByRole('article').map(item=>item.querySelector('strong').textContent)).toEqual(['Tin n4','Tin n3','Tin n2']);
  fireEvent.click(screen.getByRole('button',{name:'Đóng thông báo Tin n4'}));expect(onOpen).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByRole('button',{name:'Xem'})[0]);
  expect(onOpen.mock.calls[0][0].id).toBe('n3');expect(screen.getAllByRole('article')).toHaveLength(1);
  expect([{ticketId:'k',kind:'support'},{meterSubmissionId:'m'},{kind:'invoice'},{issueId:'i'},{kind:'contract'}].map(noticePage))
    .toEqual([['tickets','k'],['readings'],['invoices'],['issues','i'],['notifications']]);
});
