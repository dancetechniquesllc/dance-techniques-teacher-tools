(() => {
  const selected = (a,key,value) => a[key]?.includes(value);
  const field = (key,prompt,when,required=false, hint="") => ({key,prompt,when,written:true,optional:!required,hint});
  const categories = ["Listening & Following Directions","Participation & Engagement","Safety & Boundaries","Kindness & Cooperation","Emotional Regulation","Transitions","Other"];
  const specifics = [
    ["Listening while the teacher was speaking","Following instructions","Staying on their dance spot","Waiting for instructions before beginning","Staying focused on the activity","Talking while the teacher was teaching","Other"],
    ["Joining in dance activities","Attempting new steps or movements","Remaining engaged throughout class","Choosing to sit out of activities","Refusing to participate when encouraged","Distracting other dancers from activities","Other"],
    ["Unsafe Physical Contact","Unsafe Use of Feet","Unsafe Movement","Unsafe Use of Objects or Equipment","Other"],
    ["Using Kind Words","Taking Turns & Sharing","Respecting Personal Space","Respecting Physical Boundaries","Cooperating with Others","Other"],
    ["Managing Big Emotions","Managing Frustration","Accepting Redirection","Managing Disappointment","Expressing Feelings Appropriately","Other"],
    ["Coming to Dance Class","Getting Ready for Dance","Transitioning Between Activities","Ending Dance Class","Returning to Their Classroom","Other"]
  ];
  const hints = [
    [],[],
    ["Hitting, pushing, grabbing, scratching, biting, or pulling","Kicking, stepping on others, or standing during seated exercises","Running, climbing, or leaving the dance area","Throwing objects or misusing props"],
    ["Name-calling, teasing, or hurtful comments","Sharing props or waiting for a turn","Crowding friends or touching their belongings","Unwanted hugs, kisses, or hand-holding, including after someone says no","Working with partners or including friends"],
    ["Crying, feeling overwhelmed, or difficulty calming down","Getting upset when a step is challenging","Getting upset after a reminder or correction","Not receiving a preferred prop, activity, or spot","Yelling, screaming, or shutting down"],
    ["Leaving the classroom or separating from the classroom teacher","Changing shoes or finding a dance spot","Switching songs, changing props, or moving from ballet to tap","Finishing an activity or gathering belongings","Walking back and rejoining the classroom"]
  ];
  const topics = ({ subject, possessive, reflexive, presentBe, feel, need }) => [
    ["listen while I’m speaking","follow directions",`stay on ${possessive} dance spot`,"wait until directions are finished","stay with the activity","listen while I’m teaching"],
    ["join the activities",`try a new step when ${subject} ${feel} ready`,"stay with the group during activities"],
    [`keep ${possessive} hands to ${reflexive}`,`keep feet in ${possessive} own space`,"stay in the dance area","use props the way we practiced"],
    ["use kind words","take turns with classmates","give friends some space","ask before giving hugs and respect a friend’s answer","work together during partner activities"],
    [`let me know when ${subject} ${need} a moment`,"tell me when a step is frustrating","listen and ask for help after a reminder",`tell me when ${subject} ${presentBe} disappointed`,`tell me how ${subject} ${presentBe} feeling`],["practice getting ready to come to dance","practice getting ready for dance","practice switching from one activity to another","practice wrapping up an activity","practice returning to the classroom"]
  ];
  const support = ["Verbal Redirection","Individual Support","Classroom Adjustments","Taking a Break","Returned to Classroom","Other"];
  const response = ["Responded Well","Temporary Improvement","No Improvement","Escalated","Other"];
  const outlook = ["Turned It Around","Making Progress","Hopeful for Next Class","Could Use Some Help from Home","Need a Plan Moving Forward"];
  const asSentence = text => text?.trim() ? text.trim().replace(/[^.!?]$/u,last=>last+".") : "";

  const questions = [
    {key:"categories",prompt:n=>`What did ${n} need extra help with today?`,multiple:true,options:categories},
    ...specifics.flatMap((options,index)=>[
      {key:`category${index}`,when:a=>selected(a,"categories",index),multiple:true,options,descriptions:hints[index],
        prompt:n=>index===2?"What safety concerns did you observe?":index===5?`Which transitions were challenging for ${n}?`:index<2?`What was ${n} having difficulty with?`:`What did ${n} need help with?`},
      field(`other${index}`,()=>"What else did you notice?",a=>selected(a,"categories",index)&&selected(a,`category${index}`,options.length-1),true)
    ]),
    field("otherCategory",()=>"What else needed extra support?",a=>selected(a,"categories",6),true),
    {key:"tap",when:a=>selected(a,"categories",2)&&selected(a,"category2",1),prompt:n=>`Was ${n} wearing tap shoes when this occurred?`,options:["Yes","No"]},
    {key:"pattern",prompt:n=>`Is this something you’ve noticed before with ${n}?`,
      options:["Unusual for Them","Occasional","Recurring","New Concern","Too Soon to Tell"],
      descriptions:["This is unusual in dance class.","I’ve noticed it before, but it isn’t consistent.","This has been a challenge across several classes.","I’ve only recently started noticing it.","They’re still getting accustomed to dance class."]},
    field("description",()=>"Tell me a little about what happened today.",null,true,"Describe what you saw or heard."),
    {key:"safetyException",when:a=>selected(a,"categories",2),
      prompt:()=>"Did this involve repeated unsafe physical contact or a serious physical safety incident?",
      options:["No","Repeated Unsafe Physical Contact","One Serious Physical Safety Incident"], available:(a,i)=>i!==1||selected(a,"category2",0)||selected(a,"category2",1)},
    field("safetyReason",()=>"Describe the contact or serious safety incident that warrants immediate support.",a=>selected(a,"categories",2)&&a.safetyException>0,true),
    {key:"interventions",prompt:n=>`What did you try to help ${n} be successful?`,multiple:true,options:support,
      descriptions:["Reminders, encouragement, or reinforcing expectations","One-on-one assistance or offering choices","Changing spots, modifying an activity, or removing distractions","Sitting out, calming down, or resetting","Returning to the classroom before class ended"]},
    field("interventionDetails",()=>"Additional Details About the Support You Tried",null,false),
    {key:"footwear",when:a=>a.tap===0&&selected(a,"category2",1),prompt:n=>`Was ${n} asked to change back into their regular school shoes for safety?`,options:["Yes, and they remained in dance class","No","Not Applicable"]},
    {key:"classroomReturn",when:a=>selected(a,"interventions",4),prompt:n=>`What happened after ${n} went back to their classroom?`,options:["Rejoined dance class","Was offered a chance to return but did not","Remained in the classroom"]},
    {key:"response",prompt:n=>`How did ${n} respond to your efforts?`,options:response,
      descriptions:["Improved and continued participating","Needed repeated redirection","Continued struggling despite support","Became increasingly upset or the behavior intensified"]},
    field("responseDetails",()=>"Additional Details About Their Response",null,false),
    {key:"outlook",prompt:n=>`How are you feeling about ${n}’s next dance class?`,options:outlook,planChoice:4,
      descriptions:["We ended on a positive note.","We’re seeing improvement.","I’m hopeful for a fresh start.","A little reinforcement from family could help.","This needs more consistent support."]},
    {key:"school",prompt:()=>"Did you discuss today’s concerns with school staff?",options:["Yes","Already Aware","No"],
      descriptions:["I made school staff aware.","School staff was already familiar with the concern.","We handled it within dance class."]},
    field("schoolContext",()=>"Additional Context from School Staff",a=>[0,1].includes(a.school),false,"These notes stay in Behavior History."),
    {key:"familySupport",prompt:n=>`What would you like from ${n}’s family?`,multiple:true,options:["Reinforce Expectations","Share Helpful Strategies","Work Together on a Plan","Awareness Only","Other"],planChoice:2,hidePlan:true,exclusive:[[3,[0,1,2,4]]]},
    field("familyOther",()=>"What else would help?",a=>selected(a,"familySupport",4),true),
    field("positive",n=>`Is there something positive you’d like to share about ${n}?`,null,false,"Something they did well, recent progress, an activity they enjoy, or something you love about having them in class.")
  ];
  const safety = a => selected(a,"categories",2) && (a.safetyException===2 || (a.safetyException===1 && (selected(a,"category2",0)||selected(a,"category2",1)))) && a.safetyReason?.trim().length >= 12;

  function generate(name,a,history,requestId,gender) {
    const pronouns = window.dtIncidentCopy.dancerPronouns(gender);
    const { subject, subjectStart, object, possessive, pastBe } = pronouns;
    const urgent = safety(a);
    const opening = a.positive?.trim() ? asSentence(a.positive) : urgent
      ? `I want ${name} to be able to take part in dance safely alongside ${possessive} friends.`
      : `I’d like to share a little about ${name}’s dance day so we can help ${object} feel successful in class.`;
    const concern = [asSentence(a.description)];
    if (!urgent && a.pattern === 0) concern.push(`That was unusual for ${object}.`);
    if (a.footwear === 0) concern.push(`For safety, I asked ${object} to switch to ${possessive} school shoes so ${subject} could stay with us.`);
    if(a.interventionDetails?.trim()) concern.push(asSentence(a.interventionDetails));
    else {
      if (!urgent && a.footwear !== 0 && selected(a,"interventions",0)) concern.push("I gave a few reminders during class.");
      if (selected(a,"interventions",1)) concern.push(`I spent a little time helping ${object} one-on-one.`);
      if (selected(a,"interventions",3)) concern.push(`I gave ${object} a chance to take a break.`);
    }
    if (selected(a,"interventions",4)) {
      const outcome = [`${subjectStart} went back to ${possessive} classroom early and later rejoined us.`,`${subjectStart} went back to ${possessive} classroom early. I offered ${object} a chance to come back, but ${subject} didn’t return.`,urgent ? "" : `${subjectStart} spent the rest of dance time in ${possessive} classroom.`][a.classroomReturn];
      if (outcome) concern.push(outcome);
    }
    const responseDetail = asSentence(a.responseDetails);
    const interventionDetail = asSentence(a.interventionDetails);
    if (responseDetail) {
      if (!interventionDetail.toLowerCase().startsWith(responseDetail.toLowerCase().replace(/[.!?]$/, ""))) concern.push(responseDetail);
    }
    else if (a.response === 1) concern.push("That helped for a little while, and we needed to revisit it later in class.");
    else if (a.response === 2 && !urgent) concern.push("It was still a challenge for the rest of class.");
    if(a.school===0) concern.push("I shared what happened with school staff.");
    if(a.school===1) concern.push("School staff was already aware of the concern.");
    const request = [];
    if (selected(a,"familySupport",0)) {
      const expectation = a.tap === 0 && selected(a,"category2",1) && /seat|sitting/i.test(a.description || "") ? "stay seated during seated tap exercises"
        : topics(pronouns).flatMap((items,index)=>selected(a,"categories",index) ? items.filter((item,i)=>selected(a,`category${index}`,i)) : [])[0];
      if (expectation) request.push(`It would help if you could remind ${object} before our next class to ${expectation}.`);
    }
    if (selected(a,"familySupport",1)) request.push(`I’d love to hear what helps ${object} in situations like this at home.`);
    if (selected(a,"familySupport",2) && (history?.eligible || urgent)) request.push("I’d like us to work together on a plan for the next class.");
    if (a.familyOther?.trim()) request.push(asSentence(a.familyOther));
    const closing = !urgent && a.outlook===0 && a.response===0 ? `${subjectStart} ${pastBe} able to keep participating, and I was glad we ended on a better note.`
      : !urgent && a.outlook===2 ? `I’m hopeful we can give ${object} a fresh start next class.`
      : `I appreciate your partnership and want to help ${object} have a good experience in dance.`;
    return window.dtIncidentCopy.edit({opening,essential:concern,context:request,closing,serious:urgent,separateOpening:true});
  }
  window.dtHelpFromHomeDefinition = {kind:"home-help",rpc:"save_help_from_home", title:"Help from Home",
    artwork:"assets/teacher-incident-home-help.png",questions,generate,safety,
    urgent:a=>selected(a,"categories",2)&&a.safetyException>0,categories};
})();
