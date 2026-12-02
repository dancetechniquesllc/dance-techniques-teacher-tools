/* Working time is saved separately from class attendance and scheduled estimates. */
(function(root) {
  'use strict';
  const hoursFor = entry => {
    const value=entry?.ended_at && entry?.started_at ? (Date.parse(entry.ended_at)-Date.parse(entry.started_at))/3600000 : 0;
    return Number.isFinite(value) ? Math.max(0,value) : 0;
  };
  const eventKey = event => String(event?.sharedEventId || event?.eventId || event?.id || '');
  const payrollLines = (entries, inPeriod, payday) => (entries || [])
    .filter(entry => entry.status === 'approved' && entry.ended_at && !entry.paid_statement_id && (entry.scheduled_payday && payday ? entry.scheduled_payday<=payday : inPeriod(entry.work_date)))
    .map(entry => ({ teacherId:entry.teacher_id, workSessionId:entry.id, eventId:entry.event_id || '',
      eventDate:entry.work_date, hours:Math.round(hoursFor(entry)*10000)/10000, type:'Working Hours',
      description:`${entry.description} · ${entry.work_date}${entry.school_name ? ` · ${entry.school_name}` : ''}`,
      amount:Math.round(hoursFor(entry)*20*100)/100, held:false }));
  const eligibleTeacher = teacher => ['taylor smith','makayla sifuentes'].includes(String(teacher?.fullName || teacher?.full_name || [teacher?.firstName,teacher?.lastName].filter(Boolean).join(' ')).trim().toLowerCase().replace(/^ms\.?\s+/,''));
  const nextPayday = value => { const d=new Date(value+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()<15?15:1); if(new Date(value+'T12:00:00Z').getUTCDate()>=15)d.setUTCMonth(d.getUTCMonth()+1); return d.toISOString().slice(0,10); };
  const historyState = row => row.paid_statement_id ? 'paid' : row.status==='approved' ? 'approved' : row.status==='denied' ? 'denied' : row.ended_at ? 'pending' : 'running';
  // Federal Reserve bank holidays: Sunday holidays are observed Monday;
  // Saturday holidays do not close the preceding Friday (frbservices.org/about/holiday-schedules).
  const bankBusinessDay = date => {
    if([0,6].includes(date.getUTCDay()))return false;
    const year=date.getUTCFullYear(), key=value=>value.toISOString().slice(0,10), holidays=new Set();
    const fixed=(month,day)=>{const d=new Date(Date.UTC(year,month,day,12));holidays.add(key(d));if(d.getUTCDay()===0){d.setUTCDate(d.getUTCDate()+1);holidays.add(key(d));}};
    const nth=(month,weekday,n)=>{const d=new Date(Date.UTC(year,month,1,12));d.setUTCDate(1+(weekday-d.getUTCDay()+7)%7+7*(n-1));holidays.add(key(d));};
    [[0,1],[5,19],[6,4],[10,11],[11,25]].forEach(([month,day])=>fixed(month,day));
    [[0,1,3],[1,1,3],[8,1,1],[9,1,2],[10,4,4]].forEach(args=>nth(...args));
    const memorial=new Date(Date.UTC(year,5,0,12));memorial.setUTCDate(memorial.getUTCDate()-(memorial.getUTCDay()-1+7)%7);holidays.add(key(memorial));
    return !holidays.has(key(date));
  };
  const payrollReminderDate = day => { const due=new Date(day+'T12:00:00Z');if(!Number.isFinite(due.getTime()))throw new Error('Invalid payroll date');let remaining=5;while(remaining){due.setUTCDate(due.getUTCDate()-1);if(bankBusinessDay(due))remaining--;}return due.toISOString().slice(0,10); };
  const financeReminders = day => {
    const today=new Date(day+'T12:00:00Z');if(!Number.isFinite(today.getTime()))return [];
    const key=date=>date.toISOString().slice(0,10),year=today.getUTCFullYear(),month=today.getUTCMonth();
    const paydays=[new Date(Date.UTC(year,month,1,12)),new Date(Date.UTC(year,month,15,12)),new Date(Date.UTC(year,month+1,1,12))];
    const rows=[];
    for(const payday of paydays){const due=new Date(payrollReminderDate(key(payday))+'T12:00:00Z');if(key(today)>=key(due)&&key(today)<=key(payday))rows.push({id:'payroll-'+key(payday),type:'payroll',title:'Process Payroll',date:key(payday),availableFrom:key(due)});}
    const lastDay=new Date(Date.UTC(year,month+1,0,12));if(today.getUTCDate()>=lastDay.getUTCDate()-6)rows.push({id:'partnership-'+day.slice(0,7),type:'partnership',title:'Process Partnership Payments',date:key(lastDay)});
    return rows;
  };
  const api = { payrollReminderDate, bankBusinessDay, financeReminders, nextPayday, historyState, hoursFor, eventKey, payrollLines, eligibleTeacher, entries:[], eligible:false, ready:false, busy:false };
  if (typeof module === 'object' && module.exports) { module.exports=api; return; }
  root.DTWorkClock=api;
  const preview = () => document.body.dataset.tourMode === 'true';
  const ownEntries = () => api.entries.filter(row => row.teacher_id === profileTeacher.id);
  const active = () => ownEntries().find(row => !row.ended_at);
  const esc = value => escapeText(String(value || ''));
  const today = () => isoDate(homeWidgetDate);
  api.canClock = () => preview() ? eligibleTeacher(profileTeacher) && profileTeacher?.payTier === 'tier_b_teacher'
    : api.ready && api.eligible && root.dtCurrentProfile?.id === profileTeacher?.id;
  api.forEvent = (event, teacherId=profileTeacher.id) => api.entries.find(row => row.teacher_id === teacherId && row.event_id === eventKey(event) && row.work_date === event.date);
  api.hasEventRecord = (event, teacherId) => Boolean(api.forEvent(event,teacherId));
  api.load = async () => {
    if (preview()) { api.ready=true; api.refreshCounter?.(); return true; }
    if (!root.dtSupabase || !root.dtCurrentProfile) return false;
    try {
      const {data,error}=await root.dtSupabase.rpc('teacher_work_context');
      if(error) throw error;
      api.entries=Array.isArray(data?.sessions) ? data.sessions : [];
      api.eligible=data?.eligible===true; api.ready=true; api.refreshCounter?.(); return true;
    } catch(error) { api.ready=false; return false; }
  };
  const clockTime = value => new Date(value).toLocaleTimeString('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit'});
  const durationLabel = row => {
    const seconds=Math.max(0,Math.floor(((row.ended_at ? Date.parse(row.ended_at) : Date.now())-Date.parse(row.started_at))/1000));
    return [Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60].map(value=>String(value).padStart(2,'0')).join(':');
  };
  const summary = row => row ? `<p class="work-clock-status"><strong>${row.ended_at ? 'Checked out' : 'Checked in'}</strong> · ${esc(clockTime(row.started_at))}${row.ended_at ? `–${esc(clockTime(row.ended_at))}` : ''}<br><span data-work-elapsed="${esc(row.id)}">${durationLabel(row)}</span>${row.ended_at ? ` · ${row.status==='approved' ? 'Approved' : row.status==='denied' ? 'Not approved' : 'Awaiting director review'}` : ''}</p>` : '';
  const buttons = (eventId,row,history=false) => `<div class="work-clock-actions">${row?.ended_at
    ? '<button type="button" disabled>Checked Out</button>'
    : row ? `<button type="button" class="primary" data-work-end="${esc(row.id)}" ${api.busy ? 'disabled' : ''}>Check Out</button>`
    : `<button type="button" class="primary" data-work-start="${esc(eventId)}" ${active() || api.busy ? 'disabled' : ''}>Check In</button>`}${history ? '<button type="button" data-work-history>History</button>' : ''}</div>`;
  api.eventMarkup = event => {
    const row=api.forEvent(event);
    if (!api.canClock() && !(row && !row.ended_at)) return '';
    return `<div class="event-work-clock">${summary(row)}${buttons(eventKey(event),row)}${!row && active() ? '<small>Check out of your current event before checking in again.</small>' : ''}</div>`;
  };
  api.otherMarkup = events => {
    const running=active();
    if (!api.canClock() && !running) return '';
    // An unfinished clock remains reachable after midnight or a schedule edit.
    if (running && (!running.event_id || !events.some(event => eventKey(event)===running.event_id && event.date===running.work_date))) {
      return `<section class="panel work-clock-panel"><h3>${esc(running.description)}</h3>${summary(running)}${buttons('',running,true)}</section>`;
    }
    return `<section class="panel work-clock-panel"><img class="work-clock-badge" src="assets/event-check-in-out.png" alt="Event Check In / Out"><h3 class="work-clock-heading">Pay By Hour Event</h3><label><input id="work-clock-description" aria-label="Event Name" maxlength="500" placeholder="Event Name (Registration, Demo, Pressing Shirts)" ${running ? 'disabled' : ''}></label>${buttons('',null,true)}${running ? '<small>An event is already running.</small>' : '<small>Check in when you begin. At checkout, confirm your time and add notes.</small>'}</section>`;
  };
  const reviewCard = row => {
    const teacher=teachers.find(t=>t.id===row.teacher_id) || {};
    const name=fullName(teacher) || 'Teacher';
    const color=teacherProfileColor(teacher);
    const date=new Date(`${row.work_date}T12:00:00`).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'});
    const status=!row.ended_at ? 'running' : row.status==='approved' ? 'approved' : row.status==='denied' ? 'denied' : 'pending';
    const labels={running:'In progress',approved:'✓ Approved',denied:'Not included',pending:'Awaiting review'};
    return `<article class="work-review-card">
      <div class="work-review-details">
        <header class="work-review-heading">
          <span class="work-review-avatar" style="border-color:${esc(color)}">${teacher.photo ? `<img src="${esc(teacher.photo)}" alt="${esc(name)}">` : esc(initialsFor(teacher) || 'T')}</span>
          <div><h4>${esc(name)}</h4><p class="work-review-title">${esc(row.description)}${payrollState.workHourRollovers?.[row.id] ? " · Rollover" : ""}</p><p class="work-review-date">${esc(date)}</p>${row.school_name ? `<p class="work-review-school">${esc(row.school_name)}</p>` : ''}</div>
        </header>
        <div class="work-review-times"><div><span>Clocked In</span><strong>${esc(clockTime(row.started_at))}</strong></div><span class="work-review-arrow" aria-hidden="true">→</span><div><span>Clocked Out</span><strong>${row.ended_at ? esc(clockTime(row.ended_at)) : '—'}</strong></div></div>
        <div class="work-review-duration"><span class="work-review-label">Working Time</span><div><strong data-work-elapsed="${esc(row.id)}">${durationLabel(row)}</strong><span class="work-review-badge is-${status}">${labels[status]}</span></div></div>
      </div>
      <div class="work-review-actions">${row.ended_at ? `<button type="button" class="primary" data-work-review="${esc(row.id)}" data-work-approve="true" ${row.status==='approved' ? 'disabled' : ''}>Approve Working Hours</button><button type="button" class="secondary" data-work-review="${esc(row.id)}" data-work-approve="false" ${row.status==='denied' ? 'disabled' : ''}>Do Not Include</button>` : '<p>Still running — not included in payroll.</p>'}</div>
      <div class="work-review-notes"><span class="work-review-label">Work Notes</span><p>${row.notes ? esc(row.notes) : 'No notes added.'}</p></div>
    </article>`;
  };
  api.reviewMarkup = () => {
    const rows=api.entries.filter(row=>payrollState.workHourRollovers?.[row.id] ? payrollState.workHourRollovers[row.id] === `${payrollState.month}:${payrollState.sequence}` : payrollDateIsInRange(row.work_date)).sort((a,b)=>b.started_at.localeCompare(a.started_at));
    return `<section class="work-clock-review"><h3>Recorded Working Hours</h3><p>$20 per hour · Approve completed time for this pay period.</p>${!api.ready && !preview() ? '<p>Working hours could not load. Refresh before reviewing payroll.</p>' : !rows.length ? '<p>No recorded working hours yet.</p>' : rows.map(reviewCard).join('')}</section>`;
  };
  const put = row => { api.entries=api.entries.filter(entry=>entry.id!==row.id);api.entries.push(row); };
  let checkoutDraft=null, correctedCheckout=null;
  const chicagoInput = value => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(value)).replace(' ','T');
  const readCorrection = value => {
    if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null;
    const wall=Date.parse(value+(value.length===16?':00':'')+'Z');
    return [5,6].map(offset=>wall+offset*3600000).filter(time=>chicagoInput(time)===(value.length===16?value+':00':value) && time>=Date.parse(checkoutDraft.started_at) && time<=Date.parse(checkoutDraft.checkout_requested_at)).sort((a,b)=>a-b)[0] ?? null;
  };
  const openCheckout = row => {
    checkoutDraft=row;correctedCheckout=null;
    let dialog=document.getElementById('work-checkout-dialog');
    if(!dialog) {
      dialog=document.createElement('dialog');dialog.id='work-checkout-dialog';dialog.className='work-checkout-dialog';
      dialog.setAttribute('aria-labelledby','work-checkout-title');document.body.append(dialog);
    }
    const proposed={...row,ended_at:row.checkout_requested_at || new Date().toISOString()};
    dialog.innerHTML=`<h3 id="work-checkout-title">Confirm Your Time</h3><strong>${esc(row.description)}</strong><p>Check in: ${esc(clockTime(row.started_at))}<br>Check out: <span id="work-checkout-time">${esc(clockTime(proposed.ended_at))}</span> <button type="button" data-work-edit-time aria-label="Edit checkout time" style="background:transparent;border:0;color:var(--brick);font-size:20px">✎</button></p><label id="work-checkout-time-editor" hidden>Earlier Checkout Time (Central)<input id="work-checkout-correction" type="datetime-local" step="1" min="${esc(chicagoInput(row.started_at))}" max="${esc(chicagoInput(proposed.ended_at))}" value="${esc(chicagoInput(proposed.ended_at))}"><small>You can reduce your time, but cannot add time or go before check-in.</small><span id="work-checkout-time-error" role="alert"></span></label><p class="work-checkout-total">Total time <strong>${durationLabel(proposed)}</strong></p><label>Notes<textarea id="work-checkout-notes" maxlength="2000" rows="3" placeholder="Add anything your director should know">${esc(row.notes)}</textarea></label><div class="work-clock-actions"><button type="button" class="secondary" data-work-cancel>Keep Working</button><button type="button" class="primary" data-work-confirm>Confirm Check Out</button></div>`;
    dialog.querySelector('#work-checkout-correction').addEventListener('input', event=>{
      correctedCheckout=readCorrection(event.target.value);
      const valid=correctedCheckout!==null;
      dialog.querySelector('#work-checkout-time-error').textContent=valid?'':'Choose a time between check-in and the recorded checkout.';
      dialog.querySelector('[data-work-confirm]').disabled=!valid;
      if(valid) { dialog.querySelector('#work-checkout-time').textContent=clockTime(correctedCheckout);dialog.querySelector('.work-checkout-total strong').textContent=durationLabel({...checkoutDraft,ended_at:new Date(correctedCheckout).toISOString()}); }
    });
    dialog.showModal();
  };
  const dateLabel = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}) : '';
  const statePill = row => { const state=historyState(row), label={paid:'✓ Paid',approved:'Approved',pending:'Pending',running:'In Progress',denied:'Not Approved'}[state];return `<button type="button" class="work-status-pill is-${state}" ${state==='paid'?`data-work-paystub="${esc(row.id)}" title="Paid on ${esc(dateLabel(row.paid_on))} · Paystub"`:'disabled'}>${label}</button>`; };
  const currentReminders = () => financeReminders(new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'}));
  api.refreshCounter = () => { const counter=document.getElementById('director-work-count');if(!counter)return;const count=api.entries.filter(row=>row.ended_at&&row.status==='pending'&&!row.paid_statement_id).length+currentReminders().length;counter.textContent=String(count);counter.hidden=!count;counter.classList.toggle('active',count>0);counter.setAttribute('aria-label',`${count} Finance Items Need Attention`); };
  const details = row => {
    let dialog=document.getElementById('work-history-details');if(!dialog){dialog=document.createElement('dialog');dialog.id='work-history-details';dialog.className='work-checkout-dialog';document.body.append(dialog);}
    const preciseTime = value => new Date(value).toLocaleTimeString('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit',second:'2-digit'});
    const eventDate = new Date(row.started_at).toLocaleDateString('en-US',{timeZone:'America/Chicago',month:'2-digit',day:'2-digit',year:'2-digit'});
    const paid = historyState(row)==='paid';
    dialog.innerHTML=`<h3>${esc(eventDate)} - ${esc(row.description)}</h3><div class="work-detail-times"><span>In: ${esc(preciseTime(row.started_at))}</span><span>Out: ${row.ended_at?esc(preciseTime(row.ended_at)):'Still running'}</span></div><div class="work-detail-status"><span class="work-detail-hours">Hours: ${hoursFor(row).toFixed(2)}</span>${paid?`<button type="button" class="work-status-pill is-paid" data-work-paystub="${esc(row.id)}" title="Paid on ${esc(dateLabel(row.paid_on))} · Paystub">Paid ✓ on ${esc(dateLabel(row.paid_on))}</button>`:statePill(row)}</div><section class="work-detail-notes"><h4>Notes</h4><p style="white-space:pre-wrap">${esc(row.notes)||'No notes entered.'}</p></section><button type="button" data-work-details-close>Close</button>`;dialog.showModal();
  };
  const openHistory = () => {
    let dialog=document.getElementById('work-history-dialog');
    if(!dialog) { dialog=document.createElement('dialog');dialog.id='work-history-dialog';dialog.className='work-checkout-dialog';dialog.setAttribute('aria-labelledby','work-history-title');document.body.append(dialog); }
    const rows=ownEntries().slice().sort((a,b)=>String(b.started_at).localeCompare(String(a.started_at)));
    dialog.innerHTML=`<h3 id="work-history-title">Pay By Hour Event History</h3>${rows.length ? rows.map(row=>`<article class="work-history-entry"><div><strong>${esc(row.description)}</strong><small>${esc(dateLabel(row.work_date))}</small><span>${hoursFor(row).toFixed(2)} Hours Worked</span></div><button type="button" data-work-details="${esc(row.id)}" data-dt-action-icon="view" aria-label="View ${esc(row.description)} details"></button>${statePill(row)}</article>`).join('') : '<p>No recorded events yet.</p>'}<button type="button" data-work-history-close>Close</button>`;
    dialog.showModal();
  };
  const openDirectorReview = () => {
    let dialog=document.getElementById('director-work-review');if(!dialog){dialog=document.createElement('dialog');dialog.id='director-work-review';dialog.className='work-checkout-dialog';document.body.append(dialog);}
    const rows=api.entries.slice().sort((a,b)=>(a.status==='pending'?-1:1)-(b.status==='pending'?-1:1)||String(b.started_at).localeCompare(String(a.started_at)));
    dialog.innerHTML=`<h3>Finance Alerts &amp; Working Hours</h3>${currentReminders().map(item=>`<article class="work-history-entry finance-reminder"><div><strong>${esc(item.title)}</strong><small>${item.type==='payroll'?'Payday':'Month Ends'}: ${esc(dateLabel(item.date))}</small></div><button type="button" data-finance-reminder="${esc(item.type)}" data-finance-date="${esc(item.date)}">Open</button></article>`).join('')}<h4>Pay By Hour Events</h4><p>Approve completed hours for the next available payday.</p>${rows.length?rows.map(row=>{const teacher=teachers.find(t=>t.id===row.teacher_id);return `<article class="work-history-entry"><div><strong>${esc(teacher?fullName(teacher):'Teacher')} · ${esc(row.description)}</strong><small>${esc(dateLabel(row.work_date))} · ${hoursFor(row).toFixed(2)} Hours</small>${row.scheduled_payday?`<small>Payday: ${esc(dateLabel(row.scheduled_payday))}</small>`:''}</div><button type="button" data-work-details="${esc(row.id)}" data-dt-action-icon="view" aria-label="View event details"></button>${statePill(row)}${row.ended_at&&row.status==='pending'?`<button type="button" data-work-review="${esc(row.id)}" data-work-approve="true">Approve Hours</button>`:''}</article>`}).join(''):'<p>No recorded events yet.</p>'}<button type="button" data-work-review-close>Close</button>`;if(!dialog.open)dialog.showModal();
  };
  document.addEventListener('click',async event=>{
    const reminder=event.target.closest('[data-finance-reminder]');if(reminder){document.getElementById('director-work-review')?.close();openAdminSection('finance-folio');if(reminder.dataset.financeReminder==='payroll'){document.getElementById('open-payroll-workspace')?.click();const month=document.getElementById('payroll-month'),sequence=document.getElementById('payroll-sequence');if(month)month.value=reminder.dataset.financeDate.slice(0,7);if(sequence)sequence.value=reminder.dataset.financeDate.slice(-2)==='01'?'1':'2';}else{schoolPartnershipPaymentState.month=reminder.dataset.financeDate.slice(0,7);document.getElementById('open-school-partnership-payments')?.click();}return;}
    if(event.target.closest('[data-work-review-close]')){document.getElementById('director-work-review')?.close();return;}
    if(event.target.closest('[data-work-details-close]')){document.getElementById('work-history-details')?.close();return;}
    const detail=event.target.closest('[data-work-details]');if(detail){const row=api.entries.find(row=>row.id===detail.dataset.workDetails);if(row)details(row);return;}
    const stub=event.target.closest('[data-work-paystub]');if(stub){const row=api.entries.find(row=>row.id===stub.dataset.workPaystub);if(row){await loadIssuedPayrollStatements();await openIssuedPayStatement(row.teacher_id,row.paid_statement_id);}return;}
    if(event.target.closest('[data-open-work-review]')){if(!await api.load()){showToast('Working hours could not load. Please try again.');return;}openDirectorReview();return;}
    if(event.target.closest('[data-work-edit-time]')) { document.getElementById('work-checkout-time-editor').hidden=false;document.getElementById('work-checkout-correction').focus();return; }
    if(event.target.closest('[data-work-history]')) { openHistory();return; }
    if(event.target.closest('[data-work-history-close]')) { document.getElementById('work-history-dialog')?.close();return; }
    if(event.target.closest('#teacher-work-launcher')) { setTimeout(()=>document.querySelector('.event-work-clock, .work-clock-panel')?.scrollIntoView({block:'center'}),0);return; }
    const start=event.target.closest('[data-work-start]');
    const end=event.target.closest('[data-work-end]');
    const review=event.target.closest('[data-work-review]');
    const confirm=event.target.closest('[data-work-confirm]');
    if(event.target.closest('[data-work-cancel]')) { document.getElementById('work-checkout-dialog')?.close();checkoutDraft=null;return; }
    const button=start || end || review || confirm;
    if(!button || api.busy) return;
    const description=document.getElementById('work-clock-description')?.value.trim() || '';
    const notes=document.getElementById('work-checkout-notes')?.value || '';
    if(start && !start.dataset.workStart && !description) { showToast('Add a short description of your work');return; }
    if(start && !api.canClock()) { showToast('Working hours are available only on the Teacher pay tier');return; }
    if(confirm && !checkoutDraft) return;
    api.busy=true;button.disabled=true;
    try {
      let row;
      if(preview()) {
        if(start) {
          const item=(profileTeacher.scheduleEvents || []).find(item=>eventKey(item)===start.dataset.workStart);
          row=active() || {id:`preview-work-${Date.now()}`,teacher_id:profileTeacher.id,event_id:start.dataset.workStart || null,work_date:today(),description:item?.title || description,school_name:item?.schoolName || '',started_at:new Date().toISOString(),ended_at:null,status:'running'};
        } else {
          row=api.entries.find(item=>item.id===(end?.dataset.workEnd || review?.dataset.workReview || checkoutDraft?.id));
          if(!row) throw new Error('The clock could not be found.');
          row={...row,...(end ? {checkout_requested_at:new Date().toISOString()} : confirm ? {ended_at:correctedCheckout===null ? checkoutDraft.checkout_requested_at : new Date(correctedCheckout).toISOString(),notes,status:'pending'} : {status:review.dataset.workApprove==='true' ? 'approved' : 'denied',scheduled_payday:review.dataset.workApprove==='true'?nextPayday(new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'})):null})};
        }
      } else {
        const name=start ? 'start_teacher_work' : end ? 'prepare_teacher_work_checkout' : confirm ? 'end_teacher_work_adjusted' : 'review_teacher_work';
        const args=start ? {target_event_id:start.dataset.workStart || null,work_description:description || null} : end ? {session_id:end.dataset.workEnd} : confirm ? {session_id:checkoutDraft.id,work_notes:notes,expected_checkout_at:checkoutDraft.checkout_requested_at,corrected_checkout_at:correctedCheckout===null ? null : new Date(correctedCheckout).toISOString()} : {session_id:review.dataset.workReview,approve:review.dataset.workApprove==='true'};
        const {data,error}=await root.dtSupabase.rpc(name,args);
        if(error) throw error;
        row=data;
      }
      put(row);api.busy=false;api.refreshCounter();if(document.getElementById('director-work-review')?.open)openDirectorReview();
      if(end && !row.ended_at) {openCheckout(row);return;}
      if(confirm) {document.getElementById('work-checkout-dialog')?.close();checkoutDraft=null;}
      renderMyDay();renderTeacherEventApprovals();
      if(typeof payrollState!=='undefined' && document.getElementById('payroll-workspace')?.hidden===false) renderPayrollWizard();
      showToast(start ? 'Checked in — your time is being recorded' : confirm ? 'Checked out — time and notes saved for director review' : 'Working hours review saved');
    } catch(error) { showToast(error.message || 'Could not save your clock. Please try again.'); }
    finally {api.busy=false;button.disabled=false;}
  });
  // Resume/open on another device loads the authoritative running clock.
  document.addEventListener('visibilitychange',async()=>{
    if(document.hidden || !root.dtCurrentProfile || preview()) return;
    if(await api.load()) { renderMyDay();renderTeacherEventApprovals(); }
  });
  let refreshTicks=0;
  setInterval(()=>{
    if(++refreshTicks%30===0 && !document.hidden && !api.busy && root.dtCurrentProfile && !preview()) api.load();
    document.querySelectorAll('[data-work-elapsed]').forEach(node=>{
      const row=api.entries.find(row=>row.id===node.dataset.workElapsed);
      if(row) node.textContent=durationLabel(row);
    });
  },1000);
})(typeof window==='undefined' ? globalThis : window);
