(()=>{'use strict';
const $=id=>document.getElementById(id),endpoint='https://jmleeaug.goatcounter.com/api/v0/';
const demo=new URLSearchParams(location.search).get('demo')==='1';
let key='',busy=false,run=0,nextRequest=0;
const categories=[['locations','국가'],['languages','언어'],['systems','시스템']];
const number=n=>Number(n||0).toLocaleString('ko-KR');
function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function msg(text){$('message').textContent=text;}
function lock(value){busy=value;for(const id of ['connect','period','refresh','disconnect'])$(id).disabled=value;}
function dateRange(){const end=new Date();end.setMinutes(0,0,0);end.setHours(end.getHours()+1);const start=new Date(end);start.setDate(start.getDate()-Number($('period').value||30));return {start:start.toISOString(),end:end.toISOString()};}
async function request(route,query){
 const delay=Math.max(0,nextRequest-Date.now());nextRequest=Math.max(nextRequest,Date.now())+350;
 if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
 const url=endpoint+route+'?'+new URLSearchParams(query).toString();
 const response=await fetch(url,{method:'GET',credentials:'omit',cache:'no-store',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error(response.status===401?'GoatCounter 연결 키가 올바르지 않거나 만료됐습니다.':response.status===403?'통계를 읽을 권한이 없습니다. GoatCounter 조회 권한을 확인해주세요.':response.status===429?'요청이 잠시 제한됐습니다. 조금 뒤 새로고침해주세요.':'통계를 불러오지 못했습니다. ('+response.status+')');
 return response.json();
}
function rows(items){const box=el('div');if(!items.length){box.append(el('span','기록 없음','muted'));return box;}for(const item of items.slice(0,3)){const row=el('div',undefined,'stat');row.append(el('span',item.name||'알 수 없음'),el('b',number(item.count)));box.append(row);}return box;}
function createCard(id,title,count){const card=$(id);card.replaceChildren();card.append(el('h3',title));const total=el('p',number(count),'total');total.append(el('small',' 회'));card.append(total);const details=el('div',undefined,'details');for(const [kind,label]of categories){const col=el('div');col.dataset.category=kind;col.append(el('h4',label),el('span','불러오는 중…','muted'));details.append(col);}card.append(details);return details;}
function putDetails(target,kind,items){const col=target.querySelector('[data-category="'+kind+'"]');if(!col)return;while(col.children.length>1)col.lastElementChild.remove();col.append(rows(items));}
function classify(path){if(path==='/'||path==='/index.html')return 'home';if(path==='/dates.html')return 'dates';if(path==='/notes.html')return 'notes';if(path.startsWith('/notes.html#post='))return 'article';return 'other';}
async function allHits(range){let result=[],excluded=[];for(let page=0;page<100;page++){
 const query={...range,limit:100};if(excluded.length)query.exclude_paths=excluded.join(',');
 const response=await request('stats/hits',query);if(!Array.isArray(response.hits))throw Error('통계 응답 형식이 올바르지 않습니다.');
 const added=response.hits.filter(h=>!excluded.includes(String(h.path_id)));result.push(...added);excluded.push(...added.map(h=>String(h.path_id)));
 if(!response.more)return result;if(!added.length)throw Error('통계 목록을 끝까지 가져올 수 없습니다.');
 }throw Error('통계 항목이 너무 많습니다. 조회 기간을 줄여주세요.');}
async function load(){if(busy||!key)return;lock(true);const generation=++run;msg('통계를 가져오는 중입니다.');
 try{
 const range=dateRange(),hits=await allHits(range);if(generation!==run)return;
 $('connection').hidden=true;$('dashboard').hidden=false;$('range').textContent=new Date(range.start).toLocaleDateString('ko-KR')+' – '+new Date().toLocaleDateString('ko-KR');
 const relevant=hits.filter(h=>!h.event&&classify(h.path)!=='other');
 const groups=[['overall','전체 방문 기록',relevant],['home','홈페이지 · about + music',relevant.filter(h=>classify(h.path)==='home')],['dates','dates',relevant.filter(h=>classify(h.path)==='dates')],['notes','notes 게시판 입장',relevant.filter(h=>classify(h.path)==='notes')]];
 const jobs=[];
 for(const [id,title,items]of groups){const target=createCard(id,title,items.reduce((a,h)=>a+Number(h.count||0),0));if(!items.length){for(const [kind]of categories)putDetails(target,kind,[]);continue;}
 for(const [kind]of categories)jobs.push({target,kind,ids:items.map(h=>h.path_id)});}
 $('articles').replaceChildren();
 for(const hit of relevant.filter(h=>classify(h.path)==='article').sort((a,b)=>b.count-a.count)){
 const tr=el('tr'),title=el('td');title.append(el('div',(hit.title||hit.path).replace(/\s*\|\s*notes\s*$/,''),'post-title'));tr.append(title,el('td',number(hit.count)+' 회'));
 for(const [kind]of categories){const cell=el('td','불러오는 중…');tr.append(cell);jobs.push({cell,kind,ids:[hit.path_id]});}$('articles').append(tr);}
 if(!$('articles').children.length){const row=el('tr'),cell=el('td','이 기간에 조회된 글이 없습니다.');cell.colSpan=5;row.append(cell);$('articles').append(row);}
 let failures=0;
 for(const job of jobs){if(generation!==run)return;try{const response=await request('stats/'+job.kind,{...range,include_paths:job.ids.join(','),limit:3});if(!Array.isArray(response.stats))throw Error('응답 형식 오류');if(job.cell){job.cell.replaceChildren();job.cell.append(rows(response.stats));}else putDetails(job.target,job.kind,response.stats);}catch(error){failures++;if(job.cell)job.cell.textContent='불러오기 실패';else putDetails(job.target,job.kind,[{name:'불러오기 실패',count:0}]);}}
 msg(failures?'방문 수는 불러왔지만 일부 세부 통계를 가져오지 못했습니다. 잠시 뒤 새로고침해주세요.':'최신 통계를 불러왔습니다.');
 }catch(error){msg(error.message||'통계를 가져오지 못했습니다.');}finally{lock(false);}}
function demoScreen(){
 $('demo-notice').hidden=false;$('connection').hidden=true;$('dashboard').hidden=false;$('range').textContent='최근 30일 · 예시 데이터';
 const fixture={locations:[{name:'대한민국',count:96},{name:'미국',count:31},{name:'프랑스',count:12}],languages:[{name:'한국어',count:92},{name:'영어',count:40},{name:'프랑스어',count:10}],systems:[{name:'iOS',count:76},{name:'macOS',count:45},{name:'Windows',count:28}]};
 for(const [id,title,count]of [['overall','전체 방문 기록',286],['home','홈페이지 · about + music',148],['dates','dates',32],['notes','notes 게시판 입장',41]]){const target=createCard(id,title,count);for(const [kind]of categories)putDetails(target,kind,fixture[kind].map(x=>({...x,count:Math.max(1,Math.round(x.count*count/286))})));}
 $('articles').replaceChildren();for(const [title,count]of [['압도적 시간이라는 감각에서 생각난 빌리 아일리시의 인터뷰',27],['류츠신의 삼체 3부작을 끝내고',22],['기다리기',16]]){const tr=el('tr');tr.append(el('td',title),el('td',number(count)+'회'));for(const [kind]of categories){const td=el('td');td.append(rows(fixture[kind].slice(0,2).map(x=>({...x,count:Math.max(1,Math.round(x.count*count/286))}))));tr.append(td);}$('articles').append(tr);}
 msg('화면 구성 미리보기입니다. 실제 통계는 연결 후 표시됩니다.');$('disconnect').hidden=true;$('refresh').onclick=demoScreen;$('period').onchange=demoScreen;}
if(demo){demoScreen();return;}
$('connect-form').addEventListener('submit',event=>{event.preventDefault();if(busy)return;key=$('key').value.trim();$('key').value='';if(key)load();});
$('refresh').onclick=load;$('period').onchange=load;$('disconnect').onclick=()=>{key='';run++;$('dashboard').hidden=true;$('connection').hidden=false;for(const id of ['overall','home','dates','notes','articles'])$(id).replaceChildren();msg('연결을 해제했습니다.');};
window.addEventListener('pagehide',()=>{key='';run++;});
})();
