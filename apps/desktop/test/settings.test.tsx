// @vitest-environment jsdom
import { cleanup,fireEvent,render,screen } from '@testing-library/react';
import { afterEach,beforeAll,expect,it,vi } from 'vitest';
import { R3Client } from '../src/renderer/r3-client.js';
import { Settings } from '../src/renderer/components/settings.js';
import { provider } from './ui-fixtures.js';
beforeAll(()=>{HTMLDialogElement.prototype.showModal=function(){this.open=true;};HTMLDialogElement.prototype.close=function(){this.open=false;};});afterEach(cleanup);
it('offers a direct return to the active run after backend rejects busy provider settings',async()=>{
  const client=new R3Client({invoke:vi.fn(),onUpdate:()=>()=>undefined});vi.spyOn(client,'call').mockResolvedValueOnce(provider).mockRejectedValueOnce(new Error('R3_PROJECT_BUSY: Probíhá běh.'));const returnToRun=vi.fn();render(<Settings client={client} close={()=>undefined} changed={()=>undefined} returnToRun={returnToRun}/>);
  fireEvent.click(await screen.findByRole('button',{name:'Odstranit klíč'}));fireEvent.click(await screen.findByRole('button',{name:'Přejít k aktivnímu běhu'}));expect(returnToRun).toHaveBeenCalledTimes(1);
});

it('explains initial loading and permits recovery after settings fail to load',async()=>{
  const client=new R3Client({invoke:vi.fn(),onUpdate:()=>()=>undefined});
  const call=vi.spyOn(client,'call').mockRejectedValueOnce(new Error('offline')).mockResolvedValue(provider);
  render(<Settings client={client} close={()=>undefined} changed={()=>undefined} returnToRun={()=>undefined}/>);
  expect(screen.getByRole('status').textContent).toBe('Načítání nastavení…');
  fireEvent.click(await screen.findByRole('button',{name:'Zkusit načíst nastavení znovu'}));
  await screen.findByRole('combobox',{name:'Režim modelu'});
  expect(screen.queryByRole('alert')).toBeNull();
  expect(call).toHaveBeenCalledTimes(2);
});

it('keeps a partial step limit editable and saves only on confirmation',async()=>{
 const client=new R3Client({invoke:vi.fn(),onUpdate:()=>()=>undefined});const call=vi.spyOn(client,'call').mockResolvedValue(provider);
 render(<Settings client={client} close={()=>undefined} changed={()=>undefined} returnToRun={()=>undefined}/>);
 const input=await screen.findByRole('spinbutton',{name:'Limit kroků'});
 fireEvent.change(input,{target:{value:''}});fireEvent.change(input,{target:{value:'24'}});
 expect(call).toHaveBeenCalledTimes(1);fireEvent.click(screen.getByRole('button',{name:'Uložit limit'}));
 expect(call).toHaveBeenCalledWith('settings.select',{mode:provider.mode,maxSteps:24});
});
