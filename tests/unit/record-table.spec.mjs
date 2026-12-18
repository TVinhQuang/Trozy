import { it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { DataTable } from '../../src/frontend/ui.tsx';

const columns = [{key:'code',label:'Mã phòng'}, {key:'tenant',label:'Người thuê'}, {key:'actions',label:'',render:()=>createElement('button',null,'Xem')}];
const render = rows => new JSDOM(renderToStaticMarkup(createElement(DataTable, {columns, rows}))).window.document;
it('preserves column labels, missing values and actions when rows stack on phones', () => {
  const doc = render([{id:'r1',code:'PH-1234567890'.repeat(6)}]);
  expect([...doc.querySelectorAll('td')].map(el=>el.dataset.label)).toEqual(['Mã phòng','Người thuê','']);
  expect(doc.querySelectorAll('th[scope=col]')).toHaveLength(3);
  expect(doc.querySelectorAll('td')[1].textContent).toContain('—');
  expect(doc.querySelectorAll('td button')).toHaveLength(1);
  expect(render([]).querySelector('td[colspan="3"]').textContent).toContain('Chưa có dữ liệu');
});
