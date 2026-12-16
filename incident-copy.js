(() => {
  const standard = window.dtCommunicationStandard;
  function routineOpening(purpose, seed, fallback) {
    const choices = standard?.routineOpenings[purpose] || [];
    if (!choices.length) return fallback;
    const index = [...String(seed || "")].reduce((sum,char)=>sum + char.codePointAt(0),0) % choices.length;
    return choices[index];
  }
  function edit({ opening, essential = [], context = [], notes, closing, serious = false, separateOpening = false }) {
    // Keep the parent-facing update focused on what happened, what we did, and
    // how the dancer left class. The interview answers are retained separately.
    const seen = new Set();
    const note = notes?.trim() || "";
    const fingerprint = text => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,"").replace(/\s+/g," ").trim();
    const distinct = (text) => {
      const key = fingerprint(text || "");
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    };
    const required = [opening,...essential].filter(distinct);
    const detail = context.filter(text => distinct(text) && fingerprint(note) !== fingerprint(text));
    const paragraphs = separateOpening ? [required[0],required.slice(1).join(" ")] : [required.join(" ")];
    if (detail.length) paragraphs.push(detail.join(" "));
    if (distinct(note)) paragraphs.push(note);
    if (distinct(closing)) paragraphs[paragraphs.length-1] += ` ${closing}`;
    const composed = paragraphs.filter(Boolean).join("\n\n");
    const message = serious ? composed.replace(/\p{Extended_Pictographic}[\ufe0f]?/gu,"").replace(/[ \t]+([.!?])/g,"$1").trim() : composed;
    // Send Report uses the existing 2,000 character limit. Keep the core update
    // before optional detail and leave the full notes available in the interview.
    return message.length > 2000 ? message.slice(0,1996).replace(/\s+\S*$/,"") + "…" : message;
  }
  function dancerPronouns(gender) {
    const recorded = String(gender || "").trim().toLowerCase();
    if (recorded === "female") return { subject: "she", subjectStart: "She", object: "her", possessive: "her", reflexive: "herself", pastBe: "was", presentBe: "is", feel: "feels", need: "needs" };
    if (recorded === "male") return { subject: "he", subjectStart: "He", object: "him", possessive: "his", reflexive: "himself", pastBe: "was", presentBe: "is", feel: "feels", need: "needs" };
    return { subject: "they", subjectStart: "They", object: "them", possessive: "their", reflexive: "themselves", pastBe: "were", presentBe: "are", feel: "feel", need: "need" };
  }
  window.dtIncidentCopy = { edit, routineOpening, dancerPronouns };
})();
