/* 화면·채점 로직 (원본: claude.ai 아티팩트) */
{
/* ================= 상태 ================= */
const KEY='taxstudy-final-v1';
let S={};try{S=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){}
S.r=S.r||{};S.read=S.read||{};
/* save: 이 기기에 저장 + (로그인 시) 서버로 동기화 예약. S.t = 마지막 변경 시각 */
const save=()=>{S.t=Date.now();try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}if(window.StudySync)StudySync.changed()};
let cur='guide',chf='all',onlyWrong=false;
try{const h=location.hash.slice(1);if(h&&!h.includes('='))cur=h}catch(e){}

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s).toLowerCase().replace(/[\s,.·~()\-→>'"]/g,'');
const won=n=>Number(n).toLocaleString('ko-KR')+'원';
function parseKR(str){let s=String(str).replace(/[,\s원]/g,'');if(!s)return NaN;let t=0;
 const take=(re,m)=>{s=s.replace(re,(_,n)=>{t+=parseFloat(n)*m;return''})};
 take(/(\d+(?:\.\d+)?)억/,1e8);take(/(\d+(?:\.\d+)?)천만/,1e7);take(/(\d+(?:\.\d+)?)백만/,1e6);take(/(\d+(?:\.\d+)?)만/,1e4);take(/(\d+(?:\.\d+)?)천/,1e3);
 if(s){const v=parseFloat(s);if(isNaN(v))return NaN;t+=v}return Math.round(t)}

/* 항목 목록 */
/* 시험범위 밖으로 숨긴 문항(data.js의 HIDDEN). 번호는 그대로 두고 목록에서만 뺌 → 기존 기록 유지 */
const OUT=new Set(typeof HIDDEN!=='undefined'?HIDDEN:[]);const keep=x=>!OUT.has(x.id);
const ITEMS={
 fill:[...FILL.map((d,i)=>({id:'f'+i,k:'fill',c:d[0],d})),...OX.map((d,i)=>({id:'o'+i,k:'ox',c:d[0],d}))].filter(keep),
 short:SH.map((d,i)=>({id:'s'+i,k:'short',c:d[0],d})).filter(keep),
 mcq:MC.map((d,i)=>({id:'m'+i,k:'mcq',c:d[0],d})).filter(keep),
 calc:CA.map((d,i)=>({id:'c'+i,k:'calc',c:d[0],d})).filter(keep),
 trap:TR.map((d,i)=>({id:'t'+i,k:'trap',c:d[0],d})).filter(keep)};
const BYID={};for(const k in ITEMS)for(const it of ITEMS[k])BYID[it.id]=it;
const NOTEIDS=[];for(const c in NOTES)NOTES[c].forEach((_,i)=>NOTEIDS.push(c+i));

const COLS=['var(--mint)','var(--pink)','var(--peach)','var(--butter)','var(--lilac)','var(--mint)'];
const STAGES=[
 {id:'guide',n:'0',t:'시작 가이드'},
 {id:'note',n:'1',t:'개념 노트',d:'처음엔 읽기만. 형광펜 친 숫자와 빨간 "헷갈림 주의" 박스가 시험에 나오는 곳이에요. 다 읽은 섹션은 "읽음" 체크.'},
 {id:'fill',n:'2',t:'빈칸·OX',d:'개념노트에서 본 숫자와 용어를 바로 꺼내 보는 단계. 빈칸은 띄어쓰기·쉼표 무시하고 채점해요.'},
 {id:'short',n:'3',t:'단답형',d:'힌트 없이 용어·숫자를 직접 떠올리기. 표현만 다르면 "맞은 걸로 처리"를 누르세요.'},
 {id:'mcq',n:'4',t:'객관식 기본',d:'한 문제에 한 개념. 정답이 비교적 분명한 5지선다로 감을 잡아요.'},
 {id:'calc',n:'5',t:'계산 문제',d:'숫자는 140000000, 1억4천만, 1.4억 모두 입력 가능. 막히면 힌트 → 그래도 막히면 일단 틀리고 풀이를 따라 써 보세요.'},
 {id:'trap',n:'6',t:'실전 함정',d:'기출처럼 맞는 말 4개 사이에 한 글자만 바뀐 틀린 선지를 숨겼어요. 풀고 나면 선지마다 왜 O/X인지 보여줘요.'},
 {id:'inf',n:'∞',t:'무한 연습',d:''},
 {id:'wrong',n:'✎',t:'오답노트',d:'틀린 문제만 모았어요. 다시 맞히면 오답노트에서 빠집니다(새로고침 시 반영).'}];

function stat(st){
 if(st==='note'){const t=NOTEIDS.length,r=NOTEIDS.filter(i=>S.read[i]).length;return{t,a:r,o:r,p:t?r/t*100:0}}
 const L=ITEMS[st]||[];const a=L.filter(x=>x.id in S.r);const o=a.filter(x=>S.r[x.id]===1).length;
 return{t:L.length,a:a.length,o,p:L.length?a.length/L.length*100:0}}
const trapOpen=()=>S.unlock||stat('mcq').p>=60;

/* ================= ∞ 무한 생성기 ================= */
const rnd=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
const pick=a=>a[Math.floor(Math.random()*a.length)];
const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const R0=n=>Math.round(n);
function fmt(n){n=R0(n);if(n===0)return '0원';const neg=n<0;n=Math.abs(n);const e=Math.floor(n/1e8),m=Math.floor(n%1e8/1e4),r=n%1e4;
 const p=[];if(e)p.push(e.toLocaleString()+'억');if(m)p.push(m.toLocaleString()+'만');if(r)p.push(r.toLocaleString());return (neg?'−':'')+p.join(' ')+'원'}
function taxR(t){t=Math.max(0,t);if(t<=1e8)return t*.1;if(t<=5e8)return 1e7+(t-1e8)*.2;if(t<=1e9)return 9e7+(t-5e8)*.3;if(t<=3e9)return 2.4e8+(t-1e9)*.4;return 1.04e9+(t-3e9)*.5}
function taxSteps(t){if(t<=1e8)return `${fmt(t)} × 10%`;if(t<=5e8)return `1천만 + (${fmt(t)} − 1억) × 20%`;if(t<=1e9)return `9천만 + (${fmt(t)} − 5억) × 30%`;if(t<=3e9)return `2억4천만 + (${fmt(t)} − 10억) × 40%`;return `10억4천만 + (${fmt(t)} − 30억) × 50%`}

/* 문장 은행: OX + 실전 선지 → 참/거짓 문장 */
const BANK=(()=>{const m=new Map();for(const s of [...OX.filter((_,i)=>!OUT.has('o'+i)).map(o=>({c:o[0],t:o[1],a:!!o[2],e:o[3]})),
 ...TR.filter((t,i)=>!OUT.has('t'+i)&&!t[1].includes('고르면')).flatMap(t=>t[2].filter(o=>/[.다]$/.test(o[0].trim())).map(o=>({c:t[0],t:o[0],a:o[1].startsWith('O'),e:o[1].replace(/^[OX]\.\s*/,'')})))]){const p=m.get(s.t);if(!p||(s.e||'').length>(p.e||'').length)m.set(s.t,s)}return [...m.values()]})();

/* 계산 템플릿 */
const CT=[
{c:'s',f(){const re=Math.random()<.5,lab=re?'부동산':'예금 인출';const a1=rnd(10,45)*1e7,a2=Math.random()<.35?0:rnd(5,40)*1e7,p1=rnd(0,Math.floor(a1/1e7*.6))*1e7,p2=a2?rnd(0,Math.floor(a2/1e7*.6))*1e7:0;
 const st=[];let r1=0,r2=0;
 if(a1>=2e8){r1=Math.max(0,(a1-p1)-Math.min(a1*.2,2e8));st.push(`1년 이내 ${fmt(a1)} ≥ 2억 → (${fmt(a1)} − ${fmt(p1)}) − Min(${fmt(a1*.2)}, 2억) = ${fmt(r1)}`)}else st.push(`1년 이내 ${fmt(a1)} &lt; 2억 → 해당 없음`);
 const tot=a1+a2;if(tot>=5e8){r2=Math.max(0,(tot-p1-p2)-Math.min(tot*.2,2e8));st.push(`2년 이내 합계 ${fmt(tot)} ≥ 5억 → (${fmt(tot)} − ${fmt(p1+p2)}) − Min(${fmt(tot*.2)}, 2억) = ${fmt(r2)}`)}else st.push(`2년 이내 합계 ${fmt(tot)} &lt; 5억 → 해당 없음`);
 const a=Math.max(r1,r2);st.push(`둘 중 큰 금액 → <b>${fmt(a)}</b>`);
 return{t:'추정상속재산',q:`2026년 6월 1일 사망. 사망 전 1년 이내 ${lab} ${fmt(a1)}(용도 입증 ${fmt(p1)})${a2?`, 1년 초과 2년 이내 ${lab} ${fmt(a2)}(용도 입증 ${fmt(p2)})`:''}. 다른 ${re?'부동산 처분':'인출'}은 없다. 추정상속재산가액은?`,a,h:'1년(2억)·2년(5억) 기준을 각각 계산 → 큰 금액. 2년 기준엔 1년 이내분도 포함.',s:st}}},
{c:'s',f(){const B=rnd(5,40)*1e7,P=rnd(2,10)*1e7,pct=pick([40,50,60,70,75,80,100]);const a=B*pct/100;
 return{t:'간주상속재산(보험금)',q:`피상속인 사망으로 생명보험금 ${fmt(B)}을 받았다. 총 납입보험료 ${fmt(P)} 중 피상속인이 ${fmt(P*pct/100)}를 냈다. 상속재산으로 보는 보험금은?`,a,h:'보험금 × 피상속인 부담 보험료 비율',s:[`비율 = ${fmt(P*pct/100)} ÷ ${fmt(P)} = ${pct}%`,`${fmt(B)} × ${pct}% = <b>${fmt(a)}</b>`]}}},
{c:'s',f(){const D=rnd(1,25)*1e6,E=rnd(0,12)*1e6;const d=Math.min(Math.max(D,5e6),1e7),e=Math.min(E,5e6),a=d+e;
 return{t:'장례비용',q:`장례에 직접 든 비용 ${fmt(D)}(증빙 있음), 봉안시설 사용료 ${fmt(E)}. 공제할 장례비용은?`,a,h:'직접 장례비: 최소 500만·최대 1천만 / 봉안: 500만 한도',s:[`직접 장례비 → ${fmt(d)}`,`봉안시설 → ${fmt(e)}`,`합계 <b>${fmt(a)}</b>`]}}},
{c:'s',f(){const F=Math.random()<.35?rnd(1,30)*1e6:rnd(5,200)*1e7;const G=Math.floor(F*Math.random()*.5/1e6)*1e6;const N=F-G;const a=N<=2e7?N:Math.min(Math.max(N*.2,2e7),2e8);
 return{t:'금융재산상속공제',q:`상속재산 중 예금·채권·주식(최대주주 아님) ${fmt(F)}, 금융기관 채무 ${fmt(G)}. 금융재산상속공제액은?`,a,h:'순금융재산 2천만 이하 전액 / 초과면 Max(20%, 2천만), 한도 2억',s:[`순금융재산 = ${fmt(F)} − ${fmt(G)} = ${fmt(N)}`,N<=2e7?`2천만원 이하 → 전액`:`Max(${fmt(N*.2)}, 2천만) = ${fmt(Math.max(N*.2,2e7))}${N*.2>2e8?' → 한도 2억':''}`,`공제액 <b>${fmt(a)}</b>`]}}},
{c:'s',f(){const ad=rnd(0,3),mn=Array.from({length:rnd(ad?0:1,2)},()=>rnd(0,18)),el=rnd(0,1);
 const kids=ad+mn.length,minor=mn.reduce((x,y)=>x+(19-y),0),sum=2e8+kids*5e7+minor*1e7+el*5e7,a=Math.max(sum,5e8);
 return{t:'인적공제 vs 일괄공제',q:`상속인: 배우자, 성년 자녀 ${ad}명${mn.length?`, 미성년 자녀 ${mn.length}명(만 ${mn.join('세, 만 ')}세)`:''}.${el?' 피상속인이 부양하던 70세 어머니가 동거.':''} 장애인 없음, 기한 내 신고. 배우자공제를 빼고 '기초+기타인적공제'와 '일괄공제' 중 적용할 금액은?`,a,h:'기초 2억 + 자녀 5천만/명 + 미성년 1천만×(19−나이) + 연로자 5천만 → 5억과 비교',s:[`기초 2억 + 자녀 ${kids}명 × 5천만 = ${fmt(2e8+kids*5e7)}`,`미성년자공제 ${minor}년 × 1천만 = ${fmt(minor*1e7)}`,`연로자공제 ${fmt(el*5e7)}`,`합계 ${fmt(sum)} vs 일괄 5억 → <b>${fmt(a)}</b>`]}}},
{c:'s',f(){const n=rnd(1,3),k=rnd(2,12),V=k*(3+2*n)*5e7,lim=k*1.5e8,A=Math.min(rnd(0,60)*5e7,V);const a=Math.max(Math.min(A,lim,3e9),5e8);
 return{t:'배우자상속공제',q:`배우자 법정상속분 계산용 상속재산가액 ${fmt(V)}. 상속인: 배우자와 자녀 ${n}명. 배우자 사전증여 없음. 배우자가 실제 상속받은 금액 ${fmt(A)}. 배우자상속공제액은?`,a,h:`법정지분 배우자 1.5 : 자녀 각 1, 최소 5억·최대 30억`,s:[`배우자 지분 = 1.5 ÷ ${1.5+n}`,`법정상속분 = ${fmt(V)} × 1.5/${1.5+n} = ${fmt(lim)}`,`Min(실제 ${fmt(A)}, ${fmt(lim)}, 30억) = ${fmt(Math.min(A,lim,3e9))}`,`5억과 비교 → <b>${fmt(a)}</b>`]}}},
{c:'s',f(){const T=rnd(5,500)*1e7,a=taxR(T);return{t:'상속세 산출세액',q:`상속세 과세표준이 ${fmt(T)}이다(할증 없음). 산출세액은?`,a,h:'1·5·10·30억 구간, 기본세액 0.1·0.9·2.4·10.4억',s:[`${taxSteps(T)} = <b>${fmt(a)}</b>`]}}},
{c:'s',f(){const T=rnd(5,80)*1e6;const a=T<=1e7?0:T<=2e7?T-1e7:Math.floor(T/2);
 return{t:'분납',q:`상속세 납부할 세액이 ${fmt(T)}이다(연부연납 안 함). 분납할 수 있는 최대 금액은?`,a,h:'1천만 이하 불가 / 2천만 이하 1천만 초과분 / 2천만 초과 50%',s:[T<=1e7?`1천만원 이하 → 분납 불가 → <b>0원</b>`:T<=2e7?`${fmt(T)} − 1천만 = <b>${fmt(a)}</b>`:`${fmt(T)} × 50% = <b>${fmt(a)}</b>`]}}},
{c:'s',f(){const g=Math.random()<.5,Y=g?5:10,k=rnd(11,60),A=(Y+1)*k*1e6;
 return{t:'연부연납 연간 금액',q:`${g?'증여세(일반 증여재산)':'상속세(가업상속 아닌 일반 상속재산)'} 연부연납 대상금액 ${fmt(A)}, 최장 기간으로 허가받았다. 매년 납부할 금액(가산금 제외)은?`,a:k*1e6,h:'상속 일반 10년, 증여 일반 5년 / 대상금액 ÷ (기간 + 1)',s:[`기간 ${Y}년`,`${fmt(A)} ÷ (${Y} + 1) = <b>${fmt(k*1e6)}</b>`]}}},
{c:'s',f(){const T=rnd(5,300)*1e7,tot=rnd(10,40)*1e8,sh=rnd(1,Math.floor(tot/1e8/2))*1e8,tax=taxR(T);const a=R0(tax*sh/tot*.3);
 return{t:'세대생략 할증(상속)',q:`상속세 과세표준 ${fmt(T)}(산출세액은 직접 계산). 총상속재산 ${fmt(tot)} 중 성년 손자(부모 생존)가 ${fmt(sh)}을 받았다. 할증세액은?`,a,tol:10,h:'산출세액 × 손자 몫 비율 × 30%',s:[`산출세액 = ${taxSteps(T)} = ${fmt(tax)}`,`${fmt(tax)} × ${fmt(sh)}/${fmt(tot)} × 30% = <b>${fmt(a)}</b>`]}}},
{c:'z',f(){const rel=pick([['배우자',6e8,'배우자'],['아버지(성년 수증자)',5e7,'어머니'],['아버지(미성년 수증자)',2e7,'어머니'],['성년 자녀(수증자는 부모)',5e7,'같은 자녀'],['삼촌',1e7,'같은 삼촌']]);
 const G=(rel[1]===6e8?rnd(30,150):rnd(3,80))*1e7;const debt=G>=2e8&&Math.random()<.5?rnd(1,Math.floor(G*.5/1e7))*1e7:0;
 const P=Math.random()<.4?rnd(1,6)*1e7:0;const fee=Math.random()<.5?rnd(2,9)*1e6:0;const fa=Math.min(fee,5e6);
 const cv=G-debt+P,base=Math.max(0,cv-Math.min(rel[1],cv)-fa);
 return{t:'증여세 과세표준',q:`거주자 甲이 ${rel[0].replace(/\(.*\)/,'')}에게 ${debt?'부동산(시가 '+fmt(G)+')을 받으며 담보 은행대출 '+fmt(debt)+'을 인수(입증됨)':'현금 '+fmt(G)+'을 받았다'}. ${rel[0].includes('미성년')?'甲은 미성년자. ':rel[0].includes('성년 수증자')?'甲은 성년. ':''}${P?`5년 전 ${rel[2]}에게 ${fmt(P)}을 받은 적이 있다(당시 공제 적용). `:'10년 내 다른 증여 없음. '}${fee?`감정평가수수료 ${fmt(fee)}. `:''}혼인·출산 해당 없음. 과세표준은?`,a:base,
 h:'과세가액(채무 차감, 10년 동일인 합산) − 증여재산공제(10년 한도) − 감정수수료(500만 한도)',s:[`과세가액 = ${fmt(G)}${debt?' − '+fmt(debt):''}${P?' + '+fmt(P)+' (동일인 합산)':''} = ${fmt(cv)}`,`증여재산공제(${rel[0]}) ${fmt(Math.min(rel[1],cv))}${fee?`, 감정수수료 ${fmt(fa)}`:''}`,`과세표준 <b>${fmt(base)}</b> → 산출세액 ${fmt(taxR(base))}`]}}},
{c:'z',f(){const G=rnd(5,300)*1e7,mi=Math.random()<.5,base=G-(mi?2e7:5e7),tax=taxR(base),rate=mi&&G>2e9?.4:.3,a=R0(tax*(1+rate));
 return{t:'세대생략 증여',q:`${mi?'만 15세':'25세'} 손자가 할아버지에게 현금 ${fmt(G)}을 받았다(부모 생존, 10년 내 다른 증여 없음). 할증 포함 산출세액은? (신고세액공제 전)`,a,h:'미성년 공제 2천만 / 성년 5천만, 할증 30%(미성년 & 20억 초과 40%)',s:[`과세표준 = ${fmt(G)} − ${mi?'2천만':'5천만'} = ${fmt(base)}`,`산출세액 = ${taxSteps(base)} = ${fmt(tax)}`,`할증 ${rate*100}% → <b>${fmt(a)}</b>`]}}},
{c:'z',f(){const M=rnd(20,300)*1e7,P=Math.round(M*rnd(40,95)/100/1e7)*1e7,rel=Math.random()<.55,diff=M-P;let a,st=[`차액 = ${fmt(M)} − ${fmt(P)} = ${fmt(diff)}`];
 if(rel){const th=Math.min(M*.3,3e8);a=diff>=th?diff-th:0;st.push(`기준 = Min(${fmt(M*.3)}, 3억) = ${fmt(th)}`,diff>=th?`${fmt(diff)} − ${fmt(th)} = <b>${fmt(a)}</b>`:`차액 &lt; 기준 → <b>0원</b>`)}
 else{const th=M*.3;a=diff>=th?Math.max(diff-3e8,0):0;st.push(`기준 = 시가 30% = ${fmt(th)}`,diff>=th?`${fmt(diff)} − 3억 = <b>${fmt(a)}</b>`:`차액 &lt; 30% → <b>0원</b>`)}
 return{t:'저가양수 증여이익',q:`${rel?'아들이 아버지에게':'특수관계 없는 사람에게(정당한 사유 없음)'} 시가 ${fmt(M)} 토지를 ${fmt(P)}에 샀다. 증여재산가액은?`,a,h:rel?'특수관계: 차액 − Min(시가 30%, 3억)':'비특수관계: 차액 ≥ 30%면 차액 − 3억',s:st}}},
{c:'z',f(){const L=rnd(1,30)*5e7,r=pick([0,0,1,1.5,2,3]),b=R0(L*.046-L*r/100),a=b>=1e7?b:0;
 return{t:'금전 무상·저리대출',q:`자녀가 부모에게 ${fmt(L)}을 ${r?'연 '+r+'% 이자로':'무이자로'} 1년간 빌렸다${r?'(이자 지급)':''}. 증여재산가액은?`,a,h:'대출금 × 4.6% − 실제 이자, 1천만 미만 제외',s:[`${fmt(L)} × 4.6% = ${fmt(L*.046)}${r?` − 실제 이자 ${fmt(L*r/100)}`:''} = ${fmt(b)}`,b>=1e7?`1천만 이상 → <b>${fmt(a)}</b>`:`1천만 미만 → <b>0원</b>`]}}},
{c:'z',f(){const L=rnd(4,60)*5e7,r=pick([2,2.5,3,3.5,4]),b=R0(L*(4.6-r)/100),a=b>=1e7?b:0;
 return{t:'부동산 무상담보',q:`아들이 아버지 건물을 무상 담보로 은행에서 ${fmt(L)}을 연 ${r}%에 빌렸다(적정이자율 4.6%). 1년분 증여재산가액은?`,a,h:'차입금 × (적정이자율 − 실제 이자율), 1천만 미만 제외',s:[`${fmt(L)} × (4.6% − ${r}%) = ${fmt(b)}`,b>=1e7?`1천만 이상 → <b>${fmt(a)}</b>`:`1천만 미만 → <b>0원</b>`]}}},
{c:'r',f(){const A=rnd(1,50)*1e6,r=pick([2.9,3.1,3.5]),d=rnd(10,200),a=Math.floor(A*r/100*d/365);
 return{t:'국세환급가산금',q:`국세환급금 ${fmt(A)}, 이자율 연 ${r}%(1일 이자율 = 연율 ÷ 365), 이자계산기간 ${d}일. 환급가산금은? (원 미만 버림)`,a,tol:1,h:'환급금 × 연율 × 일수 ÷ 365',s:[`${fmt(A)} × ${r}% × ${d}/365 = <b>${fmt(a)}</b>`]}}}
];

/* 날짜·숫자 객관식 */
const ymd=d=>`${d.getFullYear()}. ${d.getMonth()+1}. ${d.getDate()}.`;
const eom=(y,m)=>new Date(y,m+1,0);
function mcFrom(c,q,correct,wrongs,why){const seen=new Set([correct]);const W=wrongs.filter(w=>!seen.has(w[0])&&seen.add(w[0]));const ops=shuf([[correct,'O. '+why],...W.slice(0,4).map(w=>[w[0],'X. '+w[1]])]);return{k:'trap',c,d:[c,q,ops,ops.findIndex(o=>o[1].startsWith('O'))]}}
const MT=[
{c:'s',f(){const y=2026,m=rnd(0,11),d=rnd(1,28),f=Math.random()<.25,n=f?9:6;const dt=new Date(y,m,d);
 return mcFrom('s',`${ymd(dt)} 상속 개시${f?'(피상속인이 외국에 주소)':''}. 상속세 신고기한은?`,ymd(eom(y,m+n)),[[ymd(new Date(y,m+n,d)),'사망일 기준이 아니라 사망일이 속한 달의 말일 기준'],[ymd(eom(y,m+3)),'3개월은 증여세'],[ymd(eom(y,m+(f?6:9))),f?'외국 주소면 9개월':'국내면 6개월'],[ymd(eom(y,m+12)),'12개월 기한은 없음'],[ymd(eom(y,m+n+1)),'한 달 더 계산함'],[ymd(new Date(y,m+n,d+1)),'사망일 다음 날 기준이 아님']],`달의 말일부터 ${n}개월`)}},
{c:'z',f(){const y=2026,m=rnd(0,11),d=rnd(1,28);const dt=new Date(y,m,d);
 return mcFrom('z',`${ymd(dt)} 증여받았다. 증여세 신고기한은?`,ymd(eom(y,m+3)),[[ymd(new Date(y,m+3,d)),'증여일이 아니라 그 달의 말일부터'],[ymd(eom(y,m+6)),'6개월은 상속세'],[ymd(eom(y,m+2)),'2개월은 분납 기간'],[ymd(eom(y,m+1)),'1개월 기한은 없음'],[ymd(eom(y,m+4)),'한 달 더 계산함'],[ymd(new Date(y,m+3,d+1)),'증여일 다음 날 기준이 아님']],'달의 말일부터 3개월')}},
{c:'s',f(){const Y=rnd(1,10),mo=rnd(0,11);const r=100-(Y-1)*10;const lab=mo?(Y>1?`${Y-1}년 ${mo}개월`:`${mo}개월`):`${Y}년`;const yy=mo?Y:Y;const rr=100-(yy-1)*10;
 const w=shuf([10,20,30,40,50,60,70,80,90,100].filter(x=>x!==rr)).slice(0,4).map(x=>[x+'%',`${lab}이면 ${yy}년 이내 구간 → ${rr}%`]);
 return mcFrom('s',`전 상속 후 ${lab} 만에 재상속이 일어났다. 단기재상속 세액공제율은?`,rr+'%',w,`${yy}년 이내 → ${rr}% (1년 이내 100%, 매년 10%p 감소)`)}},
{c:'z',f(){const L=[['배우자','6억원'],['어머니(수증자 성년)','5천만원'],['아버지(수증자 미성년)','2천만원'],['성년 자녀(수증자가 부모)','5천만원'],['시아버지(수증자는 며느리)','1천만원'],['외삼촌','1천만원']];const p=pick(L);
 const all=['6억원','5천만원','2천만원','1천만원','3천만원','1억원'];const w=all.filter(x=>x!==p[1]).slice(0,4).map(x=>[x,`${p[0]} → ${p[1]}`]);
 return mcFrom('z',`${p[0].replace(/\(.*\)/,'')}에게 증여받을 때 증여재산공제(10년 한도)는? ${p[0].match(/\((.*)\)/)?'('+p[0].match(/\((.*)\)/)[1]+')':''}`,p[1],w,`${p[0]} → ${p[1]}`)}}
];

let GN=0,GEN=null,gmode='mix';
const chOk=c=>chf==='all'||c===chf;
function genOX(){const P=BANK.filter(s=>chOk(s.c));const s=pick(P);return{k:'ox',c:s.c,d:[s.c,s.t,s.a?1:0,s.e||(s.a?'맞는 설명':'틀린 설명')]}}
function genMC(){const cs=chf==='all'?Object.keys(CH):[chf];for(let t=0;t<10;t++){const c=pick(cs);const T=shuf(BANK.filter(s=>s.c===c&&s.a)),F=shuf(BANK.filter(s=>s.c===c&&!s.a));const neg=Math.random()<.65;
 if(neg&&T.length>=4&&F.length>=1||!neg&&F.length>=4&&T.length>=1){const set=shuf(neg?[F[0],...T.slice(0,4)]:[T[0],...F.slice(0,4)]);
  return{k:'trap',c,d:[c,neg?`${CH[c]}에 관한 설명으로 <u>옳지 않은</u> 것은?`:`${CH[c]}에 관한 설명으로 <u>옳은</u> 것은?`,set.map(s=>[s.t,(s.a?'O. ':'X. ')+(s.e||'')]),set.findIndex(s=>s.a!==neg)]}}}return genOX()}
function genCalc(){const L=[...CT,...MT].filter(t=>chOk(t.c));if(!L.length)return null;const t=pick(L);if(MT.includes(t))return t.f();const x=t.f();return{k:'calc',c:t.c,d:[t.c,x.t,x.q,R0(x.a),x.tol||0,x.h,x.s]}}
function genFill(){const P=FILL.filter((f,i)=>!OUT.has('f'+i)&&chOk(f[0]));const f=pick(P);return{k:'fill',c:f[0],d:f}}
function gen(){let m=gmode;if(m==='mix')m=pick(['ox','mc','mc','calc','calc','fill']);let it=m==='ox'?genOX():m==='mc'?genMC():m==='calc'?genCalc():genFill();if(!it)it=genMC();it.id='g'+(++GN);it.gen=1;BYID[it.id]=it;return it}

function infView(){S.gs=S.gs||{n:0,o:0,st:0,best:0};const g=S.gs;if(!GEN)GEN=gen();
 const noCalc=gmode==='calc'&&!CT.concat(MT).some(t=>chOk(t.c));
 return `<div class="infbox"><h2>∞ 무한 연습</h2><p style="margin:0">문제를 누를 때마다 새로 만들어요. 객관식은 참·거짓 문장 ${BANK.length}개를 매번 다르게 섞고, 계산 문제는 숫자를 무작위로 바꿔 끝없이 나와요. 정답은 규칙으로 계산하니 정확해요.</p>
<div class="stats"><div>푼 문제<b>${g.n}</b></div><div>정답률<b>${g.n?Math.round(g.o/g.n*100):0}%</b></div><div>연속 정답<b>${g.st}</b></div><div>최고 연속<b>${g.best}</b></div></div>
<div class="modes">${[['mix','섞어서'],['ox','OX'],['mc','5지선다'],['calc','계산·날짜'],['fill','빈칸']].map(([k,v])=>`<button class="chip${gmode===k?' on':''}" data-mode="${k}">${v}</button>`).join('')}</div></div>
${noCalc?'<p class="lead">이 단원은 계산 문제가 없어 5지선다로 대신 낼게요.</p>':''}${rItem(GEN)}<div class="next"><button class="btn pri" data-act="next">다음 문제 →</button></div>`}

/* ================= 렌더 ================= */
function road(){
 document.getElementById('road').innerHTML=STAGES.slice(1,7).map((s,i)=>{const x=stat(s.id);
  return `<button class="st${cur===s.id?' on':''}" data-go="${s.id}" aria-label="${s.n}단계 ${s.t}"><div class="ring" style="--p:${x.p.toFixed(0)};--c:${COLS[i]}"><b>${s.n}</b></div><span>${s.t}</span><small>${x.a}/${x.t}${s.id!=='note'&&x.a?' · 정답 '+Math.round(x.o/x.a*100)+'%':''}</small></button>`}).join('');
 document.getElementById('tabs').innerHTML=STAGES.map(s=>{let extra='';if(s.id==='wrong'){const n=Object.values(S.r).filter(v=>v===0).length;const g=(S.gw||[]).filter(Boolean).length;extra=n+g?` (${n+g})`:''}
  return `<button class="tab${cur===s.id?' on':''}${s.id==='inf'?' inf':''}" data-go="${s.id}">${s.n==='✎'||s.n==='∞'?(s.n==='∞'?'∞ ':''):s.n+'. '}${s.t}${extra}</button>`}).join('');
 document.getElementById('chips').innerHTML=cur==='guide'?'':[['all','전체 단원'],...Object.entries(CH)].map(([k,v])=>`<button class="chip${chf===k?' on':''}" data-ch="${k}">${v}</button>`).join('');
}
const tagH=(c,id)=>{if(id&&/^[gw]/.test(id))return `<div class="meta"><span class="tag">${CH[c]}</span><span class="tag g">${id[0]==='g'?'새로 생성된 문제':'무한연습 오답'}</span></div>`;const w=id&&id in S.r?(S.r[id]?'<span class="was o">● 지난번 정답</span>':'<span class="was x">● 지난번 오답</span>'):'';return `<div class="meta"><span class="tag">${CH[c]}</span>${w}</div>`};

function rFill(it){const [c,t]=it.d;let j=0;const html=esc(t).replace(/\{\{(.*?)\}\}/g,(_,a)=>`<input data-b="${j++}" aria-label="빈칸 ${j}" autocomplete="off">`);
 return `<div class="q" data-id="${it.id}">${tagH(c,it.id)}<div class="fill">${html}</div><div class="row" style="margin-top:10px"><button class="btn pri sm" data-act="chk">채점</button><button class="btn sm" data-act="show">정답 보기</button></div><div class="out"></div></div>`}
function rOX(it){const [c,q]=it.d;return `<div class="q" data-id="${it.id}">${tagH(c,it.id)}<p class="qt">${esc(q)}</p><div class="ox"><button class="op" data-act="ox" data-v="1" aria-label="O">O</button><button class="op" data-act="ox" data-v="0" aria-label="X">X</button></div><div class="out"></div></div>`}
function rShort(it){const [c,q]=it.d;return `<div class="q" data-id="${it.id}">${tagH(c,it.id)}<p class="qt">${esc(q)}</p><div class="row"><input class="inp" placeholder="답 입력 후 Enter" autocomplete="off"><button class="btn pri" data-act="chk">확인</button></div><div class="out"></div></div>`}
const N5='①②③④⑤';
function rMcq(it){const [c,q,o]=it.d;return `<div class="q" data-id="${it.id}">${tagH(c,it.id)}<p class="qt">${esc(q)}</p><div class="opts">${o.map((x,i)=>`<button class="op" data-act="mc" data-i="${i}">${N5[i]} ${esc(x)}</button>`).join('')}</div><div class="out"></div></div>`}
function rTrap(it){const [c,q,o]=it.d;return `<div class="q" data-id="${it.id}">${tagH(c,it.id)}<p class="qt">${q}</p><div class="opts">${o.map((x,i)=>`<button class="op" data-act="mc" data-i="${i}">${N5[i]} ${esc(x[0])}</button>`).join('')}</div><div class="out"></div></div>`}
function rCalc(it){const [c,t,q]=it.d;return `<div class="q" data-id="${it.id}">${tagH(c,it.id)}<h3>${esc(t)}</h3><div class="qt">${q}</div><div class="row"><input class="inp" inputmode="decimal" placeholder="예: 140000000 또는 1억4천만" autocomplete="off"><button class="btn pri" data-act="chk">확인</button><button class="btn" data-act="hint">힌트</button></div><div class="hint"></div><div class="out"></div></div>`}
const R={fill:rFill,ox:rOX,short:rShort,mcq:rMcq,trap:rTrap,calc:rCalc};
const rItem=it=>R[it.k](it);

function filt(L){return L.filter(x=>(chf==='all'||x.c===chf)&&(!onlyWrong||S.r[x.id]===0))}

function head(s){const x=stat(s.id);const acc=x.a?Math.round(x.o/x.a*100):0;
 return `<h2>${s.n}단계 · ${s.t}</h2><p class="lead">${s.d}</p><div class="bar"><div class="meter" role="progressbar" aria-valuenow="${x.p.toFixed(0)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${x.p}%"></i></div><span class="num">${x.a}/${x.t} 풀이 · 정답률 ${acc}%</span>${s.id!=='note'?`<button class="btn sm" data-act="ow">${onlyWrong?'전체 보기':'틀린 것만'}</button><button class="btn sm" data-act="reset" data-st="${s.id}">이 단계 기록 지우기</button>`:''}</div>`}

function view(){
 const V=document.getElementById('view');const s=STAGES.find(x=>x.id===cur)||STAGES[0];
 if(cur==='guide'){V.innerHTML=GUIDE();return}
 if(cur==='note'){const cs=chf==='all'?Object.keys(NOTES):[chf];
  V.innerHTML=head(s)+cs.map(c=>`<h3 class="ch">${CH[c]}</h3>`+NOTES[c].map((n,i)=>{const id=c+i,r=S.read[id];
   return `<section class="note${r?' read':''}" data-note="${id}"><h3>${esc(n[0])}</h3>${n[1]}<div class="row" style="margin-top:12px"><button class="btn sm${r?'':' pri'}" data-act="read">${r?'✓ 읽음 (취소)':'다 읽었어요'}</button></div></section>`}).join('')).join('');return}
 if(cur==='inf'){V.innerHTML=infView();return}
 if(cur==='wrong'){S.gw=(S.gw||[]).filter(Boolean);save();S.gw.forEach((x,i)=>{BYID['w'+i]={...x,id:'w'+i}});const L=Object.keys(S.r).filter(k=>S.r[k]===0&&BYID[k]).map(k=>BYID[k]).concat(S.gw.map((_,i)=>BYID['w'+i])).filter(x=>chf==='all'||x.c===chf);
  V.innerHTML=`<h2>오답노트</h2><p class="lead">${s.d}</p>`+(L.length?L.map(rItem).join(''):'<p class="empty">틀린 문제가 없어요. 2단계부터 풀어 보세요!</p>');return}
 if(cur==='trap'&&!trapOpen()){const m=stat('mcq');
  V.innerHTML=head(s)+`<div class="lock"><h3>아직은 4단계부터!</h3><p>함정 문제는 기본기가 없으면 오히려 헷갈림만 쌓여요.<br>4단계 객관식 기본을 <b>60% 이상</b> 풀면 자동으로 열립니다. (지금 ${Math.round(m.p)}%)</p><div class="row" style="justify-content:center"><button class="btn pri" data-go="mcq">4단계로 가기</button><button class="btn" data-act="unlock">그래도 지금 열기</button></div></div>`;return}
 let L=filt(ITEMS[cur]||[]);
 V.innerHTML=head(s)+(L.length?L.map(rItem).join(''):`<p class="empty">${onlyWrong?'이 범위에 틀린 문제가 없어요.':'이 단원 문제가 없어요.'}</p>`);
}
function render(){road();view();try{history.replaceState(null,'','#'+cur)}catch(e){}}

/* ================= 채점 ================= */
function mark(q,id,ok){
 if(id[0]==='g'){if(q.dataset.done){}else{q.dataset.done=1;const g=S.gs;g.n++;if(ok){g.o++;g.st++;g.best=Math.max(g.best,g.st)}else{g.st=0;S.gw=(S.gw||[]).filter(Boolean);S.gw.push({k:BYID[id].k,c:BYID[id].c,d:BYID[id].d});if(S.gw.length>300)S.gw.shift()}
  const sb=document.querySelector('.stats');if(sb)sb.innerHTML=`<div>푼 문제<b>${g.n}</b></div><div>정답률<b>${Math.round(g.o/g.n*100)}%</b></div><div>연속 정답<b>${g.st}</b></div><div>최고 연속<b>${g.best}</b></div>`}}
 else if(id[0]==='w'){if(ok)S.gw[+id.slice(1)]=null}
 else S.r[id]=ok?1:0;
 save();q.classList.remove('ok','no');q.classList.add(ok?'ok':'no');road()}
function out(q,ok,html,ovr){q.querySelector('.out').innerHTML=`<div class="sol ${ok?'ok':'no'}"><b class="v">${ok?'정답!':'아쉬워요'}</b>${html}${!ok&&ovr?`<div style="margin-top:8px"><button class="btn sm" data-act="ovr">표현만 다르고 맞았어요</button></div>`:''}</div>`}
function chk(q,showOnly){const id=q.dataset.id,it=BYID[id],k=it.k;
 if(k==='fill'){const ans=[...it.d[1].matchAll(/\{\{(.*?)\}\}/g)].map(m=>m[1].split('|'));let all=true;
  q.querySelectorAll('input').forEach((inp,j)=>{const ok=ans[j].some(a=>norm(a)===norm(inp.value));if(!showOnly){inp.classList.toggle('ok',ok);inp.classList.toggle('no',!ok)}if(!ok)all=false;if(showOnly||!ok)inp.value=ans[j][0]});
  if(showOnly){mark(q,id,false);out(q,false,`정답을 채워 넣었어요. 다시 읽고 소리 내서 외워 보세요.`);return}
  mark(q,id,all);out(q,all,all?'':`틀린 칸에 정답을 채워 넣었어요: ${ans.map(a=>'<mark>'+esc(a[0])+'</mark>').join(', ')}`,true);return}
 if(k==='short'){const v=q.querySelector('input').value;if(!v.trim())return;const nv=norm(v);const ok=it.d[2].some(a=>{const na=norm(a);return nv===na||(na.length>=3&&nv.includes(na))});
  mark(q,id,ok);out(q,ok,`정답: <mark>${esc(it.d[2][0])}</mark><br>${esc(it.d[3])}`,true);return}
 if(k==='calc'){const raw=q.querySelector('input').value;const v=parseKR(raw);if(isNaN(v)){out(q,false,'숫자로 입력해 주세요. 예: 140000000, 1억4천만, 0');return}
  const [c,t,qq,a,tol,h,steps]=it.d;const ok=Math.abs(v-a)<=tol;
  mark(q,id,ok);out(q,ok,`입력: ${won(v)} / 정답: <mark>${won(a)}</mark><ol>${steps.map(x=>'<li>'+x+'</li>').join('')}</ol>`,false)}}

function onClick(e){
 const g=e.target.closest('[data-go]');if(g){cur=g.dataset.go;onlyWrong=false;render();window.scrollTo({top:document.querySelector('nav.tabs').offsetTop,behavior:'smooth'});return}
 const ch=e.target.closest('[data-ch]');if(ch){chf=ch.dataset.ch;GEN=null;render();return}
 const md=e.target.closest('[data-mode]');if(md){gmode=md.dataset.mode;GEN=null;view();return}
 const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act;const q=b.closest('.q');
 if(act==='next'){GEN=null;view();const f=document.querySelector('#view .q');if(f)f.scrollIntoView({block:'nearest',behavior:'smooth'});return}
 if(act==='ow'){onlyWrong=!onlyWrong;view();return}
 if(act==='reset'){const st=b.dataset.st;if(b.dataset.sure){(ITEMS[st]||[]).forEach(x=>delete S.r[x.id]);save();render()}else{b.dataset.sure=1;b.textContent='정말 지울까요? 한 번 더 누르기'}return}
 if(act==='unlock'){S.unlock=1;save();render();return}
 if(act==='read'){const id=b.closest('[data-note]').dataset.note;S.read[id]=!S.read[id];save();road();const sec=b.closest('.note');sec.classList.toggle('read',!!S.read[id]);b.className='btn sm'+(S.read[id]?'':' pri');b.textContent=S.read[id]?'✓ 읽음 (취소)':'다 읽었어요';
  const m=document.querySelector('.meter i');if(m){const x=stat('note');m.style.width=x.p+'%';m.parentNode.nextElementSibling.textContent=`${x.a}/${x.t} 풀이 · 정답률 ${x.a?100:0}%`}return}
 if(!q)return;const id=q.dataset.id,it=BYID[id];
 if(act==='ox'){const v=+b.dataset.v,ok=v===it.d[2];q.querySelectorAll('.op').forEach(x=>{x.disabled=true;if(+x.dataset.v===it.d[2])x.classList.add('ok')});if(!ok)b.classList.add('no');
  mark(q,id,ok);out(q,ok,`정답 ${it.d[2]?'O':'X'} · ${esc(it.d[3])}`);return}
 if(act==='mc'){const i=+b.dataset.i,a=it.k==='trap'?it.d[3]:it.d[3];const ok=i===a;
  q.querySelectorAll('.op').forEach((x,j)=>{x.disabled=true;if(j===a)x.classList.add('ok');if(it.k==='trap')x.insertAdjacentHTML('beforeend',`<em>${esc(it.d[2][j][1])}</em>`)});if(!ok)b.classList.add('no');
  mark(q,id,ok);out(q,ok,it.k==='trap'?`정답 ${N5[a]}. 각 선지 아래 해설을 꼭 읽고, 틀린 선지가 '어디가' 바뀌었는지 체크하세요.`:`정답 ${N5[a]} · ${esc(it.d[4])}`);return}
 if(act==='chk'){chk(q,false);return}
 if(act==='show'){chk(q,true);return}
 if(act==='ovr'){if(id[0]==='g'){S.gs.o++;S.gs.st++;S.gs.best=Math.max(S.gs.best,S.gs.st);S.gw.pop();save()}else mark(q,id,true);const s=q.querySelector('.sol');s.className='sol ok';s.querySelector('.v').textContent='정답 처리했어요';b.remove();return}
 if(act==='hint'){q.querySelector('.hint').innerHTML=`<div class="sol">힌트: ${esc(it.d[5])}</div>`;return}
}
document.addEventListener('click',onClick);
document.addEventListener('keydown',e=>{if(cur==='inf'&&e.key==='Enter'&&!e.target.matches('input')&&document.querySelector('#view .q .out .sol')){e.preventDefault();GEN=null;view();return}if(e.key==='Enter'&&e.target.matches('.q input')){e.preventDefault();const q=e.target.closest('.q');if(BYID[q.dataset.id].k==='fill'){const ins=[...q.querySelectorAll('input')],i=ins.indexOf(e.target);if(i<ins.length-1){ins[i+1].focus();return}}chk(q,false)}});
window.addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(h&&h!==cur&&STAGES.some(s=>s.id===h)){cur=h;render()}});

/* ================= 가이드 ================= */
function GUIDE(){const tot=Object.keys(ITEMS).reduce((a,k)=>a+ITEMS[k].length,0);
 return `<h2>시작 가이드</h2><p class="lead">노베이스 기준 추천 루트예요. 문제 ${tot}개, 개념 섹션 ${NOTEIDS.length}개. 풀이 기록은 이 기기에 저장되고, 오른쪽 위에서 로그인하면 폰·컴퓨터 사이에 이어서 볼 수 있어요.</p>
<div class="grid2">
<div class="card"><b>1. 개념 노트 (첫날)</b>단원 하나씩 읽고 "다 읽었어요". 형광펜 숫자만 따로 소리 내서 읽기.</div>
<div class="card"><b>2. 빈칸·OX (바로 이어서)</b>단원 칩으로 방금 읽은 단원만 골라 풀기. 틀리면 노트로 돌아가기.</div>
<div class="card"><b>3. 단답형</b>힌트 없이 떠올리는 연습. 시험장에서 선지를 볼 때 "어, 이거 90일이었지" 하고 바로 걸러져요.</div>
<div class="card"><b>4. 객관식 기본</b>한 문제 한 개념. 60% 넘으면 6단계가 열려요.</div>
<div class="card"><b>5. 계산</b>상속세 과세가액·공제·세율, 증여세 공제·변칙증여 숫자. 풀이를 공책에 따라 쓰기.</div>
<div class="card"><b>∞ 무한 연습 (남은 기간 매일)</b>버튼을 누를 때마다 새 OX·5지선다·계산·날짜 문제가 생성돼요. 하루 100문제 목표로!</div>
<div class="card"><b>6. 실전 함정 → 오답노트</b>선지별 해설을 읽고 바뀐 단어에 동그라미. 시험 전날엔 오답노트와 아래 숫자표만.</div>
</div>
<h3 class="ch">시험 전날 숫자 총정리</h3>
<table class="stack"><thead><tr><th>단원</th><th>숫자</th><th>내용</th></tr></thead><tbody>
${[['환급','30일','환급금 결정일부터 지급 기한'],['환급','20만원 / 1년','소액 잔액 고지국세 충당(동의 간주)'],['환급','5년','환급금 소멸시효'],['환급','30일','신고 환급·무신고 결정 환급 가산금 기산'],
['구제','100만원','과세예고통지 대상 세액'],['구제','30일 / 30일','과세전적부심사 청구 / 결정'],['구제','3개월','제척기간 남은 기간 이하면 과세전적부심사 불가'],['구제','5억원','국세청장에게 과세전적부심사'],
['구제','90일','이의·심사·심판·감사원·소송 청구기간'],['구제','30 / 90 / 90일 / 3개월','이의 / 심사 / 심판 / 감사원 결정기간'],['구제','14일','기한연장 사유 소멸 후'],['구제','20일','이의·심사 보정기간'],
['구제','5천만원','소액 대리인(미만) / 국선대리인(이하)'],['구제','5일','국선대리인 선정 통지'],['구제','3년','조세심판관 임기'],['구제','2/3, 과반수','심판관회의 출석, 찬성'],
['권리','20일','사전통지 / 조사기간(100억 미만) / 연장 1회당 / 결과통지'],['권리','40일','공시송달 시 결과통지'],['권리','4과세기간','정기선정 미조사 기간'],['권리','5년','장부 보존'],['권리','1만원','고지금액 최저한(인지세 제외)'],['권리','40억·30억·20억','포상금 한도(탈루·은닉·기타)'],
['상속','2억 / 5억','추정상속재산 1년 / 2년, 기초공제 / 일괄공제'],['상속','20%, 2억','추정상속 차감 Min'],['상속','500만 / 1천만 / 500만','장례비 최소 / 최대 / 봉안'],['상속','10년 / 5년','사전증여 가산(상속인 / 그 외)'],
['상속','5천만','자녀공제·연로자공제(65세)'],['상속','1천만 × 연수','미성년자(19세까지)·장애인(기대여명)'],['상속','5억 ~ 30억','배우자공제, 분할기한 9개월'],['상속','20%, 2천만, 2억','금융재산공제'],['상속','6억, 10년','동거주택공제'],
['상속','300/400/600억','가업상속(10/20/30년)'],['상속','30억','영농상속 한도'],['상속','6개월(9개월)','신고기한(외국)'],['상속','30% / 40%','세대생략 할증'],['상속','3%','신고세액공제'],['상속','1천만 / 2천만','분납 / 연부연납·물납 기준'],['상속','10년','연부연납(일반), 단기재상속'],
['증여','3개월','신고기한'],['증여','6억 / 5천만 / 2천만 / 1천만','배우자 / 직계 / 미성년 / 기타친족 공제'],['증여','1억, 2년','혼인·출산공제'],['증여','10년, 1천만','동일인 합산'],['증여','3개월','반환 시 반환분 비과세 기한'],
['증여','4.6%, 1천만','금전 무상대출'],['증여','2%, 5년, 1억','부동산 무상사용'],['증여','Min(30%, 3억)','특수관계 저가양수'],['증여','30% → −3억','비특수관계 저가양수'],['증여','50만원','과세최저한'],['평가','전후 6개월 / 전 6~후 3개월','시가 평가기간(상속 / 증여)'],['평가','12%','임대 부동산 환산'],['평가','2개월','상장주식 전후 평균'],['평가','3 : 2 (2 : 3), 80%','비상장주식(부동산과다 50%)'],['평가','10%','순손익가치 환원율'],['평가','20%','최대주주 할증'],['평가','× 20','무기정기금']].map(r=>`<tr><td>${r[0]}</td><td class="num"><mark>${r[1]}</mark></td><td>${r[2]}</td></tr>`).join('')}
</tbody></table>
<p class="lead" style="margin-top:14px">교재 표현을 따랐어요(예: 체납처분비 = 현행 강제징수비). 문항은 기말 범위 PDF와 교재 3장(재산평가)으로 만들었고, 시험범위 공지에 따라 증여추정·증여의제와 범위 밖 변칙거래(합병·증자·전환사채 등)는 뺐습니다.</p>
<div class="row"><button class="btn pri" data-go="note">1단계 개념 노트로 시작</button></div>`}

/* 동기화 모듈이 쓰는 창구: 현재 상태 읽기 / 다른 기기의 상태로 바꾸기 */
window.StudyApp={
 get state(){return S},
 replace(n){S=n&&typeof n==='object'?n:{};S.r=S.r||{};S.read=S.read||{};try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}GEN=null;render()},
 busy(){const a=document.activeElement;return !!(a&&a.matches&&a.matches('#view input'))}
};
render();
}
