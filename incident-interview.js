(() => {
  const yesNo = ["Yes", "No", "Unsure"];
  const potty = {
    title: "Potty Accident",
    artwork: "assets/teacher-incident-potty.png",
    questions: [
      { key: "when", prompt: () => "When did the accident occur?", options: ["Transitioning to or from dance class", "During dance class"] },
      { key: "transition", prompt: () => "Which transition?", options: ["Coming to dance class", "Returning to their classroom"], when: a => a.when === 0 },
      { key: "restroom", prompt: name => `Did ${name} communicate that they needed to use the restroom?`, options: ["Yes, before the accident", "Yes, but it was too late", "No", "Unsure"] },
      { key: "aware", prompt: () => "How did you become aware of the accident?", options: ["Dancer told me", "I noticed", "School staff notified me"] },
      { key: "clothes", prompt: name => `Was ${name} changed into different clothing?`, options: yesNo },
      { key: "attire", prompt: () => "Did they change out of their dance attire?", options: yesNo, when: a => a.clothes === 0 },
      { key: "returned", prompt: name => `Did ${name} return to dance class?`, options: ["Yes, and participated normally", "Yes, with limited participation", "No, remained with school staff", "Dance class had already ended"], when: a => a.transition !== 1 },
      { key: "after", prompt: name => `How was ${name} doing afterward?`, options: ["Happy and comfortable", "Upset but easily reassured", "Still visibly upset", "Unsure"] },
      { key: "notes", prompt: () => "Anything else we should know?", optional: true }
    ],
    generate(name, answers, history, requestId, gender) {
      const { subject, subjectStart, object, possessive, pastBe } = window.dtIncidentCopy.dancerPronouns(gender);
      const notes = answers.notes?.trim();
      const stillUpset = answers.after === 2;
      const routine = !notes && !stillUpset && answers.returned !== 2;
      const timing = answers.when === 1 ? "during dance class" :
        answers.transition === 0 ? "on the way to dance class" : "on the way back to the classroom after dance";
      const opening = routine ? window.dtIncidentCopy.routineOpening("potty",requestId,"Just a little heads-up!") : "I wanted to let you know about something that happened at dance.";
      const message = [`${opening} ${name} had a potty accident ${timing}.`];


      if (answers.clothes === 0 && answers.attire === 0) {
        message.push(`${subjectStart} changed out of ${possessive} dance clothes, so you might see ${object} in a different outfit at pickup.`);
      } else if (answers.clothes === 0) {
        message.push(`${subjectStart} changed into a different outfit afterward.`);
      }

      const returned = answers.transition === 1 ? undefined : answers.returned;
      if (stillUpset) {
        if (returned === 0) message.push(`${subjectStart} came back and joined in as usual, though ${subject} still seemed upset afterward.`);
        else if (returned === 1) message.push(`${subjectStart} came back and joined in for part of class, but ${subject} still seemed upset afterward.`);
        else if (returned === 2) message.push(`${subjectStart} stayed with school staff and still seemed upset afterward.`);
        else message.push(`${subjectStart} still seemed upset afterward, and I wanted you to know.`);
      } else if (answers.after === 1) {
        if (returned === 0) message.push(`${subjectStart} ${pastBe} upset at first but settled with some reassurance and came back to join in as usual.`);
        else if (returned === 1) message.push(`${subjectStart} ${pastBe} upset at first but settled with some reassurance and came back for part of class.`);
        else if (returned === 2) message.push(`${subjectStart} stayed with school staff. ${subjectStart} ${pastBe} upset at first and settled with some reassurance.`);
        else message.push(`${subjectStart} ${pastBe} upset at first, but ${subject} settled with some reassurance.`);
      } else if (answers.after === 0) {
        if (returned === 0) message.push(`${subjectStart} came back and joined in as usual, and seemed happy and comfortable afterward.`);
        else if (returned === 1) message.push(`${subjectStart} came back for part of class and seemed happy and comfortable afterward.`);
        else if (returned === 2) message.push(`${subjectStart} stayed with school staff and seemed happy and comfortable afterward.`);
        else message.push(`${subjectStart} seemed happy and comfortable afterward.`);
        if (routine && returned === 0) message[message.length - 1] += " 💕";
      } else {
        const returnNote = [
          `${subjectStart} came back to dance and joined in as usual.`,
          `${subjectStart} came back and joined in for part of class.`,
          `${subjectStart} stayed with school staff.`
        ][returned];
        if (returnNote) message.push(returnNote);
      }

      const [intro,...essential] = message;
      return window.dtIncidentCopy.edit({
        opening: intro, essential, notes, serious:stillUpset,
        closing: stillUpset ? "Please let me know if you have any questions." : ""
      });
    }
  };

  async function incidentPhoto(file) {
    if (!file.type.startsWith("image/") || file.size > 24 * 1024 * 1024) throw new Error("Choose an image under 24 MB.");
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", .8).split(",")[1];
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function openInterview({ definition, dancers, classInfo, teacherId, client, escape, onSent, existingReport }) {
    const dialog = document.createElement("dialog");
    dialog.className = "incident-interview";
    dialog.setAttribute("aria-labelledby", "incident-heading");
    document.body.append(dialog);
    let dancer, draft, savedDrafts = [];
    let answers = {}, current = "", screen = "dancer", review = "", generated = "", requestId = "";
    let busy = false, returnScreen = "", recognition;
    let attachments = [];
    const incidentType = definition.kind || "potty";
    const behavior = incidentType === "home-help";
    let history = {}, historyExpanded = false, observationDay = null, historyVersion = 0;
    const planEligible = () => Boolean(history.eligible || definition.safety?.(answers));
    const changeable = !existingReport;
    const conversation = ["boo-boo", "home-help"].includes(incidentType);
    let editingAnswer = false;
    const nextUnanswered = () => {
      const first = active().findIndex(question => !Object.hasOwn(answers, question.key));
      step(first === -1 ? active().length : first);
    };
    const advanceAnswer = index => {
      if (!conversation) { step(index + 1); return; }
      nextUnanswered();
    };
    async function loadHistory() {
      if (!behavior || !dancer || !Object.hasOwn(answers,"pattern")) return;
      const version = ++historyVersion;
      const { data,error } = await client.rpc("help_from_home_context",{
        target_class:classInfo.id,dancer:dancer.id,request_key:requestId,answers,day:observationDay
      });
      if (version !== historyVersion || !dialog.open) return;
      history = error ? {} : data || {};
      if ((screen === "review" || (screen === "question" && ["pattern","description","safetyException","outlook","familySupport"].includes(current))) && !dialog.querySelector("textarea:focus")) render();
    }
    const active = () => definition.questions.filter(question => !question.when || question.when(answers));
    const prune = () => {
      const visible = active();
      const keys = new Set(visible.map(question => question.key));
      if(behavior) keys.add("excludedHistory");
      if(conversation) { keys.add("originalDescription"); keys.add("descriptionComplete"); keys.add("extractedFields"); }
      for (const key of Object.keys(answers)) if (!keys.has(key)) delete answers[key];
      if (incidentType === "boo-boo") attachments = attachments.filter(item =>
        visible.some(question => question.documents === item.kind && (!question.toggle || answers[question.key])));
    };
    const markEdited = key => {
      if (answers.extractedFields?.includes(key)) answers.extractedFields = answers.extractedFields.filter(field => field !== key);
    };
    const button = (action, label, classes = "") => `<button type="button" class="${classes}" data-incident-action="${action}">${label}</button>`;
    const setStatus = text => { dialog.querySelector("[role=status]").textContent = text; };
    const portrait = item => `<span class="roster-student-photo">${item.photo}</span><strong>${escape(item.name)}</strong>`;
    const icon = path => `<svg class="contact-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
    const microphone = icon('<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0 0 14 0m-7 7v5m-3 0h6"/>');
    const clipboard = icon('<path d="M8 5H5v16h14V5h-3M8 12h8m-8 4h6"/><rect x="8" y="3" width="8" height="4" rx="1"/>');
    const tool = (action, label, art, classes = "") => button(action, art, classes)
      .replace("data-incident-action", `aria-label="${label}" title="${label}" data-incident-action`);
    const voiceButton = () => conversation ? tool("dictate","Dictate",microphone,"incident-dictate-circle") : (window.dtTeacherSpeech()) ? button("dictate", "Dictate") : "";

    const documentInputs = kind => `<div class="incident-actions incident-photo-actions">
      <label class="incident-file-action">Take Photo<input type="file" accept="image/*" capture="environment" data-incident-upload="${kind}"></label>
      <label class="incident-file-action">Camera Roll<input type="file" accept="image/*" multiple data-incident-upload="${kind}"></label>
    </div>`;
    const documentList = (kind, reviewMode = false) => {
      const entries = attachments.map((item,index) => ({item,index})).filter(entry => entry.item.kind === kind);
      return entries.map(({item,index},position) => `<div class="incident-attachment">
        <a href="data:image/jpeg;base64,${escape(item.jpeg)}" data-incident-action="preview-attachment:${index}" aria-label="Preview ${kind === "school" ? "page" : "photo"} ${position+1}"><img src="data:image/jpeg;base64,${escape(item.jpeg)}" alt=""></a>
        <div><strong>${kind === "school" ? "School Report Page" : "Photo"} ${position+1}</strong>
        ${reviewMode && kind === "photo" ? `<label><input type="checkbox" data-incident-share="${index}" ${item.shared ? "checked" : ""}> Share with Authorized Family</label>` : ""}
        ${kind === "school" ? "<small>Staff Only</small>" : ""}
        ${button(`remove-attachment:${index}`,"Remove")}
        ${reviewMode ? "" : `<label class="incident-file-action">Retake<input type="file" accept="image/*" capture="environment" data-incident-upload="${kind}" data-incident-retake="${index}"></label>`}
        </div></div>`).join("");
    };
    const documents = kind => documentInputs(kind) + documentList(kind);
    const advance = `<div class="incident-actions">${button("skip","Skip")}${button("continue","Continue","incident-primary")}</div>`;

    const historyCard = () => {
      if (!behavior || !history.records?.length) return "";
      const rows = history.records.map(row=>{
        const fields = definition.questions.filter(question=>Object.hasOwn(row.answers,question.key));
        return `<details class="incident-history-row"><summary>${escape(row.day)} · ${row.sent_at ? "Parent Notified" : "Saved to Behavior History"}</summary>
          <dl>${fields.map(question=>`<dt>${escape(question.prompt(dancer.name,row.answers))}</dt><dd>${escape(formatIncidentAnswer(question,row.answers[question.key]))}</dd>`).join("")}</dl>
          ${row.communication ? `<p>${escape(row.communication)}</p>` : ""}
          ${changeable ? button(`exclude-history:${row.id}`,"Mark Unrelated") : ""}</details>`;
      }).join("");
      return `<aside class="incident-history-context"><strong>A Little Context from TULLE</strong>
        <p>Similar concerns were documented on ${history.previousDays} ${history.previousDays===1?"dance day":"dance days"} this season.</p>
        ${button("history",historyExpanded?"Hide Related History":"View Related History")}
        ${historyExpanded ? rows : ""}</aside>`;
    };

    function render() {
      const visible = active();
      const index = visible.findIndex(question => question.key === current);
      const question = visible[index];
      let content = "";
      if (screen === "dancer") {
        content = '<h3>Choose One Dancer</h3><div class="teacher-activities-private-grid">' + dancers.map((item, i) =>
          button(`dancer:${i}`, portrait(item), "teacher-activities-private-dancer")).join("") + "</div>";
      } else if (screen === "resume") {
        content = `<h3>Resume Saved Draft?</h3><div class="incident-actions">${button("resume", "Resume Draft")}</div>`;
      } else if (screen === "description") {
        const prompt = `Tell me a little about what happened with ${dancer.name} today.`;
        content = `<h3>${escape(prompt)}</h3>
          <p class="subtle">Type or dictate a description, and TULLE will help you fill in any missing details.</p>
          <textarea aria-label="${escape(prompt)}" maxlength="2000" rows="7">${escape(answers.originalDescription || "")}</textarea>
          <div class="incident-actions">${voiceButton()}${button("analyze","Continue","incident-primary")}</div>`;
      } else if (screen === "question") {
        const prompt = behavior && current === "response" && answers.footwear === 0
          ? `Did changing into school shoes help ${dancer.name} follow the seated tap expectations?`
          : question.prompt(dancer.name,answers);
        const options = behavior && current === "response" && answers.footwear === 0
          ? ["Yes", "Temporarily", "No", "The concern intensified", "Other"]
          : question.options;
        content = question.toggle ? "" : `<h3 tabindex="-1">${escape(prompt)}</h3>`;
        if (behavior && ["safetyException","outlook"].includes(current)) content += historyCard();
        if (behavior && current==="description") content += historyCard() + `<p>${escape((answers.categories || []).map(i=>definition.categories[i]).join(" · "))}</p>`;
        if (question.hint) content += `<p class="subtle">${escape(question.hint)}</p>`;
        if (question.toggle) {
          content += `<label class="incident-document-toggle"><span>School Incident Report Filled Out?</span><input type="checkbox" role="switch" data-incident-school-report ${answers[current] ? "checked" : ""}></label>
            ${answers[current] ? "<h4>Upload School Incident Report</h4>" + documents("school") : ""}
            ${button("continue","Continue","incident-primary")}`;
        } else if (question.documents) {
          content += `<p>Follow school photo permissions. Keep other children and private body areas out of the photo. Photos are optional.</p>${documents(question.documents)}${advance}`;
        } else if (question.written || question.optional) {
          const label = current === "notes" ? "Additional Notes" : question.prompt(dancer.name,answers);
          content += `<textarea aria-label="${escape(label)}" maxlength="${incidentType === "potty" ? 1000 : 600}" rows="4">${escape(answers[current] || "")}</textarea>
            <div class="incident-actions">${voiceButton()}${question.optional ? button("skip","Skip") : ""}${button("continue","Continue","incident-primary")}</div>`;
        } else {
          content += `<div class="incident-answers">${options.map((option,i) => {
            if ((question.hidePlan && i===question.planChoice && !planEligible()) || (question.available && !question.available(answers,i))) return "";
            const disabled = i===question.planChoice && !planEligible();
            const selected = question.multiple ? (answers[current] || []).includes(i) : answers[current] === i;
            const words = escape(option) + (options === question.options && question.descriptions ? `<small>${escape(question.descriptions[i])}</small>` : "");
            return button(`answer:${i}`,words,selected ? "incident-selected" : "")
              .replace("data-incident-action", `${disabled ? "disabled " : ""}aria-pressed="${selected}" data-incident-action`);
          }).join("")}</div>${question.planChoice!==undefined && !question.hidePlan && !planEligible() ? '<p class="incident-history-context"><strong>Let’s Start Building a History</strong><br>There isn’t enough documented history for a formal plan yet. You can save today’s observation or send a supportive update to the family.</p>' : ""}${question.multiple ? `<div class="incident-actions">${button("continue","Continue","incident-primary")}</div>` : ""}`;
        }
      } else if (screen === "review") {
        content = `<p class="incident-class">${escape([classInfo.schoolName,classInfo.name].filter(Boolean).join(" · "))}</p>
          ${behavior ? historyCard() : ""}
          ${conversation && changeable ? `<details class="incident-documentation" ${editingAnswer ? "open" : ""}><summary>Review Internal Documentation</summary>
            ${answers.originalDescription ? `<h4>Original Description</h4><p class="incident-original-description">${escape(answers.originalDescription)}</p>` : ""}
            <dl>${visible.filter(q=>(!q.documents || q.toggle) && Object.hasOwn(answers,q.key) && answers[q.key]!=="").map(q=>`<dt>${escape(q.prompt(dancer.name,answers))}</dt><dd>${escape(formatIncidentAnswer(q,answers[q.key]))}${answers.extractedFields?.includes(q.key) ? " <small>From your description</small>" : ""} ${button("edit-answer:"+q.key,"Edit")}</dd>`).join("")}</dl></details>` : ""}
          <label for="incident-copy">Parent Communication</label>
          <div class="teacher-composer-editor incident-editor">
            <div class="teacher-class-post-format-tools" role="group" aria-label="Message Formatting">
              ${tool("format:bold", "Bold", "<strong>B</strong>")}
              ${tool("format:italic", "Italic", "<em>I</em>")}
              ${tool("format:underline", "Underline", "<u>U</u>")}
              ${tool("dictate", "Dictate", microphone)}
            </div>
            <textarea id="incident-copy" rows="7" maxlength="2000">${escape(review)}</textarea>
          </div>
          ${incidentType === "boo-boo" && attachments.length ? `<section aria-label="Supporting Documentation"><h3>Supporting Documentation</h3>${documentList("photo",true)}${documentList("school",true)}</section>` : ""}
          <div class="incident-actions incident-review-actions">
            ${changeable ? button("review-answers", `${clipboard}<span>Review Interview Answers</span>`, "incident-review-answers") : ""}
            ${tool("regenerate", "Regenerate", '<span class="teacher-caption-icon is-gold"><img src="assets/dance-techniques-logo-only.png" alt=""></span>', "incident-circle")}
            ${behavior && changeable ? button("save-internal","Save to Behavior History") : ""}
            ${button("send", behavior ? "Send to Parents" : "Send Report", "incident-send")}
          </div>`;
      } else {
        content = `<h3>Keep This Draft?</h3><div class="incident-actions">${button("stay", "Keep Working")}${button("discard", "Discard Changes")}${button("save-close", "Save Draft", "incident-primary")}</div>`;
      }
      dialog.innerHTML = `<header class="incident-header">${screen === "dancer" ? "<span></span>" : button("back", '<span aria-hidden="true">‹</span>', "incident-back").replace('data-incident-action', 'aria-label="Back" data-incident-action')}
        <h2 id="incident-heading"><img src="${definition.artwork}" alt="">${screen === "review" && definition.reportTitle ? definition.reportTitle(answers) : definition.title}</h2>
        ${button("close", '<span aria-hidden="true">×</span>', "incident-close").replace('data-incident-action', 'aria-label="Close" data-incident-action')}</header>
        ${dancer ? `<div class="incident-dancer">${portrait(dancer)}</div>` : ""}
        ${screen === "question" || screen === "review" ? `<progress aria-label="Interview Progress" value="${screen === "review" ? visible.length : index+1}" max="${visible.length}"></progress>` : ""}
        ${definition.urgent ? `<p class="incident-urgent" role="alert" ${definition.urgent(answers) ? "" : "hidden"}>If there is an urgent concern, follow your emergency, school, and parent notification procedures now. Care comes first.</p>` : ""}
        ${content}<p role="status" class="incident-status"></p>`;
      if (screen === "question") dialog.querySelector("h3")?.focus();
      if (screen === "description") dialog.querySelector("textarea")?.focus();
    }

    function step(next) {
      const question = active()[next];
      if (question) { current = question.key; screen = "question"; }
      else {
        const candidate = definition.generate(dancer.name, answers, history, requestId, dancer.gender);
        if (!review || review === generated) review = candidate;
        generated = candidate;
        screen = "review";
      }
      render();
      if (behavior && ["pattern","description","safetyException","outlook","familySupport"].includes(current)) void loadHistory();
    }

    function choose(item) {
      dancer = item;
      draft = savedDrafts.find(row => row.student_id === item.id);
      if (draft) { screen = "resume"; render(); }
      else start(false);
    }
    const start = async resume => {
      requestId = resume ? draft.request_id : crypto.randomUUID();
      answers = resume ? { ...draft.interview } : {};
      observationDay = resume ? draft.observation_day || null : null;
      history = {};
      review = resume ? draft.communication : "";
      generated = resume ? draft.generated_text : "";
      attachments = [];
      if (resume && incidentType === "boo-boo") {
        busy = true;
        const { data,error } = await client.rpc("staff_incident_attachments",{report_key:requestId});
        busy = false;
        if (error) { setStatus("Couldn’t load the draft attachments. Try again."); return; }
        attachments = data || [];
      }
      editingAnswer = false;
      prune();
      if (conversation && !existingReport && (!resume || (answers.originalDescription && !answers.descriptionComplete))) {
        screen = "description"; render(); return;
      }
      const next = active().findIndex(question => !Object.hasOwn(answers,question.key));
      step(next < 0 || existingReport ? active().length : next);
      if (existingReport) void loadHistory();
    };
    const close = () => {
      if (busy) return;
      if (!requestId || existingReport) { dialog.close(); return; }
      if (screen === "exit") { screen = returnScreen; render(); return; }
      returnScreen = screen; screen = "exit"; render();
    };
    async function save(send, exit = false, internal = false) {
      if (busy || !requestId) return;
      if (send && !review.trim()) { setStatus("Enter the parent communication first."); return; }
      busy = true;
      dialog.querySelectorAll("button,textarea").forEach(control => { control.disabled = true; });
      setStatus(send ? "Sending report…" : internal ? "Saving to Behavior History…" : "Saving draft…");
      try {
        const { data, error } = await client.rpc(definition.rpc || "save_potty_incident", {
          target_class: classInfo.id, dancer: dancer.id, request_key: requestId,
          answers, final_copy: review, generated_copy: generated,
          ...(behavior ? { completion: send ? "send" : internal ? "internal" : "draft" } : { send_report:send }),
          ...(incidentType === "boo-boo" ? { documents: attachments } : {})
        });
        if (error) throw error;
        if (send && !data) throw new Error("The report could not be sent.");
        if (send || exit || internal) dialog.close();
        if (internal) onSent("Saved to Behavior History.");
        else if (send) onSent("Private report sent to Parent Portal.");
        else if (!exit) setStatus("Draft saved.");
      } catch (error) {
        setStatus(behavior && error.message ? error.message : send ? "Could not send the report. Your edits are still here." : "Could not save the draft. Your edits are still here.");
      } finally {
        busy = false;
        dialog.querySelectorAll("button,textarea").forEach(control => { control.disabled = false; });
      }
    }

    dialog.addEventListener("input", event => {
      if (event.target.tagName !== "TEXTAREA") return;
      if (screen === "question") {
        answers[current] = event.target.value;
        markEdited(current);
        if(behavior && current==="description" && history.overridden){historyVersion++;history={};}
        const reminder = dialog.querySelector(".incident-urgent");
        if (reminder) reminder.hidden = !definition.urgent?.(answers);
      }
      if (screen === "description") {
        answers.originalDescription = event.target.value;
        const reminder = dialog.querySelector(".incident-urgent");
        if (reminder) reminder.hidden = !definition.urgent?.(answers);
      }
      if (screen === "review") review = event.target.value;
    });
    dialog.addEventListener("change", async event => {
      const input = event.target;
      if (input.matches("[data-incident-school-report]")) {
        answers[current] = input.checked;
        prune();
        render();
      }
      if (input.matches("[data-incident-share]")) attachments[Number(input.dataset.incidentShare)].shared = input.checked;
      if (!input.matches("[data-incident-upload]") || busy || !input.files.length) return;
      const kind = input.dataset.incidentUpload;
      const replacing = input.dataset.incidentRetake;
      const files = [...input.files];
      if (replacing === undefined && attachments.length + files.length > 8) { setStatus("Add up to eight photos or pages per report."); return; }
      busy = true;
      setStatus("Preparing images…");
      try {
        const additions = [];
        for (const file of files) additions.push({kind,jpeg:await incidentPhoto(file),shared:false});
        if (replacing === undefined) attachments.push(...additions);
        else attachments[Number(replacing)] = additions[0];
        render();
      } catch {
        setStatus("That image couldn’t be opened. Try a photo from your camera roll.");
      } finally { busy = false; }
    });
    dialog.addEventListener("click", event => {
      const item = event.target.closest("[data-incident-action]");
      if (!item || busy) return;
      const [action,value] = item.dataset.incidentAction.split(":");
      const index = active().findIndex(question => question.key === current);
      if (action === "preview-attachment") {
        event.preventDefault();
        const preview = document.createElement("dialog");
        preview.className = "incident-interview incident-photo-preview";
        preview.setAttribute("aria-label","Attachment Preview");
        preview.innerHTML = `<img src="data:image/jpeg;base64,${escape(attachments[Number(value)].jpeg)}" alt="Incident attachment"><button type="button">Close Preview</button>`;
        preview.querySelector("button").onclick = () => preview.close();
        preview.addEventListener("cancel",event=>event.stopPropagation());
        preview.addEventListener("close",()=>preview.remove(),{once:true});
        dialog.append(preview);
        preview.showModal();
        return;
      }
      if (action === "remove-attachment") { attachments.splice(Number(value),1); render(); return; }
      if (action === "dancer") choose(dancers[Number(value)]);
      if (action === "resume") start(true);
      if (action === "history") { historyExpanded=!historyExpanded; render(); return; }
      if (action === "exclude-history") {
        answers.excludedHistory = [...new Set([...(answers.excludedHistory||[]),value])];
        history.eligible = false;
        if (answers.outlook===4) delete answers.outlook;
        if (answers.familySupport?.includes(2)) delete answers.familySupport;
        void loadHistory().then(()=>{if(dialog.open) render();});
        return;
      }
      const question = active()[index];
      if (action === "analyze") {
        const description = answers.originalDescription;
        if (!description?.trim()) { setStatus("Add a brief description to continue."); return; }
        try {
          const extracted = window.dtIncidentDescription.extract(incidentType, description, definition.questions);
          Object.assign(answers, extracted);
          answers.extractedFields = Object.keys(extracted);
        } catch {
          // Keep the original account and collect all missing fields through the interview.
        }
        answers.descriptionComplete = true;
        if (behavior || answers.path === 1) {
          answers.description = description;
          answers.extractedFields = [...(answers.extractedFields || []), "description"];
        }
        prune();
        if (behavior) void loadHistory();
        nextUnanswered();
        return;
      }
      if (action === "edit-answer") {
        editingAnswer = true;
        step(active().findIndex(q => q.key === value));
        return;
      }
      if (action === "answer") {
        if(behavior && (current==="categories" || /^category[0-5]$/.test(current))){
          historyVersion++;
          history={};
        }
        const answer = Number(value);
        markEdited(current);
        if (question.multiple) {
          const selected = new Set(answers[current] || []);
          if (selected.has(answer)) selected.delete(answer);
          else {
            for (const [choice,conflicts] of question.exclusive || []) {
              if (choice === answer) for (const conflict of conflicts) selected.delete(conflict);
              if (conflicts.includes(answer)) selected.delete(choice);
            }
            selected.add(answer);
          }
          answers[current] = [...selected];
          if (editingAnswer && behavior && ["categories","category2"].includes(current)) {
            delete answers.safetyException;
            delete answers.safetyReason;
          }
          prune();
          dialog.querySelectorAll('[data-incident-action^="answer:"]').forEach(option => {
            const pressed = selected.has(Number(option.dataset.incidentAction.split(":")[1]));
            option.setAttribute("aria-pressed",String(pressed));
            option.classList.toggle("incident-selected",pressed);
          });
          const reminder = dialog.querySelector(".incident-urgent");
          if (reminder) reminder.hidden = !definition.urgent?.(answers);
        } else {
          if (current === "path" && Object.hasOwn(answers,current) && answers[current] !== answer) {
            delete answers.schoolReport;
            attachments = [];
          }
          answers[current] = answer;
          if (current === "path" && answer === 1 && answers.originalDescription && !answers.description) {
            answers.description = answers.originalDescription;
            answers.extractedFields = [...(answers.extractedFields || []), "description"];
          }
          prune();
          if (behavior && ["pattern","safetyException","tap","footwear"].includes(current)) {
            if (editingAnswer && ["tap","footwear"].includes(current)) delete answers.response;
            void loadHistory();
          }
          advanceAnswer(active().findIndex(q => q.key === current));
        }
      }
      if (action === "continue" || action === "skip") {
        if (action === "skip") markEdited(current);
        if (question.multiple && !answers[current]?.length) { setStatus("Choose at least one answer."); return; }
        if (question.written && !question.optional && !answers[current]?.trim()) { setStatus("Add a brief description to continue."); return; }
        if (question.optional) answers[current] = action === "skip" ? "" : answers[current] || "";
        if (question.documents && !question.toggle) {
          if (action === "skip") attachments = attachments.filter(item=>item.kind !== question.documents);
          answers[current] = true;
        }
        if (question.toggle && !Object.hasOwn(answers,current)) answers[current] = false;
        advanceAnswer(index);
      }
      if (action === "review-answers") {
        const documentation = dialog.querySelector(".incident-documentation");
        if (documentation) { documentation.open = true; documentation.querySelector("summary").focus(); }
        else step(0);
      }
      if (action === "back") {
        if (screen === "exit") { screen = returnScreen; render(); }
        else if (screen === "resume") { dancer = null; screen = "dancer"; render(); }
        else if (screen === "review" && existingReport) close();
        else if (screen === "review" && conversation) { dialog.querySelector(".incident-documentation > summary")?.click(); }
        else if (screen === "review") step(active().length-1);
        else if (index > 0) step(index-1);
        else close();
      }
      if (action === "regenerate") {
        if (review === generated || window.confirm("Replace your edited message with a new version from the interview answers?")) {
          review = definition.generate(dancer.name, answers, history, requestId, dancer.gender); generated = review; render();
        }
      }
      if (action === "format") {
        const field = dialog.querySelector("textarea");
        const start = field.selectionStart, end = field.selectionEnd;
        const marker = { bold: "**", italic: "*", underline: "__" }[value];
        if (start === end) { field.focus(); setStatus("Select the text you want to format."); return; }
        if (field.value.length + 2 * marker.length > field.maxLength) return;
        field.setRangeText(marker + field.value.slice(start,end) + marker,start,end,"select");
        field.dispatchEvent(new Event("input",{bubbles:true}));
        field.focus();
      }
      if (action === "dictate") {
        const Speech = window.dtTeacherSpeech();
        if (!Speech) { setStatus("Dictation is unavailable in this browser. You can still type your message."); return; }
        const field = dialog.querySelector("textarea");
        recognition?.abort();
        recognition = new Speech();
        recognition.onresult = e => {
          if (!field.isConnected) return;
          field.value = `${field.value.trim()} ${e.results[0][0].transcript}`.trim().slice(0,field.maxLength);
          field.dispatchEvent(new Event("input",{bubbles:true}));
        };
        recognition.onerror = () => setStatus("Dictation is unavailable. You can type your response.");
        try { recognition.start(); } catch { setStatus("Dictation is unavailable. You can type your response."); }
      }
      if (action === "close") close();
      if (action === "stay") { screen = returnScreen; render(); }
      if (action === "discard") dialog.close();
      if (action === "save-internal") void save(false,false,true);
      if (action === "save-close" || action === "send") void save(action === "send",action === "save-close");
    });
    dialog.addEventListener("cancel", e => { e.preventDefault(); close(); });
    dialog.addEventListener("close", () => { recognition?.abort(); dialog.remove(); }, { once: true });
    render();
    dialog.showModal();
    if(existingReport) { dancer=dancers[0];draft=existingReport;void start(true);return; }
    busy = true;
    setStatus("Checking saved drafts…");
    let drafts = client.from("teacher_incident_reports").select("request_id,student_id,interview,communication,generated_text" + (behavior ? ",observation_day" : ""))
      .eq("teacher_id",teacherId).eq("class_id",classInfo.id).eq("incident_type",incidentType).is("alert_id",null);
    if(behavior) drafts=drafts.is("completed_at",null);
    drafts.order("updated_at",{ascending:false}).then(({data,error}) => {
        busy = false;
        savedDrafts = data || [];
        setStatus(error ? "Saved drafts are temporarily unavailable." : "");
      });
  }
  function formatIncidentAnswer(question,answer) {
    if (question.toggle) return answer ? "Yes" : "No";
    if (question.multiple) return (answer || []).map(value=>question.options[value]).filter(Boolean).join(", ");
    if (question.options) return question.options[answer] || "";
    if (question.documents) return "Optional Attachment Step Completed";
    return answer || "Skipped";
  }

  async function reviewReports({ classInfo, dancers, client, escape }) {
    const dialog = document.createElement("dialog");
    dialog.className = "incident-interview";
    dialog.setAttribute("aria-labelledby", "incident-history-title");
    dialog.innerHTML = '<header class="incident-header"><span></span><h2 id="incident-history-title">Incident Reports</h2><button class="incident-close" aria-label="Close" type="button">×</button></header><p role="status">Loading reports…</p><div class="incident-history"></div>';
    dialog.querySelector("button").onclick = () => dialog.close();
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
    const { data, error } = await client.from("teacher_incident_reports")
      .select("request_id,student_id,teacher_id,incident_type,interview,communication,created_at,updated_at,profiles(full_name)")
      .eq("class_id",classInfo.id).not("alert_id","is",null).order("updated_at",{ascending:false}).limit(50);
    const status = dialog.querySelector("[role=status]");
    if (error || !data?.length) { status.textContent = error ? "Reports are temporarily unavailable." : "No incident reports for this class."; return; }
    status.textContent = "";
    const list = dialog.querySelector(".incident-history");
    for (const report of data) {
      const dancer = dancers.find(item => item.id === report.student_id);
      const name = dancer?.name || "Dancer";
      const definition = report.incident_type === "boo-boo" ? window.dtBooBooDefinition : potty;
      const details = document.createElement("details");
      const questions = definition.questions.filter(question =>
        Object.hasOwn(report.interview,question.key) && (!question.when || question.when(report.interview)));
      details.innerHTML = `<summary>${escape(definition.reportTitle?.(report.interview) || definition.title)} · ${escape(name)} · ${escape(new Date(report.created_at).toLocaleString([], {dateStyle:"short",timeStyle:"short"}))}</summary>
        <p>${escape(report.profiles?.full_name || "Dance Teacher")}</p><p>${escape(report.communication)}</p>
        ${report.interview.originalDescription ? `<h4>Original Description</h4><p class="incident-original-description">${escape(report.interview.originalDescription)}</p>` : ""}
        <dl>${questions.map(question => {
          const answer = report.interview[question.key];
          const label = question.toggle ? (answer ? "Yes" : "No") : question.multiple ? answer.map(value=>question.options[value]).join(", ")
            : question.options ? question.options[answer] : question.documents ? "Optional Attachment Step Completed" : answer || "Skipped";
          return `<dt>${escape(question.prompt(name,report.interview))}</dt><dd>${escape(label || "")}</dd>`;
        }).join("")}</dl>`;
      list.append(details);
      if (report.incident_type !== "boo-boo") continue;
      const documents = document.createElement("div");
      const upload = document.createElement("label");
      const status = document.createElement("p");
      status.setAttribute("role","status");
      upload.className = "incident-file-action";
      upload.innerHTML = 'Add School Report Pages<input type="file" accept="image/*" multiple>';
      const input = upload.querySelector("input");
      const loadDocuments = async () => {
        const [{data:items,error},{data:delivery}] = await Promise.all([
          client.rpc("staff_incident_attachments",{report_key:report.request_id}),
          client.rpc("staff_incident_delivery",{report_key:report.request_id})
        ]);
        documents.replaceChildren();
        if(error) { status.textContent = "Couldn’t load attachments."; return; }
        const deliveryStatus = document.createElement("p");
        deliveryStatus.textContent = delivery ? `Submitted ${new Date(delivery.submitted_at).toLocaleString([], {dateStyle:"short",timeStyle:"short"})} · ${delivery.recipients} authorized recipients · ${delivery.push_accepted} accepted pushes` : "Submitted to Parent Portal";
        documents.append(deliveryStatus);
        for(const [index,item] of (items||[]).entries()){
          if (!/^[A-Za-z0-9+/=]+$/.test(item.jpeg)) continue;
          const row=document.createElement("div");row.className="incident-attachment";
          const image=document.createElement("img");image.src="data:image/jpeg;base64,"+item.jpeg;
          image.alt=item.kind==="school" ? `School report page ${index+1}` : `Supporting photo ${index+1}`;
          const copy=document.createElement("span");
          copy.textContent=item.kind==="school" ? "School Report · Staff Only" : item.shared ? "Photo · Shared with Family" : "Photo · Staff Only";
          const view=document.createElement("button");
          view.type="button";view.textContent="Preview";view.setAttribute("aria-label",`Preview ${image.alt.toLowerCase()}`);
          view.onclick=()=>{
            const preview=document.createElement("dialog");
            preview.className="incident-interview incident-photo-preview";
            preview.setAttribute("aria-label","Attachment Preview");
            const large=image.cloneNode();
            const close=document.createElement("button");close.type="button";close.textContent="Close Preview";
            close.onclick=()=>preview.close();
            preview.addEventListener("close",()=>preview.remove(),{once:true});
            preview.append(large,close);dialog.append(preview);preview.showModal();
          };
          row.append(image,copy,view);
          documents.append(row);
        }
      };
      details.addEventListener("toggle",()=>{if(details.open)void loadDocuments();});
      input.onchange = async () => {
        input.disabled = true;
        let saved = 0;
        try {
          for(const file of input.files){
            const jpeg=await incidentPhoto(file);
            const {error}=await client.rpc("add_incident_school_document",{report_key:report.request_id,document:{kind:"school",jpeg,shared:false}});
            if(error)throw error;
            saved++;
          }
          status.textContent = "School report pages added.";
        } catch {
          status.textContent = saved ? `Saved ${saved} page(s). Couldn’t add the remaining pages.` : "Couldn’t add these school report pages.";
        } finally {
          input.value=""; input.disabled=false;
          await loadDocuments();
        }
      };
      details.append(documents,upload,status);
    }
  }
  async function renderDancerHistory({behaviorPanel,incidentPanel,dancerId,client,escape,canOverride,onSend,onConversation,focusReport,visible}) {
    const panels = [behaviorPanel,incidentPanel].filter(Boolean);
    for(const panel of panels) panel.textContent = "Loading history…";
    const {data,error} = await client.rpc("staff_dancer_incident_history",{dancer:dancerId,include_drafts:canOverride});
    if (!visible()) return;
    for(const panel of panels) {
      panel.replaceChildren();
      const isBehavior=panel===behaviorPanel;
      const records=(data || []).filter(item=>isBehavior ? item.incident_type==="home-help" : item.incident_type!=="home-help" && item.sent_at);
      if(error || !records.length){panel.textContent=error?"History is temporarily unavailable.":"No records yet.";continue;}
      for(const report of records) {
        const definition = report.incident_type==="home-help" ? window.dtHelpFromHomeDefinition : report.incident_type==="boo-boo" ? window.dtBooBooDefinition : potty;
        const details=document.createElement("details");
        details.className="incident-history-row";
        details.open=report.request_id===focusReport;
        const status=report.sent_at?"Parent Notified":report.completed_at?"Saved to Behavior History":"Draft";
        const day=report.observation_day||report.created_at?.slice(0,10);
        const questions=definition.questions.filter(q=>Object.hasOwn(report.interview,q.key)&&(!q.when||q.when(report.interview)));
        details.innerHTML=`<summary>${escape(day)} · ${escape(definition.reportTitle?.(report.interview)||definition.title)} · ${status}</summary>
          <p>${escape([report.teacher_name,report.school_name,report.class_name].filter(Boolean).join(" · "))}</p>
          ${report.parent_follow_up_at ? "<p><strong>Parent Follow-Up Requested</strong></p>" : ""}
          ${report.admin_reviewed_at ? "<p>Administrative Review Complete</p>" : ""}
          ${report.support_basis ? `<p>Plan eligibility: ${escape({documented_pattern:"Documented pattern",safety_exception:"Physical safety exception",director_override:"Director override"}[report.support_basis])}</p>` : ""}
          ${report.sent_at && report.communication ? `<p><strong>Parent Communication</strong></p><p>${escape(report.communication)}</p>` : ""}
          ${report.interview.originalDescription ? `<h4>Original Description</h4><p class="incident-original-description">${escape(report.interview.originalDescription)}</p>` : ""}
          <dl>${questions.map(q=>`<dt>${escape(q.prompt("the dancer",report.interview))}</dt><dd>${escape(formatIncidentAnswer(q,report.interview[q.key]))}</dd>`).join("")}</dl>
          ${(report.overrides||[]).map(item=>`<p><strong>Director Override</strong> · ${escape(item.director)} · ${escape(item.date.slice(0,10))}<br>${escape(item.reason)}</p>`).join("")}`;
        panel.append(details);
        const addAction=(label,handler)=>{
          const control=document.createElement("button");control.type="button";control.className="secondary";
          control.textContent=label;control.onclick=handler;details.append(control);
        };
        if(isBehavior && report.completed_at && !report.sent_at && onSend && report.teacher_id===window.dtCurrentProfile?.id) addAction("Prepare Parent Communication",()=>onSend(report));
        if(report.parent_follow_up_at && onConversation) addAction("Open Family Conversation",()=>onConversation(report));
        if(isBehavior && canOverride && report.completed_at && !report.admin_reviewed_at) addAction("Mark Administrative Review Complete",async()=>{
          const {error}=await client.rpc("mark_behavior_reviewed",{report_key:report.request_id});
          const notice=document.createElement("p");notice.setAttribute("role","status");
          notice.textContent=error?"Couldn’t record the administrative review.":"Administrative review completed.";
          details.append(notice);
        });
        if(isBehavior && canOverride && report.interview.description?.trim() && !report.sent_at){
          const input=document.createElement("textarea");input.rows=2;input.maxLength=1000;input.placeholder="Reason for Director Override";
          input.setAttribute("aria-label","Reason for Director Override");
          const status=document.createElement("p");status.setAttribute("role","status");
          details.append(input);
          addAction("Approve Support Plan Exception",async()=>{
            if(input.value.trim().length<12){status.textContent="Enter a reason for the override.";return;}
            const {error}=await client.rpc("approve_behavior_support",{report_key:report.request_id,reason:input.value.trim()});
            status.textContent=error?"Couldn’t record the override.":"Director override recorded.";
            if(!error)input.value="";
          });
          details.append(status);
        }
      }
    }
  }
  window.dtPottyInterview = {
    open: options => openInterview({ ...options, definition: options.kind === "boo-boo" ? window.dtBooBooDefinition : options.kind === "home-help" ? window.dtHelpFromHomeDefinition : potty }),
    reviewReports, renderDancerHistory, questions: potty.questions
  };
})();
