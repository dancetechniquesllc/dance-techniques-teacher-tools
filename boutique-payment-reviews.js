/* Director-only review. This interface never starts a card charge. */
(function(){'use strict';
 const section=document.getElementById('admin-home-boutique-backend');if(!section)return;
 const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent='Payment Reviews';section.querySelector('.admin-card-header').append(button);
 const dialog=document.createElement('dialog');dialog.className='boutique-payment-review-dialog';dialog.setAttribute('aria-labelledby','boutique-payment-review-title');
 dialog.innerHTML='<header><h2 id="boutique-payment-review-title">Boutique Payment Reviews</h2><button type="button" aria-label="Close Payment Reviews">×</button></header><p>Confirm interrupted purchases here. Checking status never charges a card or creates another Wix order.</p><div role="status" aria-live="polite"></div><section></section>';
 document.body.append(dialog);
 const style=document.createElement('style');style.textContent='.boutique-payment-review-dialog{box-sizing:border-box;width:min(680px,calc(100% - 24px));max-height:90dvh;padding:22px;border:1px solid var(--blush);border-radius:24px;background:var(--paper,#fffaf6);color:var(--ink,#271e1c)}.boutique-payment-review-dialog::backdrop{background:#271e1c80}.boutique-payment-review-dialog header{display:flex;gap:16px;justify-content:space-between;align-items:center}.boutique-payment-review-dialog h2{color:var(--brick);margin:0}.boutique-payment-review-dialog header button{flex:0 0 44px;width:44px;height:44px;border:0;border-radius:50%;color:var(--brick);background:var(--blush);font-size:26px}.boutique-payment-review-dialog article{padding:16px;margin-top:14px;border:1px solid var(--blush);border-radius:16px}.boutique-payment-review-dialog label{display:block;margin:10px 0}.boutique-payment-review-dialog input{box-sizing:border-box;width:100%;min-width:0;font-size:16px;padding:10px;color:var(--ink,#271e1c);border:1px solid var(--blush);border-radius:12px}.boutique-payment-review-dialog small{display:block;overflow-wrap:anywhere;margin:6px 0}';document.head.append(style);
 const status=dialog.querySelector('[role=status]'),list=dialog.querySelector('section');let generation=0;
 const leader=()=>['admin','director'].includes(window.dtCurrentProfile?.role)&&window.dtCurrentProfile?.active!==false;
 const sync=()=>{button.hidden=!leader()&&document.body.dataset.tourMode!=='true';if(!leader()&&dialog.open){generation++;dialog.close();list.replaceChildren();}};
 new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-user-role','data-mode','data-tour-mode']});sync();
 dialog.querySelector('header button').addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{generation++;list.replaceChildren();});
 button.addEventListener('click',async()=>{
  const turn=++generation,owner=window.dtCurrentProfile?.id;list.replaceChildren();status.textContent='Checking purchases…';dialog.showModal();
  if(document.body.dataset.tourMode==='true'){status.textContent='Sign in as a director to review actual purchases.';return;}
  if(!leader()||!window.dtSupabase){status.textContent='Director sign-in required.';return;}
  const {data,error}=await window.dtSupabase.rpc('list_parent_boutique_checkout_reviews');if(turn!==generation||owner!==window.dtCurrentProfile?.id||!leader())return;
  if(error){status.textContent='Payment reviews could not load. Please try again.';return;}
  status.textContent=data?.length?'Review these purchases in Square and Wix before allowing a new attempt.':'No purchases need review.';
  for(const item of data||[]){const row=document.createElement('article'),title=document.createElement('strong'),detail=document.createElement('small'),reference=document.createElement('small');
   title.textContent=(item.dancer||'Family purchase')+' · '+new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(item.total_cents/100);detail.textContent=[item.school,item.status,new Date(item.created_at).toLocaleString()].filter(Boolean).join(' · ');reference.textContent='Purchase Reference: '+item.id;row.append(title,detail,reference);
   const fields={};for(const [key,label,value] of [['paymentId','Square Payment ID',item.square_payment_id],['orderId','Wix Order ID',item.wix_order_id]]){const wrap=document.createElement('label'),input=document.createElement('input');wrap.textContent=label;input.value=value||'';input.readOnly=!!value;input.autocomplete='off';wrap.append(input);row.append(wrap);fields[key]=input;}
   const check=document.createElement('button'),message=document.createElement('p');check.type='button';check.className='secondary';check.textContent='Check Payment and Order';message.setAttribute('role','status');row.append(check,message);list.append(row);
   check.addEventListener('click',async()=>{if(!leader()||owner!==window.dtCurrentProfile?.id)return;check.disabled=true;message.textContent='Checking vendor confirmations…';
    try{const {data,error}=await window.dtSupabase.functions.invoke('parent-boutique-card-checkout',{body:{action:'reconcile',quoteId:item.id,paymentId:fields.paymentId.value.trim()||undefined,orderId:fields.orderId.value.trim()||undefined}});if(turn!==generation||owner!==window.dtCurrentProfile?.id||!leader())return;
     if(error){let payload;try{payload=await error.context.clone().json()}catch{}throw Error(payload?.message||'The review could not be confirmed.');}
     message.textContent=data.message;check.hidden=['completed','failed'].includes(data.status);
    }catch(error){if(turn===generation)message.textContent=error.message||'The review could not be confirmed.';}finally{check.disabled=false;}
   });
  }
 });
})();
