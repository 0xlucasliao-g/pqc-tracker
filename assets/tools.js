/* Tools section: interactive calculators and simulators ported verbatim from the
   "BSC and NewL1 Post-Quantum Technical Roadmap" (English translation). Formulas, presets, parameters, units
   and notes are unchanged; only the page chrome (reading rail, menu, BEP map filters) was left out. */
(function () {
"use strict";
const $=id=>document.getElementById(id),q=s=>Array.from(document.querySelectorAll(s)),fmt=x=>x.toLocaleString("en-US",{maximumFractionDigits:1});
function group(id,update){
  const buttons=q("#"+id+" button");
  function select(b){buttons.forEach(el=>el.setAttribute("aria-pressed",String(el===b)));update(b.dataset.v)}
  buttons.forEach(b=>b.addEventListener("click",()=>select(b)));
  select(buttons.find(b=>b.getAttribute("aria-pressed")==="true"));
}
group("msgButtons",v=>{
 const [msg,sig,valid,why]=[
 ["A → B · 1 BNB","A signs the original digest","Authorized party matches","The digest matches the authorized party. Before execution, balance, fee and transaction sequence number checks must still pass."],
 ["A → B · 10 BNB","Original transaction signature kept","A's authorization fails","Changing the amount changes the transaction digest. Checked against the new digest, the original signature cannot prove that account A authorized this payment."],
 ["A → B · 1 BNB","C signs the original digest","Signer is C","The signature can be verified with C's public key. An ordinary ECDSA transaction would recover C as the sender. If the Frame designates A as the payer, A's authorization policy must still be satisfied."]
 ][Number(v)];
 $('msg').textContent=msg;$('sig').textContent=sig;$('verify').textContent=valid;$('proofNote').textContent=why;$('proofNote').classList.toggle('no',v!=='0');
});
function vote(){
 let n=+$('votes').value;$('voted').textContent=n;
 $('committee').innerHTML=Array.from({length:21},(_,i)=>'<span class="dot '+(i<n?'ok':'')+'">'+(i<n?'✓':i+1)+'</span>').join('');
 $('voteNotice').textContent=n<14?'Quorum not reached; still short by '+(14-n)+' votes.':'The vote threshold has been reached. The certificate must still pass checks of the member snapshot, source block and target block.';
}
$('votes').addEventListener('input',vote);vote();
const oldProof=['PROOF','Verifies the old ECDSA key\'s signature over the whole transaction.'],newProof=['PROOF','Verifies the signature of the holder of the new leanSPHINCS key.'];
group("frameButtons",v=>{
 const [steps,out]=[
 [[oldProof,['VERIFY','The default rules for A, which has no code, check the old key and approve execution and payment.'],['SENDER','Pays B as A.']],'The default EOA still requires an ECDSA claim. Replacing the signature verifier alone cannot change the account\'s authorization rules.'],
 [[oldProof,newProof,['VERIFY','Approves this handover and its fees under A\'s original permissions.'],['SENDER','A changes the delegation to be controlled by wallet code.'],['SENDER','A runs the new wallet, checks the new key\'s claim and stores the public key hash.']],'Writing the delegation and initializing the wallet must both succeed. If initialization reverts, the delegation is reverted as well.'],
 [[newProof,['VERIFY','The wallet code checks A\'s registered new key, the message and the fees.'],['SENDER','Pays B from the original address A, without the old key signing again.']],'After the handover is complete, the old key must not independently send transactions, reset the delegation or regain permissions through the wallet.']
 ][+v];
 $('frameShow').innerHTML='<ol class="frameSteps">'+steps.map(([k,s],i)=>'<li class="'+(k==='VERIFY'?'check':k==='SENDER'?'exec':'')+(v==='1'&&i>2?' batch':'')+'"><code>'+k+'</code><span>'+s+'</span></li>').join('')+'</ol><div class="verdict">'+out+'</div>';
});
group("adapterButtons",v=>{
 const [name,addr]=[['leanSPHINCS-36','Protocol built-in verifier'],['ML-DSA-65','Verifier contract → 0x71'],['SLH-DSA-SHA2-128s','Verifier contract → 0x72']][+v];
 $('adapter').innerHTML='<div class="flow"><div class="sign"><span>PROOF</span><b>'+addr+'</b><small>'+name+' verifies the signature over the transaction digest</small></div><div class="hot"><span>VERIFY</span><b>Wallet approves payment</b><small>Checks the authorized key, verifier and transaction content</small></div><div><span>SENDER</span><b>A pays B</b><small>Uses A\'s balance and identity</small></div></div><div class="verdict">'+(v==='0'?'The protocol verifier is only for direct calls from PROOF.':'The verifier contract handles format conversion and reverts on errors. The wallet handles registration and authorization.')+'</div>';
});
// Activated wallet and dedicated transfer fixtures. Numbers include the RLP block wrapper.
const profiles=[[5450,357728,5261,20000],[5871,384672,5682,21300],[8077,525856,7888,42000],[5359,124384,5261,9000],[7984,187416,7888,30000]];
function simulate(){
 const form=$('mixture'),res=$('simResult'),num=k=>Number($(k).value);
 const [size,gas,w,u]=profiles[num('suite')];
 if(!form.checkValidity()){
   res.classList.add('no');res.textContent='Please check the input values. TPS must be a non-negative integer, and per-transaction gas and bytes must be greater than zero.';$('simBars').innerHTML='';$('math').textContent='';return;
 }
 const count=t=>Math.ceil(t*450/1000);
 const totalG=Math.round(num('blockGas')*1e6),totalB=Math.round(num('blockSize')*1e6);
 const ordinary=count(num('background')),pq=count(num('pqDemand')),fixedG=num('rg'),fixedB=num('rb');
 const g=num('pg'),b=num('pb'),eg=num('eg'),eb=num('eb');
 const og=ordinary*eg+fixedG,ob=ordinary*eb+fixedB;
 const limits=[['Whole-block gas',og+pq*g,totalG,g,og],['Whole-block bytes',ob+pq*b,totalB,b,ob]];
 if($('useW').checked)limits.push(['PQ witness bytes',w*pq,num('quota')*1024,w,0]);
 if($('useU').checked)limits.push(['Verification work',u*pq,1e6,u,0]);
 if($('useG').checked)limits.push(['PQ transaction gas',g*pq,16e6,g,0]);
 const cap=limits.map(([,x,y,c,o])=>Math.floor((y-o)/c)),upper=Math.min(...cap);
 const reserve=Math.min(Math.floor((totalG-fixedG-pq*g)/eg),Math.floor((totalB-fixedB-pq*b)/eb));
 const passing=pq<=upper;
 const ordinaryOk=reserve>=0&&cap.slice(2).every(n=>n>=pq);
 res.classList.toggle('no',!passing);
 const reason=limits.filter((x,i)=>cap[i]===upper).map(a=>a[0]).join(' and ');
 res.innerHTML='<b>'+(passing?'Within the theoretical budget':'Exceeds the theoretical budget')+'</b> Each block must hold '+fmt(ordinary)+' ordinary transactions and '+fmt(pq)+' PQ payments. '+(upper<0?'Ordinary transactions and reserves already exceed the limit.':'With the ordinary transaction load fixed, up to <b>'+fmt(upper)+' PQ payments per block, about '+fmt(upper*1000/450)+' PQ TPS</b>. The limit comes from '+reason+'.');
 $('simBars').innerHTML=limits.map(([key,x,y],i)=>'<div class="line"><span>'+key+'</span><b class="num">'+fmt(x)+' / '+fmt(y)+'</b></div><div class="track '+(x>y?'excess':i===1?'other':'')+'"><i style="width:'+Math.min(100,100*x/y)+'%"></i></div><div class="small">'+(cap[i]<0?'Reserves and ordinary transactions already exceed the limit':'This item can hold '+fmt(cap[i])+' PQ payments')+(x>y?', exceeding by '+fmt(x-y):'')+'</div>').join('');
 $('math').textContent='Ordinary transactions '+fmt(eg)+' gas / '+fmt(eb)+' B; PQ payments '+fmt(g)+' gas / '+fmt(b)+' B. '+(ordinaryOk?'Working backwards, keeping the selected PQ load, the ordinary transaction limit is about '+fmt(reserve*1000/450)+' TPS. ':'Keeping the PQ demand and reserves alone also exceeds the limits. ')+'The target load corresponds to one complete data stream of about '+fmt((ob+pq*b)*8/450000)+' Mbit/s.'+(b!==size||g!==gas?' Custom per-transaction costs are in use.':'')
}
function preset(){
 const [b,g]=profiles[+$('suite').value];$('pb').value=b;$('pg').value=g;
}
$('mixture').addEventListener('input',event=>{if(event.target.id==='suite')preset();simulate()},true);
$('mixture').addEventListener('change',simulate);
$('reset').onclick=()=>{HTMLFormElement.prototype.reset.call($('mixture'));preset();simulate()};
$('fullpq').onclick=()=>{$('background').value=0;simulate()};
$('stress').onclick=()=>{HTMLFormElement.prototype.reset.call($('mixture'));$('suite').value='0';$('blockGas').value=80;$('background').value=3000;$('pqDemand').value=300;preset();$('useW').checked=$('useG').checked=$('useU').checked=true;$('quota').value=512;$('useW').closest('details').open=true;simulate()};simulate();
// The proof baselines refer to individual builds, not to a common proof format.
const signatures=[["leanSPHINCS-36",5646,"#007b6d"],["ML-DSA-65",3309,"#3657b3"],["SLH-DSA-SHA2-128s",7856,"#aa4933"],["leanXMSS-40",2264,"#8156a6"],["ML-DSA-44",2420,"#5f6177"]];
function proofComparison(prefix,baselineKey,baselineBytes,batch,unit) {
 const vote=prefix==='vote', field=$(prefix+'Bytes'), chart=$(prefix+'Plot'), out=$(prefix+'Calc');
 const series=signatures.slice(0,vote?5:4);
 let selected=baselineKey;
 function render(){
   const [name,s,color]=series[selected],total=batch*s;
   const proof=field.value===''?0:field.valueAsNumber;
   const invalid=!field.validity.valid||!Number.isFinite(proof),P=invalid?0:proof;
   const measured=selected===baselineKey&&P===baselineBytes;
   const cut=Math.floor(P/s)+1;
   const rawX=Math.max(batch*1.42,P?P/s*1.5:0);
   const dx=Math.pow(10,Math.max(0,Math.floor(Math.log10(rawX))-1));
   const xmax=Math.ceil(rawX/(dx*4))*dx*4;
   const ymax=Math.ceil(xmax*s*1.06/4000)*4000;
   const x=v=>+(65+v/xmax*470).toFixed(2), y=v=>+(224-v/ymax*178).toFixed(2);
   const ticks=[0,1,2,3,4].map(i=>'<path d="M65 '+y(ymax*i/4)+'H535" stroke="#dce4e9"/><text x="55" y="'+(y(ymax*i/4)+5)+'" text-anchor="end">'+fmt(ymax*i/4000)+'</text><text x="'+x(xmax*i/4)+'" y="248" text-anchor="middle">'+fmt(xmax*i/4)+'</text>').join('');
   const seg=i=>{const [,len,col]=series[i],end=Math.min(xmax,ymax/len);return '<path d="M65 224L'+x(end)+' '+y(end*len)+'" stroke="'+col+'" stroke-width="'+(selected===i?4.3:2.1)+'" opacity="'+(selected===i?1:.43)+'"/>'};
   let data=series.map((_,i)=>i===selected?'':seg(i)).join('');
   if(P) data+='<path d="M'+x(P/s)+' '+y(P)+'L535 '+y(xmax*s)+'V'+y(P)+'Z" fill="#a9e3ca" opacity=".47"/><path d="M65 '+y(P)+'H535" stroke="#815000" stroke-width="2.2" stroke-dasharray="7 5"/><text x="69" y="'+(y(P)-10)+'" fill="#774b00" stroke="#fff" paint-order="stroke" stroke-width="4">'+fmt(P)+' B</text>';
   data+=seg(selected);
   data+='<circle cx="'+x(batch)+'" cy="'+y(total)+'" r="5" stroke="white" stroke-width="1.5" fill="'+color+'"/>';
   if(P) data+='<path d="M'+x(P/s)+' '+y(P)+'V224" stroke="#965a15" stroke-width="1.4" stroke-dasharray="4 4"/><circle cx="'+x(P/s)+'" cy="'+y(P)+'" r="5.5" fill="#edba48" stroke="#8f5c00"/>';
   chart.innerHTML='<svg viewBox="0 0 565 282" role="img" aria-label="'+name+', '+batch+unit+': original signatures total '+fmt(total)+' bytes, '+(P?'with a fixed proof, saving bytes from '+fmt(cut)+unit+'':'no proof measurement yet')+'"><g font-size="16" fill="#405169"><text x="16" y="22">Net signatures (kB)</text>'+ticks+data+'<text x="300" y="276" text-anchor="middle">'+(vote?'Valid votes (votes)':'Batch size (transactions)')+'</text></g></svg>';
   const base='<b>'+name+' · '+fmt(s)+' B each</b><br>'+batch+unit+' totaling '+fmt(total)+' B.';
   let result='No proof has been measured for this parameter and use. The proof plus new claims must be smaller than '+fmt(total)+' B to produce a byte saving.';
   if(invalid)result='Enter an integer number of bytes from 1 to 100,000,000, or clear the input.';
   else if(P)result=(measured?'Using the measured proof length from the same build, ':'Using the manually entered assumed value, ')+'the fixed proof '+(P===total?' is the same length as the original signatures':(P<total?'saves ':'adds ')+fmt(Math.abs(P-total))+' B')+'. Excluding additional overhead, bytes are saved only from <b>'+fmt(cut)+unit+'</b>.';
   out.innerHTML=base+result;
 }
 function reset(){field.value=selected===baselineKey?String(baselineBytes):'';render()}
 group(prefix+'Algo',v=>{selected=+v;reset()});
 field.addEventListener('input',render);$(prefix+'Clear').onclick=reset;
}
proofComparison('tx',0,174144,23,' transactions');
proofComparison('vote',4,299231,21,' votes');
function updateShare(){
  const slider=$('shareCount'), count=slider.valueAsNumber, proportion=count/Number(slider.max)*100;
  const percent=count===0||count===Number(slider.max)?String(proportion):proportion.toFixed(2);
  $('shareCaption').textContent=fmt(count)+' tx · '+percent+'%';
  $('shareLabel').textContent='Estimate · '+fmt(count)+' transactions';
  $('shareBar').style.width=proportion+'%';
  $('shareBytes').textContent=fmt(count*signatures[0][1])+' B';
  slider.setAttribute('aria-valuetext',$('shareCaption').textContent+', '+$('shareBytes').textContent);
}
$('shareCount').addEventListener('input',updateShare);
q('#shareDemo [data-count]').forEach(button=>button.addEventListener('click',()=>{
  $('shareCount').value=button.dataset.count;
  updateShare();
}));
updateShare();
function quoteResources(){
 let valid=0,total=0;
 const fmtPrice=x=>x.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
 for(const k of ['traffic','disk','cpu']){
   const q=$(k+'Qty').valueAsNumber,r=$(k+'Rate').valueAsNumber;
   let value=q*r;
   if(q>=0&&r>=0&&Number.isFinite(value)){ $(k+'Sum').textContent=fmtPrice(value);total+=value;valid++ }
   else $(k+'Sum').textContent='—';
 }
 $('costTotal').textContent=valid===3?fmtPrice(total):'Awaiting input';
}
$('pricePanel').addEventListener('input',quoteResources);quoteResources();

  // In-page nav highlight for the Tools page.
  var links = q("#nav a"), secs = links.map(function (a) { return document.querySelector(a.getAttribute("href")); });
  function spy() { var cur = 0; secs.forEach(function (s, i) { if (s && s.getBoundingClientRect().top < 140) cur = i; }); links.forEach(function (a, i) { a.classList.toggle("active", i === cur); }); }
  addEventListener("scroll", spy, { passive: true }); spy();
})();
