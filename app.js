const DB="edara_local_v1";let data={customers:[],contracts:[],payments:[],discounts:[],audit:[],seq:{contract:1,receipt:1,settlement:1}};
const $=s=>document.querySelector(s), money=n=>(Number(n)||0).toLocaleString("ar-SA",{minimumFractionDigits:2,maximumFractionDigits:2}), today=()=>new Date().toISOString().slice(0,10), id=()=>crypto.randomUUID?crypto.randomUUID():String(Date.now()+Math.random());
function save(){localStorage.setItem(DB,JSON.stringify(data));render()}
function load(){try{const x=JSON.parse(localStorage.getItem(DB));if(x)data={...data,...x}}catch(e){}}
function remaining(c){return Math.max(0,Number(c.amount)-Number(c.down||0)-paid(c.id)-discounted(c.id))}
function paid(cid){return data.payments.filter(p=>p.contractId===cid).reduce((s,p)=>s+Number(p.amount),0)}
function discounted(cid){return data.discounts.filter(p=>p.contractId===cid).reduce((s,p)=>s+Number(p.amount),0)}
function nextReceiptNumber(){let used=new Set(data.payments.map(p=>String(p.number||"")));let n=Math.max(1,Number(data.seq.receipt)||1);while(used.has(String(n).padStart(3,"0")))n++;data.seq.receipt=n+1;return String(n).padStart(3,"0")}
function customer(cid){return data.customers.find(c=>c.id===cid)}
function contract(cid){return data.contracts.find(c=>c.id===cid)}
function toast(t){let el=$("#toast");el.textContent=t;el.style.display="block";setTimeout(()=>el.style.display="none",2600)}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function tab(name){document.querySelectorAll(".screen").forEach(x=>x.classList.toggle("active",x.id===name));document.querySelectorAll("nav button").forEach(x=>x.classList.toggle("active",x.dataset.tab===name));}
document.querySelectorAll("nav [data-tab]").forEach(b=>b.onclick=()=>tab(b.dataset.tab));
document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>tab(b.dataset.go));
document.querySelectorAll("[data-cancel]").forEach(b=>b.onclick=()=>$("#"+b.dataset.cancel).classList.add("hidden"));
$("#addCustomer").onclick=()=>$("#customerForm").classList.remove("hidden");
$("#addContract").onclick=()=>{fillSelects();$("#contractForm").classList.remove("hidden")};
$("#customerForm").onsubmit=e=>{e.preventDefault();let f=new FormData(e.target);data.customers.push({id:id(),name:f.get("name").trim(),phone:f.get("phone"),identity:f.get("identity"),notes:f.get("notes"),created:today()});e.target.reset();e.target.classList.add("hidden");save();toast("تم حفظ العميل")};
$("#contractForm [name=plan]").onchange=e=>{$("#fixedFields").classList.toggle("hidden",e.target.value!=="fixed");$("#variableFields").classList.toggle("hidden",e.target.value!=="variable")};
$("#contractForm").onsubmit=e=>{e.preventDefault();let f=new FormData(e.target),amount=+f.get("amount"),down=+f.get("down")||0,plan=f.get("plan"),sched=[];
if(down>amount){toast("المقدم لا يمكن أن يتجاوز قيمة العقد");return}
if(plan==="fixed"){let months=+f.get("months");if(!months){toast("أدخل عدد الأشهر");return}let each=Math.round(((amount-down)/months)*100)/100,dt=f.get("firstDate")||today();for(let i=0;i<months;i++)sched.push({due:addMonths(dt,i),amount:i===months-1?Math.round(((amount-down)-each*(months-1))*100)/100:each,paid:0})}
else{let vals=String(f.get("schedule")).split(/\n|,/).map(x=>+x.trim()).filter(x=>x>0),dt=f.get("variableDate")||today();if(!vals.length){toast("أدخل جدول الأقساط");return}if(Math.abs(vals.reduce((a,b)=>a+b,0)-(amount-down))>.02){toast("مجموع الأقساط يجب أن يساوي قيمة العقد بعد المقدم");return}sched=vals.map((v,i)=>({due:addMonths(dt,i),amount:v,paid:0}))}
let num=f.get("number").trim()||"ED-"+String(data.seq.contract++).padStart(5,"0");if(data.contracts.some(c=>c.number===num)){toast("رقم العقد مستخدم بالفعل");return}
data.contracts.push({id:id(),number:num,customerId:f.get("customerId"),goods:f.get("goods"),seller:f.get("seller"),amount,down,plan,schedule:sched,notes:f.get("notes"),created:today(),archived:false});e.target.reset();e.target.classList.add("hidden");save();toast("تم إنشاء العقد")};
function addMonths(date,n){let d=new Date(date+"T12:00:00");let day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);let last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(day,last));return d.toISOString().slice(0,10)}
$("#paymentForm [name=date]").value=today();$("#discountForm [name=date]").value=today();
$("#paymentForm").onsubmit=e=>{e.preventDefault();let f=new FormData(e.target),c=contract(f.get("contractId")),amt=+f.get("amount");if(!c||amt<=0)return;if(amt>remaining(c)+.001){toast("مبلغ السداد أكبر من المتبقي على العقد");return}let p={id:id(),contractId:c.id,number:nextReceiptNumber(),amount:amt,date:f.get("date"),method:f.get("method"),investor:f.get("investor")||"",payer:f.get("payer")||"",reference:f.get("reference")||"",bank:f.get("payer")||"",checkNumber:f.get("reference")||"",notes:f.get("notes"),createdAt:Date.now()};data.payments.push(p);allocate(c,amt);e.target.reset();e.target.querySelector('[name=date]').value=today();save();showReceipt(p);};
function allocate(c,amt){let left=amt;for(let s of c.schedule||[]){let due=s.amount-s.paid;if(due>0&&left>0){let n=Math.min(due,left);s.paid=Math.round((s.paid+n)*100)/100;left=Math.round((left-n)*100)/100}}}
function rebuildSchedule(contractId){let c=contract(contractId);if(!c)return;(c.schedule||[]).forEach(s=>s.paid=0);data.payments.filter(p=>p.contractId===contractId).slice().sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.createdAt||0)-(b.createdAt||0)).forEach(p=>allocate(c,Number(p.amount)||0));}
function editPayment(pid){let p=data.payments.find(x=>x.id===pid);if(!p)return;let c=contract(p.contractId);if(!c)return;modal(`<h2>تعديل سند القبض رقم ${esc(p.number)}</h2><form id="editPaymentForm" class="edit-payment-form"><label>تاريخ السداد<input name="date" type="date" value="${esc(p.date||today())}" required></label><label>مبلغ السداد<input name="amount" type="number" min="0.01" step="0.01" value="${Number(p.amount)||0}" required></label><label>طريقة السداد<input name="method" value="${esc(p.method||'')}"></label><label>اسم الدافع / البنك<input name="payer" value="${esc(p.payer||p.bank||'')}"></label><label>رقم الشيك / المرجع<input name="reference" value="${esc(p.reference||p.checkNumber||'')}"></label><label>ملاحظات<textarea name="notes">${esc(p.notes||'')}</textarea></label><div class="item-actions"><button type="submit">حفظ التعديل</button><button type="button" class="muted" onclick="document.getElementById('modal').classList.add('hidden')">إلغاء</button></div></form>`);$('#editPaymentForm').onsubmit=e=>{e.preventDefault();let f=new FormData(e.target),amt=Number(f.get('amount')),other=data.payments.filter(x=>x.contractId===c.id&&x.id!==pid).reduce((sum,x)=>sum+Number(x.amount||0),0),max=Math.max(0,Number(c.amount)-Number(c.down||0)-discounted(c.id)-other);if(!Number.isFinite(amt)||amt<=0||amt>max+.001){toast('مبلغ السداد يتجاوز المتبقي المتاح لهذا العقد');return}let before={...p};Object.assign(p,{date:f.get('date'),amount:amt,method:f.get('method'),payer:f.get('payer'),bank:f.get('payer'),reference:f.get('reference'),checkNumber:f.get('reference'),notes:f.get('notes'),updatedAt:Date.now()});data.audit=data.audit||[];data.audit.push({action:'edit_payment',paymentId:pid,number:p.number,at:Date.now(),before,after:{...p}});rebuildSchedule(c.id);save();$('#modal').classList.add('hidden');toast('تم تعديل السند وتحديث رصيد العقد');};}
function deletePayment(pid){let p=data.payments.find(x=>x.id===pid);if(!p)return;let c=contract(p.contractId);if(!confirm(`تأكيد حذف سند القبض رقم ${p.number} بمبلغ ${money(p.amount)} ريال؟\nسيتم إعادة احتساب المتبقي وجدول الأقساط، مع حفظ أثر الحذف في سجل المراجعة.`))return;data.audit=data.audit||[];data.audit.push({action:'delete_payment',paymentId:p.id,number:p.number,at:Date.now(),before:{...p}});data.payments=data.payments.filter(x=>x.id!==pid);if(c)rebuildSchedule(c.id);save();$('#modal').classList.add('hidden');toast('تم حذف السند وإعادة احتساب الرصيد');}
$("#discountForm").onsubmit=e=>{e.preventDefault();let f=new FormData(e.target),c=contract(f.get("contractId")),amt=+f.get("amount");if(!c||amt<=0||amt>remaining(c)+.001){toast("تحقق من قيمة الخصم والمتبقي");return}data.discounts.push({id:id(),contractId:c.id,amount:amt,date:f.get("date"),reason:f.get("reason"),responsible:f.get("responsible")});e.target.reset();e.target.querySelector('[name=date]').value=today();save();toast("تم تسجيل الخصم كتسوية وليس كتحصيل")};
function fillSelects(){let opts=data.contracts.filter(c=>!c.archived).map(c=>`<option value="${c.id}">${esc(c.number)} — ${esc(customer(c.customerId)?.name||"")}</option>`).join("");document.querySelectorAll('select[name=contractId]').forEach(s=>s.innerHTML=opts||'<option value="">لا توجد عقود</option>');let co=data.customers.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("");$('select[name=customerId]').innerHTML=co||'<option value="">أضف عميلًا أولًا</option>'}
function render(){fillSelects();$("#customerCount").textContent=data.customers.length;$("#contractCount").textContent=data.contracts.filter(c=>!c.archived).length;$("#totalRemaining").textContent=money(data.contracts.filter(c=>!c.archived).reduce((s,c)=>s+remaining(c),0));$("#totalPaid").textContent=money(data.payments.reduce((s,p)=>s+p.amount,0));
$("#customerList").innerHTML=data.customers.filter(c=>(c.name+" "+c.phone).includes($("#customerSearch").value||"")).map(c=>`<div class=item><div class=item-top><strong>${esc(c.name)}</strong><span>${esc(c.phone)}</span></div><div class=meta>${data.contracts.filter(x=>x.customerId===c.id).length} عقد · ${esc(c.notes)}</div><div class=item-actions><button onclick="customerStatement('${c.id}')">كشف العميل</button></div></div>`).join("")||'<p class=hint>لا يوجد عملاء بعد.</p>';
$("#contractList").innerHTML=data.contracts.filter(c=>!c.archived).filter(c=>(c.number+" "+(customer(c.customerId)?.name||"")).includes($("#contractSearch").value||"")).map(contractCard).join("")||'<p class=hint>لا توجد عقود.</p>';
$("#paymentHistory").innerHTML='<div class=panel><h3>آخر سندات القبض</h3>'+data.payments.slice().reverse().slice(0,15).map(p=>`<div class=item><b>${p.number}</b> · ${esc(contract(p.contractId)?.number||"")}<div class=meta>${p.date} · ${money(p.amount)} ريال · ${esc(p.method)}</div><div class=item-actions><button onclick="showReceiptById('${p.id}')">عرض السند</button><button class=muted onclick="editPayment('${p.id}')">تعديل</button><button class=muted onclick="deletePayment('${p.id}')">حذف</button></div></div>`).join("")+'</div>';
$("#recent").innerHTML=data.payments.slice().reverse().slice(0,4).map(p=>`<p>${p.date} — ${money(p.amount)} ريال — ${esc(p.number)}</p>`).join("")||'<p class=hint>لا توجد عمليات بعد.</p>';
$("#reportContracts").innerHTML=data.contracts.map(c=>`<div class=item><b>${esc(c.number)} — ${esc(customer(c.customerId)?.name||"")}</b><div class=meta>القيمة: ${money(c.amount)} · المحصل: ${money(paid(c.id))} · الخصومات: ${money(discounted(c.id))} · المتبقي: ${money(remaining(c))}</div><div class=item-actions><button onclick="statement('${c.id}')">كشف حساب</button><button onclick="settlement('${c.id}')">مخالصة</button>${remaining(c)===0&&!c.archived?`<button class=muted onclick="archiveContract('${c.id}')">أرشفة العقد</button>`:""}</div></div>`).join("")||'<p class=hint>لا توجد عقود.</p>'}
function contractCard(c){return `<div class=item><div class=item-top><strong>${esc(c.number)}</strong><b>${money(remaining(c))} ريال</b></div><div class=meta>${esc(customer(c.customerId)?.name||"")} · ${esc(c.goods)}<br>قيمة العقد ${money(c.amount)} · المحصل ${money(paid(c.id))} · الخصومات ${money(discounted(c.id))}</div><div class=item-actions><button onclick="statement('${c.id}')">كشف حساب</button></div></div>`}
$("#customerSearch").oninput=render;$("#contractSearch").oninput=render;
function modal(html){$("#modalContent").innerHTML=html;$("#modal").classList.remove("hidden")}
$("#closeModal").onclick=()=>$("#modal").classList.add("hidden");
function showReceiptById(pid){let p=data.payments.find(x=>x.id===pid);if(p)showReceipt(p)}
function showReceipt(p){
 let c=contract(p.contractId);if(!c)return;let cu=customer(c.customerId)||{};
 let paymentsForContract=data.payments.filter(x=>x.contractId===c.id).sort((a,b)=>(a.createdAt||0)-(b.createdAt||0));
 let idx=paymentsForContract.findIndex(x=>x.id===p.id)+1;
 let collected=paid(c.id),bal=remaining(c),totalInstallments=c.schedule?.length||0;
 let payer=p.payer||p.bank||"",investor=p.investor||"",reference=p.reference||p.checkNumber||"0000";
 modal(`<article class="document receipt receipt-reference" dir="rtl" id="printArea">
  <div class="receipt-ref-head">
   <div class="receipt-date"><div><b>التاريخ</b><span>${esc(p.date)}</span></div><div><b>رقم السند</b><span>${esc(p.number)}</span></div></div>
   <h2>سند قبض</h2>
   <div class="receipt-amount"><div><span>ريال</span><strong>${money(p.amount).replace(/٫/g,",")}</strong></div><div><span>هللة</span><strong class="halala-box">${String(Math.round((Number(p.amount)%1)*100)).padStart(2,"0")}</strong></div></div>
  </div>
  <div class="receipt-ref-body">
   <div class="receipt-row receipt-row-four"><b>استلمنا من المكرم</b><span>${esc(cu.name||"—")}</span><b>رقم العقد</b><span>${esc(c.number)}</span></div>
   <div class="receipt-row receipt-row-two"><b>مبلغ وقدره</b><span>${esc(amountWords(p.amount))}</span></div>
   <div class="receipt-row receipt-row-four"><b>وذلك عن</b><span>${esc(c.goods||"أقساط شهرية")}</span><b>لحساب</b><span>${esc(investor||"—")}</span></div>
   <div class="receipt-row receipt-row-four"><b>طريقة السداد</b><span>${esc(p.method||"—")}</span><b>رقم الشيك</b><span>${esc(reference)}</span></div>
   <div class="receipt-row receipt-row-four"><b>اسم البنك</b><span>${esc(payer||"—")}</span><b>رقم الوصل</b><span>${esc(p.number)}</span></div>
  </div>
  <table class="receipt-summary"><thead><tr><th>المبلغ الإجمالي</th><th>القسط</th><th>المبلغ الواصل</th><th>الباقي</th><th>رقم القسط</th></tr></thead><tbody><tr><td>${money(c.amount)}</td><td>${money(p.amount)}</td><td>${money(collected)}</td><td>${money(bal)}</td><td>${idx}${totalInstallments?` / ${totalInstallments}`:""}</td></tr></tbody></table>
  <div class="receipt-signatures"><div><b>التاريخ</b><span>${esc(p.date)}</span></div><div><b>المستلم</b><span>................................</span></div><div><b>المحاسب</b><span>................................</span></div><div><b>المدير العام</b><span>محمد منصور</span></div></div>
  ${p.notes?`<p class="receipt-notes">ملاحظات: ${esc(p.notes)}</p>`:""}</article><button class="printbtn" onclick="window.print()">طباعة / حفظ PDF</button>`)
}
function amountWords(value){
 const n=Math.round((Number(value)||0)*100)/100,whole=Math.floor(n),halala=Math.round((n-whole)*100);
 const ones=["","واحد","اثنان","ثلاثة","أربعة","خمسة","ستة","سبعة","ثمانية","تسعة"];
 const teens=["عشرة","أحد عشر","اثنا عشر","ثلاثة عشر","أربعة عشر","خمسة عشر","ستة عشر","سبعة عشر","ثمانية عشر","تسعة عشر"];
 const tens=["","","عشرون","ثلاثون","أربعون","خمسون","ستون","سبعون","ثمانون","تسعون"];
 const hundreds=["","مائة","مائتان","ثلاثمائة","أربعمائة","خمسمائة","ستمائة","سبعمائة","ثمانمائة","تسعمائة"];
 function under1000(x){
  let out=[],h=Math.floor(x/100),r=x%100;if(h)out.push(hundreds[h]);
  if(r>=10&&r<20)out.push(teens[r-10]);
  else{let o=r%10,t=Math.floor(r/10);if(o)out.push(ones[o]);if(t)out.push(tens[t]);}
  return out.join(" و ");
 }
 function integerWords(x){
  if(x===0)return "صفر";
  let parts=[],m=Math.floor(x/1000000);x%=1000000;
  let th=Math.floor(x/1000);x%=1000;
  if(m)parts.push(m===1?"مليون":m===2?"مليونان":under1000(m)+" مليون");
  if(th)parts.push(th===1?"ألف":th===2?"ألفان":under1000(th)+" ألف");
  if(x)parts.push(under1000(x));
  return parts.join(" و ");
 }
 let text=integerWords(whole)+" ريال سعودي";
 if(halala)text+=" و "+integerWords(halala)+" هللة";
 return text+" فقط لا غير";
}
function statement(cid){
 let c=contract(cid);if(!c)return;let cu=customer(c.customerId)||{};
 let opening=Math.max(0,Number(c.amount)-Number(c.down||0));
 let events=[
  ...data.payments.filter(p=>p.contractId===cid).map(p=>({date:p.date,sort:p.createdAt||new Date(p.date).getTime(),type:p.method||'سداد نقدي',num:p.number,payer:p.payer||p.bank||'—',reference:p.reference||p.checkNumber||'—',amount:Number(p.amount),effect:-Number(p.amount),notes:p.notes||''})),
  ...data.discounts.filter(p=>p.contractId===cid).map(p=>({date:p.date,sort:new Date(p.date).getTime(),type:'خصم / تسوية',num:'—',payer:p.responsible||'—',reference:'—',amount:Number(p.amount),effect:-Number(p.amount),notes:p.reason||''}))
 ].sort((a,b)=>a.date.localeCompare(b.date)||a.sort-b.sort);
 let bal=opening;
 let rows=events.map((r,i)=>{bal=Math.max(0,Math.round((bal+r.effect)*100)/100);return `<tr><td>${i+1}</td><td>${esc(r.date)}</td><td>${esc(r.type)}</td><td>${esc(r.num)}</td><td>${esc(r.payer)}</td><td>${esc(r.reference)}</td><td>${money(r.amount)}</td><td>${money(bal)}</td></tr>`}).join('');
 let scheduleAmount=c.schedule?.[0]?.amount||0;
 modal(`<article class="document statement-reference" dir="rtl">
 <div class="statement-ref-top"><span>${today()}</span><h2>كشف حساب عميل</h2><span></span></div>
 <div class="statement-ref-info">
  <div><b>اسم المشتري</b><span>${esc(cu.name||'—')}</span></div>
  <div><b>رقم العقد</b><span>${esc(c.number)}</span></div>
  <div><b>تاريخ العقد</b><span>${esc(c.created||'—')}</span></div>
  <div><b>اسم البائع</b><span>${esc(c.seller||'—')}</span></div>
  <div><b>القسط</b><span>${money(scheduleAmount)}</span></div>
  <div><b>الإجمالي</b><span>${money(c.amount)}</span></div>
 </div>
 <div class="table-wrap"><table class="ledger statement-ledger"><thead><tr>
 <th>مسلسل</th><th>التاريخ</th><th>نوع السداد</th><th>رقم الوصل</th><th>اسم دافع النقود / البنك</th><th>رقم الوصل / الشيك</th><th>المبلغ الواصل</th><th>المتبقي</th>
 </tr></thead><tbody>${rows||'<tr><td colspan="8">لا توجد حركات مسجلة</td></tr>'}</tbody></table></div>
 <div class="statement-ref-footer">
  <div class="statement-grand"><b>المبلغ المتبقي على العميل</b><strong>${money(remaining(c))}</strong><small>المبلغ المخصوم: ${money(discounted(cid))} / المتبقي الفعلي: ${money(remaining(c))}</small></div>
  <div class="statement-collected"><b>إجمالي المبلغ الواصل</b><strong>${money(paid(cid))}</strong></div>
 </div>
 <div class="statement-ref-sign"><span>المحاسب / __________________</span><span>المدير العام / محمد منصور</span></div>
 </article><button class="printbtn" onclick="window.print()">طباعة / حفظ PDF</button>`)
}
function customerStatement(cid){
 let cu=customer(cid),cs=data.contracts.filter(c=>c.customerId===cid),rows=[];cs.forEach(c=>{let ev=[...data.payments.filter(p=>p.contractId===c.id).map(p=>({date:p.date,type:'سداد',num:p.number,amount:p.amount,method:p.method,sort:p.createdAt||0})),...data.discounts.filter(p=>p.contractId===c.id).map(p=>({date:p.date,type:'خصم / تسوية',num:'—',amount:p.amount,method:'—',sort:new Date(p.date).getTime()}))].sort((a,b)=>a.date.localeCompare(b.date)||a.sort-b.sort);let bal=Math.max(0,c.amount-(c.down||0));ev.forEach(x=>{bal=Math.max(0,Math.round((bal-x.amount)*100)/100);rows.push(`<tr><td>${esc(c.number)}</td><td>${esc(x.date)}</td><td>${esc(x.type)}</td><td>${esc(x.num)}</td><td>${esc(x.method)}</td><td>${money(x.amount)}</td><td>${money(bal)}</td></tr>`)})});
 modal(`<article class="document statement-v2" dir="rtl"><div class="statement-head"><h2>كشف حساب العميل</h2><span>تاريخ الكشف: ${today()}</span></div><div class="statement-info"><div><b>اسم العميل:</b> ${esc(cu.name)}</div><div><b>رقم الجوال:</b> ${esc(cu.phone||'—')}</div><div><b>عدد العقود:</b> ${cs.length}</div></div><div class="table-wrap"><table class="ledger"><thead><tr><th>رقم العقد</th><th>التاريخ</th><th>العملية</th><th>رقم الوصل</th><th>طريقة السداد</th><th>المبلغ</th><th>المتبقي</th></tr></thead><tbody>${rows.join('')||'<tr><td colspan="7">لا توجد حركات</td></tr>'}</tbody></table></div><div class="statement-totals"><div><b>إجمالي قيمة العقود</b><strong>${money(cs.reduce((s,c)=>s+c.amount,0))}</strong></div><div><b>إجمالي المبلغ الواصل</b><strong>${money(cs.reduce((s,c)=>s+paid(c.id),0))}</strong></div><div><b>إجمالي الخصومات</b><strong>${money(cs.reduce((s,c)=>s+discounted(c.id),0))}</strong></div><div><b>إجمالي المتبقي</b><strong>${money(cs.reduce((s,c)=>s+remaining(c),0))}</strong></div></div></article><button class="printbtn" onclick="window.print()">طباعة / حفظ PDF</button>`)
}
function settlement(cid){let c=contract(cid);if(Math.abs(remaining(c))>.001){toast('لا يمكن إصدار مخالصة قبل تصفير المتبقي');return}let cu=customer(c.customerId);if(c.settlement){showSettlement(c.settlement);return}let obj={number:String(data.seq.settlement++).padStart(3,'0'),date:today(),contractId:c.id,customerId:cu.id,amount:c.amount,paid:paid(cid),discount:discounted(cid)};c.settlement=obj;save();showSettlement(obj)}
function showSettlement(x){let c=contract(x.contractId),cu=customer(x.customerId);modal(`<article class="document settlement-v2" dir="rtl"><h2>مخالصة نهائية</h2><div class="statement-info"><div><b>رقم المخالصة:</b> ${esc(x.number)}</div><div><b>التاريخ:</b> ${esc(x.date)}</div><div><b>اسم العميل:</b> ${esc(cu.name)}</div><div><b>رقم العقد:</b> ${esc(c.number)}</div><div><b>قيمة العقد:</b> ${money(x.amount)} ريال</div><div><b>إجمالي المسدد:</b> ${money(x.paid)} ريال</div><div><b>إجمالي الخصومات:</b> ${money(x.discount)} ريال</div></div><p class="settlement-text">نقر بأن العميل المذكور أعلاه قد أوفى بكامل الالتزامات المالية المستحقة عليه عن العقد الموضح، ولا يوجد عليه أي رصيد متبقٍ حتى تاريخ هذه المخالصة.</p><h3>الرصيد النهائي: صفر ريال</h3><div class="signatures"><span>توقيع العميل: __________________</span><span>اعتماد المسؤول: __________________</span></div></article><button class="printbtn" onclick="window.print()">طباعة / حفظ PDF</button>`)}
function archiveContract(cid){let c=contract(cid);if(remaining(c)!==0){toast("لا يمكن أرشفة عقد له رصيد");return}c.archived=true;save();toast("تمت أرشفة العقد مع الاحتفاظ بسجلاته")}
function exportData(){let blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="Edara-backup-"+today()+".json";a.click();URL.revokeObjectURL(a.href)}
$("#exportBtn").onclick=exportData;$("#backupBtn").onclick=exportData;
$("#importFile").onchange=async e=>{let f=e.target.files[0];if(!f)return;try{let x=JSON.parse(await f.text());if(!x.customers||!x.contracts||!x.payments)throw 0;if(confirm("استعادة النسخة ستستبدل البيانات الحالية. هل تريد المتابعة؟")){data=x;save();toast("تمت استعادة النسخة")}}catch(err){toast("ملف النسخة الاحتياطية غير صالح")}e.target.value=""};
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
load();data.audit=data.audit||[];data.seq=data.seq||{contract:1,receipt:1,settlement:1};data.seq.receipt=Math.max(Number(data.seq.receipt)||1,data.payments.length+1);render();