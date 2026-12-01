/* dash 호환 계층 — 정적 호스팅(GitHub Pages 등)에서 같은 화면 코드를 그대로 실행하기 위한 얇은 런타임.
   - 데이터: data/<이름>.json 을 불러와요.
   - dash.calc / dash.data / dash.draw / dash.params 를 같은 방식으로 제공해요. */
(function(){
  var DATASETS=['campaigns','ads','creative_images','creative_master','ad_setup'];
  var raw={}, calcs={}, cache=new Map(), draws={}, params={camp:'',gcamp:'',start:'',end:'',basis:'net'}, pending=false;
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
  window.dash={
    colors:['#F3A6BC','#C2305F','#E0577F','#7A3B5B'],
    calc:function(id,o){ calcs[id]=o; },
    draw:function(name,fn){ if(fn){ draws[name]=fn; schedule(); } else { renderNames([name]); } },
    data:dataOf,
    params:function(){ return Object.assign({},params); },
    setParams:function(p){ Object.assign(params,p); cache.clear(); schedule(); },
    setLink:function(id){ try{ history.replaceState(null,'','#'+id); }catch(e){} }
  };
  var loadedAt=null;
  function loadOne(id,bust){
    var url='data/'+id+'.json'+(bust?'?t='+Date.now():'');
    return fetch(url,{cache:'no-cache'})
      .then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); })
      .then(function(d){ raw[id]={status:'ok',data:d}; })
      .catch(function(e){ console.error('data '+id,e); if(!raw[id]||raw[id].status!=='ok') raw[id]={status:'error',data:null}; });
  }
  function loadAll(bust){
    return Promise.all(DATASETS.map(function(id){ return loadOne(id,bust); }))
      .then(function(){ loadedAt=new Date(); cache.clear(); schedule(); });
  }
  window.dash.reload=function(){ return loadAll(true); };
  window.dash.loadedAt=function(){ return loadedAt; };
  loadAll(false);
})();
