/* dash 호환 계층 — 정적 호스팅(GitHub Pages 등)에서 같은 화면 코드를 그대로 실행하기 위한 얇은 런타임.
- 데이터: data/<이름>.json 을 불러와요.
- 광고 데이터(ads)만 구글시트를 브라우저에서 바로 읽어요(시트 링크 공유 필요). 실패하면 data/ads.json 으로 대신해요. */
(function(){
var DATASETS=['campaigns','ads','creative_images','creative_master','ad_setup'];
var SHEET_ID='1unz8n5qkYIFb8RRYjf-xcKRKDZJCBqU280T6jzSSz7Q', SHEET_TAB='시트1', AUTO_MS=120000;
var raw={}, calcs={}, cache=new Map(), draws={}, params={camp:'',gcamp:'',start:'',end:'',basis:'net'}, pending=false, loadedAt=null, source={};
DATASETS.forEach(function(id){ raw[id]={status:'loading',data:null}; });

function dataOf(id){
if(raw[id]) return raw[id];
if(cache.has(id)) return cache.get(id);
var c=calcs[id]; if(!c) return {status:'error',data:null};
var ins=c.inputs.map(dataOf), res;
var bad=ins.filter(function(x){return x.status!=='ok';})[0];
if(bad) res={status:bad.status,data:null};
else { try{ res={status:'ok',data:c.fn.apply(null,ins.map(function(x){return x.data;}))}; }
catch(e){ console.error('calc '+id,e); res={status:'error',data:null}; } }
cache.set(id,res); return res;
}
function run(name,el){ var f=draws[name]; if(!f) return; try{ f(el); }catch(e){ console.error('draw '+name,e); } }
function renderNames(names){
names.forEach(function(n){
document.querySelectorAll('[data-draw="'+n+'"]').forEach(function(el){ if(!el.closest('[hidden]')) run(n,el); });
});
}
function schedule(){
if(pending) return; pending=true;
requestAnimationFrame(function(){ pending=false; renderNames(Object.keys(draws)); });
}

/* ---- 구글시트 CSV → ads (scripts/sheet_to_ads.py 와 같은 규칙) ---- */
var COLS={
date:['일자','날짜','date'], camp:['캠페인','캠페인명'], adset:['광고세트명','광고세트'], ad:['광고명','소재키'],
imp:['노출'], clk:['클릭'], cost:['광고비','광고비(net)'], db:['총db','db'], db_m:['남성db'], db_f:['여성db'],
rsv:['예약db'], pay:['결제수','결제'], fee:['가입비']
};
var REQUIRED=['date','camp','ad','imp','clk','cost'];
function norm(h){ return String(h==null?'':h).replace(/\s+/g,'').toLowerCase(); }
function num(v){
var s=String(v==null?'':v).trim().replace(/[,₩%]/g,'');
if(s===''||s==='-'||s==='—'||/^#/.test(s)||s==='N/A') return 0;
var n=Number(s); if(isNaN(n)) throw new Error('숫자 아님: '+v); return n;
}
function pdate(v){
var m=String(v).match(/\d+/g);
if(!m||m.length<3) throw new Error('날짜 아님: '+v);
var y,mo,d;
if(m[0].length===4){ y=+m[0]; mo=+m[1]; d=+m[2]; } else if(m[2].length===4){ mo=+m[0]; d=+m[1]; y=+m[2]; } else throw new Error('날짜 아님: '+v);
if(mo<1||mo>12||d<1||d>31) throw new Error('날짜 아님: '+v);
return y+'-'+(mo<10?'0':'')+mo+'-'+(d<10?'0':'')+d;
}
function parseCSV(t){
var rows=[], row=[], f='', q=false, i, c;
if(t.charCodeAt(0)===0xFEFF) t=t.slice(1);
for(i=0;i<t.length;i++){
c=t[i];
if(q){ if(c==='"'){ if(t[i+1]==='"'){ f+='"'; i++; } else q=false; } else f+=c; }
else if(c==='"') q=true;
else if(c===','){ row.push(f); f=''; }
else if(c==='\n'||c==='\r'){ if(c==='\r'&&t[i+1]==='\n') i++; row.push(f); f=''; rows.push(row); row=[]; }
else f+=c;
}
if(f!==''||row.length){ row.push(f); rows.push(row); }
return rows;
}
function sheetToAds(text){
if(/^\s*<(!doctype|html)/i.test(text)) throw new Error('CSV가 아니라 웹페이지가 내려왔어요(시트 공유 설정 확인)');
var rows=parseCSV(text); if(!rows.length) throw new Error('시트가 비어 있어요');
var header=rows[0].map(norm), idx={};
Object.keys(COLS).forEach(function(k){
for(var j=0;j<COLS[k].length;j++){ var p=header.indexOf(norm(COLS[k][j])); if(p>=0){ idx[k]=p; break; } }
});
REQUIRED.forEach(function(k){ if(idx[k]==null) throw new Error('필요한 열이 없어요: '+k); });
function cell(r,k){ return idx[k]!=null&&idx[k]<r.length?r[idx[k]]:''; }
var seen={}, out=[];
for(var n=1;n<rows.length;n++){
var r=rows[n], ad=String(cell(r,'ad')).trim(), dt=String(cell(r,'date')).trim();
if(!ad||!dt) continue;
var camp=String(cell(r,'camp')).trim(); if(/_con$/.test(camp)) camp=camp.slice(0,-4);
var rec={date:pdate(dt),camp:camp,adset:String(cell(r,'adset')).trim(),ad:ad,
imp:Math.round(num(cell(r,'imp'))),clk:Math.round(num(cell(r,'clk'))),cost:Math.round(num(cell(r,'cost'))*100)/100,
db:Math.round(num(cell(r,'db'))),db_m:Math.round(num(cell(r,'db_m'))),db_f:Math.round(num(cell(r,'db_f'))),
rsv:Math.round(num(cell(r,'rsv'))),pay:Math.round(num(cell(r,'pay'))),fee:Math.round(num(cell(r,'fee'))*100)/100};
var key=rec.date+'\u0001'+rec.ad;
if(key in seen){ if(rec.imp>out[seen[key]].imp) out[seen[key]]=rec; continue; } /* 같은 일자·광고 중복이면 노출이 큰 줄만 써요 */
seen[key]=out.length; out.push(rec);
}
if(!out.length) throw new Error('데이터 행이 0개예요');
out.sort(function(a,b){ return a.date<b.date?-1:a.date>b.date?1:0; });
return out;
}
function sheetUrl(){
return 'https://docs.google.com/spreadsheets/d/'+SHEET_ID+'/gviz/tq?tqx=out:csv&sheet='+encodeURIComponent(SHEET_TAB)+'&_='+Date.now();
}
function getJSON(id){
return fetch('data/'+id+'.json?t='+Date.now(),{cache:'no-cache'}).then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); });
}
function getData(id){
if(id!=='ads') return getJSON(id).then(function(d){ return {d:d,src:'file'}; });
return fetch(sheetUrl(),{cache:'no-store'})
.then(function(r){ if(!r.ok) throw new Error(r.status); return r.text(); })
.then(function(t){ return {d:sheetToAds(t),src:'sheet'}; })
.catch(function(e){
console.warn('시트를 직접 읽지 못해 data/ads.json 으로 대신해요:',e);
return getJSON('ads').then(function(d){ return {d:d,src:'file'}; });
});
}
function loadAll(){
return Promise.all(DATASETS.map(function(id){
return getData(id).then(function(x){ raw[id]={status:'ok',data:x.d}; source[id]=x.src; })
.catch(function(e){
console.error('data '+id,e);
if(!raw[id]||raw[id].status!=='ok') raw[id]={status:'error',data:null}; /* 이미 불러온 데이터는 그대로 둬요 */
});
})).then(function(){ loadedAt=new Date(); cache.clear(); schedule(); });
}

window.dash={
colors:['#F3A6BC','#C2305F','#E0577F','#7A3B5B'],
calc:function(id,o){ calcs[id]=o; },
draw:function(name,fn){ if(fn){ draws[name]=fn; schedule(); } else { renderNames([name]); } },
data:dataOf,
params:function(){ return Object.assign({},params); },
setParams:function(p){ Object.assign(params,p); cache.clear(); schedule(); },
setLink:function(id){ try{ history.replaceState(null,'','#'+id); }catch(e){} },
reload:loadAll,
loadedAt:function(){ return loadedAt; },
source:function(id){ return source[id]||null; },
_sheetToAds:sheetToAds
};
loadAll();
setInterval(function(){ if(!document.hidden) loadAll(); },AUTO_MS);
document.addEventListener('visibilitychange',function(){ if(!document.hidden) loadAll(); });
})();
