(() => {
  // Only recognize explicit statements. The question bank handles everything else.
  function extract(kind, description, questions) {
    const text = description.replace(/[’‘]/g, "'").toLowerCase();
    if (/\b(?:maybe|might|possibly|not sure|unclear|but actually|didn't|did not|never|wasn't|was not)\b/.test(text)) return {};
    const has = pattern => pattern.test(text);
    const draft = {};
    if (kind === "boo-boo") {
      const balance = has(/lost (?:her|his|their) balance during (?:passé|a dance step)/);
      const wall = has(/bumped (?:her|his|their) elbow (?:against|on|into) (?:the|a) wall/);
      const dancerReported = has(/\btold me (?:that )?(?:she|he|they)\b/);
      const witnessed = has(/\bi (?:saw it happen|watched it happen)\b/);
      const steppedOn = has(/\b(?:was|got) stepped on\b/);
      if (balance || wall || steppedOn || dancerReported) draft.path = 0;
      if (balance || has(/\bduring (?:dance class|passé)\b/)) draft.when = 1;
      const events = [wall ? 2 : null, steppedOn ? 3 : null, balance ? 4 : null].filter(value => value !== null);
      // A loss of balance and an elbow bump can be recorded together in the existing single-choice flow.
      if (events.length === 1 || (balance && wall && !steppedOn)) draft.event = balance ? 4 : events[0];
      if (wall) {
        draft.area = [2];
        draft.areaDetail = "their elbow";
        if (draft.event === 4) draft.eventDetail = "bumped their elbow against the wall";
      }
      if (witnessed !== dancerReported) draft.witness = witnessed ? 0 : 1;
      const findings = [
        /\belbow was (?:a little )?red\b/,
        /\bi saw a scrape\b/,
        /\bi saw (?:some )?bleeding\b/,
        /\bi noticed (?:some )?swelling\b/,
        /\bi noticed a bruise\b/,
      ].flatMap((pattern, index) => has(pattern) ? [index + 1] : []);
      if (findings.length) draft.injury = findings;
      const iced = has(/\b(?:put some ice on it|applied an ice pack)\b/);
      const rested = has(/\b(?:took a quick break|took a short break)\b/);
      if (iced || rested) draft.care = [...(iced ? [2] : []), ...(rested ? [3] : [])];
      if (has(/\b(?:i|we) (?:put some ice on it|applied an ice pack|took a quick break and put some ice on it)\b/)) draft.careBy = 0;
      if (has(/\b(?:got back to dancing|ready to get back to dancing|returned to dancing|resumed dancing)\b/)) draft.participation = 0;
      if (has(/\b(?:still said it hurt|still reporting discomfort) when (?:she|he|they) left\b/)) draft.outcome = [2];
    } else if (kind === "home-help") {
      const seatedTap = has(/\b(?:staying seated|standing up) during (?:our )?seated tap exercises\b/);
      const reminders = has(/\b(?:despite several reminders|i reminded (?:him|her|them))\b/);
      if (seatedTap) {
        draft.categories = reminders ? [0, 2] : [2];
        if (reminders) draft.category0 = [1];
        draft.category2 = [1];
      }
      if (has(/\b(?:for the past few weeks|across several classes)\b/)) draft.pattern = 2;
      if (reminders) draft.interventions = [0];
      if (seatedTap && has(/\bchange back into (?:his|her|their) regular school shoes\b/)) {
        draft.tap = 0;
        if (has(/\b(?:finish|finished) class with us\b/)) draft.footwear = 0;
      }
      if (has(/\b(?:appreciate|like) some reinforcement from home\b/)) draft.familySupport = [0];
    }
    const validated = {};
    for (const question of questions) {
      const value = draft[question.key];
      if (value === undefined || (question.when && !question.when(validated))) continue;
      if (question.written && typeof value === "string") validated[question.key] = value;
      if (!question.options) continue;
      const valid = option => Number.isInteger(option) && option >= 0 && option < question.options.length &&
        (!question.available || question.available(validated, option));
      if (question.multiple ? Array.isArray(value) && value.length && value.every(valid) : valid(value)) {
        validated[question.key] = value;
      }
    }
    return validated;
  }
  window.dtIncidentDescription = { extract };
})();
