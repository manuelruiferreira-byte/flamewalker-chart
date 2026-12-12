/* Flamewalker chart-pattern detector v1 (21 Nov 2026).
   Finds classic patterns on alternating swing points (the chart's own zigzag) and gives each a measured-move target,
   an invalidation level and a significance score. Only closed candles are used; every point carries the bar it
   became known on, so a back-test sees exactly what the chart would have shown.
   Patterns: head & shoulders (top / inverse), double top / bottom, triple top / bottom, ascending / descending /
   symmetrical triangle, rising / falling wedge, rectangle, ascending / descending channel.
   Status: FORMING (no breakout yet), CONFIRMED (a close beyond the trigger line), FAILED (invalidation crossed first).
   Drawing / research data only. No orders, no trade metrics. */
// Ported to an ES module for Flamewalker Chart Community Edition; detection logic unchanged.

const VERSION='FW_CHART_PATTERNS_v1';
const NAMES={HS_TOP:'Head & shoulders',HS_INV:'Inverse head & shoulders',DOUBLE_TOP:'Double top',DOUBLE_BOTTOM:'Double bottom',
  TRIPLE_TOP:'Triple top',TRIPLE_BOTTOM:'Triple bottom',ASC_TRIANGLE:'Ascending triangle',DESC_TRIANGLE:'Descending triangle',
  SYM_TRIANGLE:'Symmetrical triangle',RISING_WEDGE:'Rising wedge',FALLING_WEDGE:'Falling wedge',RECTANGLE:'Rectangle',
  ASC_CHANNEL:'Ascending channel',DESC_CHANNEL:'Descending channel'};
const MAX_AGE=150,MAX_BREAK_WAIT=60;

function atrSeries(b,n=14){
  const out=new Array(b.length).fill(NaN);let a=0;
  for(let i=1;i<b.length;i++){
    const tr=Math.max(b[i].h-b[i].l,Math.abs(b[i].h-b[i-1].c),Math.abs(b[i].l-b[i-1].c));
    a=i<=n?a+tr/n:(a*(n-1)+tr)/n;if(i>=n)out[i]=a;
  }
  return out;
}
const at=(l,i)=>l.p1+(l.p2-l.p1)*(i-l.i1)/((l.i2-l.i1)||1);
function fit(pts){
  if(pts.length===2)return {i1:pts[0].i,p1:pts[0].p,i2:pts[1].i,p2:pts[1].p,err:0};
  const n=pts.length,mx=pts.reduce((s,q)=>s+q.i,0)/n,my=pts.reduce((s,q)=>s+q.p,0)/n;
  let sxy=0,sxx=0;for(const q of pts){sxy+=(q.i-mx)*(q.p-my);sxx+=(q.i-mx)**2}
  const k=sxx?sxy/sxx:0,f=i=>my+k*(i-mx);
  const err=Math.max(...pts.map(q=>Math.abs(q.p-f(q.i))));
  return {i1:pts[0].i,p1:f(pts[0].i),i2:pts[n-1].i,p2:f(pts[n-1].i),err};
}
const flat=(l,i1,i2,a,h)=>Math.abs(at(l,i2)-at(l,i1))<=Math.max(0.8*a,0.12*h);

/* Walk candles after the pattern's last point: first close beyond the trigger confirms, first touch of the
   invalidation fails. trig(j) -> {up:number|null, down:number|null} trigger prices at candle j. */
function breakout(b,from,to,trig,inval){
  for(let j=from+1;j<=to;j++){
    const t=trig(j),x=b[j];
    if(inval&&((inval.dir>0&&x.l<=inval.p)||(inval.dir<0&&x.h>=inval.p)))return {status:'FAILED',at:j};
    if(t.up!=null&&x.c>t.up)return {status:'CONFIRMED',at:j,dir:1,level:t.up};
    if(t.down!=null&&x.c<t.down)return {status:'CONFIRMED',at:j,dir:-1,level:t.down};
    if(j-from>MAX_BREAK_WAIT)return {status:'EXPIRED',at:j};
  }
  return {status:'FORMING',at:null};
}

function detect(bars,pivots,opts={}){
  const b=bars||[],n=Number.isInteger(opts.n)?opts.n:b.length-1;
  const A=opts.atr||atrSeries(b);
  let P=(pivots||[]).filter(q=>q&&Number.isFinite(q.p)&&q.i<=n&&(q.at==null||q.at<=n));
  /* opts.developing: add the leg in progress (the extreme since the last confirmed swing) as a provisional point,
     so a pattern is seen while it forms (right shoulder, fifth touch), not only after it played out. */
  if(opts.developing&&P.length>=2){
    const lp=P[P.length-1],wasHigh=lp.p>P[P.length-2].p;let ext=null;
    for(let j=lp.i+1;j<=n;j++){const v=wasHigh?b[j].l:b[j].h;if(!ext||(wasHigh?v<ext.p:v>ext.p))ext={i:j,p:v}}
    const a0=A[n];
    if(ext&&a0>0&&Math.abs(ext.p-lp.p)>=a0)P=[...P,{i:ext.i,p:ext.p,provisional:true}];
  }
  const out=[];
  if(P.length<4||n<20)return out;
  const isHigh=k=>k>0?P[k].p>P[k-1].p:P[k].p>P[k+1].p;
  for(const end of [P.length-1,P.length-2]){
    if(end<3)continue;
    const last=P[end];if(n-last.i>MAX_AGE)continue;
    const a=A[last.i]||A[n];if(!(a>0))continue;
    const w=k=>P.slice(end-k+1,end+1);
    const push=(p)=>{p.name=NAMES[p.type];p.endPivot=end;out.push(p)};
    // ---- head & shoulders, 6 points: L H L H L H (top) or mirror
    if(end>=5){
      const s=w(6),top=isHigh(end);
      const sg=top?1:-1,[x0,s1,n1,hd,n2,s2]=s;
      const v=q=>sg*q.p;
      const prom=v(hd)-Math.max(v(s1),v(s2));
      if(prom>=0.5*a&&v(n1)<v(s1)&&v(n2)<v(s2)&&Math.abs(s1.p-s2.p)<=Math.max(0.75*a,0.6*prom)){
        const neck={i1:n1.i,p1:n1.p,i2:n2.i,p2:n2.p},h=Math.abs(hd.p-at(neck,hd.i));
        if(h>=2*a&&Math.abs(n1.p-n2.p)<=0.6*h){
          const br=breakout(b,s2.i,n,j=>top?{up:null,down:at(neck,j)}:{up:at(neck,j),down:null},{dir:-sg,p:hd.p});
          const lvl=br.status==='CONFIRMED'?at(neck,br.at):at(neck,n);
          push({type:top?'HS_TOP':'HS_INV',dir:-sg,points:[s1,n1,hd,n2,s2],lines:[{...neck,role:'neckline'}],height:h,
            status:br.status,breakAt:br.at,trigger:lvl,target:lvl-sg*h,invalidation:s2.p+sg*0.25*a,fitErr:Math.abs(s1.p-s2.p),a});
        }
      }
    }
    // ---- triple top / bottom, 5 points: H L H L H
    if(end>=4){
      const s=w(5),top=isHigh(end),sg=top?1:-1,[t1,l1,t2,l2,t3]=s;
      const ext=[t1,t2,t3].map(q=>q.p),hi=Math.max(...ext),lo=Math.min(...ext);
      const neckP=top?Math.min(l1.p,l2.p):Math.max(l1.p,l2.p),h=Math.abs((top?hi:lo)-neckP);
      if(h>=2*a&&(hi-lo)<=Math.max(0.6*a,0.12*h)&&sg*(t2.p-l1.p)>0&&sg*(t3.p-l2.p)>0){
        const br=breakout(b,t3.i,n,()=>top?{up:null,down:neckP}:{up:neckP,down:null},{dir:-sg,p:top?hi:lo});
        push({type:top?'TRIPLE_TOP':'TRIPLE_BOTTOM',dir:-sg,points:s,lines:[{i1:l1.i,p1:neckP,i2:t3.i,p2:neckP,role:'neckline'}],
          height:h,status:br.status,breakAt:br.at,trigger:neckP,target:neckP-sg*h,invalidation:(top?hi:lo)+sg*0.25*a,fitErr:hi-lo,a});
      }
    }
    // ---- double top / bottom, 3 points: H L H
    {
      const s=w(3),top=isHigh(end),sg=top?1:-1,[t1,m,t2]=s;
      const h=Math.abs((top?Math.max(t1.p,t2.p):Math.min(t1.p,t2.p))-m.p);
      if(h>=2.5*a&&Math.abs(t1.p-t2.p)<=Math.max(0.5*a,0.1*h)&&t2.i-t1.i>=8){
        const ext=top?Math.max(t1.p,t2.p):Math.min(t1.p,t2.p);
        const br=breakout(b,t2.i,n,()=>top?{up:null,down:m.p}:{up:m.p,down:null},{dir:-sg,p:ext});
        push({type:top?'DOUBLE_TOP':'DOUBLE_BOTTOM',dir:-sg,points:s,lines:[{i1:t1.i,p1:m.p,i2:t2.i,p2:m.p,role:'neckline'}],
          height:h,status:br.status,breakAt:br.at,trigger:m.p,target:m.p-sg*h,invalidation:ext+sg*0.25*a,fitErr:Math.abs(t1.p-t2.p),a});
      }
    }
    // ---- triangles, wedges, rectangles, channels: the last 5 swing points (textbook minimum of five touches)
    for(const k of [5]){
      if(end<k-1)continue;
      const s=w(k),hs=s.filter((q,j)=>isHigh(end-k+1+j)),ls=s.filter((q,j)=>!isHigh(end-k+1+j));
      if(hs.length<2||ls.length<2)continue;
      const up=fit(hs),dn=fit(ls),i1=s[0].i,i2=s[k-1].i;
      if(i2-i1<10)continue;
      const w0=at(up,i1)-at(dn,i1),w1=at(up,i2)-at(dn,i2);
      if(!(w0>0)||!(w1>0)||w0<2*a)continue;
      if(Math.max(up.err,dn.err)>Math.max(0.6*a,0.18*w0))continue;
      const upF=flat(up,i1,i2,a,w0),dnF=flat(dn,i1,i2,a,w0);
      const upR=at(up,i2)>at(up,i1),dnR=at(dn,i2)>at(dn,i1);
      const conv=w1<=0.75*w0,par=Math.abs(w1-w0)<=0.25*w0;
      let type=null,dir=0;
      if(conv&&upF&&!dnF&&dnR){type='ASC_TRIANGLE';dir=1}
      else if(conv&&dnF&&!upF&&!upR){type='DESC_TRIANGLE';dir=-1}
      else if(conv&&!upF&&!dnF&&!upR&&dnR){type='SYM_TRIANGLE';dir=0}
      else if(conv&&!upF&&!dnF&&upR&&dnR){type='RISING_WEDGE';dir=-1}
      else if(conv&&!upF&&!dnF&&!upR&&!dnR){type='FALLING_WEDGE';dir=1}
      else if(par&&upF&&dnF){type='RECTANGLE';dir=0}
      else if(par&&!upF&&!dnF&&upR&&dnR){type='ASC_CHANNEL';dir=0}
      else if(par&&!upF&&!dnF&&!upR&&!dnR){type='DESC_CHANNEL';dir=0}
      if(!type)continue;
      const lastHigh=hs[hs.length-1],lastLow=ls[ls.length-1];
      const br=breakout(b,i2,n,j=>({up:dir>=0?at(up,j):null,down:dir<=0?at(dn,j):null}),
        dir>0?{dir:1,p:lastLow.p-0.25*a}:dir<0?{dir:-1,p:lastHigh.p+0.25*a}:null); // inval.dir = trade direction
      const d=br.status==='CONFIRMED'?br.dir:dir;
      const trig=br.status==='CONFIRMED'?br.level:(d>0?at(up,n):d<0?at(dn,n):null);
      let target=null;
      if(type==='RISING_WEDGE')target=Math.min(...ls.map(q=>q.p));
      else if(type==='FALLING_WEDGE')target=Math.max(...hs.map(q=>q.p));
      else if(d&&trig!=null)target=trig+d*w0;
      const inval=d>0?lastLow.p-0.25*a:d<0?lastHigh.p+0.25*a:null;
      push({type,dir:d,points:s,lines:[{...up,role:'upper'},{...dn,role:'lower'}],height:w0,status:br.status,breakAt:br.at,
        trigger:trig,target,invalidation:inval,fitErr:Math.max(up.err,dn.err),a});
    }
  }
  for(const p of out){
    const age=n-Math.max(...p.points.map(q=>q.i));
    const touches=p.points.length/4;
    const fitQ=1/(1+p.fitErr/p.a);
    p.developing=p.points.some(q=>q.provisional);
    const stat=p.status==='FORMING'?(p.developing?1.4:1.3):p.status==='CONFIRMED'?1:0.3;
    p.score=+(Math.min(p.height/p.a,12)*touches*fitQ*stat/(1+age/60)).toFixed(3);
    delete p.a;
  }
  // Several readings of the same swings: the more specific reversal pattern wins, overlapping weaker ones are dropped.
  const PRIORITY={HS_TOP:1.6,HS_INV:1.6,TRIPLE_TOP:1.4,TRIPLE_BOTTOM:1.4,DOUBLE_TOP:1.2,DOUBLE_BOTTOM:1.2};
  for(const p of out)p.rank=p.score*(PRIORITY[p.type]||1);
  out.sort((x,y)=>y.rank-x.rank);
  const kept=[];
  for(const p of out){
    const ids=new Set(p.points.map(q=>q.i));
    if(kept.some(k=>k.points.filter(q=>ids.has(q.i)).length>=3))continue;
    kept.push(p);
  }
  for(const p of kept)delete p.rank;
  return kept;
}

export { VERSION, NAMES, detect, atrSeries };
