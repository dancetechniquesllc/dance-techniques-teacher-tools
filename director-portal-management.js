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
  const monday = () => daysFrom(today(), -((midday(today()).getUTCDay() + 6) % 7));
  const dateLabel = value => value ? localTime.format(new Date(value)) : "";
  const panels = ["Class Feed", "Personal Feeds", "Class Gallery", "Incidents", "Alerts", "Messages"];
  const counterLabels = ["Class Feed", "Personal Feeds", "Unposted Media", "Incidents", "Alerts", "Messages"];
  const incidentCategories = [["home-help","Help from Home"],["boo-boo","Boo Boo Report"],["potty","Potty Accident"]];
  const statuses = ["New", "Reviewed", "Follow-Up Needed", "Resolved"];
  const pendingIncident = item => item.needs_parent_follow_up ??
    (item.review_status !== "Resolved" && (["New","Follow-Up Needed"].includes(item.review_status) || Boolean(item.parent_follow_up_at)));
  const needsIncidentAttention = item => ["New","Follow-Up Needed"].includes(item.review_status) || pendingIncident(item) || item.awaiting_teacher_response;
  const incidentLabel = item => item.incident_type === "potty" ? "Potty Accident"
    : item.incident_type === "home-help" ? "Help from Home" : String(item.report_path) === "1" ? "Just a Heads-Up" : "Boo Boo Report";
  function classActivity(record, data, week, now) {
    const inside = key => key >= week && key < daysFrom(week, 7);
    const forClass = rows => rows.filter(row => String(row.class_id) === String(record.id));
    const changes = record.scheduleChanges || [];
    const usual = record.scheduleDay >= 1 && record.scheduleDay <= 7 ? daysFrom(week, record.scheduleDay - 1) : "";
    const scheduled = new Set(usual && !changes.some(change => change.originalDate === usual) ? [usual] : []);
    for (const change of changes) {
      if (change.newDate && inside(change.newDate) && !["cancel","date_tbd"].includes(change.action)) scheduled.add(change.newDate);
    }
    const attendance = forClass(data.attendance).filter(item => item.session_ended_at);
    const attended = new Set(attendance.filter(item => ["present","tardy"].includes(item.status)).map(item => item.student_id));
    const absent = new Set(attendance.filter(item => item.status === "absent" && !attended.has(item.student_id)).map(item => item.student_id));
    const posts = forClass(data.posts);
    const covered = new Set(posts.filter(post => post.has_media && post.post_type !== "applause" &&
      (!post.media_mime || /^(image|video)\//.test(post.media_mime))).flatMap(post => post.recipients));
    const incidents = forClass(data.incidents);
    const gallery = forClass(data.gallery);
    const messages = data.messages.filter(item => record.dancers.some(dancer => dancer.id === item.student_id));
    const active = Boolean(data.settings[record.id]);
    const held = attendance.length > 0;
    const waiting = [...attended].filter(id => !covered.has(id)).length;
    const complete = held && waiting === 0 && gallery.length === 0;
    const incomplete = active && ((held && !complete) || gallery.length > 0);
    const needsIncident = incidents.some(needsIncidentAttention);
    const needsMessage = messages.some(message => message.pending);
    const upcoming = [...scheduled].sort().find(date => date > now);
    const priority = needsIncident ? 1 : needsMessage ? 2 : scheduled.has(now) ? 3
      : incomplete ? 4 : upcoming ? 5 : 6;
    return {record, active, attended, absent, covered, incidents, gallery, messages, posts, held, complete, incomplete,
      needsIncident, needsMessage, waiting, upcoming, priority, alerts:forClass(data.alerts)};
  }

  const mount = options => {
    if (!options.root) return;
    const {root, roster, openSection, openConversation, composeAlert, renderGallery, teacherIdentity, familyThreads, contactTeacher, historicalFamilies, messageTools, useMessageTool} = options;
    const cardGrid = document.querySelector(".admin-manage-grid");
    const teacherCard = cardGrid.querySelector('[data-admin-open-section="teacher-profiles"]');
    const schoolCard = cardGrid.querySelector('[data-admin-open-section="school-library"]');
    const teacherBadge = teacherCard.querySelector("#admin-teacher-profiles-count");
    teacherBadge.hidden = true;
    document.getElementById("admin-home-teacher-profiles").append(teacherBadge);
    teacherCard.dataset.adminOpenSection = "parent-portal-management";
    teacherCard.querySelector("strong").textContent = "Parent Portal";
    teacherCard.querySelector("small").textContent = "Manage family communications, moments, galleries, and incidents.";
    const badge = document.createElement("span");
    badge.className = "director-portal-attention";
    badge.hidden = true;
    teacherCard.append(badge);
    schoolCard.querySelector("strong").textContent = "The DT Team";
    schoolCard.querySelector("small").textContent = "Manage our teachers, schools, and partnerships.";
    const teacherSidebar = document.querySelector('.admin-sidebar-link[data-admin-open-section="teacher-profiles"]');
    const schoolSidebar = document.querySelector('.admin-sidebar-link[data-admin-open-section="school-library"]');
    teacherSidebar.dataset.adminOpenSection = "parent-portal-management";
    teacherSidebar.querySelector("span").textContent = "Parent Portal";
    schoolSidebar.querySelector("span").textContent = "The DT Team";
    for (const [section, selected] of [["teacher-profiles","Teachers"], ["school-library","Schools"]]) {
      const pane = document.getElementById("admin-home-" + section);
      pane.querySelector("h3").textContent = "The DT Team";
      const toggle = document.createElement("nav");
      toggle.className = "director-portal-segment director-team-segment";
      toggle.setAttribute("aria-label","The DT Team");
      toggle.innerHTML = [["Teachers","teacher-profiles"], ["Schools","school-library"]].map(([label,key]) =>
        `<button type="button" aria-pressed="${label === selected}" data-admin-open-section="${key}">${label}</button>`).join("");
      pane.querySelector(".admin-card-header").after(toggle);
    }

    let week, classes = [], model = [], selectedClass = "", currentPanel = "", selectedIncident = "", selectedDancer = "", incidentCategory = incidentCategories[0][0];
    let activation = false, queue = "", metric = "", generation = 0;
    const filters = {teacher:"",school:"",class:"",day:"",search:"",attention:false,sort:"priority"};
    const client = () => window.dtSupabase;
    const valid = () => ["admin","director"].includes(window.dtCurrentProfile?.role);
    const prefsKey = key => `dt-director-portal:${window.dtCurrentProfile.id}:${key}`;
    const expanded = key => localStorage.getItem(prefsKey(key)) !== "closed";
    let momentThumbnailObserver, galleryController;
    const cleanupMedia = () => {
      momentThumbnailObserver?.disconnect();
      galleryController?.abort();
      galleryController = undefined;
    };
    const button = (content, action, value = "", attrs = "") => `<button type="button" data-action="${action}" data-value="${safe(value)}" ${attrs}>${content}</button>`;
    const weekLabel = () => [week, daysFrom(week, 6)].map(key => new Intl.DateTimeFormat("en-US",
      {month:"short", day:"numeric", timeZone:"UTC"}).format(midday(key))).join(" – ");
    const byClass = id => model.find(item => item.record.id === id);
    const person = (record, id) => record.dancers.find(dancer => dancer.id === id);
    const studentName = (record,id) => person(record,id)?.name || "Former dancer";
    const optionsFor = (values, value, label) => `<option value="">${label}</option>` + [...new Set(values.filter(Boolean))].sort().map(item =>
      `<option value="${safe(item)}" ${item === value ? "selected" : ""}>${safe(item)}</option>`).join("");
    const matches = item => {
      const row = item.record;
      const metricMatch = {
        held:item.active && item.held, complete:item.active && item.complete, incomplete:item.incomplete,
        dancers:item.active && item.attended.size, received:item.active && [...item.attended].some(id => item.covered.has(id)),
        waiting:item.active && item.waiting
      };
      return (!filters.teacher || row.teacherName === filters.teacher) && (!filters.school || row.schoolName === filters.school)
        && (!filters.class || row.name === filters.class) && (!filters.day || row.day === filters.day)
        && (!filters.search || row.dancers.some(dancer => dancer.name.toLowerCase().includes(filters.search.toLowerCase())))
        && (!filters.attention || item.needsIncident || item.needsMessage || item.incomplete) && (!metric || metricMatch[metric]);
    };

    const dancerPortrait = (dancer, indicators = "") =>
      `<span class="roster-student-photo">${dancer.photo}${indicators}</span><span>${safe(dancer.name)}</span>`;

    const learner = (dancer, item) => {
      const contact = item.activation[dancer.id];
      const indicators = activation ? `<span class="portal-overlay portal-unverified" title="${contact?.last_sign_in ? "Sign-in recorded; installed app unverified" : "Installed app unverified"}">?</span>`
        : `${item.absent.has(dancer.id) ? '<span class="portal-overlay portal-absent" aria-label="Absent">×</span>' : ""}
          ${item.covered.has(dancer.id) ? '<span class="portal-overlay portal-covered" aria-label="Media available">✓</span>' : ""}`;
      const photo = dancerPortrait(dancer, indicators);
      return activation ? button(photo,"activation",`${item.record.id}|${dancer.id}`,'class="portal-dancer"')
        : `<span class="portal-dancer">${photo}</span>`;
    };

    function card(item) {
      const row = item.record;
      const initials = safe(row.teacherName.split(/\s+/).slice(-2).map(word => word[0]).join(""));
      const teacherPortrait = /^(https:\/\/|blob:|data:image\/)/.test(row.teacherPhoto)
        ? `<img src="${safe(row.teacherPhoto)}" alt="">` : initials;
      const counts = [item.posts.filter(post => post.audience_mode === "class").length,
        item.posts.filter(post => post.audience_mode === "private").length, item.gallery.length,
        item.incidents.length, item.alerts.length, item.messages.length];
      return `<article class="portal-class">
        <div class="portal-class-header"><span class="roster-student-photo">${teacherPortrait}</span>
          <div><h4>${button(safe(row.schoolName + " – " + row.name),"class",row.id)}</h4>
            <p>${safe(row.teacherName)} · ${safe(row.day)} · ${row.dancers.length} Enrolled</p></div></div>
        <div class="portal-dancers">${row.dancers.map(dancer => learner(dancer,item)).join("") || "<p>No enrolled dancers.</p>"}</div>
        ${activation ? '<p class="subtle">Installed-app activation is unverified.</p>' :
          `<div class="portal-counts">${counterLabels.map((label,index) => button(`<strong>${counts[index]}</strong><span>${label}</span>`,
            "panel",`${row.id}|${panels[index]}`,counts[index] === 0 ? 'class="portal-count-empty"' :
            (index === 3 && item.needsIncident || index === 5 && item.needsMessage) ? 'class="portal-count-attention"' : "")).join("")}</div>`}
        <label class="portal-active"><input type="checkbox" role="switch" data-active-class="${safe(row.id)}" ${item.active ? "checked" : ""}>Parent Portal Active</label>
      </article>`;
    }

    function renderCards() {
      const list = root.querySelector(".portal-classes");
      if (!list) return;
      const rows = model.filter(matches).sort((a,b) => {
        const day = item => Number(item.record.scheduleDay) || 8;
        if (filters.sort === "school") return a.record.schoolName.localeCompare(b.record.schoolName);
        if (filters.sort === "teacher") return a.record.teacherName.localeCompare(b.record.teacherName);
        if (filters.sort === "day") return day(a) - day(b);
        return a.priority - b.priority || (a.upcoming || "").localeCompare(b.upcoming || "") || a.record.schoolName.localeCompare(b.record.schoolName);
      });
      list.innerHTML = rows.map(card).join("") || "<p>No classes match these filters.</p>";
    }

    const incidentHeader = (item,record,detail = false) => {
      const dancer = person(record,item.student_id);
      const name = studentName(record,item.student_id);
      const teacher = teacherIdentity(item.teacher_id);
      const teacherName = teacher?.name || "Teacher unavailable";
      const teacherStyle = teacher && /^#[0-9a-f]{6}$/i.test(teacher.color) && /^#[0-9a-f]{6}$/i.test(teacher.ink)
        ? ` style="--incident-teacher-color:${teacher.color};--incident-teacher-ink:${teacher.ink}"` : "";
      const statuses = [
        [item.review_status, item.review_status === "Resolved" || item.review_status === "Reviewed" ? "complete" :
          item.review_status === "Follow-Up Needed" ? "follow-up" : "new"],
        [(item.needs_parent_follow_up ?? Boolean(item.parent_follow_up_at)) && "Parent Follow-Up","follow-up"],
        [item.has_attachments && "Attachments","attachment"],
        [!item.alert_id && "Internal Only","internal"]
      ];
      return `<span class="roster-student-photo portal-incident-portrait" aria-hidden="true">${dancer?.photo || "?"}</span>
        <span class="portal-incident-identity">${detail ? `<h4>${safe(name)}</h4>` : `<strong>${safe(name)}</strong>`}<small>${safe(record.schoolName)} – ${safe(record.name)}</small></span>
        <span class="portal-incident-pills"><span class="portal-incident-pill teacher"${teacherStyle}>${safe(teacherName)}</span>
          ${statuses.filter(([label])=>label).map(([label,style])=>`<span class="portal-incident-pill ${style}">${safe(label)}</span>`).join("")}
        </span>
        <time datetime="${safe(item.created_at)}">${dateLabel(item.created_at)}</time>`;
    };
    const incidentRows = incidents => incidents.map(({item,record}) => button(
      incidentHeader(item,record),"incident",`${record.id}|${item.id}`,
      `class="portal-incident-row" aria-description="${safe(incidentLabel(item))}"`
    )).join("");

    const overview = () => {
      cleanupMedia();
      const incidents = model.flatMap(item => item.incidents.map(incident => ({item:incident, record:item.record})));
      const attention = new Set(incidents.filter(entry => needsIncidentAttention(entry.item)).map(entry => entry.item.id)).size;
      badge.textContent = `${attention} need attention`;
      badge.hidden = !attention;
      const queueTests = {
        new: entry => entry.item.review_status === "New",
        parent: entry => entry.item.needs_parent_follow_up ?? (entry.item.parent_follow_up_at && entry.item.review_status !== "Resolved"),
        teacher: entry => entry.item.awaiting_teacher_response
      };
      const active = model.filter(item => item.active);
      const metricCounts = [
        ["held","Classes Held",active.filter(item=>item.held).length],
        ["complete","Posting Complete",active.filter(item=>item.complete).length],
        ["incomplete","Posting Incomplete",active.filter(item=>item.incomplete).length],
        ["dancers","Dancers Attended",active.reduce((count,item)=>count+item.attended.size,0)],
        ["received","Received Media",active.reduce((count,item)=>count+[...item.attended].filter(id=>item.covered.has(id)).length,0)],
        ["waiting","Awaiting Media",active.reduce((count,item)=>count+item.waiting,0)]
      ];
      const metricButton = ([id,label,count], action, selected) => button(
        `<strong>${count}</strong><span>${label}</span>`,action,id,`aria-pressed="${id===selected}"`);
      root.innerHTML = `
      <details data-preference="incidents" ${expanded("incidents") ? "open" : ""}>
        <summary>Incident Overview</summary>
        <div class="portal-counts portal-summary-counts">
          ${metricButton(["new","New Incidents",incidents.filter(queueTests.new).length],"queue",queue)}
          ${metricButton(["parent","Parent Follow-Ups",incidents.filter(queueTests.parent).length],"queue",queue)}
          ${metricButton(["teacher","Awaiting Teacher Response",incidents.filter(queueTests.teacher).length],"queue",queue)}
        </div>
        ${queue && queueTests[queue] ? `<div class="portal-incident-list">${incidentRows(incidents.filter(queueTests[queue])) || "<p>No outstanding records.</p>"}</div>` : ""}
      </details>
      <details data-preference="posting" ${expanded("posting") ? "open" : ""}>
        <summary>Weekly Posting Overview</summary>
        <div class="portal-counts portal-summary-counts">${metricCounts.map(entry => metricButton(entry,"metric",metric)).join("")}</div>
      </details>
      <nav class="dd-toggle-menu communication-studio-primary director-portal-view-toggle" aria-label="Parent Portal view">
        ${button("Weekly Activity","mode","weekly",`aria-pressed="${!activation}"`)}
        ${button("Portal Activation","mode","activation",`aria-pressed="${activation}"`)}
      </nav>
      <div class="portal-week">
        ${button("‹","week",-7,'aria-label="Previous week"')}
        <strong>${weekLabel()}</strong>
        ${button("›","week",7,'aria-label="Next week"')}
      </div>
      <div class="portal-filters">
        <select data-filter="teacher" aria-label="Teacher">${optionsFor(classes.map(row=>row.teacherName),filters.teacher,"All Teachers")}</select>
        <select data-filter="school" aria-label="School">${optionsFor(classes.map(row=>row.schoolName),filters.school,"All Schools")}</select>
        <select data-filter="class" aria-label="Class">${optionsFor(classes.filter(row=>!filters.school||row.schoolName===filters.school).map(row=>row.name),filters.class,"All Classes")}</select>
        <select data-filter="day" aria-label="Dance day">${optionsFor(classes.map(row=>row.day),filters.day,"All Dance Days")}</select>
        <input type="search" data-filter="search" aria-label="Search dancers" placeholder="Search Dancers" value="${safe(filters.search)}">
        <select data-filter="sort" aria-label="Sort by">${[["priority","Priority"],["school","School Name"],["teacher","Teacher"],["day","Dance Day"]]
          .map(([id,label])=>`<option value="${id}" ${id===filters.sort?"selected":""}>${label}</option>`).join("")}</select>
        <label class="portal-active"><input type="checkbox" role="switch" data-filter="attention" ${filters.attention?"checked":""}>Needs Attention Only</label>
      </div>
      <div class="portal-classes"></div><p class="portal-status" role="status"></p>`;
      for (const details of root.querySelectorAll("details[data-preference]")) details.addEventListener("toggle", () =>
        localStorage.setItem(prefsKey(details.dataset.preference),details.open ? "open" : "closed"));
      renderCards();
    };

    const classMoments = item => item.posts.filter(post => post.audience_mode === "class" && post.post_type !== "applause"
      && post.published_at && Date.parse(post.published_at) <= Date.now())
      .sort((a,b) => Date.parse(b.published_at) - Date.parse(a.published_at));
    const momentTitle = post => post.title || "Dance Moment";
    const momentMedia = (post, url) => post.media_mime?.startsWith("video/")
      ? `<video src="${safe(url)}" playsinline preload="metadata"></video>`
      : `<img src="${safe(url)}" alt="">`;
    const momentUrl = async (postId, classId) => {
      const {data,error} = await client().functions.invoke("parent-portal-class-feed", {
        body: {action:"director-moment-media", postId, classId}
      });
      if (error || !data?.url) throw error || new Error("Media unavailable");
      return data.url;
    };
    const heartBadge = (post, personal = false) => `<span class="portal-moment-hearts" data-moment-hearts="${safe(post.id)}" role="img" aria-label="Heart count loading">
      <span data-heart-icon aria-hidden="true">${personal ? "♡" : "♥"}</span><span data-heart-total aria-hidden="true" ${personal ? "hidden" : ""}>…</span>
    </span>`;
    const loadHeartCounts = async (classId, dancerId) => {
      const badges = [...root.querySelectorAll("[data-moment-hearts]")];
      if (!badges.length) return;
      const args = {target_class:classId, post_ids:badges.map(badge => badge.dataset.momentHearts)};
      if (dancerId) args.target_dancer = dancerId;
      const {data,error} = await client().rpc(
        dancerId ? "director_personal_feed_heart_counts" : "director_class_feed_heart_counts",args
      );
      const totals = new Map((data || []).map(entry => [entry.post_id, Number(entry.heart_count)]));
      for (const badge of badges) {
        if (!badge.isConnected) continue;
        const total = error ? undefined : totals.get(badge.dataset.momentHearts);
        const number = badge.querySelector("[data-heart-total]");
        number.textContent = total ?? "—";
        if (dancerId) {
          badge.querySelector("[data-heart-icon]").textContent = total > 0 ? "♥" : "♡";
          number.hidden = !(total > 1);
          badge.hidden = total === undefined;
        }
        badge.setAttribute("aria-label", total === undefined ? "Heart count unavailable" : total === 1 ? "1 heart" : total + " hearts");
      }
    };
    const renderMoments = item => classMoments(item).map(post => {
      const recipients = post.recipients.map(id => person(item.record,id)).filter(Boolean);
      return `<article class="portal-moment${post.has_media ? " has-media" : ""}">
        ${post.has_media ? button("", "moment-media", post.id, `class="portal-moment-thumbnail" aria-label="Open media for ${safe(momentTitle(post))}"`) : ""}
        <div class="portal-moment-copy">
          <div class="portal-moment-heading">
            <h5>${safe(momentTitle(post))}</h5>
            ${heartBadge(post)}
          </div>
          ${post.caption ? `<p>${safe(post.caption)}</p>` : ""}
          <time datetime="${safe(post.published_at)}">${dateLabel(post.published_at)}</time>
          <div class="portal-moment-recipients" role="group" aria-label="Recipients">${recipients.map(dancer =>
            `<span class="portal-dancer" role="img" aria-label="${safe(dancer.name)}" title="${safe(dancer.name)}"><span class="roster-student-photo" aria-hidden="true">${dancer.photo}</span></span>`).join("")}</div>
        </div>
        <div class="portal-moment-actions">
          ${button('<img src="assets/action-view.png" alt="">',"moment-history",post.id,'aria-label="Viewing history" title="Viewing history"')}
          ${button('<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m4 16-1 5 5-1L20 8l-4-4L4 16Zm10-10 4 4"/></svg>',"moment-edit",post.id,'aria-label="Edit Moment" title="Edit Moment"')}
          <details><summary aria-label="More actions" title="More actions">⋯</summary>
            ${button("Remove from Class Feed","moment-remove",post.id)}
          </details>
        </div>
      </article>`;
    }).join("") || "<p>No published Moments for the selected week.</p>";

    const openMoment = async (operation, postId) => {
      const item = byClass(selectedClass);
      const post = item && classMoments(item).find(entry => entry.id === postId);
      if (currentPanel !== "Class Feed" || !post) return;
      const classId = item.record.id;
      const manage = (operation, fields = {}) => client().rpc("director_manage_class_moment", {
        target_class:classId, target_post:post.id, operation, ...fields
      });
      const dialog = document.createElement("dialog");
      dialog.className = "portal-activation-dialog portal-moment-dialog";
      dialog.dataset.directorPortalDialog = "";
      const heading = {media:momentTitle(post),history:"Viewing history",edit:"Edit Moment",remove:"Remove Moment?"}[operation];
      dialog.setAttribute("aria-label",heading);
      dialog.innerHTML = `<form method="dialog"><button type="submit" aria-label="Close">×</button></form>
        <h4>${safe(heading)}</h4><div class="portal-moment-dialog-body"></div><p role="status"></p>`;
      document.body.append(dialog);
      dialog.addEventListener("close",() => dialog.remove(),{once:true});
      dialog.showModal();
      const body = dialog.querySelector(".portal-moment-dialog-body");
      const feedback = dialog.querySelector('[role="status"]');
      if (operation === "media" || operation === "history") {
        feedback.textContent = "Loading…";
        try {
          if (operation === "media") {
            const url = await momentUrl(postId,classId);
            if (!dialog.open) return;
            body.innerHTML = momentMedia(post,url);
            const video = body.querySelector("video");
            if (video) video.controls = true;
            else body.querySelector("img").alt = momentTitle(post);
          } else {
            const {data,error} = await manage("history");
            if (error) throw error;
            body.innerHTML = data.length ? data.map(view => `<p>${safe(view.guardian)} · ${dateLabel(view.viewed_at)}</p>`).join("")
              : "<p>No views recorded yet.</p>";
          }
          feedback.textContent = "";
        } catch {
          feedback.textContent = operation === "media" ? "This media could not be opened." : "Viewing history could not be loaded.";
        }
        return;
      }
      body.innerHTML = operation === "edit" ? `<form><label>Title <input name="title" maxlength="140" value="${safe(post.title)}"></label>
        <label>Caption <textarea name="caption" maxlength="2000">${safe(post.caption)}</textarea></label><button>Save Changes</button></form>`
        : `<form><p>“${safe(momentTitle(post))}” will be removed from Parent Portal.</p><button>Remove Moment</button></form>`;
      body.querySelector("form").onsubmit = async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const submit = form.querySelector("button");
        submit.disabled = true;
        try {
          const fields = new FormData(form);
          const {error} = await (operation === "edit"
            ? manage("update",{new_title:fields.get("title"),new_caption:fields.get("caption")})
            : manage("remove"));
          if (error) throw error;
          dialog.close();
          if (selectedClass === classId && currentPanel === "Class Feed") void load(true);
        } catch {
          feedback.textContent = "The change could not be saved.";
          submit.disabled = false;
        }
      };
    };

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
          <textarea name="message" rows="1" maxlength="4000" aria-label="Reply to family" placeholder="Message the family…" required>${safe(draft)}</textarea>
          <button type="submit" aria-label="Send message" ${!draft.trim() || state.sending.has(entry.dancer.id) ? "disabled" : ""}><span aria-hidden="true">➤</span></button>
          <small class="portal-message-send-status" role="status"></small>
        </form>` : ""}`;
      if (preserve && pane.messageMarkup===markup) return;
      pane.messageMarkup=markup;
      pane.innerHTML=markup;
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

    const renderPanel = () => {
      cleanupMedia();
      const item = byClass(selectedClass);
      if (!item) return overview();
      const row = item.record;
      const list = values => values.length ? `<ul class="portal-record-list">${values.map(value=>`<li>${value}</li>`).join("")}</ul>` : "<p>No records for the selected week.</p>";
      const personalPosts = posts => list(posts.map(post => `
        <div class="portal-moment-heading"><strong>${safe(momentTitle(post))}</strong>${heartBadge(post,true)}</div>
        <p>${safe(post.caption)}</p><small>${dateLabel(post.published_at)}${post.has_media ? " · Media attached" : ""}</small>`));
      let content = "";
      if (currentPanel === "Class Feed") content = renderMoments(item);
      if (currentPanel === "Personal Feeds") {
        const dancer = person(row, selectedDancer);
        const choices = row.dancers.map(choice => button(dancerPortrait(choice), "dancer-feed", choice.id,
          `class="portal-dancer" aria-label="${safe(choice.name)}" title="${safe(choice.name)}" aria-pressed="${choice.id === selectedDancer}" aria-controls="portal-personal-feed"`)).join("");
        content = `<div class="portal-dancers portal-feed-dancers" role="group" aria-label="Choose a dancer">${choices || "<p>No enrolled dancers.</p>"}</div>
          <div id="portal-personal-feed" aria-live="polite">${dancer ?
            `<h5>${safe(dancer.name)}’s Feed</h5>${personalPosts(item.posts.filter(post => post.audience_mode === "private" && post.recipients.includes(dancer.id)))}`
            : ""}</div>`;
      }
      if (currentPanel === "Incidents") {
        const matching = item.incidents.filter(incident => incident.incident_type === incidentCategory);
        content = `<nav class="dd-toggle-menu portal-incident-categories" aria-label="Incident category">
          ${incidentCategories.map(([key,label]) => button(label,"incident-category",key,
            `aria-pressed="${key===incidentCategory}"`)).join("")}
        </nav><div class="portal-incident-list">${incidentRows(matching.map(incident=>({item:incident,record:row})))
          || "<p>No incidents in this category.</p>"}</div>`;
      }
      if (currentPanel === "Alerts") {
        const alerts=[...item.alerts].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
        content = `<div class="portal-alert-list">${button("Compose Alert","compose",row.id,'class="portal-compose-alert"')}
          ${alerts.map(alert=>`<article class="portal-alert-card">
            <img src="assets/parent-portal-alert.png" alt="">
            <div class="portal-alert-content">
              <header><h5>${safe(alert.title)}</h5><time datetime="${safe(alert.created_at)}">${dateLabel(alert.created_at)}</time></header>
              <div class="portal-alert-summary">
                ${alertCopy(alert.message)}
                ${button('Details <span aria-hidden="true">›</span>',"alert-details",alert.id,'class="portal-alert-details"')}
              </div>
            </div></article>`).join("") || "<p>No alerts for the selected week.</p>"}</div>`;
      }
      if (currentPanel === "Messages") content = messengerMarkup()+
        button("Open Communication Studio","messages","",'class="portal-message-studio"');
      root.innerHTML = `${button("← Parent Portal","overview")}<h4>${safe(row.schoolName + " – " + row.name)}</h4>
        <p>${safe(row.teacherName)} · ${safe(row.day)} · ${row.dancers.length} Enrolled</p>
        <nav class="dd-toggle-menu communication-studio-primary portal-class-tabs" aria-label="Class management">${panels.map(panel => button(panel,"panel",`${row.id}|${panel}`,`aria-pressed="${panel===currentPanel}"`)).join("")}</nav>
        ${currentPanel === "Class Gallery" ? '<section class="director-gallery-host" aria-label="Class Gallery"></section>'
          : `<section class="portal-section-content${currentPanel === "Class Feed" ? " portal-class-moments" : ""}">
            ${currentPanel==="Messages" ? "" : `<h4>${safe(currentPanel)}</h4>`}
            ${content}</section>`}
        <p class="portal-status" role="status"></p>`;
      if (currentPanel === "Class Gallery") {
        galleryController = new AbortController();
        void renderGallery(row.id, root.querySelector(".director-gallery-host"), () => {
          currentPanel = "Class Feed";
          renderPanel();
          root.querySelector('.portal-class-tabs [aria-pressed="true"]')?.focus();
        }, galleryController.signal);
      }
      if (currentPanel === "Messages") showFamilyMessenger("class",[item.record],root.querySelector("[data-family-messenger]"));
      if (currentPanel === "Personal Feeds" && selectedDancer) void loadHeartCounts(row.id,selectedDancer);
      if (currentPanel === "Class Feed") {
        void loadHeartCounts(row.id);
        const thumbnails = new IntersectionObserver(entries => {
          for (const entry of entries) {
            const thumbnail = entry.target;
            if (!entry.isIntersecting || !thumbnail.isConnected) continue;
            thumbnails.unobserve(thumbnail);
            const post = item.posts.find(post => post.id === thumbnail.dataset.value);
            void momentUrl(post.id,row.id).then(url => {
              if (thumbnail.isConnected) thumbnail.innerHTML = momentMedia(post,url);
            }).catch(() => {
              if (thumbnail.isConnected) thumbnail.textContent = "Open media";
            });
          }
        });
        const controls = root.querySelectorAll(".portal-moment-thumbnail");
        controls.forEach(control => thumbnails.observe(control));
        momentThumbnailObserver = thumbnails;
      }
    };

    const load = async (keepPanel = false) => {
      cleanupMedia();
      const turn = ++generation;
      const account = window.dtCurrentProfile?.id;
      if (!valid()) { root.replaceChildren(); return; }
      root.textContent = "Loading Parent Portal…";
      try {
        const [records,result] = await Promise.all([roster(), client().rpc("director_portal_overview",{week_start:week})]);
        if (turn !== generation || account !== window.dtCurrentProfile?.id) return;
        if (result.error) throw result.error;
        classes = records;
        model = records.map(row => ({...classActivity(row,result.data,week,today()),activation:result.data.activation}));
        if (keepPanel) renderPanel();
        else overview();
      } catch (_) {
        if (turn !== generation) return;
        root.innerHTML = "<p>Parent Portal management could not load.</p>" + button("Try again","retry");
      }
    };

    const incidentFactLabels = {
      potty: {
        when:"When It Happened", transition:"Transition", restroom:"Restroom Request", aware:"How Teacher Found Out",
        clothes:"Clothing Changed", attire:"Changed Out of Dance Attire", returned:"Return to Class", after:"How They Were Afterward",
        notes:"Additional Notes"
      },
      "boo-boo": {
        path:"Report Type", when:"When It Happened", transition:"Transition", event:"What Happened", eventDetail:"Contact After Losing Balance",
        eventOther:"Other Incident Details", contact:"Nature of Contact", tapShoes:"Other Dancer Wore Tap Shoes", witness:"Teacher Witness",
        source:"Who Reported It", area:"Area Affected", headDetail:"Head or Face Details", areaDetail:"Location Details",
        injury:"Observed Signs", injuryOther:"Other Signs", bleeding:"Bleeding Had Stopped", injuryPhotos:"Injury Photos",
        care:"Care Provided", careOther:"Other Care", careBy:"Who Provided Care", schoolAware:"School Staff Notification",
        schoolReport:"School Incident Report Completed", participation:"Participation", outcome:"How They Were Afterward",
        ongoingStaff:"Staff Notified of Continued Discomfort", concern:"Reason for Concern", noticed:"When It Was Noticed",
        description:"Teacher Description", visibleConcern:"Visible Signs", observationPhotos:"Photos of Concern",
        response:"Teacher Response to Concern", resolvedHow:"What Helped", responseOther:"Other Actions",
        affected:"Participation Affected", wellnessParticipation:"Participation", wellnessOutcome:"How They Were Afterward",
        notes:"Additional Notes"
      },
      "home-help": {
        categories:"Areas of Concern", category0:"Specific Concern", category1:"Participation Concern", category2:"Safety Concern",
        category3:"Peer Interaction Concern", category4:"Emotional Regulation Concern", category5:"Transition Concern",
        otherCategory:"Other Area of Concern", tap:"Wearing Tap Shoes", pattern:"Frequency", description:"Teacher Description",
        safetyException:"Serious Safety Incident", safetyReason:"Safety Incident Details", interventions:"Intervention",
        interventionDetails:"Intervention Details", footwear:"Safety Adjustment", classroomReturn:"After Returning to the Classroom",
        response:"Response to Intervention", responseDetails:"Response Details", outlook:"Looking Ahead", school:"School Staff Notification",
        schoolContext:"School Staff Context", familySupport:"Requested Family Support", familyOther:"Other Family Support",
        positive:"Positive Observation"
      }
    };
    const factLabel = (type,key) => incidentFactLabels[type]?.[key] ||
      (/^other[0-6]$/.test(key) ? "Other Concern Details" : "Additional Information");
    const incidentInterviewRows = (definition, interview, type, name, attachments) => {
      const extracted = Array.isArray(interview.extractedFields) ? interview.extractedFields : null;
      return (definition?.questions || []).filter(q=>!q.when || q.when(interview)).map(q=>{
        const answer = interview[q.key];
        let value = "";
        if (q.toggle) value = answer===true ? "Yes" : answer===false ? "No" : "";
        else if (q.documents) {
          const count = attachments.filter(file=>file.kind===q.documents).length;
          if (answer===true && count) value = countLabel(count,"Photo")+" attached";
        } else if (q.multiple) value = (Array.isArray(answer) ? answer : []).map(index=>q.options[index]).filter(Boolean).join(" · ");
        else if (q.options) value = q.options[answer] || "";
        else if (typeof answer==="string" && answer.trim()) value = answer;
        const fromDescription=extracted?.includes(q.key);
        const direct = value && !fromDescription && !q.documents && extracted;
        return {key:q.key,question:q.prompt(name,interview),label:factLabel(type,q.key),value,
          source:fromDescription ? "tulle" : direct ? "teacher" : ""};
      });
    };
    const incidentArtwork = {potty:"teacher-incident-potty.png","boo-boo":"teacher-incident-boo-boo.png","home-help":"teacher-incident-home-help.png"};
    const incidentArt = type => incidentArtwork[type] ? `<img class="portal-history-art" src="assets/${incidentArtwork[type]}" alt="">` : "";
    const countLabel = (count,label) => `${count} ${label}${count===1?"":"s"}`;
    const detailBadge = (label,tone="neutral",icon="") => `<span class="portal-detail-badge ${tone}">${icon}${safe(label)}</span>`;
    const portrait = (name,photo) => `<span class="portal-incident-sender-avatar" aria-hidden="true">${photo
      ? `<img src="${safe(photo)}" alt="">` : safe(String(name || "?").trim().split(/\s+/).slice(0,2).map(word=>word[0]).join(""))}</span>`;
    const messageCard = (name,date,body,{photo,tone="",color,extra="",edited=false}={}) => `<div class="portal-incident-message ${tone}"${/^#[0-9a-f]{6}$/i.test(color || "") ? ` style="--sender-color:${color}"` : ""}>
      ${portrait(name,photo)}<div><div class="portal-incident-sender"><strong>${safe(name)}</strong><time datetime="${safe(date)}">${dateLabel(date)}</time>${edited ? "<small>Edited</small>" : ""}</div>
      ${incidentText(body)}${extra}</div></div>`;
    const incidentIcons = {
      document:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
      message:'<path d="M3 5h18v14H3zM3 6l9 7 9-7"/>',
      note:'<path d="M11 4H4v16h16v-7M10 14l2-5 7-7 3 3-7 7z"/>',
      history:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'
    };
    const incidentIcon = kind => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">${incidentIcons[kind]}</svg>`;
    const responseBadge = row => {
      if (row.source==="tulle") return detailBadge("TULLE — From Description","gold",'<img src="assets/tulle-solo.png" alt="">');
      if (row.source==="teacher") return detailBadge("Teacher Response","sage");
      return row.value ? detailBadge("Source unavailable") : "";
    };
    const incidentFactTable = (rows, full=false) => `<table class="portal-incident-facts">
      <thead><tr><th scope="col">${full?"Original Question":"Information"}</th><th scope="col">Recorded Answer</th><th scope="col">Response Source</th></tr></thead>
      <tbody>${rows.map(row=>`<tr><th scope="row">${safe(full?row.question:row.label)}</th><td>${safe(row.value || "Not Recorded")}</td>
        <td>${responseBadge(row)}</td></tr>`).join("")}</tbody></table>`;
    const accordion = (key,title,content,open=false,indicator="") => `<details class="portal-incident-section" data-incident-section="${key}" ${open?"open":""}>
      <summary><span>${title}</span>${indicator}</summary><div class="portal-incident-section-body">${content}</div></details>`;
    const alertCopy = message => {
      const inline = text => {
        const chunks = [];
        let end=0;
        for (const match of text.matchAll(/\*\*([^*]+)\*\*|\*([^*]+)\*|__([^_]+)__/g)) {
          const tag=match[1] ? "strong" : match[2] ? "em" : "u";
          chunks.push(safe(text.slice(end,match.index)),`<${tag}>${safe(match[1] || match[2] || match[3])}</${tag}>`);
          end=match.index+match[0].length;
        }
        return chunks.join("")+safe(text.slice(end));
      };
      const blocks=[];
      let list="";
      for (const line of String(message ?? "").split(/\r?\n/)) {
        const marker=line.match(/^(-|[0-9]+\.)\s+/);
        const kind=marker ? (marker[1]==="-" ? "ul" : "ol") : "";
        if (kind!==list) {
          if (list) blocks.push(`</${list}>`);
          if (kind) blocks.push(`<${kind}>`);
          list=kind;
        }
        blocks.push(kind ? `<li>${inline(line.slice(marker[0].length))}</li>` : `<div>${inline(line) || "<br>"}</div>`);
      }
      if (list) blocks.push(`</${list}>`);
      return `<div class="portal-alert-copy">${blocks.join("")}</div>`;
    };
    const incidentText = value => `<p class="portal-verbatim">${safe(value)}</p>`;
    const incidentPic = file => `data:image/jpeg;base64,${String(file.jpeg).replace(/\s/g,"")}`;
    const attachmentLabel = file => file.kind==="school" ? "School incident report" : file.shared ? "Parent-authorized photo" : "Staff-only photo";
    let incidentDetail, incidentTrail = [];
    const incidentDialog = (title,markup) => {
      const dialog=document.createElement("dialog");
      dialog.className="portal-activation-dialog portal-incident-popup";
      dialog.dataset.directorPortalDialog = "";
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

    const incidentHistoryRows = (history,historyDialog=false) => history.map(entry => button(
      `${incidentArt(entry.incident_type)}<span><strong>${safe(incidentLabel(entry))}</strong><small>${dateLabel(entry.created_at)} · ${safe(teacherIdentity(entry.teacher_id)?.name || "Teacher unavailable")}
      · ${entry.sent?"Shared with Parents":"Staff Record Only"} · ${safe(entry.status)}${entry.parent_follow_up ? " · Parent Follow-Up":""}</small>
      ${entry.summary ? incidentText(entry.summary) : ""}</span>`,"related-incident",entry.id,
      `class="portal-history-row" ${historyDialog?'data-history-dialog=""':""}`
    )).join("") || "<p>No previous records in this history.</p>";

    const showIncident = async ({refresh=false}={}) => {
      const id=selectedIncident;
      const account=window.dtCurrentProfile?.id;
      if (!id) return;
      if (!refresh) root.textContent="Opening incident…";
      const [{data,error},history] = await Promise.all([
        client().rpc("director_portal_incident",{target_report:id}),
        client().rpc("director_incident_history",{target_report:id})
      ]);
      if (account!==window.dtCurrentProfile?.id || selectedIncident!==id) return;
      if (error || !data) {
        if (refresh) { root.querySelector(".portal-status").textContent="The detail could not be refreshed."; return; }
        root.innerHTML=button("← Incidents","back-panel")+"<p>This incident could not be opened.</p>";
        return;
      }
      const openSections = refresh ? new Map([...root.querySelectorAll("[data-incident-section]")].map(el=>[el.dataset.incidentSection,el.open])) : null;
      const interview=data.interview || {};
      const definition=data.incident_type==="boo-boo" ? window.dtBooBooDefinition :
        data.incident_type==="home-help" ? window.dtHelpFromHomeDefinition : window.dtPottyInterview;
      const dancer = classes.map(row=>person(row,data.student_id)).find(Boolean);
      const name=data.dancer_name;
      const teacherProfile=teacherIdentity(data.teacher_id);
      const teacher=teacherProfile?.name || "Teacher unavailable";
      const title=incidentLabel({...data,report_path:interview.path});
      const original=interview.originalDescription || interview.description;
      const review=data.actions.find(action=>action.kind==="review")?.value || (data.admin_reviewed_at?"Reviewed":"New");
      const section=(key,label,content,open=false,indicator="")=>accordion(key,label,content,openSections?.get(key) ?? open,indicator);
      const attachments=data.attachments || [];
      const interviewRows=incidentInterviewRows(definition,interview,data.incident_type,name,attachments);
      const fields=interviewRows.filter(row=>row.value && row.key!=="description" && row.key!=="originalDescription");
      const thumb=(file,index)=>button(`<img src="${safe(incidentPic(file))}" alt=""><small>${attachmentLabel(file)}</small>`,
        "incident-attachment",index,`class="portal-incident-thumb" aria-label="Open ${attachmentLabel(file)}"`);
      const teacherFollowups=data.teacher_followups || [];
      const parentQuestions=data.parent_questions || [];
      const awaitingTeacher=teacherFollowups.some(f=>!f.responded_at);
      const needsTeacher=awaitingTeacher || teacherFollowups.some(f=>f.responded_at &&
        Date.parse(f.responded_at)>(Date.parse(data.actions.find(a=>a.kind==="review")?.date || data.admin_reviewed_at) || 0));
      const previous=history.data || [];
      const relatedCount=previous.filter(row=>data.incident_type!=="home-help" || row.related).length;
      incidentDetail={data,previous,historyUnavailable:Boolean(history.error),interviewRows,original,hasOriginalNarrative:Boolean(interview.originalDescription)};
      const activity=[
        [data.created_at,"Record created",teacher],
        [!data.sent_at&&data.completed_at,"Record finalized internally",teacher],
        [data.sent_at,"Parent communication published",data.published_by || teacher],
        [data.admin_reviewed_at,"Administratively reviewed",data.admin_reviewed_by || ""],
        ...data.actions.map(a=>[a.date,a.kind==="note"?"Private note added":a.previous?`Review status changed from ${a.previous} to ${a.value}`:`Review status recorded as ${a.value}`,a.actor]),
        ...teacherFollowups.flatMap(f=>[[f.requested_at,"Teacher follow-up requested",f.director],[f.responded_at,"Teacher response received",f.teacher]]),
        ...parentQuestions.map(q=>[q.created_at,"Parent question submitted",q.parent])
      ].filter(([date])=>date).sort((a,b)=>Date.parse(a[0])-Date.parse(b[0]));
      const communicationBadge=data.sent_at ? detailBadge("Shared with Parents","blush",incidentIcon("message")) : detailBadge("Staff Record Only","sage",incidentIcon("lock"));
      const parentBadge=data.needs_parent_follow_up ? detailBadge("Follow-Up Needed","brick") : detailBadge(parentQuestions.length ? "Responded" : "Follow-Up Recorded","sage");
      const notes=data.actions.filter(a=>a.kind==="note").slice().reverse();
      root.innerHTML=`<section class="portal-incident-detail" aria-label="Incident Details">
        <header class="portal-incident-top">
          ${button("‹","back-panel","",'aria-label="Back to incidents"')}
          <h3>Incident Details</h3>
          ${button("×","close-incident","",'aria-label="Close incident details"')}
        </header>
        <div class="portal-incident-heading">
          <h4 class="portal-incident-type">${safe(title)}</h4>
          <time class="portal-incident-date" datetime="${safe(data.created_at)}">${dateLabel(data.created_at)}</time>
        </div>
        <div class="portal-incident-profile">
          <span class="roster-student-photo portal-incident-portrait" aria-hidden="true">${dancer?.photo || safe(name.split(/\s+/).slice(0,2).map(word=>word[0]).join(""))}</span>
          <div><strong class="portal-incident-dancer-name">${safe(name)}</strong>
            <p>${safe(data.school_name)} · ${safe(data.class_name)}</p>
            <p>${safe(teacher)}</p>
            <span class="portal-incident-communication ${data.sent_at?"shared":""}">${incidentIcon(data.sent_at?"message":"lock")}
              ${data.sent_at?"Shared with Parents":data.completed_at?"Staff Record Only":"Draft — Not Sent to Parents"}</span>
          </div>
        </div>
        ${data.completed_at||data.sent_at ? `<div class="portal-incident-review" role="group" aria-label="Review status"><strong>Review Status</strong>
          ${statuses.map((status,index)=>button(status,"review-incident",status,`data-review-color="${index}" aria-pressed="${review===status}"`)).join("")}
        </div>` : ""}
        <p class="portal-status" role="status"></p>
        ${section("description","Original Teacher Description",`<div class="portal-original-incident">
          ${incidentText(original || "No original description was recorded.")}
          ${attachments.length ? thumb(attachments[0],0) : ""}</div>`,Boolean(original || attachments.length))}
        ${section("interview","Additional Details",`<div class="portal-fact-sheet">${fields.length ? incidentFactTable(fields) : "<p>No interview responses were recorded.</p>"}
          ${button(incidentIcon("document")+"View Full Interview","incident-full-interview","",'class="portal-full-interview-button"')}</div>`,
          false,detailBadge(fields.length ? countLabel(fields.length,"Response") : "No Responses Recorded"))}
        ${data.sent_at ? section("communication","Parent Communication", `<div class="portal-incident-published-head">${incidentArt(data.incident_type)}<div>
          <strong>${safe(data.published_title)}</strong><small>${safe(data.published_by || teacher)} · ${dateLabel(data.sent_at)}</small></div></div>
          ${incidentText(data.communication)}<div class="portal-incident-thumbnails">${attachments.map((file,index)=>file.shared&&file.kind==="photo"?thumb(file,index):"").join("")}</div>`
          , true, communicationBadge) : ""}
        ${teacherFollowups.length ? section("teacher","Teacher Follow-Up",teacherFollowups.map(f=>`<article class="portal-incident-exchange">
          ${messageCard(f.director,f.requested_at,f.question,{photo:teacherIdentity(f.director_id,f.director)?.photo,tone:"administrator",
            extra:f.responded_at ? "" : detailBadge("Awaiting Response","gold")})}
          ${f.responded_at ? messageCard(f.teacher,f.responded_at,f.response,{photo:teacherProfile?.photo,color:teacherProfile?.color,tone:"teacher"}) : ""}</article>`).join(""),
          needsTeacher,awaitingTeacher ? detailBadge("Awaiting Response","gold") : detailBadge("Response Received","sage")) : ""}
        ${(parentQuestions.length || data.parent_follow_up_at) ? section("parent","Parent Follow-Up",parentQuestions.map(q=>messageCard(q.parent,q.created_at,q.body,{
          tone:"parent",extra:`<div class="portal-parent-follow-up-meta"><small>To ${q.channel==="admin"?"DT Administrative Team":safe(teacher)}</small>${parentBadge}
          ${button("Open conversation","conversation",`${q.student_id}|${q.channel}`)}</div>`})).join("") || incidentText("Follow-up recorded "+dateLabel(data.parent_follow_up_at)),
          Boolean(data.needs_parent_follow_up),parentBadge) : ""}
        ${attachments.length ? section("attachments","Attachments and School Documentation",`<div class="portal-incident-thumbnails">${attachments.map(thumb).join("")}</div>`,false,detailBadge(countLabel(attachments.length,"Attachment"))) : ""}
        ${notes.length ? section("notes","Administrative Notes",`<small>Director only</small>${notes.map(note=>messageCard(note.actor,note.date,note.value,{
          photo:teacherIdentity(note.actor_id,note.actor)?.photo,tone:"private-note",edited:Boolean(note.edited_at)})).join("")}`,
          false,detailBadge(countLabel(notes.length,"Note"),"neutral",incidentIcon("lock"))) : ""}
        ${section("activity","Review Activity",activity.map(([date,description,actor])=>`<div class="portal-incident-timeline"><span>${safe(description)}</span><small>${actor ? safe(actor)+" · " : ""}<time datetime="${safe(date)}">${dateLabel(date)}</time></small></div>`).join("") || "<p>No historical activity is available.</p>",false,detailBadge(countLabel(activity.length,"Event")))}
        <footer class="portal-incident-tray">
          ${data.completed_at||data.sent_at ? button(incidentIcon("message")+"Request More Information","incident-compose","request",'class="request"') : ""}
          ${data.completed_at||data.sent_at ? button(incidentIcon("note")+"Add a Private Note","incident-compose","note",'class="note"') : ""}
          ${button(incidentIcon("history")+`<span>View Dancer History</span>${relatedCount ? `<span class="portal-history-count" aria-label="${countLabel(relatedCount,"related record")}">${relatedCount}</span>` : ""}`,"incident-history","",'class="history"')}
        </footer>
      </section>`;
    };

    const openIncidentComposer = kind => {
      const request=kind==="request", id=selectedIncident;
      const title=request?"Request More Information":"Add a Private Note";
      const dialog=incidentDialog(title,`<form class="portal-incident-compose"><label>${request?"Question for the teacher":"Director-only note"}
        <textarea name="value" rows="3" required maxlength="4000"></textarea></label>
        <p role="status"></p><button type="submit">${request?"Send Request":"Save Note"}</button></form>`);
      const form=dialog.querySelector(".portal-incident-compose");
      form.onsubmit=async event=>{
        event.preventDefault();
        const submit=form.querySelector("button");
        if (submit.disabled) return;
        const text=new FormData(form).get("value").trim();
        if (!text) return;
        submit.disabled=true;
        const {error}=await (request ? client().rpc("request_incident_teacher_followup",{target_report:id,question_body:text}) :
          client().rpc("director_portal_incident_action",{target_report:id,action_kind:"note",action_value:text}));
        if (error) { form.querySelector("[role=status]").textContent="This could not be saved. Try again."; submit.disabled=false; return; }
        if (dialog.open) dialog.close();
        if (selectedIncident===id) {
          await showIncident({refresh:true});
          root.querySelector(".portal-status").textContent=request?"Teacher task assigned.":"Private note saved.";
        }
      };
    };

    const bindFamilyMessenger = state => {
      state.host.addEventListener("submit",async event=>{
        const form=event.target;
        if (!form.matches("[data-class-message-compose]")) return;
        event.preventDefault();
        const entry=state.entries.find(record=>record.dancer.id===state.selected);
        const text=form.elements.message.value.trim();
        if (!valid() || !entry?.dancer.hasLinkedFamily || state.channel!=="admin" || !text || state.sending.has(entry.dancer.id)) return;
        const submit=form.querySelector("[type=submit]");
        state.sending.add(entry.dancer.id);
        submit.disabled=true;
        const {error}=await client().rpc("post_staff_family_message",{target_student_id:entry.dancer.id,target_channel:"admin",message_body:text});
        state.sending.delete(entry.dancer.id);
        if (error) {
          form.querySelector("[role=status]").textContent="The message could not be sent. Try again.";
          submit.disabled=false;
          return;
        }
        if (state.drafts.get(entry.dancer.id)?.trim()===text) state.drafts.delete(entry.dancer.id);
        await refreshClassMessenger(state,true);
      });
      state.host.addEventListener("input",event=>{
        if (event.target.matches("[data-class-message-search]")) renderClassMessageList(state);
        const compose=event.target.closest("[data-class-message-compose]");
        if (!compose) return;
        state.drafts.set(state.selected,event.target.value);
        compose.querySelector("[type=submit]").disabled=!event.target.value.trim() || state.sending.has(state.selected);
        compose.querySelector("[role=status]").textContent="";
      });
      state.host.addEventListener("click",async event=>{
        const control=event.target.closest("[data-action]");
        if (!control || !valid()) return;
        const {action,value}=control.dataset;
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
    root.addEventListener("input",event=>{
      if (event.target.dataset.filter !== "search") return;
      filters.search=event.target.value;
      renderCards();
    });
    root.addEventListener("change",async event=>{
      const input=event.target;
      const key=input.dataset.filter;
      if (key) {
        filters[key]=input.type==="checkbox"?input.checked:input.value;
        if (key==="school") { filters.class=""; overview(); }
        else if (key!=="search") renderCards();
      }
      if (input.dataset.activeClass) {
        const item=byClass(input.dataset.activeClass);
        input.disabled=true;
        const {error}=await client().rpc("director_portal_set_active",{target_class:input.dataset.activeClass,enabled:input.checked});
        if (error) {
          input.checked=!input.checked;
          input.disabled=false;
          const status=root.querySelector(".portal-status");
          if (status) status.textContent="The class setting could not be saved.";
        } else if (item && input.isConnected) void load();
      }
    });

    root.addEventListener("click",async event=>{
      const control=event.target.closest("[data-action]");
      if (!control || !valid()) return;
      const {action,value}=control.dataset;
      if (action==="retry") void load();
      if (action==="week") { week=daysFrom(week,Number(value)); void load(); }
      if (action==="mode") { activation=value==="activation"; overview(); }
      if (action==="queue") { queue=queue===value?"":value; overview(); }
      if (action==="metric") { metric=metric===value?"":value; overview(); }
      if (action==="overview") { selectedClass=currentPanel=selectedIncident=selectedDancer=""; void load(); }
      if (action==="class" || action==="panel") {
        const [classId, panel = "Class Feed"] = value.split("|");
        if (classId !== selectedClass || panel !== currentPanel) selectedDancer = "";
        if (classId !== selectedClass) incidentCategory = incidentCategories[0][0];
        selectedClass = classId;
        currentPanel = panel;
        renderPanel();
      }
      if (action==="dancer-feed") {
        selectedDancer = selectedDancer === value ? "" : value;
        renderPanel();
        root.querySelector(`[data-action="dancer-feed"][data-value="${CSS.escape(value)}"]`)?.focus();
      }
      if (action==="incident-category") {
        incidentCategory = value;
        renderPanel();
        root.querySelector('.portal-incident-categories [aria-pressed="true"]')?.focus();
      }
      if (action==="back-panel") {
        selectedIncident=incidentTrail.pop() || "";
        if (selectedIncident) void showIncident();
        else void load(true);
      }
      if (action==="close-incident") {
        selectedIncident=selectedDancer="";
        incidentTrail=[];
        void load(true);
      }
      if (action==="incident") {
        [selectedClass,selectedIncident]=value.split("|");
        currentPanel="Incidents";
        incidentCategory=byClass(selectedClass)?.incidents.find(item=>item.id===selectedIncident)?.incident_type || incidentCategory;
        incidentTrail=[];
        void showIncident();
      }
      if (action==="related-incident") {
        incidentTrail.push(selectedIncident);
        selectedIncident=value;
        void showIncident();
      }
      if (action==="review-incident" && control.getAttribute("aria-pressed")!=="true") {
        const id=selectedIncident;
        const controls=[...root.querySelectorAll('[data-action="review-incident"]')];
        if (controls.some(button=>button.disabled)) return;
        controls.forEach(button=>button.disabled=true);
        const {error}=await client().rpc("director_portal_incident_action",{target_report:id,action_kind:"review",action_value:value});
        if (id!==selectedIncident || !control.isConnected) return;
        if (error) {
          controls.forEach(button=>button.disabled=false);
          root.querySelector(".portal-status").textContent="Review status could not be saved.";
        } else {
          await showIncident({refresh:true});
          const active=root.querySelector('[data-action="review-incident"][aria-pressed="true"]');
          active?.focus();
          root.querySelector(".portal-status").textContent="Review status saved.";
        }
      }
      if (action==="incident-compose") openIncidentComposer(value);
      if (action==="incident-attachment") {
        const file=incidentDetail?.data.attachments[Number(value)];
        if(file) incidentDialog(attachmentLabel(file),`<img class="portal-incident-full-image" src="${safe(incidentPic(file))}" alt="${attachmentLabel(file)}">`);
      }
      if (action==="incident-full-interview" && incidentDetail) {
        const {interviewRows,original,hasOriginalNarrative}=incidentDetail;
        const narrativeInRows=interviewRows.some(row=>row.key==="description" && row.value===original);
        const rows=interviewRows.map(row=>row.key==="description" && row.value===original && hasOriginalNarrative
          ? {...row,source:"teacher"} : row);
        const originalMarkup=hasOriginalNarrative && !narrativeInRows ? `<div class="portal-full-interview-description"><h5>Original Teacher Description</h5>${incidentText(original)}</div>` : "";
        const dialog=incidentDialog("Full Interview",`${originalMarkup}${rows.length ? incidentFactTable(rows,true) : "<p>No interview questions were available.</p>"}`);
        dialog.classList.add("portal-full-interview");
        dialog.addEventListener("close",()=>control.focus({preventScroll:true}),{once:true});
      }
      if (action==="incident-history" && incidentDetail) {
        const dialog=incidentDialog("Dancer History",incidentDetail.historyUnavailable ? "<p>History could not be loaded.</p>" : incidentHistoryRows(incidentDetail.previous,true));
        dialog.addEventListener("click", event=>{
          const entry=event.target.closest('[data-action="related-incident"]');
          if (!entry) return;
          dialog.close();
          incidentTrail.push(selectedIncident);
          selectedIncident=entry.dataset.value;
          void showIncident();
        });
      }
      if (action==="alert-details") {
        const alert=byClass(selectedClass)?.alerts.find(entry=>String(entry.id)===value);
        if (alert) {
          const dialog=incidentDialog(alert.title,alertCopy(alert.message));
          dialog.addEventListener("close",()=>control.focus({preventScroll:true}),{once:true});
        }
      }
      if (action==="compose") {
        void composeAlert(value, () => selectedClass === value && currentPanel === "Alerts" ? load(true) : undefined)
          .catch(() => { root.querySelector(".portal-status").textContent = "The alert composer could not open."; });
      }
      if (action==="messages") openSection("messages");
      if (action==="conversation") void openConversation(...value.split("|"));
      if (action==="activation") {
        const [classId,dancerId]=value.split("|");
        const item=byClass(classId);
        if (!item) return;
        const contact=item.activation[dancerId];
        const dialog=document.createElement("dialog");
        dialog.className="portal-activation-dialog";
        dialog.dataset.directorPortalDialog = "";
        dialog.innerHTML=`<h4>${safe(studentName(item.record,dancerId))} · Portal Activation</h4>
          <p>${contact ? safe(contact.full_name)+(contact.phone ? " · "+safe(contact.phone) : "") : "Primary contact could not be verified."}</p>
          <p>${contact?.last_sign_in ? "Most recent sign-in: "+dateLabel(contact.last_sign_in) : "No successful sign-in on record."}</p>
          <p>Installed-app status is unverified.</p><form method="dialog"><button>Close</button></form>`;
        document.body.append(dialog);
        dialog.addEventListener("close",()=>dialog.remove(),{once:true});
        dialog.showModal();
      }
      if (action.startsWith("moment-")) void openMoment(action.slice(7),value);
    });
    const observer=new MutationObserver(()=>{
      if (document.body.dataset.adminSection!=="parent-portal-management" || document.body.dataset.mode!=="admin") cleanupMedia();
    });
    observer.observe(document.body,{attributes:true,attributeFilter:["data-admin-section","data-mode"]});
    window.addEventListener("dt-auth-cleared", () => {
      generation++;
      studioGeneration++;
      cleanupMedia();
      incidentDetail = undefined;
      incidentTrail = [];
      classes = [];
      model = [];
      selectedClass = currentPanel = selectedIncident = selectedDancer = "";
      root.replaceChildren();
      badge.hidden = true;
      document.querySelectorAll('dialog[data-director-portal-dialog], dialog.portal-alert-composer')
        .forEach(dialog => { dialog.close(); dialog.remove(); });
    });
    const refreshBadge=async () => {
      if (!valid()) return;
      const account=window.dtCurrentProfile.id;
      const {data,error}=await client().rpc("director_portal_overview",{week_start:monday()});
      if (error || account!==window.dtCurrentProfile?.id) return;
      const count=data.incidents.filter(needsIncidentAttention).length;
      badge.textContent=`${count} need attention`;
      badge.hidden=!count;
    };
    window.addEventListener("focus",()=>{void refreshBadge();});
    document.addEventListener("click",event=>{
      if (event.target.closest("[data-admin-tools-home]")) void refreshBadge();
    });
    const originalObserver = new MutationObserver(()=>{ if (document.body.dataset.mode==="admin" && !document.body.dataset.adminSection) void refreshBadge(); });
    originalObserver.observe(document.body,{attributes:true,attributeFilter:["data-mode","data-admin-section"]});
    let studioGeneration=0;
    window.dtDirectorPortalManagement.studio=async (container,criteria={})=>{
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
    window.dtDirectorPortalManagement.open=()=>{
      week ||= monday();
      selectedClass=currentPanel=selectedIncident=selectedDancer="";
      return load();
    };
  };
  window.dtDirectorPortalManagement={mount};
})();
