import {afterEach,expect,it,vi} from 'vitest';
import {statePayPeople,schoolStatePayContent,districtStatePayContent,statePrincipalPayPanel,stateDistrictPayPanel} from './statePay';
const source={label:'Official individual records',url:'https://example.gov/data',period:'2025 calendar year',year:2025,notes:'Names not published.'};
const person={name:'Example, Person',title:'Principal',department:'Example School',pay:100000,benefits:20000,payLabel:'Reported wages',benefitLabel:'Retirement + health',source:'s',sourceRow:1,schoolId:'N060000100001'};
const data={stateName:'California',years:[2024,2025],sources:{s:source},coverageNote:'Individual records only.',schoolDistricts:{N060000100001:'d'},districts:{d:{name:'Example District',history:{2025:{principals:[person],leaders:[{...person,title:'Superintendent',schoolId:null}]},2024:{principals:[{...person,pay:80000}],leaders:[]}}}}};
afterEach(()=>vi.unstubAllGlobals());
it('keeps missing benefits and combined pay missing, and labels anonymous individual records',()=>{
 expect(statePayPeople([person],data.sources)).toContain('$120,000');
 const missing=statePayPeople([{...person,benefits:null}],data.sources);
 expect(missing).toContain('Pay + benefits</dt><dd>Not reported');
 expect(statePayPeople([{...person,name:null}],data.sources)).toContain('Employee name not published');
 expect(statePayPeople([{...person,name:'<img src=x onerror=alert(1)>'}],data.sources)).not.toContain('<img');
 expect(statePayPeople([{...person,pay:0,benefits:0}],data.sources)).toContain('Pay + benefits</dt><dd>$0');
});
it('does not attach an unassigned district principal to a school or invent an unavailable record',()=>{
 expect(schoolStatePayContent(data,'N060000100001',2025)).toContain('Example, Person');
 const gap=schoolStatePayContent(data,'N060000100002',2025);
 expect(gap).toContain('No individual principal pay record is linked');
 expect(gap).not.toContain('Example, Person');
 expect(districtStatePayContent(data,'missing',2025,'leaders')).toContain('Choose a district');
 const unassigned={...data,districts:{d:{...data.districts.d,history:{2025:{principals:[{...person,schoolId:null}],leaders:[]}}}}};
 expect(schoolStatePayContent(unassigned,'N060000100001',2025)).not.toContain('Example, Person');
 expect(statePrincipalPayPanel({id:'610177',county:'17031'})).toBe('');
 expect(statePrincipalPayPanel({id:'N060000100001',county:'06037'})).toContain('Principal pay year');
 expect(stateDistrictPayPanel('TX')).toContain('District leadership pay year');
});
it('searches individual records and paginates without averaging or combining people',()=>{
 const records=Array.from({length:55},(_,i)=>({...person,name:'Person '+i,sourceRow:i+1}));
 const many={...data,districts:{d:{name:'Example District',history:{2025:{principals:records,leaders:[]}}}}};
 expect(districtStatePayContent(many,'d',2025,'principals')).toContain('Showing 50');
 expect(districtStatePayContent(many,'d',2025,'principals')).toContain('Show 50 more');
 const filtered=districtStatePayContent(many,'d',2025,'principals','Person 54');
 expect(filtered).toContain('Person 54');
 expect(filtered).not.toContain('Person 53');
 expect(districtStatePayContent(many,'d',2025,'principals','absent')).toContain('No matching people');
});
function section(){
 const year={value:'',innerHTML:'',disabled:true};const district={value:'d',innerHTML:'',disabled:true};
 const kind={value:'principals'},search={value:''},content={innerHTML:''},coverage={textContent:''};
 const controls={'.pay-year':year,'.pay-district':district,'.pay-kind':kind,'.pay-search':search,'.pay-data':content,'.pay-coverage':coverage};
 return {year,district,kind,search,content,coverage,dataset:{state:'ca',school:'N060000100001',mode:'district',limit:'50'},isConnected:true,querySelector:key=>controls[key]};
}
it('loads once and switches the reporting year without changing another pay section',async()=>{
 vi.resetModules();const {hydrateStatePay,changeStatePay}=await import('./statePay');
 const fetcher=vi.fn(async()=>new Response(JSON.stringify(data)));vi.stubGlobal('fetch',fetcher);
 const a=section(),b=section();await hydrateStatePay({querySelectorAll:()=>[a,b]});
 expect(a.year.value).toBe('2025');expect(a.content.innerHTML).toContain('$100,000');
 const other=b.content.innerHTML;a.year.value='2024';
 await changeStatePay({target:{matches:()=>true,closest:()=>a}});
 expect(a.content.innerHTML).toContain('$80,000');expect(b.content.innerHTML).toBe(other);
 expect(fetcher).toHaveBeenCalledTimes(1);
});
it('shows an explicit Florida gap and disables the year selector rather than adding averages',async()=>{
 vi.resetModules();const {hydrateStatePay}=await import('./statePay');
 const gap={...data,years:[],sources:{coverage:{label:'FDOE coverage',url:'https://fldoe.org/',notes:'Averages excluded.'}},districts:{d:{name:'Example District',history:{}}}};
 vi.stubGlobal('fetch',async()=>new Response(JSON.stringify(gap)));
 const s=section();s.dataset.state='fl';await hydrateStatePay({querySelectorAll:()=>[s]});
 expect(s.year.disabled).toBe(true);expect(s.year.innerHTML).toContain('No individual records');
 expect(s.content.innerHTML).toContain('No individual');expect(s.content.innerHTML).not.toContain('$100,000');
});
it('retries a failed source and ignores detached views',async()=>{
 vi.resetModules();const {hydrateStatePay}=await import('./statePay');
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(new Response('',{status:503}))
 .mockResolvedValue(new Response(JSON.stringify(data))));
 const s=section();await hydrateStatePay({querySelectorAll:()=>[s]});expect(s.coverage.textContent).toContain('could not be loaded');
 const detached=section();detached.isConnected=false;await hydrateStatePay({querySelectorAll:()=>[s,detached]});
 expect(s.content.innerHTML).toContain('$100,000');expect(detached.content.innerHTML).toBe('');
});
