import {it,expect,vi} from 'vitest';
import {DraftRepository} from '../src/renderer/draft-repository.js';
import type {R3Draft,R3DraftView} from '@codryn/shared';
it('serializes saves and deletion and returns the newest draft on remount',async()=>{
 let finish:(value:R3DraftView)=>void=()=>undefined;
 const load=vi.fn(()=>new Promise<R3DraftView>(resolve=>{finish=resolve;})),save=vi.fn(async(_chat:string,draft:R3Draft|null,revision:number)=>({revision:revision+1,draft}));
 const repository=new DraftRepository({load,save}),a={text:'A',references:[]},b={text:'B',references:[]};
 const first=repository.save('chat',a),clear=repository.save('chat',null),second=repository.save('chat',b);
 expect(save).not.toHaveBeenCalled();finish({revision:4,draft:null});await Promise.all([first,clear,second]);
 expect(save.mock.calls.map(call=>call[2])).toEqual([4,5,6]);expect((await repository.load('chat')).draft).toEqual(b);
});
