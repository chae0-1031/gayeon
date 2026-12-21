/* 가연 META 소재 분석 대시보드 — 화면·계산 로직
   조정할 값: CPA_TARGET(DB CPA 목표), MIN_DB(최소 표본), 각 계산의 G=1.1(Gross 계수),
   campaign_progress 안의 START/END/BUDGET(캠페인 기간·예산) */
(function(){
  /* ---------- 상태·상수 ---------- */
  const S={dim:'캠페인 × 타겟팅',grp:'소구유형',angle:'',minCost:0,minDb:0,q:'',sort:{},tab:'overview',metric:'cpa'};
  const TABS=['overview','meta','group','creative','library'];
    const MIN_DB=10;        // 표 색칠·소구유형 순위의 최소 표본(DB 건수)
  const PAL={bar:'#F3A6BC',line:'#C2305F',acc:'#E0577F'};

  /* ---------- 포맷터 ---------- */
  const NF=new Intl.NumberFormat('ko-KR');
  const f0=v=>v==null?'—':NF.format(Math.round(v));
  const fW=v=>v==null?'—':'₩'+NF.format(Math.round(v));
  const fP=(v,d)=>v==null?'—':(v*100).toFixed(d==null?1:d)+'%';
  const fP2=v=>fP(v,2);
  const fS=v=>v==null?'—':(v>=0?'+':'−')+Math.abs(v*100).toFixed(1)+'%';
  const cmp=v=>{const a=Math.abs(v); if(a>=1e8) return +(v/1e8).toFixed(1)+'억'; if(a>=1e4) return +(v/1e4).toFixed(1)+'만'; return NF.format(v);};
  const parseD=d3.utcParse('%Y-%m-%d'), fmtD=d3.utcFormat('%m/%d'), fmtISO=d3.utcFormat('%Y-%m-%d');
  const DOW=['일','월','화','수','목','금','토'];
  const fmtDW=s=>{const d=parseD(s); return d?fmtD(d)+' ('+DOW[d.getUTCDay()]+')':s;};
  const fmtD2=s=>{const d=parseD(s); return d?fmtD(d):s;};
  const tint=(p)=>'color-mix(in srgb,var(--gy-ac) '+p+'%,transparent)';

  /* ---------- 계산: 광고비 기준(Net/Gross) · 일별/캠페인별 합산 ---------- */
  dash.calc('ads_g',{
    inputs:['ads'],
    title:'광고별 일별 성과 (광고비 기준 반영)',
    description:'일일 리포트 RAW_매체의 일자 × 광고 행이에요. 광고비는 리포트의 광고비(Net, VAT-) 그대로 쓰고, 위에서 Gross를 고르면 수수료 10%를 더해(×1.1) 보여줘요. 단가·비율은 합계로 다시 계산해요. CTR=클릭/노출, CPC=광고비/클릭, CPM=광고비/노출×1000, CVR=DB/클릭, DB CPA=광고비/DB, 예약 CPA=광고비/예약DB, ROAS=가입비/광고비.',
    fn:(rows)=>{
      const G=dash.params().basis==='gross'?1.1:1;
      const fin=a=>Object.assign(a,{
        ctr:a.imp?a.clk/a.imp:null, cpc:(a.clk&&a.cost)?a.cost/a.clk:null, cpm:(a.imp&&a.cost)?a.cost/a.imp*1000:null,
        cvr:a.clk?a.db/a.clk:null, cpa:(a.db&&a.cost)?a.cost/a.db:null, rsv_rate:a.db?a.rsv/a.db:null,
        rsv_cpa:(a.rsv&&a.cost)?a.cost/a.rsv:null, pay_cpa:(a.pay&&a.cost)?a.cost/a.pay:null, roas:a.cost?a.fee/a.cost:null
      });
      return rows.map(r=>fin(Object.assign({},r,{cost:(r.cost||0)*G,fee:r.fee||0})));
    }
  });
  dash.calc('daily_g',{
    inputs:['ads_g'],
    title:'일별 성과',
    description:'광고별 일별 행을 일자별로 합치고 단가·비율을 다시 계산해요.',
    fn:(rows)=>{
      const fin=a=>Object.assign(a,{
        ctr:a.imp?a.clk/a.imp:null, cpc:(a.clk&&a.cost)?a.cost/a.clk:null, cpm:(a.imp&&a.cost)?a.cost/a.imp*1000:null,
        cvr:a.clk?a.db/a.clk:null, cpa:(a.db&&a.cost)?a.cost/a.db:null, rsv_rate:a.db?a.rsv/a.db:null,
        rsv_cpa:(a.rsv&&a.cost)?a.cost/a.rsv:null, pay_cpa:(a.pay&&a.cost)?a.cost/a.pay:null, roas:a.cost?a.fee/a.cost:null
      });
      const F=['cost','imp','clk','db','db_m','db_f','rsv','pay','fee'];
      const agg=(rows,keyOf,seed)=>{
        const m=new Map();
        rows.forEach(r=>{
          const k=keyOf(r); let a=m.get(k);
          if(!a){a=Object.assign({},seed(r)); F.forEach(f=>a[f]=0); a.n=0; m.set(k,a);}
          F.forEach(f=>a[f]+=r[f]||0); a.n++;
        });
        return [...m.values()].map(fin);
      };
      return agg(rows,r=>r.date,r=>({date:r.date})).sort((a,b)=>a.date<b.date?-1:1);
    }
  });
  dash.calc('campaign_daily_g',{
    inputs:['ads_g'],
    title:'캠페인 × 일자 성과',
    description:'광고별 일별 행을 캠페인과 일자로 합치고 단가·비율을 다시 계산해요.',
    fn:(rows)=>{
      const fin=a=>Object.assign(a,{
        ctr:a.imp?a.clk/a.imp:null, cpc:(a.clk&&a.cost)?a.cost/a.clk:null, cpm:(a.imp&&a.cost)?a.cost/a.imp*1000:null,
        cvr:a.clk?a.db/a.clk:null, cpa:(a.db&&a.cost)?a.cost/a.db:null, rsv_rate:a.db?a.rsv/a.db:null,
        rsv_cpa:(a.rsv&&a.cost)?a.cost/a.rsv:null, pay_cpa:(a.pay&&a.cost)?a.cost/a.pay:null, roas:a.cost?a.fee/a.cost:null
      });
      const F=['cost','imp','clk','db','db_m','db_f','rsv','pay','fee'];
      const agg=(rows,keyOf,seed)=>{
        const m=new Map();
        rows.forEach(r=>{
          const k=keyOf(r); let a=m.get(k);
          if(!a){a=Object.assign({},seed(r)); F.forEach(f=>a[f]=0); a.n=0; m.set(k,a);}
          F.forEach(f=>a[f]+=r[f]||0); a.n++;
        });
        return [...m.values()].map(fin);
      };
      return agg(rows,r=>r.camp+'|'+r.date,r=>({camp:r.camp,purpose:r.camp,targeting:'',date:r.date}));
    }
  });

  /* ---------- 계산: 캠페인 진행률 ---------- */
  dash.calc('campaign_progress',{
    inputs:['daily_g'],
    title:'캠페인 진행률 (일자·예산 달성)',
    description:'캠페인 기간(12/01~12/31, 31일)과 예산(₩20,000,000 Net, VAT-)은 Daily Report 설정 탭 기준이에요. 일자 달성은 마지막 데이터 날짜까지 지난 일수 ÷ 전체 일수, 예산 달성은 누적 광고비 ÷ 예산이에요. 광고비 기준을 Gross로 고르면 예산도 ×1.1로 맞춰요. 기간 선택과 관계없이 캠페인 전체 누적이에요.',
    fn:(rows)=>{
      const START='2026-12-01', END='2026-12-31', BUDGET=20000000*(dash.params().basis==='gross'?1.1:1);
      const ms=s=>Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10));
      if(!rows.length) return [];
      const last=rows.reduce((m,r)=>r.date>m?r.date:m,rows[0].date);
      const total=Math.round((ms(END)-ms(START))/86400000)+1;
      const done=Math.max(0,Math.min(total,Math.round((ms(last)-ms(START))/86400000)+1));
      const spent=rows.reduce((a,r)=>a+(r.cost||0),0);
      return [{date:last,days_done:done,days_total:total,day_pct:done/total,spent:spent,budget:BUDGET,budget_pct:spent/BUDGET}];
    }
  });

  dash.calc('setup_active',{
    inputs:['ad_setup','creative_master'],
    title:'광고 세팅 (숨김 소재 제외)',
    description:'광고 세팅 시트의 줄에서, 소재 마스터에 active가 false로 적힌 소재(아직 세팅 전인 소재)의 광고는 빼요. 나중에 추가할 때 마스터에서 true로 바꾸면 다시 보여요.',
    fn:(rows,master)=>{
      const off=new Set(master.filter(m=>m.active===false).map(m=>m.ckey));
      return rows.filter(r=>!off.has(r.ckey));
    }
  });
  dash.calc('setup_dupes',{
    inputs:['setup_active'],
    title:'광고명이 겹치는 줄',
    description:'광고 세팅 시트에서 광고명이 같은 줄을 찾아 트래킹 코드를 모아요. 이름이 같으면 광고 단위로 구분할 수 없어요.',
    fn:(rows)=>{
      const m=new Map();
      rows.forEach(r=>{ const a=m.get(r.ad)||{ad:r.ad,n:0,list:[]}; a.n++; a.list.push(r.ref_code); m.set(r.ad,a); });
      return [...m.values()].filter(a=>a.n>1).map(a=>({ad:a.ad,n:a.n,codes:a.list.join(', ')}));
    }
  });

  /* ---------- 계산: 선택 기간 반영 ---------- */
  dash.calc('daily_p',{
    inputs:['daily_g'],
    title:'선택 기간의 일별 성과',
    description:'위쪽 기간 선택(시작·종료)에 맞는 날짜만 남겨요. 선택이 없으면 전체 기간이에요.',
    fn:(rows)=>{
      const p=dash.params(); const s=p.start||'', e=p.end||'';
      return rows.filter(r=>(!s||r.date>=s)&&(!e||r.date<=e)).sort((a,b)=>a.date<b.date?-1:1);
    }
  });
  dash.calc('kpi_cards',{
    inputs:['daily_p'],
    title:'선택 기간 핵심 지표',
    description:'선택 기간의 일별 값을 더해 지표를 다시 계산하고, 마지막 날과 그 전날을 비교해요. DB CPA는 목표 ₩30,000(Net 기준, Gross를 고르면 ×1.1) 대비 차이도 계산해요.',
    fn:(rows)=>{
      const fin=a=>Object.assign(a,{
        ctr:a.imp?a.clk/a.imp:null, cpc:(a.clk&&a.cost)?a.cost/a.clk:null, cpm:(a.imp&&a.cost)?a.cost/a.imp*1000:null,
        cvr:a.clk?a.db/a.clk:null, cpa:(a.db&&a.cost)?a.cost/a.db:null, rsv_rate:a.db?a.rsv/a.db:null,
        rsv_cpa:(a.rsv&&a.cost)?a.cost/a.rsv:null, pay_cpa:(a.pay&&a.cost)?a.cost/a.pay:null, roas:a.cost?a.fee/a.cost:null
      });
      const F=['cost','imp','clk','db','db_m','db_f','rsv','pay','fee'];
      const agg=(rows,keyOf,seed)=>{
        const m=new Map();
        rows.forEach(r=>{
          const k=keyOf(r); let a=m.get(k);
          if(!a){a=Object.assign({},seed(r)); F.forEach(f=>a[f]=0); a.n=0; m.set(k,a);}
          F.forEach(f=>a[f]+=r[f]||0); a.n++;
        });
        return [...m.values()].map(fin);
      };
      const tot=agg(rows,()=>'all',()=>({}))[0];
      if(!tot) return [];
      const L=rows[rows.length-1], P=rows.length>1?rows[rows.length-2]:null;
      const T=30000*(dash.params().basis==='gross'?1.1:1);
      return ['cost','imp','clk','ctr','cpc','cpm','db','cpa','cvr','rsv','rsv_cpa','pay','fee','roas'].map(k=>({
        key:k, value:tot[k], last:L[k], prev:P?P[k]:null, date:L.date, days:rows.length,
        delta:(P&&L[k]!=null&&P[k])?L[k]/P[k]-1:null,
        target:k==='cpa'?T:null, gap:(k==='cpa'&&tot.cpa!=null)?tot.cpa/T-1:null
      }));
    }
  });
  dash.calc('funnel_steps',{
    inputs:['kpi_cards'],
    title:'퍼널 단계별 규모와 전환율',
    description:'선택 기간의 노출·클릭·DB·예약·결제를 단계로 놓고 직전 단계 대비 비율을 계산해요.',
    fn:(k)=>{
      const g=key=>{const r=k.find(x=>x.key===key); return r?r.value:null;};
      const st=[['노출',g('imp')],['클릭',g('clk')],['DB',g('db')],['예약',g('rsv')],['결제',g('pay')]];
      return st.map((s,i)=>({step:s[0],value:s[1],rate:i&&st[i-1][1]?s[1]/st[i-1][1]:null}));
    }
  });
  dash.calc('meta_daily',{
    inputs:['campaign_daily_g'],
    title:'일자별 성과 (캠페인·기간 선택 반영)',
    description:'선택한 캠페인과 기간에 맞춰 일자별로 합치고 단가·비율을 다시 계산해요. 캠페인을 고르지 않으면 전체 캠페인이에요.',
    fn:(rows)=>{
      const fin=a=>Object.assign(a,{
        ctr:a.imp?a.clk/a.imp:null, cpc:(a.clk&&a.cost)?a.cost/a.clk:null, cpm:(a.imp&&a.cost)?a.cost/a.imp*1000:null,
        cvr:a.clk?a.db/a.clk:null, cpa:(a.db&&a.cost)?a.cost/a.db:null, rsv_rate:a.db?a.rsv/a.db:null,
        rsv_cpa:(a.rsv&&a.cost)?a.cost/a.rsv:null, pay_cpa:(a.pay&&a.cost)?a.cost/a.pay:null, roas:a.cost?a.fee/a.cost:null
      });
      const F=['cost','imp','clk','db','db_m','db_f','rsv','pay','fee'];
      const agg=(rows,keyOf,seed)=>{
        const m=new Map();
        rows.forEach(r=>{
          const k=keyOf(r); let a=m.get(k);
          if(!a){a=Object.assign({},seed(r)); F.forEach(f=>a[f]=0); a.n=0; m.set(k,a);}
          F.forEach(f=>a[f]+=r[f]||0); a.n++;
        });
        return [...m.values()].map(fin);
      };
      const p=dash.params(); const s=p.start||'', e=p.end||'', c=p.camp||'';
      return agg(rows.filter(r=>(!s||r.date>=s)&&(!e||r.date<=e)&&(!c||r.camp===c)),r=>r.date,r=>({date:r.date})).sort((a,b)=>a.date<b.date?-1:1);
    }
  });
  /* ---------- 광고 OFF(게재 중지) 소재 ----------
     OFF로 바꾼 소재의 마스터 키(ckey)를 여기에 적어요. 소재별 효율·소재 라이브러리에 OFF 표시가 붙어요.
     다시 켜면 목록에서 지워 주세요. */
  const OFF_CKEYS=new Set([
    '20261201_이미지_메신저',
    '20261201_이미지_송년모임',
    '20261201_이미지_인연',
    '20261201_이미지_좋은사람',
    '20261201_이미지_처음 만날 사람_여',
    '20261201_이미지_처음 만날 사람_남',
     '20261201_이미지_햄스터파티',
     '20261207_이미지_체포하겠어',
     '20261207_이미지_폴더폰문자',
     '20261214_이미지_회사집',
     '20261214_이미지_연말솔로',
     '20261214_이미지_설레는약속',
     '20261214_이미지_햄스터솔크'
  ]);
  function offChip(){ const c=document.createElement('span'); c.className='gy-chip off'; c.textContent='OFF'; return c; }
  dash.calc('ads_agg',{
    inputs:['ads_g','creative_master'],
    title:'광고별 합산 (캠페인 통합)',
    description:'위쪽 기간 선택에 맞는 일자의 광고별 행을 광고명 기준으로 합쳐요. 광고명 끝의 타겟을 떼고(날짜_유형_소재명) 소재 마스터에서 소구유형·스타일을 붙이고, 마스터에서 숨김(active: false)으로 둔 소재의 광고는 빼요. 마스터에 없는 소재는 미분류예요.',
    fn:(rows,master)=>{
      const fin=a=>Object.assign(a,{
        ctr:a.imp?a.clk/a.imp:null, cpc:(a.clk&&a.cost)?a.cost/a.clk:null, cpm:(a.imp&&a.cost)?a.cost/a.imp*1000:null,
        cvr:a.clk?a.db/a.clk:null, cpa:(a.db&&a.cost)?a.cost/a.db:null, rsv_rate:a.db?a.rsv/a.db:null,
        rsv_cpa:(a.rsv&&a.cost)?a.cost/a.rsv:null, pay_cpa:(a.pay&&a.cost)?a.cost/a.pay:null, roas:a.cost?a.fee/a.cost:null
      });
      const F=['cost','imp','clk','db','db_m','db_f','rsv','pay','fee'];
      const agg=(rows,keyOf,seed)=>{
        const m=new Map();
        rows.forEach(r=>{
          const k=keyOf(r); let a=m.get(k);
          if(!a){a=Object.assign({},seed(r)); F.forEach(f=>a[f]=0); a.n=0; m.set(k,a);}
          F.forEach(f=>a[f]+=r[f]||0); a.n++;
        });
        return [...m.values()].map(fin);
      };
      const TG=/_(ALC|LAL|interest_economic|interest_marriage|interest_lifestyle)$/;
      const M=new Map(master.map(m=>[m.ckey,m]));
      const off=new Set(master.filter(m=>m.active===false).map(m=>m.ckey));
      const p=dash.params(), s=p.start||'', e=p.end||'';
      return agg(rows.filter(r=>(!s||r.date>=s)&&(!e||r.date<=e)&&!off.has(r.ad.replace(TG,''))),r=>r.ad,r=>{
        const t=TG.exec(r.ad), m=M.get(r.ad.replace(TG,''));
        return {ad:r.ad,off:OFF_CKEYS.has(r.ad.replace(TG,'')),target:t?t[1]:'',angle:m?m.appeal:'미분류',style:m?m.style:'미분류',promo:/^\(블프\)/.test(r.ad)?'블프':'상시'};
      });
    }
  });
  dash.calc('angles_agg',{
    inputs:['ads_agg'],
    title:'유형별 합산',
    description:'광고별 합산 행을 소구유형, 스타일로 다시 묶어 단가와 비율을 계산해요. 광고 수는 묶인 광고 개수예요.',
    fn:(rows)=>{
      const fin=a=>Object.assign(a,{
        ctr:a.imp?a.clk/a.imp:null, cpc:(a.clk&&a.cost)?a.cost/a.clk:null, cpm:(a.imp&&a.cost)?a.cost/a.imp*1000:null,
        cvr:a.clk?a.db/a.clk:null, cpa:(a.db&&a.cost)?a.cost/a.db:null, rsv_rate:a.db?a.rsv/a.db:null,
        rsv_cpa:(a.rsv&&a.cost)?a.cost/a.rsv:null, pay_cpa:(a.pay&&a.cost)?a.cost/a.pay:null, roas:a.cost?a.fee/a.cost:null
      });
      const F=['cost','imp','clk','db','db_m','db_f','rsv','pay','fee'];
      const agg=(rows,keyOf,seed)=>{
        const m=new Map();
        rows.forEach(r=>{
          const k=keyOf(r); let a=m.get(k);
          if(!a){a=Object.assign({},seed(r)); F.forEach(f=>a[f]=0); a.n=0; m.set(k,a);}
          F.forEach(f=>a[f]+=r[f]||0); a.n++;
        });
        return [...m.values()].map(fin);
      };
      const out=[];
      [['소구유형','angle'],['스타일','style']].forEach(p=>{
        agg(rows,r=>r[p[1]],r=>({dim:p[0],angle:r[p[1]],id:p[0]+'|'+r[p[1]]})).forEach(a=>out.push(a));
      });
      return out;
    }
  });

  dash.calc('group_agg',{
    inputs:['ads_agg','ad_setup'],
    title:'그룹별 합산 (캠페인 × 타겟팅)',
    description:'광고 세팅 시트의 캠페인과 타겟팅을 광고명으로 붙여서, 캠페인×타겟팅 / 타겟팅 / 캠페인 단위로 합치고 단가·비율을 다시 계산해요. 위에서 캠페인을 고르면 캠페인×타겟팅과 타겟팅 묶음은 그 캠페인의 광고만 합쳐요(캠페인별 묶음은 항상 전체). 시트에 없는 광고는 미분류예요.',
    fn:(ads,setup)=>{
      const fin=a=>Object.assign(a,{
        ctr:a.imp?a.clk/a.imp:null, cpc:(a.clk&&a.cost)?a.cost/a.clk:null, cpm:(a.imp&&a.cost)?a.cost/a.imp*1000:null,
        cvr:a.clk?a.db/a.clk:null, cpa:(a.db&&a.cost)?a.cost/a.db:null, rsv_rate:a.db?a.rsv/a.db:null,
        rsv_cpa:(a.rsv&&a.cost)?a.cost/a.rsv:null, pay_cpa:(a.pay&&a.cost)?a.cost/a.pay:null, roas:a.cost?a.fee/a.cost:null
      });
      const F=['cost','imp','clk','db','db_m','db_f','rsv','pay','fee'];
      const agg=(rows,keyOf,seed)=>{
        const m=new Map();
        rows.forEach(r=>{
          const k=keyOf(r); let a=m.get(k);
          if(!a){a=Object.assign({},seed(r)); F.forEach(f=>a[f]=0); a.n=0; m.set(k,a);}
          F.forEach(f=>a[f]+=r[f]||0); a.n++;
        });
        return [...m.values()].map(fin);
      };
      const SM=new Map(setup.map(s=>[s.ad,s]));
      const g=dash.params().gcamp||'';
      const all=ads.map(a=>{ const s=SM.get(a.ad); return Object.assign({},a,{camp:s?s.campaign:'미분류',tgt:s?s.target:'미분류'}); });
      const pick=all.filter(r=>!g||r.camp===g);
      const out=[];
      [['캠페인 × 타겟팅',r=>r.camp+' · '+r.tgt,pick],['타겟팅',r=>r.tgt,pick],['캠페인',r=>r.camp,all]].forEach(p=>{
        agg(p[2],p[1],r=>({dim:p[0],name:p[1](r),id:p[0]+'|'+p[1](r)})).forEach(a=>out.push(a));
      });
      return out;
    }
  });

  dash.calc('camp_tree',{
    inputs:['ads_agg','ad_setup'],
    title:'캠페인별 성과 (캠페인 아래 타겟팅)',
    description:'광고 세팅 시트의 캠페인과 타겟팅을 광고명으로 붙여서, 캠페인 합계 행과 그 아래 타겟팅 행을 만들고 단가·비율을 다시 계산해요. 시트에 없는 광고는 미분류예요.',
    fn:(ads,setup)=>{
      const fin=a=>Object.assign(a,{
        ctr:a.imp?a.clk/a.imp:null, cpc:(a.clk&&a.cost)?a.cost/a.clk:null, cpm:(a.imp&&a.cost)?a.cost/a.imp*1000:null,
        cvr:a.clk?a.db/a.clk:null, cpa:(a.db&&a.cost)?a.cost/a.db:null, rsv_rate:a.db?a.rsv/a.db:null,
        rsv_cpa:(a.rsv&&a.cost)?a.cost/a.rsv:null, pay_cpa:(a.pay&&a.cost)?a.cost/a.pay:null, roas:a.cost?a.fee/a.cost:null
      });
      const F=['cost','imp','clk','db','db_m','db_f','rsv','pay','fee'];
      const agg=(rows,keyOf,seed)=>{
        const m=new Map();
        rows.forEach(r=>{
          const k=keyOf(r); let a=m.get(k);
          if(!a){a=Object.assign({},seed(r)); F.forEach(f=>a[f]=0); a.n=0; m.set(k,a);}
          F.forEach(f=>a[f]+=r[f]||0); a.n++;
        });
        return [...m.values()].map(fin);
      };
      const SM=new Map(setup.map(s=>[s.ad,s]));
      const rows=ads.map(a=>{ const s=SM.get(a.ad); return Object.assign({},a,{camp:s?s.campaign:'미분류',tgt:s?s.target:'미분류'}); });
      const out=[];
      agg(rows,r=>r.camp,r=>({camp:r.camp})).sort((a,b)=>b.cost-a.cost).forEach(c=>{
        out.push(Object.assign({},c,{id:c.camp,name:c.camp,level:0}));
        agg(rows.filter(r=>r.camp===c.camp),r=>r.tgt,r=>({camp:c.camp,tgt:r.tgt})).sort((a,b)=>b.cost-a.cost)
          .forEach(g=>out.push(Object.assign({},g,{id:c.camp+'|'+g.tgt,name:g.tgt,level:1})));
      });
      return out;
    }
  });

  /* ---------- 공통 도우미 ---------- */
  function ids_ok(ids){ return ids.every(i=>dash.data(i).status==='ok'); }
  function guard(el,ids){
    if(ids_ok(ids)) return false;
    const bad=ids.some(i=>dash.data(i).status==='error');
    el.replaceChildren();
    const d=document.createElement('div'); d.className='gy-empty';
    d.textContent=bad?'데이터를 불러오지 못했어요':'—';
    el.appendChild(d);
    return true;
  }
  function note(el,msg){
    el.replaceChildren();
    const d=document.createElement('div'); d.className='gy-empty'; d.textContent=msg; el.appendChild(d);
  }
  function textW(svg,texts,cls){
    const t=svg.append('text').attr('class',cls||'').style('visibility','hidden');
    let m=0; texts.forEach(s=>{t.text(s); m=Math.max(m,t.node().getComputedTextLength()||0);});
    t.remove(); return m;
  }
  function mkTip(el){
    const t=document.createElement('div'); t.className='gy-tip'; t.hidden=true; el.appendChild(t);
    return {
      show(lines,ev){
        t.replaceChildren();
        lines.forEach((ln,i)=>{const d=document.createElement('div'); if(i===0) d.className='gy-tip-h'; d.textContent=ln; t.appendChild(d);});
        t.hidden=false;
        const b=el.getBoundingClientRect();
        let x=ev.clientX-b.left+12, y=ev.clientY-b.top+12;
        x=Math.max(0,Math.min(x,b.width-t.offsetWidth)); y=Math.max(0,Math.min(y,b.height-t.offsetHeight));
        t.style.left=x+'px'; t.style.top=y+'px';
      },
      hide(){t.hidden=true;}
    };
  }
  function legend(el,series){
    const l=document.createElement('div'); l.className='gy-leg';
    series.forEach(s=>{
      const sp=document.createElement('span'); const sw=document.createElement('i'); sw.style.background=s.c;
      sp.appendChild(sw); sp.appendChild(document.createTextNode(s.label)); l.appendChild(sp);
    });
    el.appendChild(l);
  }
  const isAll=()=>{const p=dash.params(); return !p.start&&!p.end;};
  function rangeText(){
    const g=dash.data('daily_p'); if(g.status!=='ok'||!g.data.length) return null;
    return fmtD2(g.data[0].date)+' – '+fmtD2(g.data[g.data.length-1].date);
  }

  /* ---------- 차트: 막대+선 (일자 기준) ---------- */
  function xyChart(el,rows,o){
    el.replaceChildren();
    if(!rows.length){ note(el,'표시할 데이터가 없어요'); return; }
    o.series.forEach(s=>{ s.c=s.c||(s.type==='bar'?PAL.bar:PAL.line); });
    legend(el,o.series);
    const W=Math.max(260,el.clientWidth||320), H=o.h||220, pb=26, pt=10;
    const svg=d3.select(el).append('svg').attr('class','gy-svg').attr('width','100%').attr('viewBox','0 0 '+W+' '+H)
      .attr('role','img').attr('aria-label',o.aria);
    const Ls=o.series.filter(s=>s.axis!=='r');
    const Rs=o.series.filter(s=>s.axis==='r');
    const mx=(ss,ref)=>Math.max(d3.max(rows,r=>d3.max(ss,s=>r[s.key]==null?0:r[s.key]))||0, ref||0)||1;
    const refL=o.ref&&o.ref.axis!=='r'?o.ref.value:0;
    const yl=d3.scaleLinear().domain([0,mx(Ls,refL)*1.08]).nice().range([H-pb,pt]);
    const yr=Rs.length?d3.scaleLinear().domain([0,mx(Rs)*1.08]).nice().range([H-pb,pt]):null;
    const axl=(Ls[0]&&Ls[0].ax)||cmp, axr=(Rs[0]&&Rs[0].ax)||cmp;
    const tl=yl.ticks(4), tr=yr?yr.ticks(4):[];
    const ml=Math.ceil(textW(svg,tl.map(axl),''))+10;
    const mr=yr?Math.ceil(textW(svg,tr.map(axr),''))+10:8;
    const dates=rows.map(r=>r.date);
    const x=d3.scaleBand().domain(dates).range([ml,W-mr]).padding(.2);
    const g=svg.append('g').attr('class','gy-ax');
    tl.forEach(t=>{
      g.append('line').attr('class','gy-grid').attr('x1',ml).attr('x2',W-mr).attr('y1',yl(t)).attr('y2',yl(t));
      g.append('text').attr('x',ml-6).attr('y',yl(t)+4).attr('text-anchor','end').text(axl(t));
    });
    tr.forEach(t=>{ g.append('text').attr('x',W-mr+6).attr('y',yr(t)+4).attr('text-anchor','start').text(axr(t)); });
    g.append('line').attr('class','gy-axl').attr('x1',ml).attr('x2',W-mr).attr('y1',H-pb).attr('y2',H-pb);
    const step=Math.ceil(dates.length/Math.max(1,Math.floor((W-ml-mr)/46)));
    dates.forEach((d,i)=>{ if(i%step===0) g.append('text').attr('x',x(d)+x.bandwidth()/2).attr('y',H-8).attr('text-anchor','middle').text(fmtD2(d)); });
    const guide=svg.append('rect').attr('y',pt).attr('height',H-pb-pt).attr('width',x.step()).style('fill','var(--color-fg)').style('fill-opacity',.06).style('visibility','hidden');
    const bar=o.series.find(s=>s.type==='bar');
    if(bar){
      const sc=bar.axis==='r'?yr:yl;
      svg.append('g').selectAll('rect').data(rows).join('rect')
        .attr('x',r=>x(r.date)).attr('width',x.bandwidth()).attr('rx',2)
        .attr('y',r=>sc(r[bar.key]||0)).attr('height',r=>Math.max(0,sc(0)-sc(r[bar.key]||0)))
        .style('fill',bar.c).style('opacity',.9);
    }
    o.series.forEach(s=>{
      if(s.type==='bar') return;
      const sc=s.axis==='r'?yr:yl;
      const ln=d3.line().defined(r=>r[s.key]!=null).x(r=>x(r.date)+x.bandwidth()/2).y(r=>sc(r[s.key]));
      svg.append('path').attr('d',ln(rows)).style('fill','none').style('stroke',s.c).style('stroke-width',2).style('stroke-linejoin','round');
      svg.append('g').selectAll('circle').data(rows.filter(r=>r[s.key]!=null)).join('circle')
        .attr('cx',r=>x(r.date)+x.bandwidth()/2).attr('cy',r=>sc(r[s.key])).attr('r',2.5).style('fill',s.c);
    });
    if(o.ref){
      const sc=o.ref.axis==='r'?yr:yl; const yy=sc(o.ref.value);
      svg.append('line').attr('class','gy-ref').attr('x1',ml).attr('x2',W-mr).attr('y1',yy).attr('y2',yy);
      svg.append('text').attr('class','gy-reftd').attr('x',W-mr-4).attr('y',yy-4).attr('text-anchor','end').text(o.ref.label);
    }
    const tip=mkTip(el);
    const hit=svg.append('rect').attr('x',ml).attr('y',pt).attr('width',W-mr-ml).attr('height',H-pb-pt).style('fill','transparent');
    hit.on('pointermove',ev=>{
      const px=d3.pointer(ev,svg.node())[0];
      const idx=Math.max(0,Math.min(rows.length-1,Math.floor((px-ml)/x.step())));
      const r=rows[idx];
      guide.attr('x',x(r.date)-(x.step()-x.bandwidth())/2).style('visibility','visible');
      tip.show([fmtDW(r.date)].concat(o.series.map(s=>s.label+': '+(r[s.key]==null?'—':s.fmt(r[s.key])))),ev);
    }).on('pointerleave',()=>{ tip.hide(); guide.style('visibility','hidden'); });
  }

  /* ---------- 차트: 가로 막대 (1등만 진하게) ---------- */
  function hbar(el,rows,o){
    el.replaceChildren();
    if(!rows.length){ note(el,'표시할 데이터가 없어요'); return; }
    const W=Math.max(240,el.clientWidth||300), rh=30, H=rows.length*rh+6;
    const svg=d3.select(el).append('svg').attr('class','gy-svg').attr('width','100%').attr('viewBox','0 0 '+W+' '+H)
      .attr('role','img').attr('aria-label',o.aria);
    const lw=Math.ceil(textW(svg,rows.map(r=>r.label),'gy-bl'))+8;
    const vw=Math.ceil(textW(svg,rows.map(r=>o.fmt(r.value)),'gy-bv'))+8;
    const mxv=d3.max(rows,r=>r.value||0)||1;
    const x=d3.scaleLinear().domain([0,mxv]).range([0,Math.max(10,W-lw-vw-4)]);
    rows.forEach((r,i)=>{
      const y=i*rh+3;
      svg.append('text').attr('class','gy-bl').attr('x',lw-8).attr('y',y+rh/2+1).attr('text-anchor','end').attr('dominant-baseline','middle').text(r.label);
      svg.append('rect').attr('x',lw).attr('y',y+5).attr('height',rh-12).attr('width',Math.max(1,x(r.value||0))).attr('rx',4)
        .style('fill',i===0?PAL.acc:PAL.bar).style('opacity',i===0?1:.75);
      svg.append('text').attr('class','gy-bv').attr('x',lw+Math.max(1,x(r.value||0))+6).attr('y',y+rh/2+1).attr('dominant-baseline','middle').text(o.fmt(r.value));
    });
  }

  /* ---------- 표 ---------- */
  const T={
    tb_camp:{ds:'camp_tree',body:'ov_camp_body',key:["id"],def:["cost", "desc"],tree:true,cols:[{k:'name',kind:'tree'},{k:'n',f:f0},{k:'cost',f:fW,bar:1},{k:'imp',f:f0},{k:'clk',f:f0},{k:'ctr',f:fP2,heat:'hi'},{k:'cpc',f:fW,heat:'lo'},{k:'cpm',f:fW},{k:'db',f:f0,bar:1},{k:'cpa',f:fW,heat:'lo'},{k:'cvr',f:fP2,heat:'hi'},{k:'rsv',f:f0},{k:'rsv_cpa',f:fW,heat:'lo'},{k:'pay',f:f0},{k:'fee',f:fW},{k:'roas',f:fP,heat:'hi'}]},
    tb_meta:{ds:'meta_daily',body:'mt_daily_body',key:["date"],def:["date", "asc"],cols:[{k:'date',f:fmtD2,text:1},{k:'cost',f:fW,bar:1},{k:'imp',f:f0},{k:'clk',f:f0},{k:'ctr',f:fP2,heat:'hi'},{k:'cpc',f:fW,heat:'lo'},{k:'cpm',f:fW},{k:'db',f:f0,bar:1},{k:'cpa',f:fW,heat:'lo'},{k:'cvr',f:fP2,heat:'hi'},{k:'rsv',f:f0},{k:'rsv_cpa',f:fW,heat:'lo'},{k:'pay',f:f0},{k:'fee',f:fW},{k:'roas',f:fP,heat:'hi'}]},
    tb_group:{ds:'group_agg',body:'gp_body',key:["id"],def:["cost", "desc"],dim:'dim',cols:[{k:'name',kind:'name'},{k:'n',f:f0},{k:'cost',f:fW,bar:1},{k:'imp',f:f0},{k:'clk',f:f0},{k:'ctr',f:fP2,heat:'hi'},{k:'cpc',f:fW,heat:'lo'},{k:'cpm',f:fW},{k:'db',f:f0,bar:1},{k:'cpa',f:fW,heat:'lo'},{k:'cvr',f:fP2,heat:'hi'},{k:'rsv',f:f0},{k:'rsv_cpa',f:fW,heat:'lo'},{k:'rsv_rate',f:fP2,heat:'hi'},{k:'pay',f:f0},{k:'fee',f:fW},{k:'roas',f:fP,heat:'hi'}]},
    tb_angle:{ds:'angles_agg',body:'cr_angles_body',key:["id"],def:["cost", "desc"],dim:'grp',cols:[{k:'angle',kind:'name'},{k:'n',f:f0},{k:'cost',f:fW,bar:1},{k:'imp',f:f0},{k:'clk',f:f0},{k:'ctr',f:fP2,heat:'hi'},{k:'cpc',f:fW,heat:'lo'},{k:'cpm',f:fW},{k:'db',f:f0,bar:1},{k:'cpa',f:fW,heat:'lo'},{k:'cvr',f:fP2,heat:'hi'},{k:'rsv',f:f0},{k:'rsv_cpa',f:fW,heat:'lo'},{k:'rsv_rate',f:fP2,heat:'hi'},{k:'pay',f:f0},{k:'fee',f:fW},{k:'roas',f:fP,heat:'hi'}]},
    tb_ads:{ds:'ads_agg',body:'cr_ads_body',key:["ad"],def:["cost", "desc"],filter:true,cols:[{k:'ad',kind:'name'},{k:'promo',kind:'chip'},{k:'cost',f:fW,bar:1},{k:'imp',f:f0},{k:'clk',f:f0},{k:'ctr',f:fP2,heat:'hi'},{k:'cpc',f:fW,heat:'lo'},{k:'cpm',f:fW},{k:'db',f:f0,bar:1},{k:'cpa',f:fW,heat:'lo'},{k:'cvr',f:fP2,heat:'hi'},{k:'rsv',f:f0},{k:'rsv_cpa',f:fW,heat:'lo'},{k:'rsv_rate',f:fP2,heat:'hi'},{k:'pay',f:f0},{k:'fee',f:fW},{k:'roas',f:fP,heat:'hi'}]}
  };
  T.tb_setup={ds:'setup_active',body:'lib_setup_body',key:['ref_code'],def:['ref_code','asc'],cols:[{k:'ref_code',kind:'name'},{k:'campaign',kind:'name'},{k:'target',kind:'name'},{k:'ad',kind:'name'},{k:'check',kind:'note'}]};
  function cmpVal(a,b,dir){
    const an=a==null, bn=b==null;
    if(an&&bn) return 0; if(an) return 1; if(bn) return -1;
    const r=typeof a==='string'?a.localeCompare(b,'ko'):a-b;
    return dir==='desc'?-r:r;
  }
  function baselines(rows){
    const s=k=>rows.reduce((a,r)=>a+(r[k]||0),0);
    const d=(a,b)=>s(b)?s(a)/s(b):null;
    return {ctr:d('clk','imp'),cpc:d('cost','clk'),cvr:d('db','clk'),cpa:d('cost','db'),rsv_cpa:d('cost','rsv'),rsv_rate:d('rsv','db'),roas:d('fee','cost')};
  }
  function creativeRows(src){
    const q=S.q.trim().toLowerCase();
    return src.filter(r=>(!S.angle||r.angle===S.angle)&&(r.cost||0)>=S.minCost&&(r.db||0)>=S.minDb&&(!q||String(r.ad).toLowerCase().indexOf(q)>=0));
  }
  function nameCell(td,r,c){
    td.className='l';
    if(c.kind==='camp'){
      const a=document.createElement('span'); a.className='gy-pn'; a.textContent=r.purpose||r.camp;
      td.appendChild(a);
      if(r.targeting){ td.appendChild(document.createTextNode(' ')); const ch=document.createElement('span'); ch.className='gy-chip'; ch.textContent=r.targeting; td.appendChild(ch); }
    } else if(c.kind==='tree'){
      const sp=document.createElement('span'); if(r.level===0) sp.className='gy-pn'; sp.textContent=r.name; td.appendChild(sp);
    } else if(c.kind==='note'){
      if(r[c.k]){ const ch=document.createElement('span'); ch.className='gy-chip acc'; ch.textContent=String(r[c.k]); td.appendChild(ch); }
    } else if(c.kind==='chip'){
      const ch=document.createElement('span'); ch.className='gy-chip'+(r[c.k]==='블프'?' acc':''); ch.textContent=r[c.k]==null?'—':String(r[c.k]); td.appendChild(ch);
    } else {
      td.textContent=r[c.k]==null?'—':String(r[c.k]);
      if(c.k==='ad'&&r.off){ td.appendChild(document.createTextNode(' ')); td.appendChild(offChip()); }
    }
  }
  Object.keys(T).forEach(id=>{
    const cfg=T[id];
    dash.draw(cfg.body,tbody=>{
      const table=document.getElementById(id);
      if(guard(tbody,[cfg.ds])){ tbody.replaceChildren(); return; }
      let rows=dash.data(cfg.ds).data.slice();
      if(cfg.dim) rows=rows.filter(r=>r.dim===S[cfg.dim]);
      if(cfg.filter) rows=creativeRows(rows);
      const st=S.sort[id]||cfg.def;
      if(!cfg.tree) rows.sort((a,b)=>cmpVal(a[st[0]],b[st[0]],st[1]));
      const baseRows=cfg.tree?rows.filter(r=>r.level===1):rows;
      const base=baselines(baseRows);
      const mx={}; cfg.cols.forEach(c=>{ if(c.bar) mx[c.k]=d3.max(baseRows,r=>r[c.k]||0)||1; });
      tbody.replaceChildren();
      if(!rows.length){
        const tr=document.createElement('tr'); const td=document.createElement('td');
        td.colSpan=cfg.cols.length; td.className='l'; td.textContent='조건에 맞는 행이 없어요'; tr.appendChild(td); tbody.appendChild(tr);
      }
      rows.forEach(r=>{
        const tr=document.createElement('tr');
        if(cfg.tree) tr.className='gy-tr'+r.level;
        if(r.off) tr.classList.add('gy-off');
        tr.setAttribute('data-key',cfg.key.map(k=>encodeURIComponent(r[k])).join(','));
        const total=cfg.tree&&r.level===0;
        cfg.cols.forEach(c=>{
          const td=document.createElement('td');
          if(c.kind||(c.text&&!c.f)){ nameCell(td,r,c); }
          else {
            if(c.text) td.className='l';
            const v=r[c.k];
            td.textContent=c.f?c.f(v):(v==null?'—':String(v));
            if(c.bar&&v!=null&&!total){
              const p=Math.max(0,Math.min(100,v/mx[c.k]*100));
              td.style.backgroundImage='linear-gradient(270deg,'+tint(16)+' '+p+'%,transparent '+p+'%)';
            }
            if(c.heat&&!total&&v!=null&&base[c.k]!=null&&(r.db||0)>=MIN_DB&&!(c.k==='rsv_cpa'&&!r.rsv)){
              const good=c.heat==='lo'?v<=base[c.k]:v>=base[c.k];
              if(good) td.style.backgroundColor=tint(20);
            }
          }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      if(table) table.querySelectorAll('th[data-sort]').forEach(th=>{
        th.classList.remove('asc','desc');
        if(th.getAttribute('data-sort')===st[0]) th.classList.add(st[1]);
      });
    });
  });
  document.querySelectorAll('.gy-table[data-sortable] th[data-sort]').forEach(th=>{
    th.addEventListener('click',()=>{
      const table=th.closest('table'); const cfg=T[table.id]; if(!cfg) return;
      const k=th.getAttribute('data-sort'); const cur=S.sort[table.id]||cfg.def;
      const text=th.classList.contains('l');
      S.sort[table.id]=[k,cur[0]===k?(cur[1]==='desc'?'asc':'desc'):(text?'asc':'desc')];
      dash.draw(cfg.body);
    });
  });

  /* ---------- 기간 선택 ---------- */
  function bounds(){
    const g=dash.data('daily_g'); if(g.status!=='ok'||!g.data.length) return null;
    const ds=g.data.map(r=>r.date).sort(); return [ds[0],ds[ds.length-1]];
  }
  function syncPreset(){
    const b=bounds(); const p=dash.params();
    document.querySelectorAll('.gy-seg button[data-preset]').forEach(btn=>{
      const k=btn.getAttribute('data-preset'); let on=false;
      if(k==='all') on=!p.start&&!p.end;
      else if(b){
        const d=parseD(b[1]); d.setUTCDate(d.getUTCDate()-(Number(k)-1));
        const s=fmtISO(d); on=(p.start===s||(!p.start&&s<=b[0]))&&(!p.end||p.end===b[1])&&!!p.start;
      }
      btn.setAttribute('aria-pressed',String(on));
    });
  }
  document.querySelectorAll('.gy-seg button[data-preset]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const k=btn.getAttribute('data-preset');
      if(k==='all'){ dash.setParams({start:'',end:''}); return; }
      const b=bounds(); if(!b) return;
      const d=parseD(b[1]); d.setUTCDate(d.getUTCDate()-(Number(k)-1));
      let s=fmtISO(d); if(s<=b[0]) s=b[0];
      dash.setParams({start:s,end:''});
    });
  });
  function dateDraw(name,which){
    dash.draw(name,el=>{
      const b=bounds(); if(!b) return;
      const p=dash.params();
      el.min=b[0]; el.max=b[1];
      if(document.activeElement!==el) el.value=(which==='start'?p.start:p.end)||(which==='start'?b[0]:b[1]);
      el.onchange=()=>{
        const cur=dash.params();
        if(!(el.value&&el.validity.valid)){ el.value=(which==='start'?cur.start:cur.end)||(which==='start'?b[0]:b[1]); return; }
        const s=which==='start'?el.value:(cur.start||b[0]), e=which==='end'?el.value:(cur.end||b[1]);
        if(s>e){ el.value=(which==='start'?cur.start:cur.end)||(which==='start'?b[0]:b[1]); return; }
        dash.setParams({start:s===b[0]?'':s,end:e===b[1]?'':e});
      };
      el.onblur=()=>{ const cur=dash.params(); el.value=(which==='start'?cur.start:cur.end)||(which==='start'?b[0]:b[1]); };
      syncPreset();
    });
  }
  dateDraw('pd_start','start'); dateDraw('pd_end','end');
  const PAGE_T0=new Date();
  const fmtT=d=>d.toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false});
  dash.draw('hd_fresh',el=>{
    const g=dash.data('daily_g');
    const last=(g.status==='ok'&&g.data.length)?g.data[g.data.length-1].date:null;
    const at=(dash.loadedAt&&dash.loadedAt())||PAGE_T0;
    el.textContent=(last?'데이터 '+fmtD2(last)+'까지 · ':'')+fmtT(at)+' 불러옴';
  });
  const refreshBtn=document.getElementById('gy-refresh');
  if(refreshBtn) refreshBtn.addEventListener('click',()=>{
    refreshBtn.disabled=true; refreshBtn.textContent='불러오는 중…';
    const done=()=>{ refreshBtn.disabled=false; refreshBtn.textContent='↻ 새로고침'; };
    if(dash.reload){ Promise.resolve(dash.reload()).then(done,done); } else { location.reload(); }
  });
  dash.draw('hd_basis',el=>{
    const g=dash.params().basis==='gross';
    el.textContent='광고비 '+(g?'Gross':'Net')+', VAT-';
    document.querySelectorAll('.gy-seg button[data-basis]').forEach(b=>b.setAttribute('aria-pressed',String(b.getAttribute('data-basis')===(g?'gross':'net'))));
  });
  document.querySelectorAll('.gy-seg button[data-basis]').forEach(b=>{
    b.addEventListener('click',()=>{ dash.setParams({basis:b.getAttribute('data-basis')}); });
  });
  dash.draw('hd_range',el=>{
    const r=rangeText();
    el.textContent=r?((isAll()?'전체 ':'선택 ')+r):'—';
  });

  /* ---------- 문장 ---------- */
  function kc(key){
    const d=dash.data('kpi_cards'); if(d.status!=='ok') return null;
    return d.data.find(x=>x.key===key)||null;
  }
  function cp(){
    const d=dash.data('campaign_progress'); if(d.status!=='ok'||!d.data.length) return null;
    return d.data[0];
  }
  [['t_dayp','day_pct',v=>fP(v,1)],['t_budp','budget_pct',v=>fP(v,1)]
  ].forEach(a=>dash.draw(a[0],el=>{ const r=cp(); const v=r?r[a[1]]:null; el.textContent=v==null?'—':a[2](v); }));
  [['t_cpa','cpa','value',fW],['t_gap','cpa','gap',fS],['t_rsv','rsv','value',f0],['t_roas','roas','value',fP]
  ].forEach(a=>dash.draw(a[0],el=>{ const r=kc(a[1]); const v=r?r[a[2]]:null; el.textContent=v==null?'—':a[3](v); }));
  dash.draw('t_flag',el=>{ const n=document.getElementById('take-note'); if(n) n.hidden=isAll(); });
  dash.draw('ov_dd',el=>{ const r=kc('cost'); el.textContent=r?fmtD2(r.date):'—'; });

  /* ---------- 개요: 지표 카드 ---------- */
  const CARDS_IN=[['cost','광고비',fW],['imp','노출',f0],['clk','클릭',f0],['ctr','CTR',fP2],['cpc','CPC',fW],['cpm','CPM',fW]];
  const CARDS_CV=[['db','DB 합계',f0],['cpa','DB CPA',fW],['cvr','CVR (클릭→DB)',fP2],['rsv','예약DB',f0],['rsv_cpa','예약 CPA',fW],['pay','결제 수',f0],['fee','가입비 매출',fW],['roas','ROAS',fP]];
  function spark(vals){
    const NS='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(NS,'svg');
    svg.setAttribute('class','gy-spark'); svg.setAttribute('viewBox','0 0 100 26'); svg.setAttribute('preserveAspectRatio','none'); svg.setAttribute('aria-hidden','true');
    const ok=vals.filter(v=>v!=null);
    if(ok.length<2) return svg;
    const lo=d3.min(ok), hi=d3.max(ok), span=(hi-lo)||1;
    const x=d3.scaleLinear().domain([0,vals.length-1]).range([1,99]);
    const y=v=>24-(v-lo)/span*22;
    const ln=d3.line().defined(v=>v!=null).x((v,i)=>x(i)).y(y);
    const p=document.createElementNS(NS,'path');
    p.setAttribute('d',ln(vals)); p.style.fill='none'; p.style.stroke=PAL.line; p.style.strokeWidth='1.5'; p.setAttribute('vector-effect','non-scaling-stroke');
    svg.appendChild(p);
    return svg;
  }
  function mk(tag,cls,txt){ const e=document.createElement(tag); if(cls) e.className=cls; if(txt!=null) e.textContent=txt; return e; }
  function mark(e,src,field,where){ e.setAttribute('data-source',src); e.setAttribute('data-field',field); e.setAttribute('data-where',where); return e; }
  function drawCards(el,defs){
    if(guard(el,['kpi_cards','daily_p'])) return;
    el.replaceChildren();
    const days=dash.data('daily_p').data;
    defs.forEach(c=>{
      const r=kc(c[0]); if(!r) return;
      const card=mk('div','gy-kpi');
      card.appendChild(mk('div','gy-kpi-l',c[1]));
      card.appendChild(mark(mk('div','gy-kpi-v',r.value==null?'—':c[2](r.value)),'kpi_cards','value','key='+c[0]));
      const d=mk('div','gy-d');
      d.appendChild(mk('span',null,'전일 대비'));
      if(r.delta!=null){
        const up=r.delta>=0;
        const pill=mk('span','gy-dl '+(up?'up':'dn'),up?'▲ ':'▼ ');
        pill.appendChild(mark(mk('span',null,fS(r.delta)),'kpi_cards','delta','key='+c[0]));
        d.appendChild(pill);
      } else d.appendChild(mk('span',null,'—'));
      card.appendChild(d);
      card.appendChild(spark(days.map(x=>x[c[0]])));
      if(c[0]==='cpa'){
        const s=mk('div','gy-kpi-s');
        s.appendChild(document.createTextNode('목표 '));
        s.appendChild(mark(mk('b',null,fW(r.target)),'kpi_cards','target','key=cpa'));
        s.appendChild(document.createTextNode(' 대비 '));
        s.appendChild(mark(mk('b',null,fS(r.gap)),'kpi_cards','gap','key=cpa'));
        card.appendChild(s);
      }
      el.appendChild(card);
    });
  }
  dash.draw('ov_cards_in',el=>drawCards(el,CARDS_IN));
  dash.draw('ov_cards_cv',el=>drawCards(el,CARDS_CV));

  /* ---------- 개요: 차트·퍼널 ---------- */
  dash.draw('ov_c1',el=>{
    if(guard(el,['daily_p'])) return;
    xyChart(el,dash.data('daily_p').data,{aria:'일별 광고비와 DB 건수',series:[
      {key:'cost',label:'광고비',type:'bar',fmt:fW},
      {key:'db',label:'DB',type:'line',axis:'r',fmt:f0}
    ]});
  });
  dash.draw('ov_c2',el=>{
    if(guard(el,['daily_p','kpi_cards'])) return;
    const t=kc('cpa');
    xyChart(el,dash.data('daily_p').data,{aria:'일별 DB CPA와 목표',series:[
      {key:'cpa',label:'DB CPA',type:'line',fmt:fW}
    ],ref:(t&&t.target!=null)?{value:t.target,label:'목표 '+fW(t.target)}:null});
  });
  dash.draw('ov_funnel',el=>{
    if(guard(el,['funnel_steps'])) return;
    el.replaceChildren();
    const rows=dash.data('funnel_steps').data;
    const lg=v=>Math.log10((v||0)+1);
    const mx=d3.max(rows,r=>lg(r.value))||1;
    rows.forEach((r,i)=>{
      const row=mk('div','gy-fr');
      row.appendChild(mk('div',null,r.step));
      const b=mk('div','gy-fb');
      const bi=document.createElement('i'); bi.style.width=Math.max(2,lg(r.value)/mx*100)+'%'; bi.style.background=PAL.acc; bi.style.opacity=String(1-i*0.14); b.appendChild(bi);
      row.appendChild(b);
      row.appendChild(mark(mk('div','gy-fv',f0(r.value)),'funnel_steps','value','step='+encodeURIComponent(r.step)));
      const x=mk('div','gy-fx');
      if(i&&r.rate!=null){ x.textContent=fP2(r.rate); mark(x,'funnel_steps','rate','step='+encodeURIComponent(r.step)); }
      row.appendChild(x); el.appendChild(row);
    });
  });

  /* ---------- 메타 상세 ---------- */
  function campSelect(sel){
    const g=dash.data('campaigns');
    const names=g.status==='ok'?g.data.map(r=>r.camp):[];
    sel.replaceChildren(new Option('전체 캠페인',''),...names.map(n=>new Option(n,n)));
    sel.value=dash.params().camp||'';
    sel.onchange=()=>{ dash.setParams({camp:sel.value}); };
  }
  dash.draw('mt_select',campSelect);
  dash.draw('mt_select2',campSelect);
  [['mt_c1','노출과 CPM',[{key:'imp',label:'노출',type:'bar',fmt:f0},{key:'cpm',label:'CPM',type:'line',axis:'r',fmt:fW}]],
   ['mt_c2','클릭과 CTR',[{key:'clk',label:'클릭',type:'bar',fmt:f0},{key:'ctr',label:'CTR',type:'line',axis:'r',fmt:fP2,ax:v=>fP(v,1)}]],
   ['mt_c3','광고비와 CPC',[{key:'cost',label:'광고비',type:'bar',fmt:fW},{key:'cpc',label:'CPC',type:'line',axis:'r',fmt:fW}]],
   ['mt_c4','DB와 DB CPA',[{key:'db',label:'DB',type:'bar',fmt:f0},{key:'cpa',label:'DB CPA',type:'line',axis:'r',fmt:fW}]],
   ['mt_c5','예약DB와 예약 CPA',[{key:'rsv',label:'예약DB',type:'bar',fmt:f0},{key:'rsv_cpa',label:'예약 CPA',type:'line',axis:'r',fmt:fW}]],
   ['mt_c6','가입비 매출과 ROAS',[{key:'fee',label:'가입비 매출',type:'bar',fmt:fW},{key:'roas',label:'ROAS',type:'line',axis:'r',fmt:fP,ax:v=>fP(v,0)}]]
  ].forEach(c=>dash.draw(c[0],el=>{
    if(guard(el,['meta_daily'])) return;
    xyChart(el,dash.data('meta_daily').data,{aria:'일별 '+c[1],series:c[2]});
  }));

  /* ---------- 그룹별 ---------- */
  function dimRows(key,asc){
    return dash.data('group_agg').data.filter(r=>r.dim===S.dim&&r[key]!=null)
      .map(r=>({label:r.name,value:r[key]})).sort((a,b)=>asc?a.value-b.value:b.value-a.value);
  }
  [['gp_c1','cpa',fW,true,'DB CPA'],['gp_c2','ctr',fP2,false,'CTR'],['gp_c3','rsv_rate',fP2,false,'DB에서 예약으로 넘어간 비율'],['gp_c4','roas',fP,false,'ROAS']].forEach(c=>
    dash.draw(c[0],el=>{
      if(guard(el,['group_agg'])) return;
      hbar(el,dimRows(c[1],c[3]),{fmt:c[2],aria:S.dim+'별 '+c[4]});
    })
  );
  dash.draw('gp_camp',sel=>{
    const g=dash.data('group_agg');
    const names=g.status==='ok'?g.data.filter(r=>r.dim==='캠페인').map(r=>r.name).sort():[];
    sel.replaceChildren(new Option('전체 캠페인',''),...names.map(n=>new Option(n,n)));
    sel.value=dash.params().gcamp||'';
    sel.disabled=S.dim==='캠페인';
    sel.onchange=()=>{ dash.setParams({gcamp:sel.value}); };
  });
  document.querySelectorAll('.gy-seg button[data-dim]').forEach(b=>{
    b.addEventListener('click',()=>{
      S.dim=b.getAttribute('data-dim');
      document.querySelectorAll('.gy-seg button[data-dim]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
      ['gp_c1','gp_c2','gp_c3','gp_c4','gp_body','gp_camp'].forEach(n=>dash.draw(n));
    });
  });

  /* ---------- 소재별 ---------- */
  const CR_DRAWS=['cr_ads_body','cr_top'];
  /* ---------- 소재 피로도: 일자 × 소재 ---------- */
  // 조정할 값: minCost(최소 광고비), minDays(최소 게재 일수), win(초반·최근 비교 일수), ctrDrop·cpmUp·cpaUp(경고 기준), minDbWin(CPA 비교 최소 DB)
  const FAT={minCost:100000,minDays:5,win:3,ctrDrop:.2,cpmUp:.2,cpaUp:.3,minDbWin:3};
  dash.draw('cr_fatigue',el=>{
    if(guard(el,['ads_g','creative_master'])) return;
    const rows=dash.data('ads_g').data||[];
    const hide=new Set((dash.data('creative_master').data||[]).filter(m=>m.active===false).map(m=>m.ckey));
    const byC=new Map();
    rows.forEach(r=>{
      const ck=String(r.ad||'').replace(/_(ALC|LAL|interest_[A-Za-z]+)$/,'');
      if(!r.date||hide.has(ck)) return;
      let c=byC.get(ck); if(!c){ c={ck:ck,m:new Map(),cost:0}; byC.set(ck,c); }
      let d=c.m.get(r.date); if(!d){ d={date:r.date,cost:0,imp:0,clk:0,db:0}; c.m.set(r.date,d); }
      d.cost+=r.cost||0; d.imp+=r.imp||0; d.clk+=r.clk||0; d.db+=r.db||0; c.cost+=r.cost||0;
    });
    const dayN=s=>Math.round(Date.parse(s+'T00:00:00Z')/86400000);
    const last=rows.reduce((a,r)=>r.date>a?r.date:a,'');
    const sum=ds=>{
      const t=ds.reduce((a,d)=>({cost:a.cost+d.cost,imp:a.imp+d.imp,clk:a.clk+d.clk,db:a.db+d.db}),{cost:0,imp:0,clk:0,db:0});
      return Object.assign(t,{ctr:t.imp?t.clk/t.imp:null,cpm:t.imp?t.cost/t.imp*1000:null,cpa:(t.db&&t.cost)?t.cost/t.db:null});
    };
    const chg=(a,b)=>(a!=null&&b!=null&&a>0)?b/a-1:null;
    const list=[], byK=new Map();
    byC.forEach(c=>{
      const ds=[...c.m.values()].filter(d=>d.cost>0&&d.imp>0).sort((a,b)=>a.date<b.date?-1:1);
      if(!ds.length||c.cost<FAT.minCost) return;
      const s0=dayN(ds[0].date);
      ds.forEach(d=>{ const k=dayN(d.date)-s0+1; let a=byK.get(k); if(!a){ a=[]; byK.set(k,a); } a.push(Object.assign({ck:c.ck},d)); });
      if(ds.length<FAT.minDays) return;
      const w=Math.min(FAT.win,Math.floor(ds.length/2));
      const base=sum(ds.slice(0,w)), cur=sum(ds.slice(-w));
      const dCtr=chg(base.ctr,cur.ctr), dCpm=chg(base.cpm,cur.cpm);
      const dCpa=(base.db>=FAT.minDbWin&&cur.db>=FAT.minDbWin)?chg(base.cpa,cur.cpa):null;
      const sig=[dCtr!=null&&dCtr<=-FAT.ctrDrop, dCpm!=null&&dCpm>=FAT.cpmUp, dCpa!=null&&dCpa>=FAT.cpaUp];
      list.push({ck:c.ck,n:ds.length,age:dayN(last)-s0+1,cost:c.cost,base:base,cur:cur,dCtr:dCtr,dCpm:dCpm,dCpa:dCpa,sig:sig,
        hits:sig.filter(Boolean).length,stopped:ds[ds.length-1].date<last,spark:ds.map(d=>d.clk/d.imp)});
    });
    el.replaceChildren();
    const mk=(t,c,x)=>{ const e=document.createElement(t); if(c) e.className=c; if(x!=null) e.textContent=x; return e; };
    if(!list.length&&!byK.size){ note(el,'피로도를 볼 만큼 광고비가 쌓인 소재가 아직 없어요'); return; }

    /* 1) 게재 일수별 평균 추이 */
    const pts=[...byK.keys()].sort((a,b)=>a-b).map(k=>{
      const a=byK.get(k), t=sum(a); return {k:k,n:new Set(a.map(d=>d.ck)).size,ctr:t.ctr,cpm:t.cpm};
    }).filter(p=>p.n>=2);
    const box=mk('div'); box.style.cssText='display:flex;flex-wrap:wrap;gap:16px;margin-bottom:16px';
    el.appendChild(box);
    const line=(title,key,fmt)=>{
      const wrap=mk('div'); wrap.style.cssText='flex:1 1 280px;min-width:260px';
      wrap.appendChild(mk('p','gy-cap',title)); box.appendChild(wrap);
      const v=pts.filter(p=>p[key]!=null);
      if(v.length<2){ wrap.appendChild(mk('div','gy-empty','게재 일수가 더 쌓이면 그려져요')); return; }
      const W=420, H=190, ml=50, mr=12, pt=10, pb=24;
      const x=d3.scaleLinear().domain(d3.extent(v,p=>p.k)).range([ml,W-mr]);
      const y=d3.scaleLinear().domain([0,d3.max(v,p=>p[key])*1.1]).nice().range([H-pb,pt]);
      const svg=d3.select(wrap).append('svg').attr('class','gy-svg').attr('width','100%').attr('viewBox','0 0 '+W+' '+H).attr('role','img').attr('aria-label',title);
      const g=svg.append('g').attr('class','gy-ax');
      y.ticks(4).forEach(t=>{
        g.append('line').attr('class','gy-grid').attr('x1',ml).attr('x2',W-mr).attr('y1',y(t)).attr('y2',y(t));
        g.append('text').attr('x',ml-6).attr('y',y(t)+4).attr('text-anchor','end').text(fmt(t));
      });
      g.append('line').attr('class','gy-axl').attr('x1',ml).attr('x2',W-mr).attr('y1',H-pb).attr('y2',H-pb);
      const step=Math.ceil(v.length/Math.max(1,Math.floor((W-ml-mr)/34)));
      v.forEach((p,i)=>{ if(i%step===0) g.append('text').attr('x',x(p.k)).attr('y',H-8).attr('text-anchor','middle').text('D'+p.k); });
      svg.append('path').datum(v).attr('d',d3.line().x(p=>x(p.k)).y(p=>y(p[key]))).style('fill','none').style('stroke',PAL.line).style('stroke-width',2);
      svg.append('g').selectAll('circle').data(v).join('circle').attr('cx',p=>x(p.k)).attr('cy',p=>y(p[key])).attr('r',3).style('fill',PAL.line)
        .append('title').text(p=>'D'+p.k+' · '+fmt(p[key])+' · 소재 '+p.n+'개');
    };
    line('게재 일수별 CTR (D1 = 소재별 첫 광고비 발생일, 2개 이상 소재가 있는 일수만)','ctr',v=>fP(v,1));
    line('게재 일수별 CPM','cpm',fW);

    /* 2) 소재별 교체 신호 */
    if(!list.length){ el.appendChild(mk('p','gy-cap','게재 '+FAT.minDays+'일 이상·광고비 '+fW(FAT.minCost)+' 이상인 소재가 아직 없어요.')); return; }
    list.sort((a,b)=>(a.stopped-b.stopped)||(b.hits-a.hits)||(b.cost-a.cost));
    const tw=mk('div','gy-tw'), tb=mk('table','gy-table'); tw.appendChild(tb); el.appendChild(tw);
    const hr=mk('tr'); ['소재','게재 일수','광고비','CTR 초반 → 최근','CPM 초반 → 최근','DB CPA 초반 → 최근','일별 CTR','판정'].forEach((h,i)=>hr.appendChild(mk('th',i===0?'l':'',h)));
    tb.appendChild(mk('thead')).appendChild(hr);
    const body=mk('tbody'); tb.appendChild(body);
    const ns='http://www.w3.org/2000/svg';
    const spark=vals=>{
      const w=84,h=22,mx=Math.max.apply(null,vals)||1;
      const s=document.createElementNS(ns,'svg'); s.setAttribute('width',w); s.setAttribute('height',h); s.setAttribute('viewBox','0 0 '+w+' '+h);
      const p=document.createElementNS(ns,'polyline');
      p.setAttribute('points',vals.map((v,i)=>((i*(w-2)/Math.max(1,vals.length-1)+1).toFixed(1))+','+((h-2-(v/mx)*(h-4)).toFixed(1))).join(' '));
      p.setAttribute('fill','none'); p.setAttribute('stroke',PAL.line); p.setAttribute('stroke-width','1.5'); s.appendChild(p); return s;
    };
    const pair=(a,b,d,bad,fmt)=>{
      const td=mk('td','',fmt(a)+' → '+fmt(b)+(d==null?'':' ('+fS(d)+')'));
      if(bad){ td.style.color=PAL.line; td.style.fontWeight='600'; } return td;
    };
    list.forEach(r=>{
      const tr=mk('tr');
      tr.appendChild(mk('td','l',r.ck)); tr.appendChild(mk('td','',r.age+'일'+(r.n<r.age?' (집행 '+r.n+'일)':'')));
      tr.appendChild(mk('td','',fW(r.cost)));
      tr.appendChild(pair(r.base.ctr,r.cur.ctr,r.dCtr,r.sig[0],fP2));
      tr.appendChild(pair(r.base.cpm,r.cur.cpm,r.dCpm,r.sig[1],fW));
      tr.appendChild(pair(r.base.cpa,r.cur.cpa,r.dCpa,r.sig[2],fW));
      const sp=mk('td'); sp.appendChild(spark(r.spark)); tr.appendChild(sp);
      const v=r.stopped?'중단':r.hits>=2?'피로 의심':r.hits===1?'주의':'양호';
      const tdv=mk('td'); const chip=mk('span','gy-chip',v);
      if(!r.stopped&&r.hits>=2){ chip.style.background=PAL.line; chip.style.color='#fff'; }
      else if(!r.stopped&&r.hits===1){ chip.style.background=tint(25); }
      tdv.appendChild(chip); tr.appendChild(tdv); body.appendChild(tr);
    });
  });

  dash.draw('cr_angle',sel=>{
    const g=dash.data('angles_agg');
    const rows=g.status==='ok'?g.data.filter(r=>r.dim==='소구유형').sort((a,b)=>b.cost-a.cost):[];
    sel.replaceChildren(new Option('전체 소구유형',''),...rows.map(r=>new Option(r.angle,r.angle)));
    sel.value=S.angle;
    sel.onchange=()=>{S.angle=sel.value; CR_DRAWS.forEach(n=>dash.draw(n));};
  });
  const minSel=document.getElementById('cr-min');
  if(minSel) minSel.addEventListener('change',()=>{ S.minCost=Number(minSel.value)||0; CR_DRAWS.forEach(n=>dash.draw(n)); });
  const minDb=document.getElementById('cr-mindb');
  if(minDb) minDb.addEventListener('change',()=>{ S.minDb=Number(minDb.value)||0; CR_DRAWS.forEach(n=>dash.draw(n)); });
  const qIn=document.getElementById('cr-q');
  if(qIn) qIn.addEventListener('input',()=>{ S.q=qIn.value||''; CR_DRAWS.forEach(n=>dash.draw(n)); });
  const mSel=document.getElementById('cr-metric');
  if(mSel) mSel.addEventListener('change',()=>{ S.metric=mSel.value||'cpa'; dash.draw('cr_top'); });

  // TOP 5 항목: [이름, 좋은 방향, 포맷, 자격 조건]
  const TOPM={
    cpa:['DB CPA','asc',fW,r=>r.db>0],
    ctr:['CTR','desc',fP2,r=>r.imp>0],
    cpc:['CPC','asc',fW,r=>r.clk>0],
    cvr:['CVR','desc',fP2,r=>r.clk>0],
    db:['DB','desc',f0,r=>true],
    rsv_rate:['DB→예약','desc',fP2,r=>r.db>0],
    rsv_cpa:['예약 CPA','asc',fW,r=>r.rsv>0],
    roas:['ROAS','desc',fP,r=>r.cost>0],
    cost:['광고비','desc',fW,r=>true]
  };
  const SUBS=[['cost','광고비',fW],['db','DB',f0],['ctr','CTR',fP2],['cpa','DB CPA',fW]];
  // 소재 이미지: creative_images 표의 (ad, url) 한 줄이 한 소재예요. url은 images/ 폴더의 파일(예: images/결혼적합도-2.png)이나 https 주소만 받아요.
  const ckeyOf=ad=>String(ad).replace(/_(ALC|LAL|interest_economic|interest_marriage|interest_lifestyle)$/,'');
  function imgMap(){
    const g=dash.data('creative_images'); const m=new Map();
    if(g.status==='ok') g.data.forEach(r=>{ if(r.ad&&r.url&&/^(images\/|https?:\/\/)/.test(String(r.url))) m.set(String(r.ad),String(r.url)); });
    return m;
  }
  function imgIcon(){
    const NS='http://www.w3.org/2000/svg';
    const s=document.createElementNS(NS,'svg'); s.setAttribute('viewBox','0 0 24 24'); s.setAttribute('aria-hidden','true');
    s.style.fill='none'; s.style.stroke='currentColor'; s.style.strokeWidth='1.5'; s.style.strokeLinecap='round'; s.style.strokeLinejoin='round';
    const r=document.createElementNS(NS,'rect'); r.setAttribute('x','3'); r.setAttribute('y','4'); r.setAttribute('width','18'); r.setAttribute('height','16'); r.setAttribute('rx','2.5');
    const c=document.createElementNS(NS,'circle'); c.setAttribute('cx','9'); c.setAttribute('cy','10'); c.setAttribute('r','1.6');
    const p=document.createElementNS(NS,'path'); p.setAttribute('d','M4 18l5-5 4 4 3-3 4 4');
    s.appendChild(r); s.appendChild(c); s.appendChild(p);
    return s;
  }
  dash.draw('cr_img_flag',el=>{
    const n=imgMap().size;
    const none=document.getElementById('cr-img-none'), some=document.getElementById('cr-img-some');
    if(none) none.hidden=n>0;
    if(some) some.hidden=n===0;
  });
  dash.draw('cr_top',el=>{
    if(guard(el,['ads_agg'])) return;
    el.replaceChildren();
    const key=TOPM[S.metric]?S.metric:'cpa'; const m=TOPM[key];
    const asc=m[1]==='asc';
    const rows=creativeRows(dash.data('ads_agg').data).filter(r=>r[key]!=null&&m[3](r))
      .sort((a,b)=>asc?a[key]-b[key]:b[key]-a[key]).slice(0,5);
    if(!rows.length){ note(el,'조건에 맞는 소재가 없어요'); return; }
    const imgs=imgMap();
    rows.forEach((r,i)=>{
      const w='ad='+encodeURIComponent(r.ad);
      const card=mk('div','gy-tc');
      const im=mk('div','gy-im');
      const url=imgs.get(ckeyOf(r.ad))||imgs.get(String(r.ad));
      if(url){
        const img=document.createElement('img'); img.src=url; img.alt=r.ad+' 소재 이미지'; img.loading='lazy'; im.appendChild(img);
      } else {
        im.appendChild(imgIcon()); im.appendChild(mk('span',null,'소재 이미지'));
      }
      im.appendChild(mk('div','gy-rn'+(i<3?' top':''),String(i+1)));
      card.appendChild(im);
      const body=mk('div','gy-tcb');
      const tn=mk('div','gy-tn',r.ad); if(r.off){ tn.appendChild(document.createTextNode(' ')); tn.appendChild(offChip()); card.classList.add('gy-off'); }
      body.appendChild(tn);
      const tags=mk('div','gy-cs');
      [['angle',true],['style',false]].forEach(f=>{
        if(r[f[0]]) tags.appendChild(mark(mk('span','gy-chip'+(f[1]?' acc':''),r[f[0]]),'ads_agg',f[0],w));
      });
      body.appendChild(tags);
      const row=mk('div','gy-tm');
      row.appendChild(mk('span',null,m[0]));
      row.appendChild(mark(mk('b',null,m[2](r[key])),'ads_agg',key,w));
      body.appendChild(row);
      const sub=mk('div','gy-ts');
      SUBS.filter(s=>s[0]!==key).slice(0,3).forEach((s,j)=>{
        if(j) sub.appendChild(document.createTextNode(' · '));
        sub.appendChild(document.createTextNode(s[1]+' '));
        sub.appendChild(mark(mk('span',null,s[2](r[s[0]])),'ads_agg',s[0],w));
      });
      body.appendChild(sub);
      card.appendChild(body);
      el.appendChild(card);
    });
  });
  dash.draw('cr_ang_c1',el=>{
    if(guard(el,['angles_agg'])) return;
    const rows=dash.data('angles_agg').data.filter(r=>r.dim===S.grp&&r.db>=S.minDb&&r.cpa!=null).map(r=>({label:r.angle,value:r.cpa})).sort((a,b)=>a.value-b.value).slice(0,8);
    hbar(el,rows,{fmt:fW,aria:S.grp+'별 DB CPA 낮은 순'});
  });
  dash.draw('cr_ang_c2',el=>{
    if(guard(el,['angles_agg'])) return;
    const rows=dash.data('angles_agg').data.filter(r=>r.dim===S.grp&&r.db>=S.minDb&&r.ctr!=null).map(r=>({label:r.angle,value:r.ctr})).sort((a,b)=>b.value-a.value).slice(0,8);
    hbar(el,rows,{fmt:fP2,aria:S.grp+'별 CTR 높은 순'});
  });

  document.querySelectorAll('.gy-seg button[data-grp]').forEach(b=>{
    b.addEventListener('click',()=>{
      S.grp=b.getAttribute('data-grp');
      document.querySelectorAll('.gy-seg button[data-grp]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
      ['cr_ang_c1','cr_ang_c2','cr_angles_body'].forEach(n=>dash.draw(n));
    });
  });

  dash.draw('lib_gallery',el=>{
    if(guard(el,['creative_master'])) return;
    el.replaceChildren();
    const imgs=imgMap();
    dash.data('creative_master').data.filter(m=>m.active!==false).forEach(m=>{
      const w='ckey='+encodeURIComponent(m.ckey);
      const card=mk('div','gy-tc');
      const im=mk('div','gy-im');
      const url=imgs.get(m.ckey);
      if(url){
        const img=document.createElement('img'); img.src=url; img.alt=m.concept+' 소재 이미지'; img.loading='lazy'; im.appendChild(img);
      } else { im.appendChild(imgIcon()); im.appendChild(mk('span',null,'소재 이미지')); }
      card.appendChild(im);
      const body=mk('div','gy-tcb');
      const nm=mk('div','gy-tn');
      nm.appendChild(mark(mk('span',null,m.concept),'creative_master','concept',w));
      if(m.gender){ nm.appendChild(document.createTextNode(' · ')); nm.appendChild(mark(mk('span',null,m.gender),'creative_master','gender',w)); }
      if(OFF_CKEYS.has(m.ckey)){ nm.appendChild(document.createTextNode(' ')); nm.appendChild(offChip()); card.classList.add('gy-off'); }
      body.appendChild(nm);
      const chips=mk('div','gy-cs');
      [['campaign',true],['appeal',false],['style',false]].forEach(f=>{
        if(m[f[0]]) chips.appendChild(mark(mk('span','gy-chip'+(f[1]?' acc':''),m[f[0]]),'creative_master',f[0],w));
      });
      body.appendChild(chips);
      if(m.meta){
        const mb=mk('div','gy-meta');
        mb.appendChild(mk('div','gy-meta-k','META 광고 문구'));
        mb.appendChild(mk('div','gy-meta-h',m.meta.headline||''));
        const mbody=mk('div','gy-meta-b','');
        String(m.meta.body||'').split('\n').forEach((ln,j)=>{ if(j) mbody.appendChild(document.createElement('br')); mbody.appendChild(document.createTextNode(ln)); });
        mb.appendChild(mbody);
        if(m.meta.tags) mb.appendChild(mk('div','gy-meta-t',m.meta.tags));
        if(m.meta.desc) mb.appendChild(mk('div','gy-meta-d',m.meta.desc));
        if(m.meta.cta) mb.appendChild(mk('span','gy-ac-cta',m.meta.cta));
        body.appendChild(mb);
      }
      card.appendChild(body);
      el.appendChild(card);
    });
  });
  dash.draw('lib_dup',el=>{
    el.replaceChildren();
    const g=dash.data('setup_dupes');
    if(g.status!=='ok'||!g.data.length) return;
    el.appendChild(mk('div',null,'광고명이 같은 줄이 있어요. 이름이 같으면 메타 RAW와 DB를 광고 단위로 구분할 수 없으니 시트를 확인해 주세요.'));
    g.data.forEach(r=>{
      const d=mk('div');
      const w='ad='+encodeURIComponent(r.ad);
      d.appendChild(mark(mk('b',null,r.ad),'setup_dupes','ad',w));
      d.appendChild(document.createTextNode(' — 트래킹 코드 '));
      d.appendChild(mark(mk('span',null,r.codes),'setup_dupes','codes',w));
      el.appendChild(d);
    });
  });

  /* ---------- 탭 ---------- */
  function openTab(id){
    if(TABS.indexOf(id)<0) id='overview';
    S.tab=id;
    TABS.forEach(t=>{ const s=document.getElementById(t); if(s) s.hidden=(t!==id); });
    document.querySelectorAll('.gy-tab').forEach(b=>b.setAttribute('aria-selected',String(b.getAttribute('data-tab')===id)));
    dash.setLink(id);
    requestAnimationFrame(()=>{
      const names=new Set();
      document.querySelectorAll('#'+id+' [data-draw]').forEach(e=>names.add(e.getAttribute('data-draw')));
      names.forEach(n=>dash.draw(n));
    });
  }
  document.querySelectorAll('.gy-tab').forEach(b=>b.addEventListener('click',()=>openTab(b.getAttribute('data-tab'))));
  window.addEventListener('beforeprint',()=>{ TABS.forEach(t=>{const s=document.getElementById(t); if(s) s.hidden=false;}); });
  window.addEventListener('afterprint',()=>{ TABS.forEach(t=>{const s=document.getElementById(t); if(s) s.hidden=(t!==S.tab);}); });
  const h0=(location.hash||'').replace('#','');
  if(TABS.indexOf(h0)>=0&&h0!=='overview') openTab(h0);
})();
