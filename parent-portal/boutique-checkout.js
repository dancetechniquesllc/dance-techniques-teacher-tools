(function(){
 'use strict';
 const dialog=document.createElement('dialog');dialog.className='native-boutique-checkout';dialog.setAttribute('aria-labelledby','native-checkout-title');
 dialog.innerHTML='<div class="native-checkout-card"><header><div><span class="eyebrow">Dance Techniques Boutique</span><h2 id="native-checkout-title">Review Your Order</h2></div><button type="button" data-native-checkout-close aria-label="Close checkout">×</button></header><div class="native-checkout-items"></div><section class="native-checkout-summary"></section><section class="native-checkout-payment"></section><label class="native-checkout-consent"><input type="checkbox"><span>I authorize this one-time boutique purchase using my saved billing card.</span></label><p role="status" aria-live="polite" class="native-checkout-status"></p><button type="button" class="native-checkout-pay" disabled>Place Order</button></div>';
 document.body.append(dialog);
 const status=dialog.querySelector('.native-checkout-status'),pay=dialog.querySelector('.native-checkout-pay'),consent=dialog.querySelector('input[type="checkbox"]');
 const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
 let checkout=null,generation=0,submitting=false,pendingKey=null,fingerprint='';
 const cartFingerprint=items=>JSON.stringify(items.map(i=>[i.productId,i.variantId,i.studentId,i.quantity]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
 const clearPending=()=>{try{if(pendingKey)localStorage.removeItem(pendingKey);}catch{}};
 const endpoint='https://pgagpvfiplizahsnmvxf.supabase.co/functions/v1/parent-boutique-card-checkout';
 const request=async body=>{const client=window.dtParentSupabase;if(!client)throw Error('Please sign in before checking out.');const {data:{session}={}}=await client.auth.getSession();if(!session?.access_token)throw Error('Please sign in again before checking out.');const response=await fetch(endpoint,{method:'POST',headers:{authorization:`Bearer ${session.access_token}`,'content-type':'application/json'},body:JSON.stringify(body)});const result=await response.json();if(!response.ok)throw Object.assign(Error(result.message||'Checkout is unavailable.'),{safeFailure:result.safeFailure===true});return result;};
 const renderSummary=quote=>{const root=dialog.querySelector('.native-checkout-summary');root.replaceChildren();for(const [label,amount] of [['Subtotal',quote.subtotalCents],...(quote.discountCents?[['Discount',-quote.discountCents]]:[]),['Tax',quote.taxCents],['School Delivery',quote.deliveryCents],['Total',quote.totalCents]]){const row=document.createElement('div'),title=document.createElement('span'),value=document.createElement('strong');title.textContent=label;value.textContent=amount===null?'Confirmed before payment':money(amount);row.append(title,value);root.append(row)}const method=dialog.querySelector('.native-checkout-payment');method.textContent=quote.cardLastFour?`${quote.cardBrand||'Card'} ending in ${quote.cardLastFour}`:'No saved billing card. Add a payment method in My Family → Billing before checking out.';pay.textContent=quote.preview?'Place Practice Order':`Place Order · ${money(quote.totalCents)}`;pay.disabled=!consent.checked||!quote.cardLastFour||!quote.quoteId;};
 window.addEventListener('dt-boutique-checkout',async event=>{
   if(submitting)return;const turn=++generation,{items,preview}=event.detail;checkout=null;consent.checked=false;consent.disabled=false;pay.hidden=false;pay.disabled=true;status.textContent='Checking current prices, availability, and your saved card…';
   dialog.querySelector('.native-checkout-summary').replaceChildren();dialog.querySelector('.native-checkout-payment').textContent='';
   const list=dialog.querySelector('.native-checkout-items');list.replaceChildren();for(const item of items){const row=document.createElement('div'),name=document.createElement('strong'),details=document.createElement('small');name.textContent=item.name;details.textContent=[...Object.values(item.choices||{}),item.dancerName].filter(Boolean).join(' · ');row.append(name,details);list.append(row)}dialog.showModal();
   try{
     if(preview){const subtotalCents=items.reduce((sum,item)=>sum+Math.round(Number(item.price||0)*100)*item.quantity,0);checkout={preview:true,quoteId:'practice',subtotalCents,taxCents:null,deliveryCents:0,totalCents:subtotalCents,cardBrand:'Practice Visa',cardLastFour:'1111'};status.textContent='Practice checkout — no payment or order will be submitted. Tax will be confirmed before payment. School delivery is always free.';}
     else{
      const client=window.dtParentSupabase;if(!client)throw Error('Please sign in before checking out.');
      const {data:{session}={}}=await client.auth.getSession();if(!session?.user?.id)throw Error('Please sign in again.');
      pendingKey='dt-boutique-unconfirmed:'+session.user.id;fingerprint=cartFingerprint(items);
      const saved=JSON.parse(localStorage.getItem(pendingKey)||'null');
      if(saved?.quoteId){
       const previous=await request({action:'status',quoteId:saved.quoteId});if(turn!==generation)return;
       if(previous.status==='completed'){
        clearPending();if(saved.fingerprint===fingerprint)window.dispatchEvent(new CustomEvent('dt-boutique-order-completed'));
        status.textContent='Your previous order is confirmed. Your card will not be charged again here. Close this message before starting another purchase.';pay.hidden=true;return;
       }
       if(previous.status==='failed')clearPending();
       else{status.textContent='Your previous purchase is still being confirmed. Please do not pay again. Dance Techniques can help confirm it.';pay.hidden=true;return;}
      }
      const quote=await request({action:'quote',items:items.map(({productId,variantId,studentId,quantity})=>({productId,variantId,studentId,quantity}))});if(turn!==generation)return;checkout=quote;status.textContent=quote.cardLastFour?'Review the total and confirm your purchase. Your saved card will be charged only when you place the order.':'Add a saved billing card before purchasing.';}
     renderSummary(checkout);
   }catch(error){if(turn!==generation)return;status.textContent=error.message;dialog.querySelector('.native-checkout-summary').replaceChildren();dialog.querySelector('.native-checkout-payment').textContent='No new payment was submitted from this review.';}
 });
 consent.addEventListener('change',()=>{pay.disabled=!consent.checked||!checkout?.quoteId||!checkout?.cardLastFour});
 pay.addEventListener('click',async()=>{
  if(!checkout||!consent.checked||pay.disabled||submitting)return;
  submitting=true;pay.disabled=true;consent.disabled=true;status.textContent='Processing your order…';
  const quoteId=checkout.quoteId;
  try{
   if(checkout.preview){status.textContent='Practice order complete! No card was charged and no order was created.';pay.hidden=true;return;}
   let result;
   try{localStorage.setItem(pendingKey,JSON.stringify({quoteId,fingerprint}));}catch{status.textContent='This device could not save your order confirmation. Please reopen the app before purchasing. Your card has not been charged.';pay.hidden=true;return;}
   try{result=await request({action:'confirm',quoteId,consent:true});}
   catch(error){
    if(error.safeFailure){result={status:'failed',message:error.message};}
    else{
    // A lost response is not proof of a failed charge. Query the same purchase.
    try{result=await request({action:'status',quoteId});}catch{result={status:'processing'};}
    }
   }
   if(result.status==='completed'){
    clearPending();
    status.textContent=`Thank you! Your order ${result.orderNumber||''} is confirmed. Delivery to your dancer’s school is free.`;
    window.dispatchEvent(new CustomEvent('dt-boutique-order-completed'));
   }else if(result.status==='failed'){clearPending();status.textContent=result.message||'This purchase wasn’t completed. Reopen checkout to try again or use another saved payment method.';}else{status.textContent=result.message||'Your purchase is being confirmed. Please do not pay again; contact Dance Techniques for help.';}
   pay.hidden=true;
  }finally{submitting=false;}
 });
 dialog.querySelector('[data-native-checkout-close]').addEventListener('click',()=>{if(!submitting)dialog.close()});dialog.addEventListener('close',()=>generation++);dialog.addEventListener('cancel',event=>{if(submitting)event.preventDefault();});
 const style=document.createElement('style');style.textContent='.native-boutique-checkout{border:1px solid var(--line);border-radius:24px;padding:0;width:min(540px,calc(100vw - 24px));max-height:calc(100dvh - 32px);background:var(--ivory,#fffaf6);color:var(--ink)}.native-boutique-checkout::backdrop{background:rgba(45,27,28,.5)}.native-checkout-card{padding:22px}.native-checkout-card header{display:flex;gap:12px;justify-content:space-between}.native-checkout-card h2{color:var(--brick);font:28px Georgia,serif;margin:6px 0 16px}.native-checkout-card header button{width:40px;height:40px;flex:none;border:0;border-radius:50%;background:var(--blush-soft);color:var(--brick);font-size:28px}.native-checkout-items>div{padding:12px 0;border-bottom:1px solid var(--line);display:grid;gap:5px}.native-checkout-items small{color:var(--muted)}.native-checkout-summary{margin:18px 0}.native-checkout-summary>div{display:flex;justify-content:space-between;gap:16px;padding:8px 0}.native-checkout-summary>div:last-child{background:var(--blush-soft);padding:14px;border-radius:12px;color:var(--brick)}.native-checkout-payment{padding:16px;border-radius:16px;background:var(--sage);margin:16px 0}.native-checkout-consent{display:flex;gap:10px;line-height:1.5}.native-checkout-consent input{accent-color:var(--brick);flex:none;width:20px;height:20px}.native-checkout-status{line-height:1.5;color:var(--brick)}.native-checkout-pay{width:100%;border:0;border-radius:999px;background:var(--brick);color:white;padding:14px;font:inherit}.native-checkout-pay:disabled{opacity:.5}';document.head.append(style);
})();
