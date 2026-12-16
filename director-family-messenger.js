(() => {
  const safe = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[char]);
  const central = new Intl.DateTimeFormat("en-CA", {timeZone:"America/Chicago", year:"numeric", month:"2-digit", day:"2-digit"});
  const localTime = new Intl.DateTimeFormat("en-US", {timeZone:"America/Chicago", dateStyle:"medium", timeStyle:"short"});
  const dateKey = value => central.format(new Date(value));
  const midday = iso => new Date(iso + "T18:00:00Z");
  const daysFrom = (iso, count) => {
    const day = midday(iso);
    day.setUTCDate(day.getUTCDate() + count);
    return day.toISOString().slice(0, 10);
  };
  const today = () => dateKey(new Date());
  const dateLabel = value => value ? localTime.format(new Date(value)) : "";
  window.dtDirectorFamilyMessenger = ({
    roster, teacherIdentity, familyThreads, contactTeacher, historicalFamilies, messageTools, useMessageTool
  }) => {
    const client = () => window.dtSupabase;
    const valid = () => ["admin","director"].includes(window.dtCurrentProfile?.role);
    const button = (content, action, value = "", attrs = "") => `<button type="button" data-action="${action}" data-value="${safe(value)}" ${attrs}>${content}</button>`;
    const portrait = (name,photo) => `<span class="portal-incident-sender-avatar" aria-hidden="true">${photo
      ? `<img src="${safe(photo)}" alt="">` : safe(String(name || "?").trim().split(/\s+/).slice(0,2).map(word=>word[0]).join(""))}</span>`;
    const inboxTime = new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",hour:"numeric",minute:"2-digit"});
    const inboxDay = new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",month:"short",day:"numeric"});
    const compactMessageDate = value => {
      const day=dateKey(value), current=today();
      return day===current ? inboxTime.format(new Date(value)) :
        day===daysFrom(current,-1) ? "Yesterday" : inboxDay.format(new Date(value));
    };
    const preferredChannel = entry => {
      if (entry.admin.pending) return "admin";
      if (entry.teacher.pending) return "teacher";
      return (entry.teacher.latest?.createdAt || "") > (entry.admin.latest?.createdAt || "") ? "teacher" : "admin";
    };
    const needsFamilyReply = (message,history) => {
      if (message.author!=="parent") return false;
      const receipt=message.acknowledgment;
      if (!receipt) return true;
      if (receipt.method!=="reply") return false;
      const crossChannel=history.some(reply=>reply.staffId===receipt.staff_profile_id &&
        reply.createdAt===receipt.acknowledged_at && reply.channel!==message.channel);
      return crossChannel && !history.some(reply=>reply.staffId &&
        reply.channel===message.channel && Date.parse(reply.createdAt)>=Date.parse(message.createdAt));
    };
    const messageAttention = label => `<span class="portal-thread-attention" aria-label="${label} needs a response">${label}</span>`;
    const messengerStates=new Map();
    const messengerMarkup = (studio=false) => `<div class="portal-family-messenger" data-family-messenger>
      <header class="portal-messages-title"><h4>${studio?"Parent Messages":"Messages"}</h4>
        ${button("New Message","class-message-new","",'class="portal-new-message"')}</header>
      <div class="portal-class-messenger" aria-label="${studio?"Family Messenger":"Class Messenger"}">
        <div class="portal-message-sidebar">
          <input type="search" placeholder="Search families…" aria-label="Search families" data-class-message-search>
          <div class="portal-message-threads" role="group" aria-label="Family conversations"></div>
        </div>
        <section class="portal-message-thread" aria-label="Selected conversation" aria-busy="true"><p class="portal-message-empty" role="status">Loading family conversations…</p></section>
      </div></div>`;
    const showFamilyMessenger = (scope,records,host,options={}) => {
      const account=window.dtCurrentProfile?.id;
      const prior=messengerStates.get(scope);
      const sameAccount=prior?.account===account;
      const state=sameAccount && prior.host===host ? prior : {
        host,account,entries:[],selected:sameAccount ? prior.selected : "",channel:sameAccount ? prior.channel : "",
        drafts:sameAccount ? prior.drafts : new Map(),sending:sameAccount ? prior.sending : new Set()
      };
      state.categoryChanged=Boolean(state.options && state.options.category!==options.category);
      Object.assign(state,{records,options,scope});
      if (state!==prior) {
        if (sameAccount) host.querySelector("[data-class-message-search]").value=prior.host.querySelector("[data-class-message-search]").value;
        bindFamilyMessenger(state);
      }
      messengerStates.set(scope,state);
      return refreshClassMessenger(state,false,Boolean(options.cached));
    };
    const activeMessenger = state => messengerStates.get(state.scope)===state && state.host.isConnected &&
      state.account===window.dtCurrentProfile?.id;
    const refreshClassMessenger = async (state, afterWrite=false, cached=false) => {
      const rosterDancers=new Map();
      for (const record of state.records) for (const dancer of record.dancers) {
        if (!rosterDancers.has(dancer.id)) rosterDancers.set(dancer.id,[]);
        rosterDancers.get(dancer.id).push({dancer,record});
      }
      const families=await familyThreads([...rosterDancers.keys()],afterWrite,cached);
      if (!activeMessenger(state)) return;
      const familyByStudent=new Map(families.map(family=>[family.sharedStudentId,family]));
      state.entries=[...rosterDancers].map(([id,enrollments])=>{
        const family=familyByStudent.get(id);
        const {dancer,record}=enrollments.find(item=>item.record.schoolName===family?.school &&
          item.record.name===family?.className) || enrollments[0];
        const history=family?.messages || [];
        const channelDetails=channel=>{
          const messages=history.filter(message=>message.channel===channel);
          return {messages,latest:messages.at(-1),pending:messages.some(message=>needsFamilyReply(message,history))};
        };
        return {dancer:{...dancer,name:dancer.fullName || dancer.name},record,family,latest:history.at(-1),teacher:channelDetails("teacher"),admin:channelDetails("admin"),
          searchNames:[dancer.name,dancer.fullName,...(dancer.guardianNames || []),...(family?.guardianNames || []),...history.filter(message=>message.author==="parent").map(message=>message.label)]};
      }).sort((a,b)=>String(b.latest?.createdAt || "").localeCompare(String(a.latest?.createdAt || "")) || a.dancer.name.localeCompare(b.dancer.name));
      const active=state.entries.filter(entry=>entry.latest);
      const attention=active.filter(entry=>entry.teacher.pending || entry.admin.pending);
      state.visible=state.options.category==="attention" ? attention : state.options.category==="history"
        ? active.filter(entry=>!entry.teacher.pending && !entry.admin.pending) : active;
      state.options.onCounts?.({all:active.length,attention:attention.length,history:active.length-attention.length});
      if (!state.entries.some(entry=>entry.dancer.id===state.selected) ||
        (state.categoryChanged && !state.visible.some(entry=>entry.dancer.id===state.selected))) {
        const first=state.visible[0];
        state.selected=first?.dancer.id || "";
        state.channel=first ? preferredChannel(first) : "";
      }
      state.categoryChanged=false;
      renderClassMessageList(state);
      renderClassMessageThread(state,true);
    };
    const classMessagePortrait = dancer => `<span class="roster-student-photo portal-message-avatar" aria-hidden="true">${dancer.photo || safe(dancer.name.split(/\s+/).slice(0,2).map(word=>word[0]).join(""))}</span>`;
    const renderClassMessageList = state => {
      const search=state.host.querySelector("[data-class-message-search]").value.trim().toLowerCase();
      const list=state.host.querySelector(".portal-message-threads");
      const scroll=list.scrollTop;
      const selectedFocus=list.contains(document.activeElement) ? document.activeElement.dataset.value : "";
      list.innerHTML=state.visible.filter(entry=>
        !search || entry.searchNames.some(name=>String(name).toLowerCase().includes(search))).map(entry=>{
        const date=entry.latest?.createdAt;
        return button(`${classMessagePortrait(entry.dancer)}<span class="portal-message-thread-label"><strong>${safe(entry.dancer.name)}</strong>
          <span class="portal-message-snippet">${safe(entry.latest?.text || "No messages yet.")}</span>
          ${entry.teacher.pending || entry.admin.pending ? `<span class="portal-thread-attention-row">${entry.teacher.pending ? messageAttention("Teacher") : ""}${entry.admin.pending ? messageAttention("Admin") : ""}</span>` : ""}</span>
          ${date ? `<time datetime="${safe(date)}" title="${dateLabel(date)}">${compactMessageDate(date)}</time>` : ""}`,
          "class-message-thread",entry.dancer.id,`class="portal-message-choice" aria-pressed="${entry.dancer.id===state.selected}"`);
      }).join("") || `<p class="portal-message-empty">${search?"No families match this search.":"No messages yet."}</p>`;
      list.scrollTop=scroll;
      if (selectedFocus) list.querySelector(`[data-value="${CSS.escape(selectedFocus)}"]`)?.focus({preventScroll:true});
    };
    const classMessageBubble = (message,primaryParent,tools="") => {
      const direction=message.author==="parent" ? "incoming" : "outgoing";
      const sender=message.staffId ? teacherIdentity(message.staffId) : null;
      const color=message.author==="teacher" && /^#[0-9a-f]{6}$/i.test(sender?.color || "") ? sender.color : "";
      const tone=message.author==="parent" ? (message.label===primaryParent ? "primary-parent" : "additional-guardian") : message.author;
      return `<div class="portal-class-message ${direction}">
        ${portrait(message.label,sender?.photo)}
        <div class="portal-class-message-copy">
          ${message.hasReference ? window.dtFamilyQuestion?.referenceMarkup(message.id)||"" : ""}
          <article class="portal-class-bubble ${tone}"${color ? ` style="--portal-author-color:${color}"` : ""}>
            <strong>${safe(message.label)}</strong><p>${safe(message.text)}</p><time datetime="${safe(message.createdAt)}">${dateLabel(message.createdAt)}</time>${tools}
          </article>
        </div>
      </div>`;
    };
    const renderClassMessageThread = (state, preserve=false) => {
      const pane=state.host.querySelector(".portal-message-thread");
      const entry=state.entries.find(record=>record.dancer.id===state.selected);
      const oldLog=pane.querySelector(".portal-message-bubbles");
      const stickToEnd=!oldLog || oldLog.scrollHeight-oldLog.clientHeight-oldLog.scrollTop<48;
      const scroll=oldLog?.scrollTop || 0;
      const focused=pane.contains(document.activeElement) ? document.activeElement : null;
      const cursor=focused?.matches("textarea") ? [focused.selectionStart,focused.selectionEnd] : null;
      pane.setAttribute("aria-busy","false");
      if (!entry) { pane.innerHTML='<p class="portal-message-empty">Select a conversation or start a new message.</p>'; return; }
      const {record}=entry;
      const {channel}=state;
      const history=entry[channel].messages;
      const primaryParent=history.find(message=>message.author==="parent")?.label;
      const draft=state.drafts.get(entry.dancer.id) || "";
      const teacher=teacherIdentity(record.teacherId);
      const teacherInk=/^#[0-9a-f]{6}$/i.test(teacher?.ink || "") ? teacher.ink : "#352927";
      const teacherColor=/^#[0-9a-f]{6}$/i.test(teacher?.color || "") ? teacher.color : "";
      const day=({Monday:"M",Tuesday:"T",Wednesday:"W",Thursday:"Th",Friday:"F",Saturday:"Sa",Sunday:"Su"})[record.day];
      const startHour=String(record.time || "").match(/^([01]?\d|2[0-3]):[0-5]\d$/)?.[1];
      const period=String(record.schedulePeriod || "").match(/^(am|pm)$/i)?.[1].toUpperCase() ||
        (startHour===undefined ? "" : Number(startHour)<12 ? "AM" : "PM") ||
        [record.time,record.timeBlock].map(value=>String(value || "").match(/\b(AM|PM)\b/i)?.[1].toUpperCase()).find(Boolean);
      const schedule=[day,period].filter(Boolean).join(" - ");
      const markup=`<header>${classMessagePortrait(entry.dancer)}<div class="portal-message-dancer-heading">
        <div class="portal-message-name-row"><h5>${safe(entry.dancer.name)}</h5>
          <div class="portal-message-header-pills">
            ${record.teacherName && record.teacherId ? `<span class="portal-message-teacher-pill"${teacherColor ? ` style="--header-teacher-color:${teacherColor};--header-teacher-ink:${teacherInk}"` : ""}>${safe(record.teacherName)}</span>` : ""}
            ${schedule ? `<span class="portal-message-schedule-pill" aria-label="Dance schedule ${safe(record.day)} ${safe(period)}">${schedule}</span>` : ""}
          </div></div>
        <small>${safe(record.schoolName)} · ${safe(record.name)}</small></div></header>
        <div class="portal-message-channels" role="group" aria-label="Family conversation channel">
          ${button(`With ${safe(record.teacherName || "Teacher")}`,
            "class-message-channel","teacher",`aria-pressed="${channel==="teacher"}"`)}
          ${button("With Admin",
            "class-message-channel","admin",`aria-pressed="${channel==="admin"}"`)}
        </div>
        <div class="portal-message-bubbles" role="log" aria-label="Family messages">
          ${history.map(message=>classMessageBubble(message,primaryParent,state.options.studio && message.author==="parent" ? messageTools(message) : "")).join("") || `<p class="portal-message-empty">${channel==="admin"
            ? "No messages yet. Start a conversation with this family." : "No messages between this family and their dance teacher yet."}</p>`}
        </div>
        ${channel==="teacher" ? `<div class="portal-teacher-message-actions">
          ${button("Contact Teacher","class-message-contact",record.teacherId,record.teacherId ? "" : "disabled")}
          ${button("Message Family","class-message-channel","admin")}
        </div>` : entry.dancer.hasLinkedFamily ? `<form class="portal-message-compose" data-class-message-compose>
          <textarea name="message" rows="1" maxlength="4000" aria-label="Reply to family" placeholder="Message the family…" required></textarea>
          <button type="button" data-action="class-message-send" aria-label="Send message" disabled><span aria-hidden="true">➤</span></button>
          <small class="portal-message-send-status" role="status"></small>
        </form>` : ""}`;
      if (preserve && pane.messageMarkup===markup) return;
      pane.messageMarkup=markup;
      pane.innerHTML=markup;
      const compose=pane.querySelector("[data-class-message-compose]");
      if (compose) {
        compose.elements.message.value=draft;
        compose.querySelector('[data-action="class-message-send"]').disabled=!draft.trim() || state.sending.has(entry.dancer.id);
      }
      const log=pane.querySelector(".portal-message-bubbles");
      log.scrollTop=preserve && !stickToEnd ? scroll : log.scrollHeight;
      if (preserve && cursor) {
        const field=pane.querySelector("textarea");
        field?.focus({preventScroll:true});
        field?.setSelectionRange(...cursor);
      } else if (preserve && focused?.dataset.action==="class-message-channel") {
        pane.querySelector(".portal-message-channels [aria-pressed=true]")?.focus({preventScroll:true});
      }
    };
    window.addEventListener("dt-family-conversations-updated",()=>{
      for (const state of messengerStates.values()) if (activeMessenger(state) && state.host.getClientRects().length)
        void refreshClassMessenger(state,false,true);
    });

    const incidentDialog = (title,markup) => {
      const dialog=document.createElement("dialog");
      dialog.className="portal-activation-dialog portal-incident-popup";
      dialog.setAttribute("aria-label",title);
      dialog.innerHTML=`<header><h4>${safe(title)}</h4><form method="dialog"><button type="submit" aria-label="Close">×</button></form></header>${markup}`;
      document.body.append(dialog);
      dialog.addEventListener("close",()=>dialog.remove(),{once:true});
      dialog.showModal();
      return dialog;
    };
    const openNewClassMessage = async (state,trigger) => {
      if (!state?.host.isConnected) return;
      trigger.disabled=true;
      try {
        if (!state.entries.length) await refreshClassMessenger(state);
      } finally {
        trigger.disabled=false;
      }
      if (!activeMessenger(state)) return;
      const dialog=incidentDialog("New Message",`<input type="search" aria-label="Find a family" placeholder="Search families…">
        <div class="portal-new-message-families" role="group" aria-label="Choose a family"></div>`);
      dialog.classList.add("portal-new-message-dialog");
      const search=dialog.querySelector("input");
      const choices=dialog.querySelector(".portal-new-message-families");
      const eligible=state.entries.filter(entry=>entry.dancer.hasLinkedFamily)
        .sort((a,b)=>a.dancer.name.localeCompare(b.dancer.name));
      const render=()=>{
        const term=search.value.trim().toLowerCase();
        choices.innerHTML=eligible.filter(entry=>!term || entry.searchNames.some(name=>String(name).toLowerCase().includes(term)))
          .map(entry=>button(`${classMessagePortrait(entry.dancer)}<strong>${safe(entry.dancer.name)}</strong>`,
            "class-message-recipient",entry.dancer.id)).join("") ||
          `<p>${eligible.length ? "No families match this search." : "No linked families in this class."}</p>`;
      };
      render();
      search.addEventListener("input",render);
      search.focus();
      let recipientSelected=false;
      dialog.addEventListener("close",()=>{
        if (recipientSelected) state.host.querySelector("[data-class-message-compose] textarea")?.focus({preventScroll:true});
        else trigger.focus({preventScroll:true});
      },{once:true});
      choices.addEventListener("click",event=>{
        const recipient=event.target.closest('[data-action="class-message-recipient"]');
        if (!recipient || !valid() || !eligible.some(entry=>entry.dancer.id===recipient.dataset.value)) return;
        state.selected=recipient.dataset.value;
        state.channel="admin";
        renderClassMessageList(state);
        renderClassMessageThread(state);
        recipientSelected=true;
        dialog.close();
      });
    };

    const bindFamilyMessenger = state => {
      state.host.addEventListener("submit",async event=>{
        const form=event.target;
        if (!form.matches("[data-class-message-compose]")) return;
        event.preventDefault();
        const entry=state.entries.find(record=>record.dancer.id===state.selected);
        const text=form.elements.message.value.trim();
        if (!valid() || !entry?.dancer.hasLinkedFamily || state.channel!=="admin" || !text || state.sending.has(entry.dancer.id)) return;
        const submit=form.querySelector('[data-action="class-message-send"]');
        state.sending.add(entry.dancer.id);
        submit.disabled=true;
        const {error}=await client().rpc("post_staff_family_message",{target_student_id:entry.dancer.id,target_channel:"admin",message_body:text});
        state.sending.delete(entry.dancer.id);
        if (error) {
          form.querySelector("[role=status]").textContent="The message could not be sent. Try again.";
          submit.disabled=false;
          return;
        }
        if (state.drafts.get(entry.dancer.id)?.trim()===text) {
          state.drafts.delete(entry.dancer.id);
          if (form.isConnected) form.elements.message.value="";
        }
        await refreshClassMessenger(state,true);
        if (form.isConnected) submit.disabled=!form.elements.message.value.trim();
      });
      state.host.addEventListener("input",event=>{
        if (event.target.matches("[data-class-message-search]")) renderClassMessageList(state);
        const compose=event.target.closest("[data-class-message-compose]");
        if (!compose) return;
        state.drafts.set(state.selected,event.target.value);
        compose.querySelector('[data-action="class-message-send"]').disabled=!event.target.value.trim() || state.sending.has(state.selected);
        compose.querySelector("[role=status]").textContent="";
      });
      state.host.addEventListener("click",async event=>{
        const control=event.target.closest("[data-action]");
        if (!control || !valid()) return;
        const {action,value}=control.dataset;
        if (action==="class-message-send") control.form?.requestSubmit();
        if (action==="class-message-new") void openNewClassMessage(state,control);
        if (action==="class-message-thread") {
          const entry=state.entries.find(record=>record.dancer.id===value);
          if (entry && state.selected!==value) {
            state.selected=value;
            state.channel=preferredChannel(entry);
            renderClassMessageList(state);
            renderClassMessageThread(state);
            state.host.querySelector('.portal-message-choice[aria-pressed="true"]')?.focus({preventScroll:true});
          }
        }
        if (action==="class-message-channel" && ["teacher","admin"].includes(value)) {
          state.channel=value;
          renderClassMessageThread(state);
          const target=control.closest(".portal-teacher-message-actions") ? "textarea" : ".portal-message-channels [aria-pressed=true]";
          state.host.querySelector(target)?.focus({preventScroll:true});
        }
        if (action==="class-message-contact" && value) contactTeacher(value);
        if (action==="studio-message-tool") {
          const entry=state.entries.find(record=>record.dancer.id===state.selected);
          const [tool,id]=value.split("|");
          if (await useMessageTool(entry?.family,id,tool,control)) await refreshClassMessenger(state,true);
        }
      });
    };
    let studioGeneration=0;
    return async (container,criteria={})=>{
      if (!valid() || !container) return;
      const request=++studioGeneration;
      const current=await roster({studio:true});
      const activeDancers=new Set(current.flatMap(record=>record.dancers.map(dancer=>dancer.id)));
      const records=[...current,...historicalFamilies(activeDancers)].filter(record=>
        (criteria.teacher==="all" || record.teacherName===criteria.teacher) &&
        (criteria.school==="all" || record.schoolName===criteria.school) &&
        (criteria.className==="all" || record.name===criteria.className) &&
        (criteria.day==="all" || record.day===criteria.day));
      if (request!==studioGeneration || !valid() || !container.isConnected || document.body.dataset.adminSection!=="messages" ||
        document.body.dataset.communicationView!=="parents") return;
      if (!container.querySelector("[data-family-messenger]")) container.innerHTML=messengerMarkup(true);
      return showFamilyMessenger("studio",records,container.querySelector("[data-family-messenger]"),{...criteria,studio:true,cached:true});
    };
  };
})();
