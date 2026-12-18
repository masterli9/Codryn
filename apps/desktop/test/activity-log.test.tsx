// @vitest-environment jsdom
import {render,screen,cleanup} from '@testing-library/react';
import {afterEach,it,expect} from 'vitest';
import {ActivityLog} from '../src/renderer/components/activity-log.js';
import {activity} from './ui-fixtures.js';
afterEach(cleanup);
it('groups adjacent identical events without dropping audit identities or details',()=>{
const items=[{...activity(1),summary:'Událost běhu',details:[{label:'Důkaz',value:'první'}]},{...activity(2),summary:'Událost běhu'},{...activity(3),summary:'Ověřeno'},{...activity(4),summary:'Událost běhu'}];
const {container}=render(<ActivityLog items={items}/>);
expect(container.querySelectorAll('.audit-group')).toHaveLength(1);
expect(container.querySelectorAll('.audit-event')).toHaveLength(4);
expect(screen.getByText('Důkaz: první')).toBeTruthy();expect(container.querySelector('time')?.title).toBe(items[0]?.occurredAt);
});

it('summarizes repeated event kinds while retaining every event in the audit',()=>{
 const items=Array.from({length:14},(_,index)=>({...activity(index+1),summary:'Přijat nástroj',type:'tool_call.received',details:[{label:'toolId',value:'file.read'}]}));
 const {container}=render(<ActivityLog items={items}/>);
 expect(container.querySelectorAll('.activity-highlights li')).toHaveLength(1);
 expect(screen.getByText('Přijat nástroj · 14×')).toBeTruthy();
 expect(container.querySelectorAll('.audit-event')).toHaveLength(14);
});
