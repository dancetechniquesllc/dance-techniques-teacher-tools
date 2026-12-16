(() => {
  const director = () => ["director", "admin"].includes(window.dtCurrentProfile?.role);

  async function renderGallery(classId, host, _back, signal) {
    if (!director()) return;
    const account = window.dtCurrentProfile.id;
    const client = window.dtSupabase;
    const storage = client.storage.from("teacher-class-gallery");
    const grid = document.createElement("div");
    grid.className = "teacher-gallery-grid portal-gallery-grid";
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = "Loading Class Gallery…";
    const heading = document.createElement("h4");
    heading.textContent = "Class Gallery";
    const filters = document.createElement("nav");
    filters.className = "dd-toggle-menu teacher-gallery-tabs";
    filters.setAttribute("aria-label", "Gallery Categories");
    host.replaceChildren(heading, filters, status, grid);
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        void previews.get(entry.target)();
      }
    });
    const previews = new Map();
    const urls = new Set();
    signal.addEventListener("abort", () => {
      observer.disconnect();
      urls.forEach(url => URL.revokeObjectURL(url));
    }, {once:true});
    try {
      const {data:items, error} = await client.from("teacher_class_gallery_captures")
        .select("id,class_id,teacher_id,category,frame_name,source_mime,source_name")
        .eq("class_id", classId).order("captured_at", {ascending:false}).abortSignal(signal);
      if (error) throw error;
      if (signal.aborted || !director() || account !== window.dtCurrentProfile?.id) return;
      status.textContent = items.length ? "" : "No media in this class gallery.";
      for (const [value, label] of [["all", "All"], ["individual", "Individual"], ["group", "Group"],
        ["video", "Videos"], ["posted", "Posted"]]) {
        const filter = document.createElement("button");
        filter.type = "button";
        filter.textContent = label;
        filter.setAttribute("aria-pressed", String(value === "all"));
        filter.onclick = () => {
          for (const option of filters.children) option.setAttribute("aria-pressed", String(option === filter));
          let visible = 0;
          for (const tile of grid.children) {
            tile.hidden = value !== "all" && tile.dataset.category !== value;
            if (!tile.hidden) visible++;
          }
          status.textContent = visible ? "" : "No media in this view.";
        };
        filters.append(filter);
      }
      for (const item of items) {
        const tile = document.createElement("button");
        tile.type = "button";
        tile.dataset.category = item.category;
        tile.disabled = true;
        const title = item.source_name || item.frame_name || "Class Photo";
        tile.setAttribute("aria-label", "View " + title);
        const caption = document.createElement("span");
        caption.textContent = title;
        tile.append(caption);
        grid.append(tile);
        const video = item.source_mime?.startsWith("video/");
        previews.set(tile, async () => {
          try {
            const filename = item.source_mime ? "source.bin" : "framed.jpg";
            const {data:blob, error} = await storage.download(`${item.class_id}/${item.teacher_id}/${item.id}/${filename}`);
            if (error) throw error;
            if (signal.aborted || !director() || account !== window.dtCurrentProfile?.id) return;
            const url = URL.createObjectURL(blob);
            urls.add(url);
            const preview = document.createElement(video ? "video" : "img");
            preview.src = url;
            if (video) { preview.preload = "metadata"; preview.muted = true; }
            else preview.alt = "";
            tile.prepend(preview);
            tile.disabled = false;
            tile.onclick = () => {
              const dialog = document.createElement("dialog");
              dialog.className = "portal-moment-dialog portal-gallery-preview";
              dialog.setAttribute("aria-label", title);
              const close = document.createElement("button");
              close.type = "button";
              close.textContent = "Close";
              close.onclick = () => dialog.close();
              const media = preview.cloneNode();
              if (video) media.controls = true;
              dialog.append(close, media);
              dialog.addEventListener("close", () => dialog.remove(), {once:true});
              signal.addEventListener("abort", () => dialog.close(), {once:true});
              document.body.append(dialog);
              dialog.showModal();
            };
          } catch {
            caption.textContent = title + " (Preview Unavailable)";
          }
        });
        observer.observe(tile);
      }
    } catch {
      if (!signal.aborted) status.textContent = "The Class Gallery could not load. Reopen the tab to try again.";
    }
  }

  async function composeAlert(classId, roster, refresh) {
    const actor = window.dtCurrentProfile?.id;
    if (!director() || document.querySelector(".portal-alert-composer")) return;
    const classRecord = (await roster()).find(row => row.id === classId);
    if (!classRecord || !director() || actor !== window.dtCurrentProfile?.id ||
        document.querySelector(".portal-alert-composer")) return;
    const dialog = document.createElement("dialog");
    dialog.className = "portal-moment-dialog portal-alert-composer";
    dialog.setAttribute("aria-labelledby", "director-compose-alert-title");
    dialog.innerHTML = `<form>
      <h3 id="director-compose-alert-title">Compose Alert</h3>
      <p class="portal-alert-class"></p>
      <label>Title <input name="title" required maxlength="120"></label>
      <label>Message <textarea name="message" required maxlength="2000"></textarea></label>
      <fieldset><legend>Recipients</legend>
        <label><input type="radio" name="audience" value="class" checked> All Families in This Class</label>
        <label><input type="radio" name="audience" value="private"> Select Dancers</label>
        <div class="portal-alert-recipients" hidden></div>
      </fieldset>
      <p role="status"></p>
      <button type="button" data-cancel>Cancel</button>
      <button type="submit">Publish Alert</button>
    </form>`;
    dialog.querySelector(".portal-alert-class").textContent = classRecord.schoolName + " · " + classRecord.name;
    const form = dialog.querySelector("form");
    const recipients = dialog.querySelector(".portal-alert-recipients");
    for (const dancer of classRecord.dancers) {
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.name = "dancer";
      checkbox.value = dancer.id;
      label.append(checkbox, " " + dancer.name);
      recipients.append(label);
    }
    const status = dialog.querySelector("[role=status]");
    const publish = form.querySelector("[type=submit]");
    const cancel = form.querySelector("[data-cancel]");
    const key = crypto.randomUUID();
    let payload;
    form.addEventListener("change", () => { recipients.hidden = form.elements.audience.value === "class"; });
    cancel.onclick = () => dialog.close();
    dialog.addEventListener("close", () => dialog.remove(), {once:true});
    dialog.addEventListener("cancel", event => { if (cancel.disabled) event.preventDefault(); });
    form.onsubmit = async event => {
      event.preventDefault();
      if (publish.disabled || !director() || actor !== window.dtCurrentProfile?.id) return;
      if (!payload) {
        const entries = new FormData(form);
        const audience = entries.get("audience");
        const selected = audience === "class" ? [] : entries.getAll("dancer");
        const title = entries.get("title").trim();
        const message = entries.get("message").trim();
        if (!title || !message || (audience !== "class" && !selected.length)) {
          status.textContent = "Enter a title and message and choose who should receive the alert.";
          return;
        }
        payload = {target_class:classId, request_key:key, alert_title:title, alert_message:message,
          audience_mode:audience, selected_students:selected, source_app:"director_dashboard"};
      }
      const fields = [...form.elements].filter(field => field.matches("input, textarea"));
      fields.forEach(field => { field.disabled = true; });
      publish.disabled = cancel.disabled = true;
      try {
        const {data, error} = await window.dtSupabase.rpc("publish_teacher_portal_alert", payload);
        if (error || !data) throw error || new Error("Missing alert ID");
        status.textContent = "Published to Parent Portal Alerts.";
        publish.hidden = true;
        cancel.textContent = "Close";
        cancel.onclick = () => {
          dialog.close();
          void refresh();
        };
      } catch {
        status.textContent = "Publishing could not be confirmed. Try again to check the same alert.";
        publish.disabled = false;
      } finally {
        cancel.disabled = false;
      }
    };
    document.body.append(dialog);
    dialog.showModal();
  }

  window.dtDirectorClassCommunications = {renderGallery, composeAlert};
})();
