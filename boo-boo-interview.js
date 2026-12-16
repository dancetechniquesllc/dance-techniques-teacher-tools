(() => {
  const chosen = (answers, key, value) => answers[key]?.includes(value);
  const accident = a => a.path === 0;
  const observation = a => a.path === 1;
  const text = (key, prompt, when, required = false) => ({ key, prompt, when, written: true, optional: !required });
  const notes = text("notes", () => "Anything else we should know?");
  const schoolReport = {
    key: "schoolReport", prompt: () => "School Incident Report Filled Out?", toggle: true, documents: "school"
  };
  const outcomes = ["Happy and comfortable", "Easily reassured", "Still reporting discomfort", "Still visibly upset", "Unsure"];
  const areas = ["head or face", "neck", "arm or elbow", "hand or fingers", "torso or back", "leg or knee", "foot, ankle, or toes", "another area"];
  const findings = ["no visible injury", "redness", "a scrape or scratch", "bleeding", "swelling", "bruising"];
  const physicalConcern = a => chosen(a,"concern",0) || a.visibleConcern === 0;
  const severe = a => chosen(a,"concern",1) || chosen(a,"injury",3) || chosen(a,"area",0) || chosen(a,"area",1) || /breath|facial swelling|faint|unconscious|vomit|severe|head injury/i.test([a.originalDescription,a.description,a.notes,a.detail,a.injuryOther].filter(Boolean).join(" "));
  const join = list => new Intl.ListFormat("en", { style:"long",type:"conjunction" }).format(list);
  const line = value => value?.trim().replace(/[.!?]+$/, "");
  const sentence = value => value?.trim() ? `${line(value)}.` : "";

  function accidentMessage(name,a,requestId,pronouns) {
    const { subject, subjectStart, possessive, pastBe } = pronouns;
    const time = a.when === 2 ? `before ${subject} came into our care` : a.when === 1 ? "during dance class" :
      a.transition === 0 ? "on the way to dance" : `on the way back to ${possessive} classroom`;
    const actions = ["had a fall","bumped into another dancer","bumped into something","got stepped on",`lost ${possessive} balance`];
    const action = actions[a.event];
    const observed = a.witness === 0;
    let whatHappened;
    if (a.event === 5) whatHappened = `${name} mentioned some discomfort ${time}.`;
    else if (a.event === 6 || !action) whatHappened = `There was an incident involving ${name} ${time}.`;
    else if (observed) whatHappened = `I saw ${name} ${action.replace(/^had /,"have ").replace(/^bumped /,"bump ").replace(/^got /,"get ").replace(/^lost /,"lose ")} ${time}.`;
    else if (a.witness === 1) whatHappened = `${name} told me ${subject} ${action} ${time}.`;
    else whatHappened = `I was told that ${name} ${action} ${time}.`;

    if (a.eventDetail && a.event === 4) whatHappened = whatHappened.replace(/\.$/, " and " + line(a.eventDetail) + ".");

    const areasForParents = [`around ${possessive} head or face`, `around ${possessive} neck`, `around ${possessive} arm`, `around ${possessive} hand`, `around ${possessive} body`, `around ${possessive} leg`, `around ${possessive} foot or ankle`];
    const detail = line(a.headDetail) || line(a.areaDetail);
    const region = (a.area || []).length === 1 ? areasForParents[a.area[0]] : "";
    const location = detail ? `near ${detail}` : region;
    const signs = join((a.injury || []).filter(i=>i>0).map(i=>findings[i]).filter(Boolean));
    const reportedPain = chosen(a,"injury",6) || a.event === 5;
    const observedSigns = signs ? `I noticed ${signs}${location ? " " + location : ""}.`
      : chosen(a,"injury",0) && reportedPain ? "I didn’t see a visible injury." : "";
    const pain = reportedPain && a.event !== 5 && !chosen(a,"outcome",2)
      ? `${subjectStart} told me it hurt${location && !signs ? " " + location : ""}.` : "";
    const observation = observedSigns && pain
      ? chosen(a,"injury",0) ? `${pain.slice(0,-1)}, though I didn’t see a visible injury.` : `${observedSigns} ${pain}`
      : observedSigns || pain;

    const care = join((a.care || []).map(i=>["some reassurance","a bandage","an ice pack","some time to rest"][i]).filter(Boolean));
    const schoolCared = care && a.careBy === 1;
    const careText = care ? (schoolCared ? `School staff helped with ${care}.`
      : a.careBy === 0 ? `I offered ${care}.` : a.careBy === 2 ? `School staff and I helped with ${care}.` : `${subjectStart} received ${care}.`) : "";
    const schoolInvolved = schoolCared || (care && a.careBy === 2) || chosen(a,"care",4);
    const school = chosen(a,"care",4) && !careText ? `${subjectStart} went to school staff for care.`
      : !schoolInvolved && a.schoolAware === 0 ? "School staff was notified."
      : !schoolInvolved && a.schoolAware === 1 ? "School staff was already aware." : "";

    const stillHurts = chosen(a,"outcome",2);
    const upset = chosen(a,"outcome",3);
    const bleeding = a.bleeding === 1 ? `The bleeding hadn’t stopped when ${subject} left my care.`
      : a.bleeding === 0 ? `The bleeding had stopped before ${subject} left my care.` : "";
    const participation = [
      `${subjectStart} joined in as usual.`, `${subjectStart} joined in with a few adjustments.`, `${subjectStart} stayed with us and rested.`,
      `${subjectStart} went back to ${possessive} classroom.`, "", `${subjectStart} sat out of dance.`
    ][a.transition === 1 || (a.participation === 2 && chosen(a,"care",3)) ? -1 : a.participation];
    const continuedConcern = stillHurts ? (a.ongoingStaff === 0 ? `${subjectStart} ${pastBe} still saying it hurt when ${subject} left my care, and school staff was made aware of that.`
      : `${subjectStart} ${pastBe} still saying it hurt when ${subject} left my care.`) : "";
    const outcome = upset ? `${subjectStart} still seemed upset when ${subject} left my care.`
      : !stillHurts && chosen(a,"outcome",0) ? `${subjectStart} seemed happy and comfortable afterward.`
      : !stillHurts && chosen(a,"outcome",1) ? `${subjectStart} settled with some reassurance.` : "";
    const urgent = severe(a) || stillHurts || upset;
    return {
      opening: urgent ? whatHappened : `${window.dtIncidentCopy.routineOpening("boo_boo",requestId,"Just a little heads-up!")} ${whatHappened}`,
      serious: urgent,
      essential: [observation, a.event === 6 && a.eventOther?.trim() ? `${observed ? "Here’s what I saw" : "Here’s what was reported to me"}: ${sentence(a.eventOther)}` : "", a.bleeding === 1 ? bleeding : "", careText, stillHurts && a.ongoingStaff === 0 ? "" : school, continuedConcern, upset ? outcome : ""],
      context: [sentence(a.injuryOther), sentence(a.careOther), a.bleeding === 0 ? bleeding : "", participation, upset ? "" : outcome],
      closing: urgent ? "Please let me know if you have any questions." : ""
    };
  }

  function observationMessage(name,a,pronouns) {
    const { subject, subjectStart, object, possessive } = pronouns;
    const tense = ["on the way to dance","during dance class",`on the way back to ${possessive} classroom`][a.noticed];
    const urgent = severe(a) || a.wellnessOutcome === 2;
    const response = chosen(a,"response",0) && chosen(a,"response",4)
      ? `I let school staff know when I brought ${object} back.`
      : chosen(a,"response",0) ? "I let school staff know."
      : chosen(a,"response",4) ? `I brought ${object} back to school staff.`
      : chosen(a,"response",5) ? "School staff was already aware." : "";
    const support = chosen(a,"response",1) && chosen(a,"response",3)
      ? `I gave ${object} a little time to rest and offered some reassurance.`
      : chosen(a,"response",1) ? "I offered some reassurance."
      : chosen(a,"response",3) ? `I gave ${object} some time to rest.` : "";
    const participation = [`${subjectStart} joined in as usual.`,`${subjectStart} joined in with a few adjustments.`,`${subjectStart} took a short break.`,`${subjectStart} left class before we finished.`,`${subjectStart} didn’t join us for dance.`][a.wellnessParticipation];
    const outcome = [`${subjectStart} seemed comfortable when ${subject} left my care.`,`${subjectStart} seemed to be feeling better when ${subject} left my care.`,`It was still a concern when ${subject} left my care.`][a.wellnessOutcome];
    return {
      opening: `I wanted to pass along something that came up with ${name} ${tense || "at dance"}.`,
      serious: urgent,
      essential: [sentence(a.description), a.wellnessOutcome === 2 ? outcome : "", support, sentence(a.resolvedHow), response],
      context: [sentence(a.responseOther), chosen(a,"response",3) && a.wellnessParticipation === 2 ? "" : participation, a.wellnessOutcome === 2 ? "" : outcome],
      closing: urgent ? "Please let me know if you have any questions." : ""
    };
  }

  window.dtBooBooDefinition = {
    kind: "boo-boo", rpc: "save_boo_boo_incident", title: "Boo Boo Report", artwork: "assets/teacher-incident-boo-boo.png",
    reportTitle: a => observation(a) ? "Just a Heads-Up" : "Boo Boo Report",
    urgent: severe,
    questions: [
      {key:"path",prompt:()=>"What are you reporting?",options:["Accident or Injury","Just a Heads-Up"],
        descriptions:["Report an accident, injury, or physical incident.","Share something you noticed or a concern brought to your attention."]},
      {key:"when",when:accident,prompt:()=>"When did the boo boo occur?",options:["Transitioning to or from dance class","During dance class","Before coming into our care"]},
      {key:"transition",when:a=>accident(a)&&a.when===0,prompt:()=>"Which transition?",options:["Coming to dance class","Returning to their classroom"]},
      {key:"event",when:accident,prompt:()=>"What happened?",options:["Tripped, slipped, or fell","Bumped into another dancer","Bumped into an object or wall","Was stepped on","Lost balance during a dance step","Dancer reported discomfort without an observed incident","Other"]},
      text("eventDetail",()=>"Did they bump into anything when they lost their balance?",a=>accident(a)&&a.event===4),
      text("eventOther",()=>"What else happened?",a=>accident(a)&&a.event===6,true),
      {key:"contact",when:a=>accident(a)&&[1,3].includes(a.event),prompt:()=>"Did the contact appear to be…",options:["Accidental","Intentional","Unclear"]},
      {key:"tapShoes",when:a=>accident(a)&&a.event===3,prompt:()=>"Was the other dancer wearing tap shoes?",options:["Yes","No","Unsure"]},
      {key:"witness",when:accident,prompt:()=>"Did you witness the incident?",options:["Yes","No, the dancer told me","No, another person notified me"]},
      text("source",()=>"Who brought it to your attention?",a=>accident(a)&&a.witness===2),
      {key:"area",when:accident,prompt:n=>`Where was ${n} hurt?`,multiple:true,options:areas.map(value=>value[0].toUpperCase()+value.slice(1))},
      text("headDetail",()=>"Which part of the head or face was affected?",a=>accident(a)&&chosen(a,"area",0)),
      text("areaDetail",()=>"Any other details about the area or side affected?",a=>accident(a)&&a.area?.length),
      {key:"injury",when:accident,prompt:()=>"What did you observe?",multiple:true,exclusive:[[0,[1,2,3,4,5,7]]],options:["No visible injury","Redness","Scrape or scratch","Bleeding","Swelling","Bruising","Dancer reported pain or discomfort","Other"]},
      text("injuryOther",()=>"What else did you observe?",a=>accident(a)&&chosen(a,"injury",7),true),
      {key:"bleeding",when:a=>accident(a)&&chosen(a,"injury",3),prompt:n=>`Had the bleeding stopped when ${n} left your care?`,options:["Yes","No","Unsure"]},
      {key:"injuryPhotos",when:a=>accident(a)&&a.injury?.some(i=>i!==0&&i!==6),prompt:()=>"Add a Photo of the Injury",documents:"photo"},
      {key:"care",when:accident,prompt:()=>"What care was provided?",multiple:true,exclusive:[[5,[0,1,2,3,4,6]]],options:["Comfort and reassurance","Bandage","Ice pack","Rest or break from dancing","Referred to school staff for care","No care was needed","Other"]},
      text("careOther",()=>"What other care was provided?",a=>accident(a)&&chosen(a,"care",6),true),
      {key:"careBy",when:a=>accident(a)&&a.care?.some(i=>i<4||i===6),prompt:()=>"Who provided the care?",options:["I did","School staff","Both of us","Unsure"]},
      {key:"schoolAware",when:accident,prompt:()=>"Was school staff notified?",options:["Yes","School staff was already aware","No"]},
      {...schoolReport,when:accident},
      {key:"participation",when:a=>accident(a)&&a.transition!==1,prompt:(n,a)=>a.when===2?`How did ${n} participate in dance class?`:`Did ${n} resume dancing?`,options:["Yes, participated normally","Yes, with modified participation","Remained in dance class but rested","Returned to their classroom","Dance class had already ended","Did not participate in dance class"]},
      {key:"outcome",when:accident,prompt:n=>`How was ${n} doing afterward?`,multiple:true,exclusive:[[4,[0,1,2,3]],[0,[2,3]],[1,[3]]],options:outcomes},
      {key:"ongoingStaff",when:a=>accident(a)&&chosen(a,"outcome",2),prompt:()=>"Was school staff made aware that the discomfort continued?",options:["Yes","No","Unsure"]},
      {key:"concern",when:observation,prompt:()=>"What prompted your concern?",multiple:true,options:["Visible mark or skin irritation","Possible allergic reaction","Clothing or accessory causing discomfort","Dancer complained of pain or discomfort","Dancer appeared unwell","Other"]},
      {key:"noticed",when:observation,prompt:()=>"When did you notice the concern?",options:["Transitioning to dance class","During dance class","Returning to their classroom"]},
      text("description",n=>`Tell me a little more about what you noticed or what ${n} told you.`,observation,true),
      {key:"visibleConcern",when:a=>observation(a)&&!chosen(a,"concern",0)&&[1,2,5].some(i=>chosen(a,"concern",i)),prompt:()=>"Was there a visible mark, irritation, or other visible concern?",options:["Yes","No","Unsure"]},
      {key:"observationPhotos",when:a=>observation(a)&&physicalConcern(a),prompt:()=>"Add a Photo of What You Noticed",documents:"photo"},
      {key:"response",when:observation,prompt:()=>"How did you respond?",multiple:true,exclusive:[[6,[0,1,2,3,4,7]],[0,[5]]],options:["Made school staff aware","Provided comfort or reassurance","Helped resolve the concern","Allowed the dancer to rest","Returned the dancer to school staff","School staff was already aware","No intervention was necessary","Other"]},
      text("resolvedHow",()=>"What did you do to help?",a=>observation(a)&&chosen(a,"response",2)),
      text("responseOther",()=>"What else did you do?",a=>observation(a)&&chosen(a,"response",7),true),
      {key:"affected",when:a=>observation(a)&&a.noticed===2,prompt:n=>`Did it affect ${n}’s participation before class ended?`,options:["Yes","No","Unsure"]},
      {key:"wellnessParticipation",when:a=>observation(a)&&(a.noticed!==2||a.affected===0),prompt:n=>`Did it affect ${n}’s participation?`,options:["No, participated normally","Participated with modifications","Took a short break","Did not finish dance class","Did not attend dance class"]},
      {key:"wellnessOutcome",when:observation,prompt:n=>`How was ${n} when they left your care?`,options:["Comfortable","Appeared to be feeling better","Concern was still present","Unsure"]},
      {...schoolReport,when:observation},
      notes
    ],
    generate(name,answers,history,requestId,gender) {
      const pronouns = window.dtIncidentCopy.dancerPronouns(gender);
      const draft = observation(answers) ? observationMessage(name,answers,pronouns) : accidentMessage(name,answers,requestId,pronouns);
      return window.dtIncidentCopy.edit({ ...draft, notes: answers.notes });
    }
  };
})();
