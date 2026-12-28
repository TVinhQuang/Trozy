// @vitest-environment jsdom
import { createElement as h } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { AppContext } from '../../src/frontend/context.tsx';
import { PastStays } from '../../src/frontend/tenant-link.tsx';

afterEach(cleanup);
const mount=()=>render(h(AppContext.Provider,{value:{user:{id:'u1',role:'tenant'}}},h(PastStays)));
const reply=(body,status=200)=>vi.stubGlobal('fetch',vi.fn(async()=>Response.json(body,{status})));

it('UC18 · hiện nơi từng ở và thời gian sau khi tài khoản đã tách',async()=>{
  reply({status:null,stays:[{id:'s1',landlordName:'Cô Lan',propertyName:'Nhà An Nhiên',roomCode:'101',startDate:'2026-01-01',endDate:'2026-10-31'}]});
  mount();
  await waitFor(()=>expect(screen.getByText('Nhà An Nhiên · Phòng 101')).toBeTruthy());
  expect(screen.getByText('Chủ trọ Cô Lan · 1/1/2026 – 31/10/2026')).toBeTruthy();
});

it('UC18 · không hiện thẻ trống cho người chưa từng ở đâu và báo lỗi khi không tải được',async()=>{
  reply({status:null,stays:[]});
  const {container,unmount}=mount();
  await waitFor(()=>expect(fetch).toHaveBeenCalled());
  expect(container.textContent).toBe('');
  unmount();
  reply({error:'Máy chủ đang bận.'},503);
  mount();
  await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('Máy chủ đang bận.'));
});
