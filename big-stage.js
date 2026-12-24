(() => {
  const SEASON = "2027";
  const STAGE_CAP = 12;
  const state = { section: "shows", view: "board", boardTeacher: "", activeRecital: "A", recitalTeacherShows: {A:{},B:{},C:{},D:{},E:{}}, recitalLocks: {A:{},B:{},C:{},D:{},E:{}}, teacherPortal: false, fullscreen: false, loading: false, groups: [], classes: [], persisted: false, showPlan: null, notice: "", saveStatus: "", recitalSaving: false, productionShow: "", productionPlans: {}, conflictAssignment: "", timeConflictReview: "", stageSheetIndex: "", stageSheetPreview: false, stageSheetDrafts: {}, masterStageSheet: false, masterBackRow: true, masterTapeSlots: {}, activeTapeSlot: "", savedTapeFills: [], savedProps: ["Apple","Chair","Cane","Umbrella","Basket","Scarf","Pom Poms","Hat","Sign","Doll"], propIcons: {}, propManagement: false, propManagementTab: "new", stageFillTab: "saved", stagePrintSetup: false, stagePrintOptions: {backRow:true,fields:{recital:true,routine:true,teacher:true,style:true,school:true,class:true,counts:true},filterType:"all",filterValue:""}, sampleConflictAssignments: {}, sampleConflictAcknowledged: {}, sampleConflictResolutions: {}, draggedClass: "", draggedClasses: [], draggedSchool: "", draggedShow: 0, draggedByShowHandle: false, pendingShows: {}, schoolShows: {}, showColors: { 1:"#dba9a1", 2:"#b8c8aa", 3:"#e3bd74", 4:"#aebfd3", 5:"#c6b0cc" }, filters: { teacher: "", school: "", requirement: "" }, history: [], rejectedMatches: [], comboOpenSets: {} };

  const root = () => document.getElementById("big-stage-app");
  const directorRootParent = root()?.parentElement;
  const directorRootNextSibling = root()?.nextSibling;
  let syncingDancerDetails = false;
  const plannerSnapshot = () => ({comboOpenSets:{...state.comboOpenSets},rejectedMatches:[...state.rejectedMatches],groups:JSON.parse(JSON.stringify(state.groups)),schoolShows:{...state.schoolShows},pendingShows:{...state.pendingShows},showColors:{...state.showColors},activeRecital:state.activeRecital,recitalTeacherShows:JSON.parse(JSON.stringify(state.recitalTeacherShows)),recitalLocks:JSON.parse(JSON.stringify(state.recitalLocks)),showPlan:state.showPlan?{classShow:{...state.showPlan.classShow},shows:state.showPlan.shows.map((show)=>({...show,schools:[...show.schools],teachers:[...show.teachers]}))}:null});
  const rememberPlannerState = () => {state.saveStatus="";state.history.push(plannerSnapshot());if(state.history.length>30)state.history.shift();};
  const undoPlannerState = () => {const prior=state.history.pop();if(!prior)return false;state.comboOpenSets=prior.comboOpenSets||{};state.rejectedMatches=prior.rejectedMatches||[];state.groups=prior.groups;state.schoolShows=prior.schoolShows;state.pendingShows=prior.pendingShows;state.showColors=prior.showColors;state.activeRecital=prior.activeRecital||"A";state.recitalTeacherShows=prior.recitalTeacherShows||{A:{},B:{},C:{},D:{},E:{}};state.recitalLocks=prior.recitalLocks||{A:{},B:{},C:{},D:{},E:{}};state.showPlan=prior.showPlan?{classShow:prior.showPlan.classShow,shows:prior.showPlan.shows.map((show)=>({...show,schools:new Set(show.schools),teachers:new Set(show.teachers)}))}:null;state.notice="Last planning change undone.";return true;};
  const workspaceStorageKey = `dt-recital-planner-workspace:${SEASON}`;
  const routineThemes = ["The Circus", "The Ballet", "Magic Show", "Aquarium", "Travel (Train Ticket)", "The Zoo", "Broadway Show", "Amusement Park", "State Fair of Texas - Merry Go Round", "Fashion Show", "Puppet Show", "Perot Museum - Dinosaur Rock", "Olympics", "Sports Event", "Arboretum", "Rodeo", "Concert", "Movie Ticket", "Opera"];
  const workspaceGroupSnapshot = (group) => ({id:group.id,name:group.name,theme:group.theme||"",requirement:group.requirement,relationship:group.relationship,quality:group.quality,decision:group.decision,owner:group.owner,teacherIds:group.teacherIds,crossTeacher:Boolean(group.crossTeacher),manualCombination:Boolean(group.manualCombination),emptyForTeacher:group.emptyForTeacher||"",classIds:group.classes.map((item)=>item.id),stageSets:group.stageSets.map((set)=>set.map((item)=>item.id)),analysis:group.analysis||{},songId:group.songId||"",songTitle:group.songTitle||"",showAssignments:group.showAssignments||{},teacherShows:group.teacherShows||[],showsLinked:Boolean(group.showsLinked),resultingShowUses:group.resultingShowUses||0,sourceRoutineUses:group.sourceRoutineUses||[],targetFourPriority:group.targetFourPriority||0});
  const plannerWorkspaceSnapshot = () => ({productionPlans:JSON.parse(JSON.stringify(state.productionPlans)),comboOpenSets:{...state.comboOpenSets},rejectedMatches:[...state.rejectedMatches],groups:state.groups.filter((group)=>group.classes.length).map(workspaceGroupSnapshot),schoolShows:{...state.schoolShows},pendingShows:{...state.pendingShows},showColors:{...state.showColors},classShow:{...(state.showPlan?.classShow||{})},boardTeacher:state.boardTeacher,activeRecital:state.activeRecital,recitalTeacherShows:state.recitalTeacherShows,recitalLocks:state.recitalLocks});
  const hydrateWorkspaceGroups = (savedGroups) => (savedGroups||[]).map((saved)=>{const classes=(saved.classIds||[]).map((id)=>state.classes.find((item)=>item.id===id)).filter(Boolean),stageSets=(saved.stageSets||[]).map((set)=>(set||[]).map((id)=>state.classes.find((item)=>item.id===id)).filter(Boolean)).filter((set)=>set.length);if(!classes.length)return null;return {...saved,classes,stageSets,teacherIds:[...new Set(classes.map((item)=>item.teacherId))],analysis:saved.analysis||{},showAssignments:saved.showAssignments||{}};}).filter(Boolean);
  const loadPlannerWorkspace = async () => {
    const live = document.body.dataset.tourMode !== "true";
    const teacher = live && window.dtCurrentProfile?.role === "teacher";
    let saved = null;
    if (teacher) {
      const result = await window.dtSupabase.rpc("teacher_recital_workspace", {target_season:SEASON});
      if (result.error) throw result.error;
      saved = result.data || {};
    } else {
      if (live && window.dtSupabase) {
        const result = await window.dtSupabase.from("recital_planner_workspace_states").select("workspace_state").eq("season", SEASON).maybeSingle();
        if (result.error) throw result.error;
        saved = result.data?.workspace_state;
      }
      if (!saved) {
        try { saved = JSON.parse(localStorage.getItem(workspaceStorageKey) || "null"); } catch { saved = null; }
      }
      if (!saved) return null;
    }
    state.productionPlans = saved.productionPlans && typeof saved.productionPlans === "object" ? saved.productionPlans : {};
    state.comboOpenSets = saved.comboOpenSets && typeof saved.comboOpenSets === "object" ? saved.comboOpenSets : {};
    state.rejectedMatches = Array.isArray(saved.rejectedMatches) ? saved.rejectedMatches : [];
    state.schoolShows = {...saved.schoolShows};
    state.pendingShows = {...saved.pendingShows};
    state.showColors = {...state.showColors, ...saved.showColors};
    state.boardTeacher = teacher ? String(window.dtCurrentProfile.id) : saved.boardTeacher || state.boardTeacher;
    state.activeRecital = saved.activeRecital || "A";
    state.recitalTeacherShows = {A:{},B:{},C:{},D:{},E:{},...saved.recitalTeacherShows};
    state.recitalLocks = {A:{},B:{},C:{},D:{},E:{},...saved.recitalLocks};
    state.showPlan = {classShow:{...saved.classShow},shows:[]};
    return hydrateWorkspaceGroups(saved.groups);
  };
  const savePlannerWorkspace = async () => {
    if (document.body.dataset.tourMode !== "true" && window.dtCurrentProfile?.role === "teacher") return false;
    const workspace=JSON.parse(JSON.stringify(plannerWorkspaceSnapshot()));
    try {
      if(document.body.dataset.tourMode!=="true") {
        if(!window.dtSupabase)return false;
        const result=await window.dtSupabase.from("recital_planner_workspace_states").upsert({season:SEASON,workspace_state:workspace,updated_by:window.dtCurrentProfile?.id||null,updated_at:new Date().toISOString()});
        if(result.error)return false;
      }
      try{localStorage.setItem(workspaceStorageKey,JSON.stringify(workspace));}catch(error){if(document.body.dataset.tourMode==="true")return false;}
      return true;
    } catch {return false;}
  };
  const persistRecitalSelection = async (before,notice,historyEntry=null) => {
    state.recitalSaving=true;state.saveStatus="saving";state.notice="Saving recital changes…";render();
    let saved=false;
    try{saved=await savePlannerWorkspace();}catch{}
    if(saved){state.saveStatus="saved";state.notice=notice;if(historyEntry)historyEntry.autoSaveRecital=true;}
    else {
      state.recitalTeacherShows=before.recitalTeacherShows;state.recitalLocks=before.recitalLocks;
      if(historyEntry&&state.history[state.history.length-1]===historyEntry)state.history.pop();
      state.saveStatus="error";state.notice="The recital change could not be saved. Please try again.";
    }
    state.recitalSaving=false;render();return saved;
  };

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#039;" }[c]));
  const title = (value) => String(value || "").replace(/\b\w/g, (c) => c.toUpperCase());
  const propVisualMarkup = (name) => {const key=String(name||"").toLowerCase(),saved=state.propIcons[name],builtIn={chair:"assets/stage-props/chair.png"}[key],fallback={apple:"🍎",umbrella:"☂️",basket:"🧺",scarf:"🧣",hat:"🎩",doll:"🪆",cane:"🦯",sign:"🪧"}[key]||String(name||"P").charAt(0).toUpperCase();return saved?`<img src="${esc(saved)}" alt="">`:builtIn?`<img src="${esc(builtIn)}" alt="">`:`<span>${esc(fallback)}</span>`;};
  const ageLabel = (months) => {
    const total = Math.max(0, Math.round(Number(months) || 0));
    return `${Math.floor(total / 12)}Y ${total % 12}M`;
  };
  const recitalDropOffWindow = (startTime) => {
    const match=String(startTime||"").trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);if(!match)return "Time needed";
    let hour=Number(match[1]),minute=Number(match[2]||0);const meridiem=String(match[3]||"").toUpperCase();if(meridiem){hour%=12;if(meridiem==="PM")hour+=12;}if(hour>23||minute>59)return "Time needed";
    const format=(total)=>{const normalized=(total+1440)%1440,hour24=Math.floor(normalized/60),mins=normalized%60,label=hour24>=12?"PM":"AM",hour12=hour24%12||12;return `${hour12}:${String(mins).padStart(2,"0")} ${label}`;},start=hour*60+minute;
    return `${format(start-25)} - ${format(start-5)}`;
  };
  const activeRosterClasses = () => typeof rosterClasses === "undefined" ? [] : rosterClasses.filter((item) => item.sourceActive !== false && String(item.teacherId || "").trim());
  const teacherName = (id) => typeof rosterTeacherName === "function" ? rosterTeacherName(id) : "Teacher";
  const teacherColor = (name) => typeof messageAssignedColor === "function" ? messageAssignedColor(name, "Teacher") : "#dba9a1";
  const isNoRecital = (student) => Boolean(student?.additionalInformation?.no_recital || student?.additional_information?.no_recital);
  const studentAdditionalInformation = (student) => student?.additionalInformation && typeof student.additionalInformation === "object" ? student.additionalInformation : student?.additional_information && typeof student.additional_information === "object" ? student.additional_information : {};
  const normalizedInfoKey = (value) => String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const recitalConflictDetails = (student) => {
    const information=studentAdditionalInformation(student),entries=Object.entries(information),byKey=new Map(entries.map(([key,value])=>[normalizedInfoKey(key),value]));
    const firstValue=(keys)=>keys.map((key)=>byKey.get(key)).find((value)=>String(value??"").trim())??"";
    const response=String(firstValue(["recital_conflict_type","recital_conflict","recital_participation","recital_availability","which_best_describes_your_dancers_recital_conflict"])).trim();
    const normalized=response.toLowerCase(),noRecital=isNoRecital(student)||/will not|won't|cannot attend|not be able|choosing not|not participate|opt(?:ed)? out/.test(normalized),timeConflict=!noRecital&&(/may be able|depending on|time window|scheduling conflict/.test(normalized)||Boolean(firstValue(["recital_available_before","recital_available_after","recital_conflict_start","recital_conflict_end"])));
    if(!noRecital&&!timeConflict)return null;
    const note=String(firstValue(["no_recital_note","recital_conflict_note","recital_conflict_details","conflict_details","additional_recital_information"])).trim();
    const before=String(firstValue(["recital_available_before","available_before","recital_conflict_start"])).trim(),after=String(firstValue(["recital_available_after","available_after","recital_conflict_end"])).trim();
    const window=[before?`Before ${before}`:"",after?`After ${after}`:""].filter(Boolean).join(" · ");
    const label=noRecital?(/choosing not|not participate|opt(?:ed)? out/.test(normalized)?"Opting Out":"Cannot Attend"):"Time Conflict";
    return {kind:noRecital?"no-recital":"time",label,response,note,window};
  };
  const enrolled = (item) => (item.students || []).filter((student) => student.status === "enrolled");
  const recitalEnrolled = (item) => enrolled(item).filter((student) => !isNoRecital(student));
  const fullName = (student) => [student.preferredName || student.firstName, student.lastName].filter(Boolean).join(" ").trim();
  const boardDancerName = (student) => `${student.preferredName || student.firstName || "Dancer"}${student.lastName ? ` ${String(student.lastName).trim().charAt(0)}.` : ""}`;
  const boardDancerInitials = (student) => [student.preferredName || student.firstName,student.lastName].filter(Boolean).map((part)=>String(part).trim().charAt(0)).join("").slice(0,2).toUpperCase() || "DT";
  const isBoy = (student) => /^(boy|male)$/i.test(String(student?.gender || student?.sex || "").trim());
  const schoolKey = (value) => String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const hasSchoolConflict = (classes) => {
    const schools = classes.map((item) => schoolKey(item.school)).filter(Boolean);
    return new Set(schools).size !== schools.length;
  };
  const monthsOld = (birthdate) => {
    if (!birthdate) return null;
    const born = new Date(`${birthdate}T12:00:00`);
    if (Number.isNaN(born.valueOf())) return null;
    const today = new Date();
    return (today.getFullYear() - born.getFullYear()) * 12 + today.getMonth() - born.getMonth() - (today.getDate() < born.getDate() ? 1 : 0);
  };
  const majorityRecitalRequirement = (classes, fallback = "either") => {
    const seen = new Set();
    const needs = { ballet: 0, tap: 0 };
    for (const student of classes.flatMap(recitalEnrolled)) {
      const prior = String(student.requestedDanceStyle || student.requested_dance_style || "").trim().toLowerCase();
      if (!["tap", "ballet"].includes(prior)) continue;
      const id = student.id || student.student_id || student;
      if (seen.has(id)) continue;
      seen.add(id);
      needs[prior === "tap" ? "ballet" : "tap"]++;
    }
    if (needs.ballet > needs.tap) return "ballet";
    if (needs.tap > needs.ballet) return "tap";
    return seen.size ? "either" : fallback;
  };
  const requirementFor = (item) => {
    const saved=String(item.recitalPerformance||item.recital_performance||"").toLowerCase();
    if(["ballet","tap"].includes(saved))return saved;
    return majorityRecitalRequirement([item]);
  };
  const classRecord = (item) => {
    const students = enrolled(item),recitalStudents=recitalEnrolled(item);
    const ages = recitalStudents.map((student) => monthsOld(student.birthdate)).filter(Number.isFinite).sort((a,b) => a-b);
    const related = students.flatMap((student) => String(student.relatedDancerName || "").split(" • ").map((name) => name.trim()).filter(Boolean));
    return {
      id: String(item.id), sourceClassId:String(item.sourceClassId||item.id), recitalGroupId:String(item.recitalGroupId||""), source: item, name: item.name || "Class", school: item.schoolName || "School",
      teacherId: String(item.teacherId || ""), teacher: teacherName(item.teacherId), teacherColor: teacherColor(teacherName(item.teacherId)), requirement: requirementFor(item),
      level: Number(item.level || 1), count: recitalStudents.length, students, related,
      minAge: ages[0] ?? null, maxAge: ages.at(-1) ?? null, avgAge: ages.length ? ages.reduce((a,b)=>a+b,0)/ages.length : null,
      ageData: ages.length, day: item.day || "", time: item.time || ""
    };
  };
  const planningClassRecords = (item) => {
    const groups=typeof window.getSharedRecitalPerformanceGroups==="function"?window.getSharedRecitalPerformanceGroups(item.id):[];
    if(groups.length<=1)return [classRecord(item)];
    return groups.map((group,index)=>{const letter=String.fromCharCode(64+(Number(group.position)||index+1)),nickname=String(group.name||`Group ${letter}`).replace(new RegExp(`^${letter}\\s*[·.:-]?\\s*`,"i"),"").trim()||`Group ${letter}`,savedRequirement=["ballet","tap"].includes(String(group.requirement||"").toLowerCase())?group.requirement:"";return classRecord({...item,id:`${item.id}::recital-group::${group.id}`,sourceClassId:String(item.id),recitalGroupId:group.id,name:`${item.name} - ${letter} - ${nickname}`,recitalPerformance:savedRequirement,students:group.students});});
  };
  const tourBirthdateForMonths = (months, offset = 0) => {
    const date = new Date();
    date.setDate(15 - (offset % 9));
    date.setMonth(date.getMonth() - months);
    return date.toISOString().slice(0,10);
  };
  const tourPlanningClasses = () => {
    const teachers = [
      { id:"tour-lexi", name:"Ms. Lexi", schools:["Primrose Rockwall","Primrose North Rockwall","Primrose Rowlett","Highview Learning Center"], classes:[["Tots",7,20,31,"either"],["2s",5,25,35,"tap"],["Preschool",9,36,47,"ballet"],["Pre-K",8,48,59,"either"]] },
      { id:"tour-taylor", name:"Ms. Taylor", schools:["Celebree Plano Los Rios","Children's Lighthouse Rockwall","Kids Unlimited"], classes:[["Tots",4,19,29,"ballet"],["Young 2s",6,25,34,"either"],["Preschool",8,37,48,"tap"]] },
      { id:"tour-tiffany", name:"Ms. Tiffany", schools:["Children's Lighthouse Fate","Cotton Mill Rowlett","Primrose Wylie"], classes:[["2s",3,25,36,"either"],["Preschool",10,37,49,"ballet"],["Pre-K",7,49,60,"tap"]] },
      { id:"tour-erika", name:"Ms. Erika", schools:["Kiddie Academy Murphy","Oakhill Day School"], classes:[["Tots",5,18,28,"tap"],["2s",4,26,36,"either"],["Preschool",6,38,50,"ballet"]] },
      { id:"tour-combo-a", name:"Ms. Rowan", schools:["Tour Meadow School"], classes:[["Preschool",4,36,42,"ballet"]] },
      { id:"tour-combo-b", name:"Ms. Avery", schools:["Tour Willow School"], classes:[["Preschool",5,38,44,"ballet"]] }
    ];
    let sequence=0;
    return teachers.flatMap((teacher)=>teacher.schools.flatMap((school,schoolIndex)=>teacher.classes
      .filter((_,classIndex)=>teacher.id!=="tour-lexi"||schoolIndex<3||classIndex<2)
      .map(([name,count,minAge,maxAge,requirement],classIndex)=>{
        sequence+=1;
        const ages=Array.from({length:count},(_,studentIndex)=>Math.round(minAge+((maxAge-minAge)*studentIndex/Math.max(1,count-1))));
        const students=ages.map((age,studentIndex)=>({id:`tour-student-${sequence}-${studentIndex}`,firstName:`Dancer ${studentIndex+1}`,lastName:school.split(" ")[0],birthdate:tourBirthdateForMonths(age,studentIndex),status:"enrolled",relatedDancerName:""}));
        return {id:`tour-class-${sequence}`,source:{},name,school,teacherId:teacher.id,teacher:teacher.name,teacherColor:teacherColor(teacher.name),requirement,level:classIndex+1,count,students,related:[],minAge,maxAge,avgAge:ages.reduce((sum,age)=>sum+age,0)/ages.length,ageData:ages.length,day:["Monday","Tuesday","Wednesday","Thursday"][schoolIndex%4],time:`${15+classIndex}:30`};
      })));
  };
  const tourPlannerClasses = () => {
    const examples=tourPlanningClasses(),teacherIds=new Map(examples.map((item)=>[String(item.teacher||"").trim().toLowerCase(),item.teacherId]));
    const additions=activeRosterClasses().filter((item)=>String(item.id||"").startsWith("roster-")).flatMap(planningClassRecords).map((item)=>{const teacherId=teacherIds.get(String(item.teacher||"").trim().toLowerCase());return teacherId?{...item,teacherId}:item;});
    return [...examples,...additions.filter((item)=>!examples.some((example)=>example.id===item.id))];
  };
  const ageSpread = (classes) => {
    const ages = classes.flatMap((item) => item.students.filter((student)=>!isNoRecital(student)).map((student) => monthsOld(student.birthdate)).filter(Number.isFinite));
    return ages.length ? Math.max(...ages) - Math.min(...ages) : null;
  };
  const compatibleRequirement = (a,b) => a === b || a === "either" || b === "either";
  const pairScore = (a,b, cross = false) => {
    if (schoolKey(a.school) === schoolKey(b.school)) return -100;
    if (!compatibleRequirement(a.requirement,b.requirement)) return -100;
    const spread = ageSpread([a,b]);
    const levelGap = Math.abs(a.level-b.level);
    let score = 45 + (a.requirement === b.requirement ? 18 : 7) + (a.teacherId === b.teacherId ? 18 : -8);
    if (spread == null) score += 4; else if (spread <= 12) score += 24; else if (spread <= 18) score += 12; else if (spread <= 24) score += 2; else score -= 35;
    score += levelGap === 0 ? 12 : levelGap === 1 ? 4 : -18;
    if (cross && Math.max(a.maxAge || 999,b.maxAge || 999) > 42) score -= 45;
    return score;
  };
  const groupScore = (group, candidate) => Math.min(...group.classes.map((item) => pairScore(item,candidate))) + Math.min(group.classes.length,3) * 3;
  const bestCombineSets = (classes) => {
    const remaining = [...classes].sort((a,b) => a.count-b.count);
    const sets = [];
    while (remaining.length) {
      let best = [];
      const limit = 1 << Math.min(remaining.length, 12);
      for (let mask=1; mask<limit; mask+=1) {
        const subset = remaining.filter((_,index) => mask & (1<<index));
        const total = subset.reduce((sum,item)=>sum+item.count,0);
        if (total > STAGE_CAP) continue;
        if (hasSchoolConflict(subset)) continue;
        const spread = ageSpread(subset);
        if (spread != null && spread > 18) continue;
        if (subset.length > best.length || (subset.length === best.length && total > best.reduce((sum,item)=>sum+item.count,0))) best = subset;
      }
      if (!best.length) best = [remaining[0]];
      sets.push(best);
      best.forEach((item) => remaining.splice(remaining.indexOf(item),1));
    }
    return sets;
  };
  const qualityFor = (classes) => {
    const spread = ageSpread(classes);
    const score = classes.length < 2 ? 0 : Math.min(...classes.slice(1).map((item) => pairScore(classes[0],item)));
    return score >= 88 && (spread == null || spread <= 12) ? "strong" : score >= 68 ? "good" : "possible";
  };
  const analysisFor = (classes, crossTeacher = false) => {
    const spread = ageSpread(classes);
    const teachers = [...new Set(classes.map((item)=>item.teacher))];
    const total = classes.reduce((sum,item)=>sum+item.count,0);
    return {
      dancerTotal: total, ageSpread: spread, teachers,
      reasons: [
        teachers.length === 1 ? "Same teacher" : `${teachers.length} teachers involved`,
        spread == null ? "Some birthdates still needed" : `All known ages span ${spread} month${spread===1?"":"s"}`,
        `Compatible ${classes[0]?.requirement || "recital"} requirement`,
        total <= STAGE_CAP ? `${total} dancers fits the 12-dancer stage cap` : `${total} dancers requires separate stage groups`,
        crossTeacher ? "Young-class choreography can be standardized" : "Reduces unique choreography"
      ]
    };
  };
  const generatedGroups = (classes) => {
    const groups = [];
    const byTeacher = new Map();
    classes.forEach((item) => { if (!byTeacher.has(item.teacherId)) byTeacher.set(item.teacherId,[]); byTeacher.get(item.teacherId).push(item); });
    byTeacher.forEach((teacherClasses) => {
      teacherClasses.sort((a,b)=>(a.avgAge??999)-(b.avgAge??999)||a.requirement.localeCompare(b.requirement));
      teacherClasses.forEach((candidate) => {
        const options = groups.filter((group)=>!group.crossTeacher && group.teacherIds[0]===candidate.teacherId && compatibleRequirement(group.requirement,candidate.requirement));
        const best = options.map((group)=>({group,score:groupScore(group,candidate)})).sort((a,b)=>b.score-a.score)[0];
        if (best && best.score >= 57) best.group.classes.push(candidate);
        else groups.push({ id:crypto.randomUUID(), name:"", requirement:candidate.requirement, relationship:"separate", quality:"possible", decision:"suggested", owner:"lead_teacher", teacherIds:[candidate.teacherId], crossTeacher:false, classes:[candidate], stageSets:[], analysis:{} });
      });
    });
    groups.forEach((group,index) => {
      group.stageSets = bestCombineSets(group.classes);
      group.relationship = group.classes.length === 1 ? "separate" : group.stageSets.length === 1 ? "combine" : "share";
      group.quality = qualityFor(group.classes);
      group.analysis = analysisFor(group.classes);
      group.name = `${group.classes[0]?.teacher || "Teacher"} · ${title(group.requirement)} Routine ${index+1}`;
    });
    return groups;
  };
  const comboSetKey = (classes) => classes.map(item=>String(item.id)).sort().join("||");
  const comboSetFor = (item) => state.groups.filter(group=>!group.crossTeacher&&group.decision!=="rejected").flatMap(group=>group.stageSets).find(set=>set.some(member=>member.id===item.id)) || [item];
  const comboSetIsOpen = (classes) => state.comboOpenSets[comboSetKey(classes)] === true;
  const seedTourComboExample = () => {
    if (document.body.dataset.tourMode !== "true") return;
    for (const group of state.groups) {
      for (const set of group.stageSets) {
        if (set.length !== 1 || !set[0].teacherId.startsWith("tour-combo-")) continue;
        const key = comboSetKey(set);
        if (!Object.hasOwn(state.comboOpenSets, key)) state.comboOpenSets[key] = true;
      }
    }
  };
  const comboOpenToggle = (item,combined) => {
    const members=comboSetFor(item),key=comboSetKey(members);
    return `<span class="stage-combo-open ${combined?"is-combined":"is-single"}"><label class="stage-combo-switch"><span>Open for Combo</span><input type="checkbox" role="switch" data-stage-combo-open="${esc(key)}" aria-label="Open for Combo: ${esc(members.map(member=>member.name).join(" + "))}" ${comboSetIsOpen(members)?"checked":""}><i aria-hidden="true"></i></label>${comboSetIsOpen(members)?`<button type="button" class="stage-combo-eye" data-stage-combo-inspect="${esc(key)}" data-dt-action-icon="view" aria-label="View All Combo Matches for ${esc(members.map(member=>member.name).join(" + "))}" title="View All Combo Matches"></button>`:""}</span>`;
  };
  const rankedComboCandidates = (source) => {
    const sourceIds=new Set(source.map(item=>item.id)),groups=state.groups.filter(group=>!group.crossTeacher&&group.decision!=="rejected"),seen=new Set();
    const committed=new Set(state.groups.filter(group=>group.crossTeacher&&(group.showsLinked||["approved","locked"].includes(group.decision))).flatMap(group=>group.classes.map(item=>item.id)));
    return groups.flatMap(group=>group.stageSets).filter(set=>{
      const key=comboSetKey(set);if(!set.length||seen.has(key)||set.some(item=>sourceIds.has(item.id))||!comboSetIsOpen(set))return false;seen.add(key);return true;
    }).map(members=>{
      const all=[...source,...members],total=all.reduce((sum,item)=>sum+item.count,0),spread=ageSpread(all),reasons=[];
      if(total>STAGE_CAP)reasons.push(`${total} dancers exceeds the ${STAGE_CAP}-dancer limit`);
      if(spread==null)reasons.push("Birthdates are needed to check the age range");else if(spread>18)reasons.push(`${spread}-month age range exceeds 18 months`);
      if(all.some(item=>committed.has(item.id)))reasons.push("Already approved or linked to another combination");
      if(isRejectedMatch(all))reasons.push("This match was previously rejected");
      const sourceGroup=groups.find(group=>group.classes.some(item=>sourceIds.has(item.id)));
      if(sourceGroup&&members.some(item=>sourceGroup.classes.some(existing=>existing.id===item.id)))reasons.push("Already assigned to the same routine");
      return {members,total,spread,compatible:reasons.length===0,reasons};
    }).filter(candidate=>candidate.total<=STAGE_CAP).sort((a,b)=>Number(b.compatible)-Number(a.compatible)||a.reasons.length-b.reasons.length||(a.spread??Infinity)-(b.spread??Infinity)||a.total-b.total||comboSetKey(a.members).localeCompare(comboSetKey(b.members)));
  };
  const comboDancerDetails = (members) => members.map(item=>{
    const dancers=(item.students||[]).filter(student=>!isNoRecital(student));
    return `<details class="stage-combo-dancers"><summary>Dancers · ${esc(item.name)} <span>${dancers.length}</span></summary><div>${dancers.map(student=>`<article><span class="stage-board-dancer-photo">${student.photo?`<img src="${esc(student.photo)}" alt="">`:esc(boardDancerInitials(student))}</span><strong>${esc(fullName(student))}</strong><small>${Number.isFinite(monthsOld(student.birthdate))?ageLabel(monthsOld(student.birthdate)):"Age Needed"}</small></article>`).join("")||'<p>No dancers available.</p>'}</div></details>`;
  }).join("");
  const selectInspectedCombo = async (sourceKey,candidateKey) => {
    const sets=state.groups.filter(group=>!group.crossTeacher&&group.decision!=="rejected").flatMap(group=>group.stageSets),source=sets.find(set=>comboSetKey(set)===sourceKey);
    if(!source||!comboSetIsOpen(source))return {error:"This class is no longer open for combinations."};
    const candidate=rankedComboCandidates(source).find(row=>comboSetKey(row.members)===candidateKey);
    if(!candidate?.compatible)return {error:"This option is no longer compatible. Reopen the list to see current matches."};
    const members=[...source,...candidate.members],key=comboSetKey(members),suggestion=crossTeacherSuggestions(state.classes,state.groups).find(group=>comboSetKey(group.classes)===key);
    if(!suggestion)return {error:"This match could not be created. Please refresh the match list."};
    const before=state.groups,selected={...suggestion,id:crypto.randomUUID(),decision:"approved",showsLinked:false,requirement:majorityRecitalRequirement(members,suggestion.requirement)};
    rememberPlannerState();state.groups=[...state.groups.filter(group=>!(group.crossTeacher&&group.decision==="suggested"&&comboSetKey(group.classes)===key)),selected];
    if(!await savePlannerWorkspace()){state.groups=before;state.history.pop();return {error:"Your selection could not be saved. Please try again."};}
    rebuildCrossTeacherSuggestions();return {selected};
  };
  const openComboInspector = (key) => {
    const source=state.groups.filter(group=>!group.crossTeacher).flatMap(group=>group.stageSets).find(set=>comboSetKey(set)===key);
    if(!source||!comboSetIsOpen(source))return;
    document.querySelector(".stage-combo-inspector")?.remove();
    const candidates=rankedComboCandidates(source),dialog=document.createElement("dialog");
    dialog.className="stage-combo-inspector";dialog.setAttribute("aria-labelledby","stage-combo-inspector-title");
    dialog.innerHTML=`<header><div><h3 id="stage-combo-inspector-title">Open Combo Matches</h3><p>${source.map(item=>`${esc(item.teacher)} · ${esc(item.school)} · ${esc(item.name)}`).join("<br>")}</p><small>${candidates.filter(item=>item.compatible).length} compatible · ${candidates.length} open options</small>${comboDancerDetails(source)}</div><button class="secondary" type="button" data-stage-combo-inspector-close aria-label="Close Combo Matches">×</button></header><p>Compatible options appear first, ranked by the closest combined age range. Combined groups stay together.</p><div class="stage-combo-candidates">${candidates.length?candidates.map((candidate,index)=>`<article class="${candidate.compatible?"is-compatible":"is-review"}"><header><strong>${index+1}. ${candidate.members.map(item=>esc(item.name)).join(" + ")}</strong><span>${candidate.compatible?"Compatible Match":"Not Currently Compatible"}</span></header><p>${candidate.members.map(item=>`${esc(item.teacher)} · ${esc(item.school)} · ${item.count} dancers`).join("<br>")}</p><div class="stage-combo-match-facts"><span>${candidate.total} Total Dancers</span><span>${candidate.spread==null?"Age Range Unknown":`${candidate.spread} Month Age Range`}</span></div>${comboDancerDetails(candidate.members)}${candidate.reasons.length?`<ul>${candidate.reasons.map(reason=>`<li>${esc(reason)}</li>`).join("")}</ul>`:""}${candidate.compatible?`<div class="stage-combo-select-actions"><button class="primary" type="button" data-stage-combo-select="${esc(comboSetKey(candidate.members))}">Select This Match</button></div>`:""}</article>`).join(""):'<p>No other classes are marked Open for Combo yet.</p>'}</div>`;
    dialog.addEventListener("click",async event=>{
      const button=event.target.closest("[data-stage-combo-select]");if(!button)return;
      const buttons=[...dialog.querySelectorAll("[data-stage-combo-select]")];buttons.forEach(control=>control.disabled=true);
      const result=await selectInspectedCombo(key,button.dataset.stageComboSelect);
      if(result.error){buttons.forEach(control=>control.disabled=false);let status=dialog.querySelector("[data-combo-selection-status]");if(!status){status=document.createElement("p");status.dataset.comboSelectionStatus="";status.setAttribute("role","alert");dialog.prepend(status);}status.textContent=result.error;return;}
      dialog.close();state.section="matching";state.view="teacher";state.filters={teacher:"",school:"",requirement:""};state.notice="Match selected and saved. Review Link Shows to place the teacher shows in the same recital.";render();
      [...(root()?.querySelectorAll("[data-stage-group]")||[])].find(card=>card.dataset.stageGroup===result.selected.id)?.scrollIntoView({block:"center"});
    });
    document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.querySelector("[data-stage-combo-inspector-close]").addEventListener("click",()=>dialog.close());dialog.showModal();
  };
  const matchRejectionKey = (classes) => classes.map(item=>`${item.id}:${item.requirement}`).sort().join("||");
  const isRejectedMatch = (classes) => state.rejectedMatches.includes(matchRejectionKey(classes));
  const crossTeacherSuggestions = (classes,internalGroups) => {
    const internal=internalGroups.filter((group)=>!group.crossTeacher&&group.decision!=="rejected"),groupFor=(classId)=>internal.find((group)=>group.classes.some((item)=>item.id===classId)),showFor=(item)=>state.schoolShows[`${item.teacherId}::${item.school}`]||state.showPlan?.classShow?.[item.id],routineIds=(teacherId,show)=>new Set(internal.filter((group)=>group.classes.some((item)=>item.teacherId===teacherId&&showFor(item)===show)).map((group)=>group.id));
    const availableIds=new Set(classes.map(item=>item.id));
    const eligible=internal.flatMap(group=>group.stageSets.filter(set=>set.length&&comboSetIsOpen(set)&&set.every(item=>availableIds.has(item.id)&&item.count>0)&&new Set(set.map(item=>item.teacherId)).size===1).map(set=>{
      const ages=set.flatMap(item=>[item.minAge,item.maxAge]).filter(Number.isFinite);
      return {...set[0],members:set,count:set.reduce((sum,item)=>sum+item.count,0),minAge:ages.length?Math.min(...ages):null,maxAge:ages.length?Math.max(...ages):null,avgAge:ages.length?ages.reduce((sum,age)=>sum+age,0)/ages.length:null};
    })).sort((a,b)=>(a.avgAge??999)-(b.avgAge??999));
    const suggestions=[],seenRoutinePairs=new Set(),showKeysForGroup=(group)=>new Set(group.classes.map((candidate)=>{const show=showFor(candidate);return show?`${candidate.teacherId}::${show}`:"";}).filter(Boolean));
    eligible.forEach((seed,index)=>eligible.slice(index+1).forEach((item)=>{
      if(seed.count+item.count>STAGE_CAP||isRejectedMatch([...seed.members,...item.members]))return;
      const spread=ageSpread([seed,item]);if(spread==null||spread>18)return;
      const seedGroup=groupFor(seed.id),itemGroup=groupFor(item.id),routinePairKey=[comboSetKey(seed.members),comboSetKey(item.members)].sort().join("::");if(seedGroup.id===itemGroup.id||seenRoutinePairs.has(routinePairKey))return;
      const seedShow=showFor(seed),itemShow=showFor(item),seedRoutines=routineIds(seed.teacherId,seedShow),itemRoutines=routineIds(item.teacherId,itemShow),projected=new Set([...seedRoutines,...itemRoutines]).size-1;
      seenRoutinePairs.add(routinePairKey);
      const sourceRoutineUses=[showKeysForGroup(seedGroup).size,showKeysForGroup(itemGroup).size],resultingShowUses=new Set([...showKeysForGroup(seedGroup),...showKeysForGroup(itemGroup)]).size,targetFourPriority=resultingShowUses===4?2:resultingShowUses<4?1:0,best=[...seed.members,...item.members],base=analysisFor(best,true);base.reasons=[...(resultingShowUses===4?[`Combining these routines completes one routine used across 4 teacher shows without duplicating it on a teacher show`]:[`The combined routine would be used across ${resultingShowUses} teacher shows without duplicating it on a teacher show`]),...base.reasons,projected<12?`Their teacher shows currently total ${projected} unique routines, leaving room for another teacher show`:`Their teacher shows total ${projected} unique routines`];
      const teacherShowMatchKey=[[seed.teacherId,seedShow],[item.teacherId,itemShow]].map((entry)=>entry.join("::")).sort().join("||");
      suggestions.push({id:`cross-${seed.id}-${item.id}`,name:`${seed.teacher} + ${item.teacher} · ${title(seed.requirement===item.requirement?seed.requirement:"Undecided")} Combine`,requirement:seed.requirement===item.requirement?seed.requirement:"either",relationship:"combine",quality:qualityFor(best),decision:"suggested",owner:"shared",teacherIds:[seed.teacherId,item.teacherId],crossTeacher:true,classes:best,stageSets:[best],projectedRoutineTotal:projected,resultingShowUses,sourceRoutineUses,targetFourPriority,teacherShows:best.map(member=>showFor(member)),teacherShowMatchKey,analysis:base});
    }));
    const matchCounts=suggestions.reduce((counts,suggestion)=>counts.set(suggestion.teacherShowMatchKey,(counts.get(suggestion.teacherShowMatchKey)||0)+1),new Map());
    suggestions.forEach((suggestion)=>{suggestion.priorityMatchCount=matchCounts.get(suggestion.teacherShowMatchKey)||1;if(suggestion.priorityMatchCount>1)suggestion.analysis.reasons=[`${suggestion.priorityMatchCount} routines can combine between these two teacher shows — priority match`,...suggestion.analysis.reasons];});
    return suggestions.sort((a,b)=>(b.targetFourPriority-a.targetFourPriority)||(Math.abs(4-a.resultingShowUses)-Math.abs(4-b.resultingShowUses))||(b.priorityMatchCount-a.priorityMatchCount)||(a.projectedRoutineTotal-b.projectedRoutineTotal)||((ageSpread(a.classes)??0)-(ageSpread(b.classes)??0)));
  };
  const rebuildCrossTeacherSuggestions = () => {
    const internal=state.groups.filter((group)=>!group.crossTeacher),fixed=state.groups.filter((group)=>group.crossTeacher&&group.decision!=="rejected"&&(group.decision!=="suggested"||group.showsLinked)),reserved=new Set(fixed.filter(group=>group.showsLinked||["approved","locked"].includes(group.decision)).flatMap((group)=>group.classes.map((item)=>item.id))),suggestions=crossTeacherSuggestions(state.classes.filter((item)=>!reserved.has(item.id)),internal);

    state.groups=[...internal,...fixed,...suggestions.filter(group=>!isRejectedMatch(group.classes))];
  };
  const snapshot = (item) => ({ planningClassId:item.id, sourceClassId:item.sourceClassId||item.id, recitalGroupId:item.recitalGroupId||null, name:item.name, school:item.school, teacher:item.teacher, count:item.count, minAge:item.minAge, maxAge:item.maxAge, requirement:item.requirement });
  const loadPersisted = async () => {
    if (!window.dtSupabase || !["admin","director"].includes(window.dtCurrentProfile?.role || "")) return [];
    const { data, error } = await window.dtSupabase.from("recital_routine_groups").select("*,recital_routine_group_classes(*)").eq("season",SEASON).neq("decision_state","rejected");
    if (error) throw error;
    return (data||[]).map((row)=>{
      const links=row.recital_routine_group_classes||[];
      const linkedClasses=links.map((link)=>state.classes.find((item)=>item.id===String(link.class_snapshot?.planningClassId||"")||(String(item.sourceClassId||item.id)===String(link.dance_class_id)&&String(item.recitalGroupId||"")===String(link.recital_performance_group_id||"")))).filter(Boolean);
      const stageKeys=[...new Set(links.map((link)=>link.stage_group_key||link.dance_class_id))];
      return { id:row.id,name:row.name,requirement:row.recital_requirement,relationship:row.relationship_type,quality:row.match_quality,decision:row.decision_state,owner:row.routine_owner_type,teacherIds:[...new Set(linkedClasses.map((item)=>item.teacherId))],crossTeacher:row.cross_teacher,classes:linkedClasses,stageSets:stageKeys.map((key)=>links.filter((link)=>(link.stage_group_key||link.dance_class_id)===key).map((link)=>linkedClasses.find((item)=>item.id===String(link.class_snapshot?.planningClassId||link.dance_class_id))).filter(Boolean)),theme:row.analysis?.theme||"",manualCombination:Boolean(row.analysis?.manualCombination),analysis:row.analysis||analysisFor(linkedClasses),songId:row.analysis?.songId||"",songTitle:row.analysis?.songTitle||"",links};
    }).filter((group)=>group.classes.length);
  };
  const persistGroup = async (group) => {
    if (document.body.dataset.tourMode==="true" || !window.dtSupabase || String(group.id).startsWith("cross-") && group.decision==="suggested") return;
    const payload={ id:group.id,season:SEASON,name:group.name,recital_requirement:group.requirement,relationship_type:group.relationship,match_quality:group.quality,decision_state:group.decision,routine_owner_type:group.owner,cross_teacher:group.crossTeacher,analysis:{...group.analysis,manualCombination:Boolean(group.manualCombination),theme:group.theme||"",songId:group.songId||null,songTitle:group.songTitle||null},created_by:window.dtCurrentProfile?.id||null };
    const { error }=await window.dtSupabase.from("recital_routine_groups").upsert(payload);
    if(error){ console.error(error); state.notice="That recital decision could not be saved."; return; }
    await window.dtSupabase.from("recital_routine_group_classes").delete().eq("group_id",group.id);
    const links=group.stageSets.flatMap((set,setIndex)=>set.map((item)=>({group_id:group.id,dance_class_id:item.sourceClassId||item.id,recital_performance_group_id:item.recitalGroupId||null,stage_group_key:`${group.id}-${setIndex+1}`,show_number:group.showAssignments?.[item.id]||null,class_snapshot:snapshot(item)})));
    if(links.length){const result=await window.dtSupabase.from("recital_routine_group_classes").insert(links);if(result.error)console.error(result.error);}
  };
  const mergePlans = (generated,persisted) => {
    const persistedClassIds=new Set(persisted.flatMap((group)=>group.classes.map((item)=>item.id)));
    return [...persisted,...generated.map((group)=>({...group,classes:group.classes.filter((item)=>!persistedClassIds.has(item.id))})).filter((group)=>group.classes.length)];
  };
  const enforceUniqueRoutinePerSchool = (groups) => groups.flatMap((group) => {
    if (group.manualCombination || !hasSchoolConflict(group.classes)) return [group];
    const buckets = [];
    group.classes.forEach((item) => {
      const bucket = buckets.find((candidate) => !candidate.some((existing) => schoolKey(existing.school) === schoolKey(item.school)));
      if (bucket) bucket.push(item); else buckets.push([item]);
    });
    return buckets.map((classes,index) => {
      const stageSets = group.relationship === "separate" ? classes.map((item) => [item]) : bestCombineSets(classes);
      return {
        ...group,
        id: index === 0 ? group.id : crypto.randomUUID(),
        name: index === 0 ? group.name : `${group.name} · Separate Routine ${index+1}`,
        decision: group.decision === "suggested" ? "suggested" : "modified",
        teacherIds: [...new Set(classes.map((item) => item.teacherId))],
        crossTeacher: new Set(classes.map((item) => item.teacherId)).size > 1,
        classes,
        stageSets,
        relationship: classes.length === 1 ? "separate" : stageSets.length === 1 ? "combine" : "share",
        quality: qualityFor(classes),
        analysis: analysisFor(classes, new Set(classes.map((item) => item.teacherId)).size > 1),
        schoolRuleAdjusted: true
      };
    });
  });
  const enforceStageCapacity = (groups) => groups.map((group) => {
    const total = group.classes.reduce((sum, item) => sum + item.count, 0);
    if (group.manualCombination || group.relationship !== "combine" || total <= STAGE_CAP) return group;
    return {
      ...group,
      relationship: "share",
      stageSets: bestCombineSets(group.classes),
      decision: group.decision === "suggested" ? "suggested" : "modified",
      analysis: analysisFor(group.classes, group.crossTeacher)
    };
  });
  const teacherLoad = () => {
    const map=new Map();
    state.classes.forEach((item)=>{if(!map.has(item.teacherId))map.set(item.teacherId,{id:item.teacherId,name:item.teacher,classes:0,groups:new Set()});map.get(item.teacherId).classes+=1;});
    state.groups.filter((group)=>group.decision!=="rejected").forEach((group)=>group.teacherIds.forEach((id)=>map.get(id)?.groups.add(group.id)));
    return [...map.values()].map((item)=>({...item,routines:item.groups.size,status:item.groups.size<3?"Under Preferred Range":item.groups.size<=7?"Within Preferred Range":"Above Preferred Range"})).sort((a,b)=>a.name.localeCompare(b.name));
  };
  const boardAgeStatus = (classes) => {
    const spread=ageSpread(classes);
    if(spread==null)return {tone:"review",label:"Birthdates needed"};
    if(spread<=12)return {tone:"strong",label:"Strong Match"};
    if(spread<=18)return {tone:"review",label:`${spread} Month Gap`};
    return {tone:"wide",label:`${spread} Month Gap`};
  };
  const boardClassCard = (item, draggable = false, combinedAges = null, showCombinedAge = false, combineControl = "") => {
    const dancers=state.teacherPortal?[...item.students].sort((left,right)=>Number(isBoy(right))-Number(isBoy(left))):item.students;
    return `<article class="stage-board-class" data-stage-board-class="${esc(item.id)}" ${draggable?`draggable="true" title="Drag to Another Routine Row"`:""}>
    ${combineControl}
    ${showCombinedAge&&combinedAges?`<span class="stage-combined-age"><b>Age: ${ageLabel(combinedAges.min)} – ${ageLabel(combinedAges.max)}</b><em>${combinedAges.total} Total Dancers</em></span>`:""}
    ${combinedAges?(showCombinedAge?comboOpenToggle(item,true):""):comboOpenToggle(item,false)}
    ${state.showPlan?.classShow?.[item.id]&&state.showPlan.classShow[item.id]!==showForSchool(item.school)?`<span class="stage-class-show-badge" style="--class-show-color:${esc(state.showColors[state.showPlan.classShow[item.id]])}">Show ${state.showPlan.classShow[item.id]} · Separate</span>`:""}
    <div><strong>${esc(item.name)}${item.students.some((student)=>!isNoRecital(student)&&isBoy(student))?`<i class="stage-boy-bubble" title="Boy in This Class" aria-label="Boy in This Class">B</i>`:""}</strong><span>${item.count} dancer${item.count===1?"":"s"}</span></div>
    <small>${item.ageData?`${ageLabel(item.minAge)}–${ageLabel(item.maxAge)}`:"Birthdates needed"}</small>
    <span class="stage-board-style is-${esc(item.requirement)}">${item.requirement==="either"?"Undecided":title(item.requirement)}</span>
    <details class="stage-board-dancers"><summary>Dancers <span>${item.count}</span></summary><div>${dancers.map((student)=>{const age=monthsOld(student.birthdate),noRecital=isNoRecital(student),boy=state.teacherPortal&&isBoy(student);return `<article class="${noRecital?"is-no-recital":""} ${boy?"is-boy":""}"><span class="stage-board-dancer-photo ${noRecital?"stage-dancer-no-recital":""}">${noRecital?"×":student.photo?`<img src="${esc(student.photo)}" alt="">`:esc(boardDancerInitials(student))}</span><strong>${esc(boardDancerName(student))}</strong><small>${noRecital?"No Recital":Number.isFinite(age)?ageLabel(age):"Age needed"}</small></article>`;}).join("")}</div></details>
  </article>`;
  };
  const boardSlotCards = (matches,combinedSet,combinedPosition) => {
    const sameSchoolCombined=combinedSet&&matches.length>1&&matches.every(item=>combinedSet.some(member=>member.id===item.id));
    const ages=combinedSet?combinedAgeSummary(combinedSet):null;
    if(sameSchoolCombined)return `<div class="stage-same-school-combined" style="--combined-class-count:${matches.length}">${matches.map((item,index)=>`<div class="stage-same-school-member">${boardClassCard(item,true,ages,index===matches.length-1)}${boardCombineNotice(state.groups.find(group=>group.classes.some(member=>member.id===item.id)),item)}</div>`).join("")}</div>`;
    return matches.map(item=>`${boardClassCard(item,true,ages,combinedPosition==="is-combined-end")}${boardCombineNotice(state.groups.find(group=>group.classes.some(member=>member.id===item.id)),item)}`).join("");
  };
  const combinedAgeSummary = (classes) => {
    const ages=classes.flatMap((item)=>item.students.filter((student)=>!isNoRecital(student)).map((student)=>monthsOld(student.birthdate)).filter(Number.isFinite));
    return ages.length?{min:Math.min(...ages),max:Math.max(...ages),avg:ages.reduce((sum,age)=>sum+age,0)/ages.length,total:classes.reduce((sum,item)=>sum+item.count,0)}:null;
  };
  const recitalPlaylistSongs = () => {
    const playlists=typeof musicLibraryState!=="undefined"&&Array.isArray(musicLibraryState.playlists)?musicLibraryState.playlists:(window.DT_TEACHER_MUSIC_DATA?.playlists||[]);
    const recital=playlists.filter((playlist)=>String(playlist.name||playlist.title||"").toLowerCase().includes("recital"));
    const songs=recital.flatMap((playlist)=>typeof musicPlaylistTracks==="function"?musicPlaylistTracks(playlist):(playlist.tracks||playlist.songs||[]));
    return [...new Map(songs.map((song)=>[String(song.id||song.track_id||song.title),{id:String(song.id||song.track_id||song.title),title:song.title||song.name||"Untitled Song"}])).values()].sort((a,b)=>a.title.localeCompare(b.title));
  };
  const songTeacherWithAllShows = (songId,currentTeacherId) => {
    const usage=new Map();
    state.groups.filter((group)=>String(group.songId||"")===String(songId)).forEach((group)=>group.classes.forEach((item)=>{if(!usage.has(item.teacherId))usage.set(item.teacherId,new Set());const show=showForSchool(item.school);if(show)usage.get(item.teacherId).add(show);}));
    const owner=[...usage.entries()].find(([teacherId,shows])=>teacherId!==currentTeacherId&&shows.size>=4);
    return owner?teacherName(owner[0]):"";
  };
  const combinedSchoolPairs = (routines) => routines.flatMap((group)=>group.stageSets.filter((set)=>set.length>1).flatMap((set)=>set.flatMap((item,index)=>set.slice(index+1).map((other)=>[item.school,other.school]))));
  const orderedBoardSchools = (schools,routines) => {
    const pairs=combinedSchoolPairs(routines), adjacency=new Map(schools.map((school)=>[school,new Set()]));
    pairs.forEach(([left,right])=>{adjacency.get(left)?.add(right);adjacency.get(right)?.add(left);});
    const ordered=[],remaining=new Set(schools);
    while(remaining.size){const start=[...remaining].sort((a,b)=>(adjacency.get(b)?.size||0)-(adjacency.get(a)?.size||0)||a.localeCompare(b))[0];const queue=[start];while(queue.length){const school=queue.shift();if(!remaining.has(school))continue;remaining.delete(school);ordered.push(school);[...(adjacency.get(school)||[])].sort().forEach((next)=>{if(remaining.has(next))queue.push(next);});}}
    return ordered.map((school,index)=>({school,index,show:showForSchool(school)||99})).sort((a,b)=>a.show-b.show||a.index-b.index).map((item)=>item.school);
  };
  const stageShowKey = (item) => {
    const show=state.showPlan?.classShow?.[item.id]||state.schoolShows[`${item.teacherId}::${item.school}`];
    return show?`${item.teacherId}::${show}`:`unassigned::${item.id}`;
  };
  const sharesAssignedRecital = (left,right) => {
    const leftShow=state.showPlan?.classShow?.[left.id]||state.schoolShows[`${left.teacherId}::${left.school}`],rightShow=state.showPlan?.classShow?.[right.id]||state.schoolShows[`${right.teacherId}::${right.school}`];
    if(!leftShow||!rightShow)return false;
    return Object.values(state.recitalTeacherShows||{}).some(selected=>Number(selected[left.teacherId])===Number(leftShow)&&Number(selected[right.teacherId])===Number(rightShow));
  };
  const combineOptionsFor = (group,item) => group.classes.filter((candidate)=>candidate.id!==item.id&&stageShowKey(candidate)===stageShowKey(item)&&sharesAssignedRecital(item,candidate));
  const schoolPairKey = (left,right) => [left,right].map((value)=>schoolKey(value)).sort().join("::");
  const confirmedSchoolPairKeys = () => new Set(combinedSchoolPairs(state.groups).map(([left,right])=>schoolPairKey(left,right)));
  const isConfirmedSchoolPair = (left,right) => confirmedSchoolPairKeys().has(schoolPairKey(left,right));
  const boardCombineNotice = (group,item) => {
    const options=combineOptionsFor(group,item).sort((left,right)=>Number(isConfirmedSchoolPair(item.school,right.school))-Number(isConfirmedSchoolPair(item.school,left.school))||item.count+left.count-(item.count+right.count));
    if(options.length)return "";
    const blocked=group.classes.find((candidate)=>candidate.id!==item.id&&isConfirmedSchoolPair(item.school,candidate.school)&&!group.stageSets.some((set)=>set.length>1&&set.some((member)=>member.id===item.id)&&set.some((member)=>member.id===candidate.id)));
    if(!blocked)return "";
    const total=item.count+blocked.count,spread=ageSpread([item,blocked]),reason=total>STAGE_CAP?"More than 12 dancers.":!compatibleRequirement(item.requirement,blocked.requirement)?"Ballet and tap requirements conflict.":spread>18?"Age range is more than 18 months.":"These classes cannot combine.";
    return `<div class="stage-combine-warning is-blocked"><b aria-hidden="true">!</b><span><strong>Same Show Conflict</strong><small>${esc(reason)} Move one class to another routine.</small></span></div>`;
  };
  const showForSchool = (school) => {
    if(!state.showPlan)return null;
    const remembered=state.schoolShows[`${state.boardTeacher}::${school}`];if(remembered)return remembered;
    const shows=state.classes.filter((item)=>item.school===school&&(!state.boardTeacher||item.teacherId===state.boardTeacher)).map((item)=>state.showPlan.classShow[item.id]).filter(Boolean);
    return shows.length&&new Set(shows).size===1?shows[0]:null;
  };
  const boardSchoolColor = (school,schools,routines) => {
    const show=showForSchool(school);if(show)return state.showColors[show];
    const pairs=combinedSchoolPairs(routines),connected=new Set([school]);let changed=true;
    while(changed){changed=false;pairs.forEach(([left,right])=>{if(connected.has(left)&&!connected.has(right)){connected.add(right);changed=true;}if(connected.has(right)&&!connected.has(left)){connected.add(left);changed=true;}});}
    if(connected.size<2)return "#eadfd9";
    const palette=["#dba9a1","#b8c8aa","#e3bd74","#aebfd3","#c8afd8","#89c3b0"];
    const anchor=[...connected].sort()[0],index=Math.max(0,schools.slice().sort().indexOf(anchor));return palette[index%palette.length];
  };
  const boardShowBands = (schools) => {
    const bands=[];
    schools.forEach((school,index)=>{const show=showForSchool(school),key=show?`show-${show}`:"unassigned",previous=bands.at(-1);if(previous?.key===key)previous.span+=1;else bands.push({key,show,start:index+2,span:1});});
    return bands;
  };
  const boardShowBandsMarkup = (schools) => {const pending=state.pendingShows[state.boardTeacher];return `<div class="stage-show-bands" style="grid-template-columns:180px repeat(${schools.length},minmax(225px,1fr))"><div class="stage-show-band-corner"><span>Shows</span>${pending?`<em class="stage-pending-show" draggable="true" data-stage-unplaced-show="${pending}" style="--show-color:${esc(state.showColors[pending])}" title="Drag Show ${pending} onto a school">Show ${pending}</em>`:""}<button type="button" data-stage-add-show aria-label="Add the Next Teacher Show" title="Add the Next Teacher Show">＋</button></div>${boardShowBands(schools).map((band)=>{const color=band.show?state.showColors[band.show]:"#74646b";return `<div class="stage-show-band ${band.show?"":"is-unassigned"}" data-stage-show-band="${band.show||""}" data-stage-band-start="${band.start-2}" data-stage-band-span="${band.span}" style="grid-column:${band.start}/span ${band.span};--show-color:${esc(color)}">${band.show?`<i class="stage-show-resizer is-start" data-stage-show-resize="start" aria-label="Resize Show ${band.show} from the left"></i>`:""}<span>${band.show?`Show ${band.show}`:"Planning Pool"}</span><strong>${band.span} School${band.span===1?"":"s"}</strong>${band.show?`<i class="stage-show-resizer is-end" data-stage-show-resize="end" aria-label="Resize Show ${band.show} from the right"></i>`:""}</div>`;}).join("")}</div>`;};
  const linkedCombinedSchools = (school) => {
    const linked=new Set([school]),pairs=combinedSchoolPairs(state.groups.filter((group)=>group.decision!=="rejected"&&!group.crossTeacher&&group.classes.some((item)=>item.teacherId===state.boardTeacher)));let changed=true;while(changed){changed=false;pairs.forEach(([left,right])=>{if(linked.has(left)&&!linked.has(right)){linked.add(right);changed=true;}if(linked.has(right)&&!linked.has(left)){linked.add(left);changed=true;}});}return [...linked];
  };
  const setSchoolShow = (school,show) => {
    if(!state.showPlan)return;const schools=linkedCombinedSchools(school);
    schools.forEach((linkedSchool)=>{const key=`${state.boardTeacher}::${linkedSchool}`;if(show)state.schoolShows[key]=show;else delete state.schoolShows[key];});
    state.classes.filter((item)=>schools.includes(item.school)&&(!state.boardTeacher||item.teacherId===state.boardTeacher)).forEach((item)=>{if(show)state.showPlan.classShow[item.id]=show;else delete state.showPlan.classShow[item.id];});
    state.groups.forEach((group)=>group.classes.filter((item)=>schools.includes(item.school)&&(!state.boardTeacher||item.teacherId===state.boardTeacher)).forEach((item)=>{group.showAssignments=group.showAssignments||{};if(show)group.showAssignments[item.id]=show;else delete group.showAssignments[item.id];}));
  };
  const setClassShow = (classId,show) => {
    if(!state.showPlan)return;const item=state.classes.find((candidate)=>candidate.id===classId);if(!item)return;const key=`${item.teacherId}::${item.school}`;if(!state.schoolShows[key]){const current=showForSchool(item.school);if(current)state.schoolShows[key]=current;}if(show)state.showPlan.classShow[classId]=show;else delete state.showPlan.classShow[classId];state.groups.forEach((group)=>{if(!group.classes.some((candidate)=>candidate.id===classId))return;group.showAssignments=group.showAssignments||{};if(show)group.showAssignments[classId]=show;else delete group.showAssignments[classId];});
  };
  const siblingSplitFor = (classIds,targetShow) => {
    const moving=new Set(classIds);return siblingComponents().find(([left,right])=>{if(!moving.has(left)&&!moving.has(right))return false;const other=moving.has(left)?right:left;if(moving.has(other))return false;const otherClass=state.classes.find((item)=>item.id===other),otherShow=state.showPlan?.classShow?.[other]||showForSchool(otherClass?.school);return otherShow&&otherShow!==targetShow;});
  };
  const normalizeCombinedShowAssignments = (routines) => {
    routines.filter(group=>!group.crossTeacher).forEach(group=>{
      group.stageSets=group.stageSets.flatMap(set=>{
        const buckets=new Map();set.forEach(item=>{const key=stageShowKey(item);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(item);});
        return [...buckets.values()].flatMap(members=>members.reduce((sum,item)=>sum+item.count,0)>STAGE_CAP?members.map(item=>[item]):[members]);
      });
    });
  };
  const teacherPlanningBoard = () => {
    const loads=teacherLoad();
    if(!loads.length)return `<div class="stage-empty"><h4>No active recital classes yet.</h4><p>The board will populate from Classes & Rosters.</p></div>`;
    if(!state.boardTeacher||!loads.some((item)=>item.id===state.boardTeacher))state.boardTeacher=loads[0].id;
    const load=loads.find((item)=>item.id===state.boardTeacher);
    const classes=state.classes.filter((item)=>item.teacherId===state.boardTeacher).sort((a,b)=>(a.avgAge??999)-(b.avgAge??999)||a.name.localeCompare(b.name,undefined,{numeric:true}));
    const routines=state.groups.filter((group)=>group.decision!=="rejected"&&(group.classes.some((item)=>item.teacherId===state.boardTeacher)||group.emptyForTeacher===state.boardTeacher)&&!group.crossTeacher);
    // Rendering the planning board must not move classes after a show has been locked.
    normalizeCombinedShowAssignments(routines);
    const schools=orderedBoardSchools([...new Set(classes.map((item)=>item.school))],routines);
    const recitalSongs=recitalPlaylistSongs();
    return `<section class="stage-teacher-board ${state.fullscreen?"is-workspace-fullscreen":""}" data-stage-teacher-planning-board>${state.fullscreen?`<button type="button" class="stage-fullscreen-close" data-stage-exit-fullscreen aria-label="Exit Fullscreen Planning View">×</button>`:""}
      <nav class="stage-teacher-tabs" aria-label="Teacher Planning Boards">${loads.map((item)=>{const color=state.classes.find((candidate)=>candidate.teacherId===item.id)?.teacherColor||teacherColor(item.name);return `<button type="button" data-stage-board-teacher="${esc(item.id)}" aria-pressed="${item.id===state.boardTeacher}" style="--teacher-tab-color:${esc(color)}">${esc(item.name)}<small>${item.routines} routine${item.routines===1?"":"s"}</small></button>`;}).join("")}</nav>
      <header class="stage-board-header" style="--stage-teacher-color:${esc(classes[0]?.teacherColor||"#dba9a1")}"><div class="stage-board-primary-controls"><button type="button" class="stage-fullscreen-open" data-stage-enter-fullscreen>Fullscreen</button><button class="stage-undo-button" data-stage-undo ${state.history.length&&!state.recitalSaving?"":"disabled"}>← Undo</button><button class="stage-save-button is-${state.saveStatus||"idle"}" data-stage-save-work ${state.saveStatus==="saving"||state.recitalSaving?"disabled":""}>${state.saveStatus==="saving"?"Saving…":state.saveStatus==="saved"?"✓ Saved":state.saveStatus==="error"?"Save Failed":"Save Work"}</button></div><div class="stage-board-teacher-title"><h4>${esc(load.name)}</h4><p>${schools.length} School${schools.length===1?"":"s"} · ${classes.length} Planning Class${classes.length===1?"":"es"}</p><strong class="stage-board-dance-total">${classes.length} classes → ${routines.length} dances</strong></div><div class="stage-show-color-key stage-board-header-controls">${Object.keys(state.showColors).map(Number).sort((a,b)=>a-b).map((number)=>`<label style="--show-color:${esc(state.showColors[number])}"><span>Show ${number}</span><input type="color" value="${esc(state.showColors[number])}" data-stage-show-color="${number}" aria-label="Change Show ${number} color"></label>`).join("")}</div><p class="stage-layer-help stage-board-show-help">These Show 1–4 labels belong only to ${esc(load.name)}. They do not match another teacher's show numbers.</p></header>
      <section class="stage-routine-board"><header><div><h4>Routine Rows</h4><p>Suggestions populate automatically. Drag a class vertically to change its routine.</p></div></header>${routines.length?`<div class="stage-routine-matrix" style="--stage-school-count:${schools.length};--stage-matrix-width:calc(180px + ${schools.length} * 225px)">${boardShowBandsMarkup(schools)}<div class="stage-routine-column-heads" style="grid-template-columns:180px repeat(${schools.length},minmax(225px,1fr))"><div class="stage-routine-corner"><span>Routine</span><button type="button" data-stage-add-routine aria-label="Add Another Routine Row" title="Add Another Routine Row">＋</button></div>${schools.map((school)=>{const show=showForSchool(school),color=boardSchoolColor(school,schools,routines);return `<div data-stage-school-header="${esc(school)}" style="--school-color:${esc(color)}"><strong>${esc(school)}</strong><select data-stage-school-show="${esc(school)}" aria-label="Choose a show for ${esc(school)}"><option value="" ${show?"":"selected"}>Planning Pool</option>${[1,2,3,4,5].map((number)=>`<option value="${number}" ${show===number?"selected":""}>Show ${number}</option>`).join("")}</select></div>`;}).join("")}</div><div class="stage-routine-rows">${routines.map((group,index)=>{const teacherClasses=group.classes.filter((item)=>item.teacherId===state.boardTeacher);const status=boardAgeStatus(teacherClasses),showCount=new Set(teacherClasses.map((item)=>showForSchool(item.school)).filter(Boolean)).size;const combinedIds=new Set(group.stageSets.filter((set)=>set.length>1).flatMap((set)=>set.map((item)=>item.id)));return `<article class="stage-routine-row" data-stage-group="${esc(group.id)}"><div class="stage-routine-name"><select class="stage-routine-song" data-stage-routine-theme aria-label="Choose a Theme for Routine ${index+1}"><option value="">Routine ${index+1} · Select Theme</option>${routineThemes.map((theme)=>`<option value="${esc(theme)}" ${group.theme===theme?"selected":""}>${esc(theme)}</option>`).join("")}</select><small>${esc(title(group.requirement==="either"?"Undecided":group.requirement))} · ${teacherClasses.length>1?"Replicate":"Own Routine"}</small><span class="stage-board-age ${status.tone}">${status.tone==="strong"?`✓ ${esc(status.label)}`:`⚠ ${esc(status.label)}`}</span><small>Using ${showCount} ${showCount===1?"Time":"Times"}</small><button type="button" class="stage-remove-routine" data-stage-remove-routine="${esc(group.id)}" aria-label="Remove Routine ${index+1}" title="Remove Routine">−</button></div><div class="stage-routine-slots" style="grid-template-columns:repeat(${schools.length},minmax(225px,1fr))">${schools.map((school)=>{const matches=teacherClasses.filter((item)=>item.school===school),color=boardSchoolColor(school,schools,routines),combinedSet=group.stageSets.find((set)=>set.length>1&&matches[0]&&set.some((member)=>member.id===matches[0].id)),combinedIndexes=(combinedSet||[]).map((member)=>schools.indexOf(member.school)).sort((a,b)=>a-b),schoolIndex=schools.indexOf(school),combinedPosition=!combinedSet?"":schoolIndex===combinedIndexes[0]?"is-combined-start":schoolIndex===combinedIndexes.at(-1)?"is-combined-end":"is-combined-middle";return `<div class="stage-routine-slot ${combinedIds.has(matches[0]?.id)?`is-combined ${combinedPosition}`:""}" data-stage-drop-group="${esc(group.id)}" style="--school-color:${esc(color)};--pair-color:${esc(color)}"><small>${esc(school)}</small>${matches.length?boardSlotCards(matches,combinedSet,combinedPosition):`<span class="stage-routine-empty">Drop class here</span>`}</div>`;}).join("")}</div></article>`;}).join("")}</div></div>`:`<div class="stage-empty"><h4>No routine rows yet.</h4><p>Recalculate suggestions to create a starting plan.</p><button type="button" data-stage-add-routine>＋ Add Routine</button></div>`}</section>
      <div class="big-stage-note"><strong>Interactive preview:</strong> The board preserves the detailed matcher while you test dragging, stage combinations, school pairing, and show colors.</div>
    </section>`;
  };
  const filteredGroups = () => state.groups.filter((group) => (
    (!state.filters.teacher || group.classes.some((item) => item.teacherId === state.filters.teacher))
    && (!state.filters.school || group.classes.some((item) => item.school === state.filters.school))
    && (!state.filters.requirement || group.requirement === state.filters.requirement)
  ));
  const filterMarkup = () => {
    const teacherOptions = [...new Map(state.classes.map((item) => [item.teacherId,item.teacher])).entries()].sort((a,b) => a[1].localeCompare(b[1]));
    const schoolOptions = [...new Set(state.classes.map((item) => item.school))].sort();
    return `<div class="stage-match-filters">
      <label>Teacher<select data-stage-filter="teacher"><option value="">All Teachers</option>${teacherOptions.map(([id,name])=>`<option value="${esc(id)}" ${state.filters.teacher===id?"selected":""}>${esc(name)}</option>`).join("")}</select></label>
      <label>School<select data-stage-filter="school"><option value="">All Schools</option>${schoolOptions.map((school)=>`<option value="${esc(school)}" ${state.filters.school===school?"selected":""}>${esc(school)}</option>`).join("")}</select></label>
      <label>Routine Need<select data-stage-filter="requirement"><option value="">All Routine Needs</option>${["ballet","tap","either"].map((value)=>`<option value="${value}" ${state.filters.requirement===value?"selected":""}>${title(value)}</option>`).join("")}</select></label>
      <div class="stage-filter-actions"><span>${filteredGroups().filter((group)=>group.crossTeacher).length} match${filteredGroups().filter((group)=>group.crossTeacher).length===1?"":"es"}</span><button class="secondary" type="button" data-stage-clear-filters>Clear Filters</button></div>
    </div>`;
  };
  const crossTeacherShowComparison = (group) => {
    if(!group.crossTeacher)return "";
    return `<div class="stage-cross-show-comparison">${group.classes.map((match,index)=>{const show=group.teacherShows?.[index]||state.schoolShows[`${match.teacherId}::${match.school}`]||state.showPlan?.classShow?.[match.id]||null,teacherRoutines=state.groups.filter((candidate)=>!candidate.crossTeacher&&candidate.decision!=="rejected"&&candidate.classes.some((item)=>item.teacherId===match.teacherId)),routines=teacherRoutines.filter((candidate)=>candidate.classes.some((item)=>item.teacherId===match.teacherId&&(state.schoolShows[`${item.teacherId}::${item.school}`]||state.showPlan?.classShow?.[item.id])===show)).sort((a,b)=>Number(b.classes.some((item)=>item.id===match.id))-Number(a.classes.some((item)=>item.id===match.id)));return `<section><header><strong>${esc(match.teacher)}</strong><span>${show?`Show ${show}`:"Planning Pool"} · ${routines.length} routine${routines.length===1?"":"s"}</span></header><div>${routines.length?routines.map((routine)=>{const proposed=routine.classes.some((item)=>item.id===match.id),uses=group.sourceRoutineUses||[],completesRoutineUse=proposed&&uses.length===2&&Math.min(...uses)===1&&Math.max(...uses)===3&&uses[index]===1,routineNumber=teacherRoutines.indexOf(routine)+1,showClasses=routine.classes.filter((item)=>item.teacherId===match.teacherId&&(state.schoolShows[`${item.teacherId}::${item.school}`]||state.showPlan?.classShow?.[item.id])===show),classLabel=showClasses.map((item)=>`${item.school} - ${item.name}`).join(" + ")||`${match.school} - ${match.name}`,type=routine.requirement==="either"?"Undecided":title(routine.requirement);return `<p class="${proposed?"is-proposed":""} ${completesRoutineUse?"completes-routine-use":""}"><span><b>Routine ${routineNumber}:</b> ${esc(classLabel)}${proposed?`<em>Proposed match</em>`:""}${completesRoutineUse?`<em class="stage-completes-use">* Completes Routine Use</em>`:""}</span><small class="stage-comparison-type is-${esc(routine.requirement)}">${esc(type)}</small></p>`;}).join(""):`<p class="is-proposed"><span><b>Routine 1:</b> ${esc(match.school)} - ${esc(match.name)}<em>Proposed match</em></span><small class="stage-comparison-type is-${esc(match.requirement)}">${esc(match.requirement==="either"?"Undecided":title(match.requirement))}</small></p>`}</div></section>`;}).join("")}</div>`;
  };
  const crossTeacherProposedCards = (group) => `<section class="stage-proposed-classes"><h6>Proposed Combined Classes</h6><div>${group.classes.map((item)=>{const matchedRoutine=state.groups.find((candidate)=>!candidate.crossTeacher&&candidate.decision!=="rejected"&&candidate.classes.some((member)=>member.id===item.id)),requirement=matchedRoutine?.requirement||item.requirement;return `<article style="--proposed-teacher-color:${esc(item.teacherColor||teacherColor(item.teacher))}"><header><span><small>${esc(item.teacher)}</small><strong>${esc(item.school)} · ${esc(item.name)}</strong></span><span>${item.count} dancer${item.count===1?"":"s"}</span></header><div class="stage-proposed-meta"><b>${item.ageData?`${ageLabel(item.minAge)} – ${ageLabel(item.maxAge)}`:"Birthdates needed"}</b><i class="stage-comparison-type is-${esc(requirement)}">${esc(requirement==="either"?"Undecided":title(requirement))}</i></div><div class="stage-proposed-students">${item.students.map((student)=>{const age=monthsOld(student.birthdate),noRecital=isNoRecital(student);return `<div class="${noRecital?"is-no-recital":""}"><span class="${noRecital?"stage-dancer-no-recital":""}">${noRecital?"×":student.photo?`<img src="${esc(student.photo)}" alt="">`:esc(boardDancerInitials(student))}</span><strong>${esc(boardDancerName(student))}</strong><small>${noRecital?"No Recital":Number.isFinite(age)?ageLabel(age):"Age needed"}</small></div>`;}).join("")}</div></article>`;}).join("")}</div></section>`;
  const groupCard = (group) => {
    const total=group.classes.reduce((sum,item)=>sum+item.count,0), spread=ageSpread(group.classes);
    const canCombine=total<=STAGE_CAP;
    const relationLabel=group.relationship==="combine"?(group.crossTeacher?"Cross-Teacher Combine Suggested":"Combine Suggested"):group.relationship==="share"?"Share Choreography":"Keep Separate";
    const cardColor=group.crossTeacher?"":group.classes[0]?.teacherColor||"#dba9a1";
    const crossTeachers=[...new Set(group.classes.map((item)=>item.teacher))];
    return `<article class="stage-match-card ${group.crossTeacher?"cross-teacher":""} ${group.showsLinked?"shows-linked":""}" data-stage-group="${esc(group.id)}" ${cardColor?`style="--stage-teacher-color:${esc(cardColor)}"`:""}>
      ${group.crossTeacher?`<div class="stage-match-head stage-cross-match-head"><div class="stage-cross-title-row"><span class="stage-status ${group.quality}">${esc(title(group.quality))} Match</span><strong>Compatible Combo</strong><span class="stage-decision ${group.decision}">${esc(title(group.decision))}</span></div><h5>${crossTeachers.map(esc).join(" + ")}</h5><p>${total} Combined Dancer${total===1?"":"s"}${spread==null?"":` · ${spread} Month Age Span`}</p></div>`:`<div class="stage-match-head"><div><span class="stage-status ${group.quality}">${esc(title(group.quality))} Match</span><h5>${esc(group.name)}</h5><p>${esc(relationLabel)} · ${total} dancer${total===1?"":"s"}${spread==null?"":` · ${spread}-month age span`}</p></div><span class="stage-decision ${group.decision}">${esc(title(group.decision))}</span></div>`}
      ${group.crossTeacher?`${crossTeacherProposedCards(group)}${crossTeacherShowComparison(group)}`:`<div class="stage-class-list">${group.classes.map((item)=>`<div class="stage-class-row"><span><strong>${esc(item.school)} · ${esc(item.name)}</strong><small>${esc(item.teacher)} · ${item.count} dancers · ${item.ageData?`${ageLabel(item.minAge)} – ${ageLabel(item.maxAge)}`:`Birthdates needed`}</small></span><span>${esc(title(item.requirement))}</span></div>`).join("")}</div>`}
      ${group.crossTeacher?"":`<div class="stage-reasons">${(group.analysis.reasons||[]).map((reason)=>`<span>✓ ${esc(reason)}</span>`).join("")}</div>`}
      ${group.stageSets.length>1?`<div class="stage-combine-plan"><strong>Efficient Stage Plan</strong>${group.stageSets.map((set,index)=>`<span>Number ${index+1}: ${set.map((item)=>esc(item.school)).join(" + ")} · ${set.reduce((sum,item)=>sum+item.count,0)} dancers</span>`).join("")}</div>`:""}
      <div class="stage-card-actions ${group.crossTeacher?"stage-cross-actions":""}"><label>How will the classes perform?<select data-stage-relation><option value="combine" ${group.relationship==="combine"?"selected":""} ${canCombine?"":"disabled"}>Together on stage${canCombine?"":" — Over 12"}</option><option value="share" ${group.relationship==="share"?"selected":""}>Separately, using the same dance</option><option value="separate" ${group.relationship==="separate"?"selected":""}>Separately, with different dances</option></select></label>${group.crossTeacher?`<div class="stage-cross-action-row"><button class="primary" data-stage-approve>${group.decision==="approved"?"Approved ✓":"Approve"}</button>${group.decision==="suggested"?`<button class="secondary" type="button" data-stage-reject-match>Reject Match</button>`:""}${group.relationship==="combine"?`<label class="stage-link-shows-check"><input type="checkbox" data-stage-link-shows-choice ${group.showsLinked?"checked":""}> Link Shows</label>`:""}</div>`:`<button class="primary" data-stage-approve>${group.decision==="approved"?"Approved ✓":"Approve"}</button><button class="secondary" data-stage-lock>${group.decision==="locked"?"Locked 🔒":"Lock"}</button><button class="secondary" data-stage-reject>Keep Separate</button>`}</div>
    </article>`;
  };
  const teacherView = () => { const groups=filteredGroups().filter((group)=>group.crossTeacher&&!(group.decision==="approved"&&group.relationship==="separate")); return `<section class="stage-cross-section"><h4>Compatible Combos</h4><p><strong>Combine compatible teacher shows while keeping ages, dance style, dancer counts, and routine totals balanced.</strong></p>${groups.length?`<div class="stage-match-grid stage-cross-match-grid">${groups.map(groupCard).join("")}</div>`:`<div class="stage-empty"><h4>No compatible combos fit yet.</h4><p>Switch on Open for Combo on the Planning Board for the classes or combined groups you want to match. Suggestions still follow age, dance style, dancer count, and show limits.</p></div>`}</section>`; };
  const schoolView = () => {
    const visible=filteredGroups();const schools=[...new Set(state.classes.map((item)=>item.school))].filter((school)=>!state.filters.school||school===state.filters.school).sort();
    return `<div class="stage-school-grid">${schools.map((school)=>{const classes=state.classes.filter((item)=>item.school===school&&(!state.filters.teacher||item.teacherId===state.filters.teacher));const groups=visible.filter((group)=>group.classes.some((item)=>item.school===school));if(!classes.length||!groups.length)return "";const shows=[...new Set(groups.flatMap((group)=>Object.values(group.showAssignments||{})))].filter(Boolean);const siblingCount=classes.flatMap((item)=>item.related).length;return `<article class="stage-school-card"><h5>${esc(school)}</h5><p>${classes.length} classes · ${classes.reduce((sum,item)=>sum+item.count,0)} dancers</p><div>${classes.map((item)=>`<span>${esc(item.name)} · ${esc(item.teacher)} · ${item.count}</span>`).join("")}</div><small>${groups.length} routine group${groups.length===1?"":"s"} · ${siblingCount} sibling link${siblingCount===1?"":"s"}${shows.length?` · Proposed Show ${shows.join(", ")}`:""}</small></article>`;}).join("")}</div>`;
  };
  const routineView = () => `<div class="stage-match-grid">${filteredGroups().sort((a,b)=>b.classes.length-a.classes.length).map(groupCard).join("")}</div>`;
  const siblingComponents = () => {
    const byName=new Map();state.classes.forEach((item)=>item.students.forEach((student)=>byName.set(fullName(student).toLowerCase(),item)));
    const edges=[];state.classes.forEach((item)=>item.students.forEach((student)=>String(student.relatedDancerName||"").split(" • ").map((name)=>name.trim().toLowerCase()).filter(Boolean).forEach((name)=>{const other=byName.get(name);if(other&&other.id!==item.id)edges.push([item.id,other.id]);})));
    return edges;
  };
  const sameShowRoutineConflicts = () => {
    const pairKeys=confirmedSchoolPairKeys(),conflicts=[];
    state.groups.filter((group)=>group.decision!=="rejected").forEach((group)=>group.classes.forEach((item,index)=>group.classes.slice(index+1).forEach((other)=>{
      if(!pairKeys.has(schoolPairKey(item.school,other.school)))return;
      const combined=group.stageSets.some((set)=>set.length>1&&set.some((member)=>member.id===item.id)&&set.some((member)=>member.id===other.id));
      if(!combined)conflicts.push({group,item,other});
    })));
    return conflicts;
  };
  const buildShows = (save=false) => {
    const routineConflicts=sameShowRoutineConflicts();
    const shows=[1,2,3,4,5].map((number)=>({number,units:[],dancers:0,schools:new Set(),teachers:new Set(),styles:{ballet:0,tap:0,either:0}}));
    const priorClassShow={...(state.showPlan?.classShow||{})},classShow={},schoolShow=new Map(),siblingEdges=siblingComponents(),linkedRecitals=new Map(),linkByTeacherShow=new Map();
    state.groups.filter((group)=>group.crossTeacher&&group.showsLinked).forEach((group)=>{const keys=group.classes.map((item,index)=>{const show=group.teacherShows?.[index]||state.schoolShows[`${item.teacherId}::${item.school}`]||priorClassShow[item.id];return show?`${item.teacherId}::${show}`:"";}).filter(Boolean),pairKey=keys.slice().sort().join("||");if(keys.length>1)keys.forEach((key)=>linkByTeacherShow.set(key,pairKey));});
    const groups=state.groups.filter((group)=>group.decision!=="rejected"&&(!group.crossTeacher||group.decision!=="suggested"));
    groups.sort((a,b)=>b.classes.reduce((s,x)=>s+x.count,0)-a.classes.reduce((s,x)=>s+x.count,0));
    groups.forEach((group)=>group.stageSets.forEach((set,setIndex)=>{
      const schools=[...new Set(set.map((item)=>item.school))];
      const linkedKeys=set.map((item)=>{const show=state.schoolShows[`${item.teacherId}::${item.school}`]||priorClassShow[item.id];return show?linkByTeacherShow.get(`${item.teacherId}::${show}`):null;}).filter(Boolean),forced=[...new Set([...schools.map((school)=>schoolShow.get(school)),...set.flatMap((item)=>siblingEdges.filter((edge)=>edge.includes(item.id)).flatMap((edge)=>edge.map((id)=>classShow[id]))),...linkedKeys.map((key)=>linkedRecitals.get(key))].filter(Boolean))];
      const candidates=forced.length===1?shows.filter((show)=>show.number===forced[0]):shows;
      const sameRoutineShows=new Set(group.stageSets.slice(0,setIndex).flatMap((prior)=>prior.map((item)=>classShow[item.id])).filter(Boolean));
      const chosen=[...candidates].sort((a,b)=>(sameRoutineShows.has(a.number)-sameRoutineShows.has(b.number))||(a.dancers-b.dancers)||(a.units.length-b.units.length))[0];
      linkedKeys.forEach((key)=>linkedRecitals.set(key,chosen.number));const dancers=set.reduce((sum,item)=>sum+item.count,0);chosen.units.push({group,set});chosen.dancers+=dancers;chosen.styles[group.requirement]=(chosen.styles[group.requirement]||0)+1;set.forEach((item)=>{classShow[item.id]=chosen.number;chosen.schools.add(item.school);chosen.teachers.add(item.teacher);if(!schoolShow.has(item.school))schoolShow.set(item.school,chosen.number);});
    }));
    state.groups.forEach((group)=>{group.showAssignments={};group.classes.forEach((item)=>{group.showAssignments[item.id]=classShow[item.id];});});
    state.showPlan={shows,classShow};state.notice=routineConflicts.length?`Five provisional shows are visible. Resolve ${routineConflicts.length} same-show conflict${routineConflicts.length===1?"":"s"} before final approval.`:"Five provisional shows built after routine grouping. Review warnings before approval.";
    if(save)state.groups.filter((group)=>["approved","modified","locked"].includes(group.decision)).forEach(persistGroup);
  };
  const teacherShowForItem = (item) => state.schoolShows[`${item.teacherId}::${item.school}`]||state.showPlan?.classShow?.[item.id]||null;
  const ensureRecitalAssignments = () => {
    let changed=false;
    teacherLoad().forEach((teacher)=>{
      const alreadyAssigned=Object.values(state.recitalTeacherShows).some((assignments)=>Number(assignments?.[teacher.id])>0);
      if(alreadyAssigned)return;
      const available=[...new Set(state.classes.filter((item)=>item.teacherId===teacher.id).map(teacherShowForItem).filter(Boolean).map(Number))].sort((a,b)=>a-b);
      available.slice(0,5).forEach((show,index)=>{const recital=["A","B","C","D","E"][index];state.recitalTeacherShows[recital]=state.recitalTeacherShows[recital]||{};state.recitalTeacherShows[recital][teacher.id]=show;changed=true;});
    });
    return changed;
  };
  const linkedTeacherShowsFor = (teacherId,show) => state.groups.filter((group)=>group.crossTeacher&&group.showsLinked).flatMap((group)=>group.classes.flatMap((item,index)=>{const itemShow=group.teacherShows?.[index]||teacherShowForItem(item);if(item.teacherId!==teacherId||Number(itemShow)!==Number(show))return [];return group.classes.map((other,otherIndex)=>({teacherId:other.teacherId,show:Number(group.teacherShows?.[otherIndex]||teacherShowForItem(other))})).filter((entry)=>entry.teacherId!==teacherId&&entry.show);}));
  const plannerRoutineNumber = (group,teacherId) => state.groups.filter((candidate)=>!candidate.crossTeacher&&candidate.decision!=="rejected"&&candidate.classes.some((item)=>item.teacherId===teacherId)).indexOf(group)+1;
  const routineIdentity = (group) => group.songId?`song:${group.songId}`:group.theme?`theme:${String(group.theme).trim().toLowerCase()}`:`routine:${group.id}`;
  const routineRepeatsInShow = (group,units) => units.filter(unit=>routineIdentity(unit.group)===routineIdentity(group)).reduce((count,unit)=>{
    const ids=new Set(unit.classes.map(item=>item.id));
    const stageCount=(unit.group.stageSets||[]).filter(set=>set.some(item=>ids.has(item.id))).length;
    return count+Math.max(1,stageCount);
  },0)>1;
  const plannerRoutineLabel = (group,classes) => {
    if(group.theme)return group.theme;
    const assignedSong=group.songTitle||recitalPlaylistSongs().find((song)=>String(song.id)===String(group.songId||""))?.title;
    if(assignedSong)return assignedSong;
    if(group.crossTeacher){
      const memberIds=new Set(classes.map(item=>item.id));
      const sources=state.groups.filter(candidate=>!candidate.crossTeacher&&candidate.decision!=="rejected"&&candidate.classes.some(item=>memberIds.has(item.id)));
      const labels=[...new Set(sources.map(candidate=>plannerRoutineLabel(candidate,candidate.classes.filter(item=>memberIds.has(item.id)))))];
      return labels.length?labels.join(" + "):"Routine Not Assigned";
    }
    const teacherId=classes[0]?.teacherId;
    const number=plannerRoutineNumber(group,teacherId);
    return number>0?`Routine ${number}`:"Routine";
  };
  const recitalUnits = (recital,teacherId="") => {
    const selected=state.recitalTeacherShows[recital]||{};
    const units=state.groups.filter((group)=>!group.crossTeacher&&group.decision!=="rejected").map((group)=>{const classes=group.classes.filter((item)=>(!teacherId||item.teacherId===teacherId)&&Number(selected[item.teacherId])===Number(teacherShowForItem(item)));return classes.length?{group,classes}:null;}).filter(Boolean);
    if (teacherId) return units;
    state.groups.filter((group)=>group.crossTeacher&&group.showsLinked&&group.decision!=="rejected").forEach((linked)=>{const linkedSelected=linked.classes.every((item,index)=>Number(selected[item.teacherId])===Number(linked.teacherShows?.[index]||teacherShowForItem(item)));if(!linkedSelected)return;const sourceUnits=units.filter((unit)=>linked.classes.some((match)=>unit.group.classes.some((item)=>item.id===match.id)));if(!sourceUnits.length)return;const insertAt=Math.min(...sourceUnits.map((unit)=>units.indexOf(unit))),classes=[...new Map(sourceUnits.flatMap((unit)=>unit.classes).map((item)=>[item.id,item])).values()],teachers=[...new Set(classes.map((item)=>item.teacher))],decidedRequirements=[...new Set(sourceUnits.map((unit)=>unit.group.requirement).filter((requirement)=>requirement&&requirement!=="either"))],resolvedRequirement=decidedRequirements.length===1?decidedRequirements[0]:linked.requirement,merged={...linked,requirement:resolvedRequirement,name:`${teachers.join(" + ")} · ${resolvedRequirement==="either"?"Undecided":title(resolvedRequirement)} Cross-Teacher Routine`,crossTeacher:true};sourceUnits.forEach((unit)=>units.splice(units.indexOf(unit),1));units.splice(insertAt,0,{group:merged,classes});});
    const order=state.productionPlans[recital]?.recitalRowOrder||[];
    return units.sort((a,b)=>{const ai=order.indexOf(a.group.id),bi=order.indexOf(b.group.id);return (ai<0?Infinity:ai)-(bi<0?Infinity:bi);});
  };
  const routineSources = (group,classes) => group.crossTeacher?state.groups.filter(candidate=>!candidate.crossTeacher&&candidate.decision!=="rejected"&&candidate.classes.some(item=>classes.some(member=>member.id===item.id))):[group];
  const routineHasAssignment = (group,classes) => Boolean(group.theme||group.songId||group.songTitle)||routineSources(group,classes).length>0&&routineSources(group,classes).every(item=>item.theme||item.songId||item.songTitle);
  const unusedRoutineThemes = (units) => {
    const used=new Set(units.flatMap(({group,classes})=>[group,...routineSources(group,classes)]).map(item=>String(item.theme||item.songTitle||recitalPlaylistSongs().find(song=>String(song.id)===String(item.songId||""))?.title||"").trim().toLowerCase()));
    return routineThemes.filter(theme=>!used.has(theme.toLowerCase()));
  };
  const openUnusedRoutineThemes = (index) => {
    const units=recitalUnits(state.activeRecital),unit=units[index];if(!unit||routineHasAssignment(unit.group,unit.classes))return;
    const themes=unusedRoutineThemes(units),dialog=document.createElement("dialog");dialog.className="stage-combo-inspector stage-unused-themes";
    dialog.innerHTML=`<header><h3>Unused Routine Themes</h3><button type="button" data-theme-close aria-label="Close">×</button></header><p>Not yet used in Recital ${esc(state.activeRecital)}. Select a theme to assign it to this routine wherever it is performed.</p><div class="stage-unused-theme-options">${themes.map(theme=>`<button type="button" data-unused-theme="${esc(theme)}">${esc(theme)}</button>`).join("")||"<p>All themes are already used in this recital.</p>"}</div><p role="alert" data-theme-error></p>`;
    document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.querySelector("[data-theme-close]").addEventListener("click",()=>dialog.close());
    dialog.addEventListener("click",async event=>{
      const button=event.target.closest("[data-unused-theme]");if(!button)return;
      const theme=button.dataset.unusedTheme;if(!unusedRoutineThemes(recitalUnits(state.activeRecital)).includes(theme))return;
      const targets=routineSources(unit.group,unit.classes).filter(group=>!group.theme&&!group.songId&&!group.songTitle),prior=targets.map(group=>({group,theme:group.theme,decision:group.decision}));
      dialog.querySelectorAll("[data-unused-theme]").forEach(item=>item.disabled=true);
      targets.forEach(group=>{group.theme=theme;if(group.decision==="suggested")group.decision="modified";});
      let saved=false;try{saved=await savePlannerWorkspace();}catch(_){}
      if(!saved){prior.forEach(item=>{item.group.theme=item.theme;item.group.decision=item.decision;});dialog.querySelector("[data-theme-error]").textContent="The theme could not be saved. Please try again.";dialog.querySelectorAll("[data-unused-theme]").forEach(item=>item.disabled=false);return;}
      dialog.close();state.notice=`${theme} assigned to the routine.`;render();
    });dialog.showModal();
  };
  const recitalCombineCandidates = (recital,sourceId) => {
    const units=recitalUnits(recital),source=units.find(unit=>unit.group.id===sourceId);if(!source)return [];
    const ids=new Set(source.classes.map(item=>item.id));
    return units.filter(unit=>unit.group.id!==sourceId&&!unit.classes.some(item=>ids.has(item.id))).map(unit=>({unit,total:[...source.classes,...unit.classes].reduce((sum,item)=>sum+item.count,0)})).filter(item=>item.total<=STAGE_CAP);
  };
  let recitalCombineSaving=false,recitalCombineMode=false;
  const recitalCombineSelection=new Set();
  const combineSelectedRecitalRows = async (recital,selectedIds,theme) => {
    if(recitalCombineSaving||!routineThemes.includes(theme))return {error:"Choose a routine theme."};
    const selected=[...new Set(selectedIds)],units=recitalUnits(recital).filter(unit=>selected.includes(unit.group.id));
    const classes=units.flatMap(unit=>unit.classes),ids=new Set(classes.map(item=>item.id)),before=state.groups,teacherIds=[...new Set(classes.map(item=>item.teacherId))];
    if(selected.length<2||units.length!==selected.length||ids.size!==classes.length||classes.reduce((sum,item)=>sum+item.count,0)>STAGE_CAP)return {error:"Select at least two rows in this recital with 12 or fewer total dancers."};
    const requirements=[...new Set(units.map(unit=>unit.group.requirement))];
    const combined={id:crypto.randomUUID(),name:theme,theme,requirement:majorityRecitalRequirement(classes,requirements.length===1?requirements[0]:"either"),relationship:"combine",quality:"manual",decision:"approved",owner:"shared",teacherIds,crossTeacher:true,showsLinked:true,manualCombination:true,classes,stageSets:[classes],teacherShows:classes.map(teacherShowForItem),showAssignments:Object.fromEntries(classes.map(item=>[item.id,teacherShowForItem(item)])),analysis:{reasons:["Combined manually within the same recital."]}};
    const previousPlan=state.productionPlans[recital],oldOrder=recitalUnits(recital).map(unit=>unit.group.id),rowOrder=[];
    oldOrder.forEach(id=>{if(selected.includes(id)){if(!rowOrder.includes(combined.id))rowOrder.push(combined.id);}else rowOrder.push(id);});
    recitalCombineSaving=true;
    state.productionPlans[recital]={...previousPlan,recitalRowOrder:rowOrder};
    // Reflect the recital combination in each teacher's routine rows in the same save.
    // Split only the selected classes out of replicated routines; other shows retain their plan.
    const boardGroups=before.filter(group=>!group.crossTeacher).map(group=>{
      const remaining=group.classes.filter(item=>!ids.has(item.id));
      return {...group,classes:remaining,stageSets:group.stageSets.map(set=>set.filter(item=>!ids.has(item.id))).filter(set=>set.length)};
    }).filter(group=>group.classes.length||group.emptyForTeacher);
    const teacherRows=teacherIds.map(teacherId=>{
      const members=classes.filter(item=>item.teacherId===teacherId),source=before.find(group=>!group.crossTeacher&&group.classes.some(item=>item.id===members[0].id));
      const rowId=boardGroups.some(group=>group.id===source.id)?crypto.randomUUID():source.id;
      return {...source,id:rowId,name:theme,theme,songId:"",songTitle:"",classes:members,stageSets:[members],teacherIds:[teacherId],crossTeacher:false,manualCombination:true,decision:"approved",requirement:combined.requirement,relationship:members.length>1?"combine":"separate",showAssignments:Object.fromEntries(members.map(item=>[item.id,teacherShowForItem(item)]))};
    });
    state.groups=[...boardGroups,...teacherRows,...before.filter(group=>group.crossTeacher&&!group.classes.some(item=>ids.has(item.id))),combined];
    let saved=false;try{saved=await savePlannerWorkspace();}catch(_){}finally{recitalCombineSaving=false;}
    if(!saved){state.groups=before;if(previousPlan)state.productionPlans[recital]=previousPlan;else delete state.productionPlans[recital];return {error:"The combination could not be saved. Please try again."};}
    return {combined};
  };
  const combineRecitalRows = (recital,sourceId,targetId,theme) => combineSelectedRecitalRows(recital,[sourceId,targetId],theme);
  const recitalOrderBadge = (group,index) => recitalCombineMode?`<button type="button" role="checkbox" aria-checked="${recitalCombineSelection.has(group.id)}" aria-label="Select Performance ${index+1} to Combine" data-recital-select="${esc(group.id)}" class="stage-order-selector is-${esc(group.requirement)} ${recitalCombineSelection.has(group.id)?"is-selected":""}">${index+1}${recitalCombineSelection.has(group.id)?`<i aria-hidden="true">✓</i>`:""}</button>`:`<span class="is-${esc(group.requirement)}" data-recital-order-handle tabindex="0" role="button" aria-label="Move Performance ${index+1}. Use Up or Down Arrow Keys." title="Drag to Reorder; Arrow Keys Move Up or Down">${index+1}</span>`;
  const separateRecitalClasses = async (recital,groupId,keeperId) => {
    if(recitalCombineSaving)return {error:"A recital change is already saving."};
    const unit=recitalUnits(recital).find(item=>item.group.id===groupId);
    if(!unit||unit.classes.length<2||!unit.classes.some(item=>item.id===keeperId))return {error:"Choose the class that keeps the assigned song."};
    const before=state.groups,previousPlan=state.productionPlans[recital],ids=new Set(unit.classes.map(item=>item.id));
    const sources=routineSources(unit.group,unit.classes),assignment=unit.group.theme||unit.group.songId||unit.group.songTitle?unit.group:sources.find(group=>group.classes.some(item=>item.id===keeperId))||unit.group;
    const remaining=before.filter(group=>!group.crossTeacher||!group.classes.some(item=>ids.has(item.id))).map(group=>{
      if(group.crossTeacher)return group;
      const classes=group.classes.filter(item=>!ids.has(item.id));
      return {...group,classes,stageSets:group.stageSets.map(set=>set.filter(item=>!ids.has(item.id))).filter(set=>set.length)};
    }).filter(group=>group.classes.length||group.emptyForTeacher);
    const rows=unit.classes.map(item=>{
      const source=sources.find(group=>group.classes.some(member=>member.id===item.id))||unit.group,keep=item.id===keeperId;
      return {...source,id:crypto.randomUUID(),name:keep?(assignment.theme||assignment.songTitle||source.name):`${item.teacher} · New Routine`,theme:keep?assignment.theme||"":"",songId:keep?assignment.songId||"":"",songTitle:keep?assignment.songTitle||"":"",classes:[item],stageSets:[[item]],teacherIds:[item.teacherId],crossTeacher:false,showsLinked:false,teacherShows:[],manualCombination:true,decision:"approved",relationship:"separate",showAssignments:{[item.id]:teacherShowForItem(item)}};
    });
    const order=recitalUnits(recital).flatMap(item=>item.group.id===groupId?rows.map(row=>row.id):[item.group.id]);
    recitalCombineSaving=true;state.groups=[...remaining,...rows];state.productionPlans[recital]={...previousPlan,recitalRowOrder:order};
    let saved=false;try{saved=await savePlannerWorkspace();}catch(_){}finally{recitalCombineSaving=false;}
    if(!saved){state.groups=before;if(previousPlan)state.productionPlans[recital]=previousPlan;else delete state.productionPlans[recital];return {error:"The separation could not be saved. Please try again."};}
    return {rows};
  };
  const openRecitalSeparation = (groupId) => {
    const recital=state.activeRecital,unit=recitalUnits(recital).find(item=>item.group.id===groupId);if(!unit||unit.classes.length<2)return;
    const dialog=document.createElement("dialog");dialog.className="stage-combo-inspector";
    dialog.innerHTML=`<header><h3>Separate These Classes?</h3><button type="button" data-separate-close aria-label="Close">×</button></header><p>Each class will become its own performance and planning-board routine. Choose which class keeps the assigned song and routine theme. The other classes will need a new assignment.</p>${comboDancerDetails(unit.classes)}<label>Class Keeping the Assigned Song<select data-separate-keeper>${unit.classes.map(item=>`<option value="${esc(item.id)}">${esc(item.teacher)} · ${esc(item.school)} · ${esc(item.name)}</option>`).join("")}</select></label><button type="button" class="primary" data-separate-confirm>Separate Classes</button><p role="alert" data-separate-error></p>`;
    document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.querySelector("[data-separate-close]").addEventListener("click",()=>{if(!recitalCombineSaving)dialog.close();});dialog.addEventListener("cancel",event=>{if(recitalCombineSaving)event.preventDefault();});
    dialog.addEventListener("click",async event=>{if(!event.target.closest("[data-separate-confirm]")||recitalCombineSaving)return;const keeper=dialog.querySelector("[data-separate-keeper]").value;dialog.querySelectorAll("button,select").forEach(item=>item.disabled=true);const result=await separateRecitalClasses(recital,groupId,keeper);if(result.error){dialog.querySelector("[data-separate-error]").textContent=result.error;dialog.querySelectorAll("button,select").forEach(item=>item.disabled=false);return;}dialog.close();state.notice="Classes separated. Teacher planning boards updated; only the chosen class keeps the song and theme.";render();});dialog.showModal();
  };
  const openRecitalCombine = () => {
    const recital=state.activeRecital,selected=[...recitalCombineSelection],units=recitalUnits(recital).filter(unit=>selected.includes(unit.group.id));if(units.length<2)return;
    const total=units.flatMap(unit=>unit.classes).reduce((sum,item)=>sum+item.count,0),available=unusedRoutineThemes(recitalUnits(recital).filter(unit=>!selected.includes(unit.group.id))),dialog=document.createElement("dialog");dialog.className="stage-combo-inspector stage-recital-combine-review";
    dialog.innerHTML=`<header><h3>Combine Selected Routines</h3><button type="button" data-recital-combine-close aria-label="Close">×</button></header><p><strong>${total} Total Dancers</strong> · Recital ${esc(recital)}. Class rosters stay separate.</p><div class="stage-selected-combo-classes">${units.map(unit=>`<article class="stage-selected-combo-card"><h4>${esc(plannerRoutineLabel(unit.group,unit.classes))}</h4>${unit.classes.map(item=>`<div class="stage-selected-combo-identity"><strong>${esc(item.teacher)} · ${esc(item.school)}</strong><span>${esc(item.name)} · ${item.count} Dancers</span><small>${esc(ageLabel(item.minAge))} – ${esc(ageLabel(item.maxAge))}</small></div>`).join("")}${comboDancerDetails(unit.classes).replaceAll('<details class="stage-combo-dancers">','<details class="stage-combo-dancers" open>')}</article>`).join("")}</div><label>Available Routines for This Show<select data-recital-combine-theme><optgroup label="Not Yet Used">${available.map(theme=>`<option value="${esc(theme)}" ${theme===units[0].group.theme?"selected":""}>${esc(theme)}</option>`).join("")}</optgroup><optgroup label="Already Used in This Show">${routineThemes.filter(theme=>!available.includes(theme)).map(theme=>`<option value="${esc(theme)}" ${theme===units[0].group.theme?"selected":""}>${esc(theme)} · Already Used</option>`).join("")}</optgroup></select></label><button type="button" class="primary" data-recital-combine-confirm>Combine Routines</button><p data-recital-combine-error role="alert"></p>`;

    document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.querySelector("[data-recital-combine-close]").addEventListener("click",()=>{if(!recitalCombineSaving)dialog.close();});dialog.addEventListener("cancel",event=>{if(recitalCombineSaving)event.preventDefault();});
    dialog.addEventListener("click",async event=>{if(!event.target.closest("[data-recital-combine-confirm]")||recitalCombineSaving)return;dialog.querySelectorAll("button,select").forEach(item=>item.disabled=true);const result=await combineSelectedRecitalRows(recital,selected,dialog.querySelector("[data-recital-combine-theme]").value);if(result.error){dialog.querySelector("[data-recital-combine-error]").textContent=result.error;dialog.querySelectorAll("button,select").forEach(item=>item.disabled=false);return;}dialog.close();recitalCombineMode=false;recitalCombineSelection.clear();state.notice="Performances combined. Class rosters remain separate.";render();});dialog.showModal();
  };
  const recitalCombineToolbar = (units) => {
    const selected=units.filter(unit=>recitalCombineSelection.has(unit.group.id)),total=selected.flatMap(unit=>unit.classes).reduce((sum,item)=>sum+item.count,0);
    return `<div class="stage-recital-combine-toolbar"><button type="button" data-recital-combine-mode aria-pressed="${recitalCombineMode}">${recitalCombineMode?"Cancel":"Combine Routines?"}</button>${recitalCombineMode?`<span role="status">${selected.length} Selected · ${total}/${STAGE_CAP} Dancers</span><button type="button" class="primary" data-recital-combine-review ${selected.length<2||total>STAGE_CAP?"disabled":""}>Combine Selected</button><small>Select the order numbers to combine routines.</small>`:""}</div>`;
  };
  const showView = () => {
    const recital=state.activeRecital||"A",selected=state.recitalTeacherShows[recital]||{},loads=teacherLoad(),units=recitalUnits(recital),classIds=new Set(units.flatMap((unit)=>unit.classes.map((item)=>item.id))),classes=state.classes.filter((item)=>classIds.has(item.id)),routineCount=units.length,dancers=classes.reduce((sum,item)=>sum+item.count,0),schools=new Set(classes.map((item)=>item.school)).size,tapCount=units.filter((unit)=>unit.group.requirement==="tap").length,balletCount=units.filter((unit)=>unit.group.requirement==="ballet").length,status=routineCount>15?{label:"Over Limit",tone:"over"}:routineCount>=12?{label:"Within Goal",tone:"goal"}:{label:"Room for More",tone:"room"};
    return `<section class="stage-recital-builder"><nav class="stage-recital-tabs" aria-label="Choose a Recital">${["A","B","C","D","E"].map((letter)=>`<button type="button" data-stage-recital-tab="${letter}" aria-pressed="${recital===letter}">Recital ${letter}<small>${recitalUnits(letter).length} routines</small></button>`).join("")}</nav><header><div><span>RECITAL ${recital}</span><h4>Build Recital ${recital}</h4><p>Select one show from each teacher. Linked shows are selected together automatically.</p></div><div class="stage-show-metrics"><span>${routineCount} routines</span><span>${dancers} dancers</span><span>${schools} schools</span><span class="is-tap">${tapCount} Tap</span><span class="is-ballet">${balletCount} Ballet</span><b class="stage-routine-goal ${status.tone}">${status.label}</b></div></header><div class="stage-recital-teacher-selectors">${loads.map((teacher)=>{const available=[...new Set(state.classes.filter((item)=>item.teacherId===teacher.id).map(teacherShowForItem).filter(Boolean))].sort((a,b)=>a-b),value=selected[teacher.id]||"",locked=Boolean(state.recitalLocks[recital]?.[teacher.id]);return `<label class="${locked?"is-locked":""}"><span class="stage-recital-teacher-head"><strong>${esc(teacher.name)}</strong><button type="button" data-stage-recital-lock="${esc(teacher.id)}" ${value&&!state.recitalSaving?"":"disabled"} aria-label="${locked?"Unlock":"Lock"} ${esc(teacher.name)} on Recital ${recital}" title="${locked?"Unlock teacher show":"Lock teacher show to this recital"}">${locked?"🔒":"🔓"}</button></span><select data-stage-recital-teacher-show="${esc(teacher.id)}" ${locked||state.recitalSaving?"disabled":""}><option value="" ${value?"":"selected"}>None</option>${available.map((show)=>`<option value="${show}" ${Number(value)===Number(show)?"selected":""}>Show ${show}</option>`).join("")}</select>${value&&linkedTeacherShowsFor(teacher.id,value).length?`<small>Linked show selected automatically with its partner</small>`:""}</label>`;}).join("")}</div>${recitalCombineToolbar(units)}<div class="stage-recital-table"><div class="stage-recital-column-heads"><span>Order</span><span>Teacher</span><span>Dancers</span><span>Boys</span><span>School</span><span>Class</span><span>Age Range</span><span>Routine</span></div><div class="stage-recital-routines">${units.length?units.map(({group,classes},index)=>{const colors=[...new Set(classes.map((item)=>item.teacherColor||teacherColor(item.teacher)))],background=colors.length>1?`linear-gradient(180deg,${colors.map((color,stop)=>`color-mix(in srgb,${color} 24%,white) ${Math.round(stop*100/Math.max(1,colors.length-1))}%`).join(",")})`:`color-mix(in srgb,${colors[0]||"#dba9a1"} 18%,white)`,teachers=[...new Set(classes.map((item)=>item.teacher))],routineName=plannerRoutineLabel(group,classes),boyCount=classes.flatMap((item)=>item.students).filter((student)=>!isNoRecital(student)&&String(student.gender||"").toLowerCase()==="male").length,minimums=classes.map((item)=>item.minAge).filter(Number.isFinite),maximums=classes.map((item)=>item.maxAge).filter(Number.isFinite),ageRange=minimums.length&&maximums.length?`${ageLabel(Math.min(...minimums))} – ${ageLabel(Math.max(...maximums))}`:"Age needed";return `<article data-stage-recital-row="${esc(group.id)}" draggable="${!recitalCombineMode}" class="${group.crossTeacher?"is-cross-teacher":""}" style="--recital-routine-background:${esc(background)}">${recitalOrderBadge(group,index)}<b>${teachers.map(esc).join(" + ")}</b><span class="stage-recital-dancer-count">${classes.reduce((sum,item)=>sum+item.count,0)}</span><span class="stage-recital-boy-count">${boyCount}</span><small>${[...new Set(classes.map((item)=>item.school))].map(esc).join(" + ")}</small><small>${classes.map((item)=>esc(item.name)).join(" + ")}</small><small class="stage-recital-age-range">${esc(ageRange)}</small><strong class="stage-recital-routine-title"><${routineHasAssignment(group,classes)?"span":"button"} ${routineHasAssignment(group,classes)?"":`type="button" data-stage-unused-routine="${index}" aria-label="Choose an Unused Theme for ${esc(routineName)}"`} class="stage-routine-name-bubble is-${esc(group.requirement)} ${routineRepeatsInShow(group,units)?"is-repeated":""}" title="${routineRepeatsInShow(group,units)?"Repeated in This Show":esc(group.requirement==="either"?"Undecided":title(group.requirement))}">${esc(routineName)}</${routineHasAssignment(group,classes)?"span":"button"}>${classes.length>1?`<button type="button" class="stage-separate-combined" data-stage-separate-recital="${esc(group.id)}" aria-label="Separate ${esc(routineName)}">${group.crossTeacher?"Cross-Teacher Combined":"Combined"}</button>`:""}</strong></article>`;}).join(""):`<div class="stage-empty"><h4>No Teacher Shows Selected</h4><p>Choose a show from a teacher dropdown to populate Recital ${recital}.</p></div>`}</div></div></section>`;
  };
  const recitalLetterForClass = (item) => {
    const show=teacherShowForItem(item);if(!show)return "";
    return Object.entries(state.recitalTeacherShows).find(([,teachers])=>Number(teachers?.[item.teacherId])===Number(show))?.[0]||"";
  };
  const recitalConflictRecords = () => {
    const seen=new Set(),records=[];
    state.classes.forEach((item)=>(item.students||[]).forEach((student)=>{
      const details=recitalConflictDetails(student),key=String(student.id||`${fullName(student)}::${item.school}`);if(!details||seen.has(key))return;seen.add(key);
      records.push({student,item,details,show:teacherShowForItem(item)||"",recital:recitalLetterForClass(item)});
    }));
    return records.sort((left,right)=>left.details.kind.localeCompare(right.details.kind)||left.item.teacher.localeCompare(right.item.teacher)||fullName(left.student).localeCompare(fullName(right.student)));
  };
  const unresolvedRecitalConflictCount = () => recitalConflictRecords().filter(({student,sampleId}) => {
    const information=studentAdditionalInformation(student),key=sampleId||student.id;
    return !(state.sampleConflictAcknowledged[sampleId]||information.recital_conflict_acknowledged_at||state.sampleConflictResolutions[key]||information.recital_conflict_resolution);
  }).length;
  const sampleConflictRecords = () => {
    const examples=[
      {firstName:"Avery",lastName:"Sample",school:"Primrose Rockwall",name:"Pre-K",teacher:"Ms. Erika",label:"Cannot Attend",kind:"no-recital",response:"We will NOT be able to attend recital.",note:"Our family will be out of town on recital day."},
      {firstName:"Bailey",lastName:"Sample",school:"Children's Lighthouse Fate",name:"3 and Over",teacher:"Ms. Tiffany",label:"Time Conflict",kind:"time",response:"We MAY be able to attend depending on the show time.",note:"Available before 1:00 PM or after 5:30 PM.",window:"Before 1:00 PM · After 5:30 PM"},
      {firstName:"Charlie",lastName:"Sample",school:"Primrose Wylie",name:"Preschool",teacher:"Ms. Taylor",label:"Opting Out",kind:"no-recital",response:"We are choosing not to participate in the recital.",note:"Dancer will continue attending class and learning the choreography."}
    ];
    return examples.map((example,index)=>{const sampleId=`sample-conflict-${index}`,assigned=state.sampleConflictAssignments[sampleId];return {sample:true,sampleId,student:assigned?.student||{id:sampleId,firstName:example.firstName,lastName:example.lastName},item:assigned?.item||{school:example.school,name:example.name,teacher:example.teacher},details:{kind:example.kind,label:example.label,response:example.response,note:example.note,window:example.window||""},show:index===1?2:"",recital:index===1?"B":""};});
  };
  const officialStudentOptions = () => {
    const seen=new Set(),options=[];
    state.classes.forEach((item)=>(item.students||[]).forEach((student)=>{const id=String(student.id||"");if(!id||seen.has(id)||student.status!=="enrolled")return;seen.add(id);options.push({student,item});}));
    return options.sort((left,right)=>fullName(left.student).localeCompare(fullName(right.student)));
  };
  const conflictAssignmentModal = () => {
    if(!state.conflictAssignment)return typeof timeConflictReviewModal==="function"?timeConflictReviewModal():"";
    const options=officialStudentOptions(),submission=sampleConflictRecords().find((record)=>record.sampleId===state.conflictAssignment),normalize=(value)=>String(value||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim(),submittedName=normalize(fullName(submission?.student)),submittedSchool=normalize(submission?.item?.school),submittedClass=normalize(submission?.item?.name),score=({student,item})=>(normalize(fullName(student))===submittedName?8:0)+(normalize(item.school)===submittedSchool?5:0)+(normalize(item.name)===submittedClass?3:0),suggested=[...options].sort((left,right)=>score(right)-score(left))[0];
    const optionMarkup=({student,item},suggestion=false)=>`<button type="button" class="${suggestion?"is-suggested":""}" data-stage-conflict-student="${esc(student.id)}" data-stage-conflict-search-text="${esc(`${fullName(student)} ${item.teacher} ${item.school} ${item.name}`.toLowerCase())}"><span>${esc(boardDancerInitials(student))}</span><strong>${esc(fullName(student)||"Dancer")}${suggestion?`<em>Best Match</em>`:""}</strong><small>${esc(item.teacher)} - ${esc(item.school)} - ${esc(item.name)}</small></button>`;
    return `<div class="big-stage-modal stage-conflict-assignment-modal" role="dialog" aria-modal="true" aria-label="Assign Official Student"><div class="big-stage-dialog"><div class="big-stage-dialog-head"><div><small>Recital Conflict</small><h3>Assign an Official Student</h3><p>Choose the dancer profile that belongs to this form submission.</p></div><button class="big-stage-close" type="button" data-stage-conflict-assign-close aria-label="Close">×</button></div>${suggested?`<section class="stage-conflict-suggested"><h4>Suggested Student</h4>${optionMarkup(suggested,true)}</section>`:""}<label class="stage-conflict-search"><span>Find a Specific Student</span><input type="search" data-stage-conflict-search placeholder="Search by Dancer, Teacher, School, or Class"></label><div class="stage-conflict-student-options">${options.map((option)=>optionMarkup(option)).join("")||`<div class="stage-empty"><h4>No Official Dancers Available</h4><p>Add the dancer to a class roster first, then return here to connect the submission.</p></div>`}<div class="stage-conflict-no-results" hidden>No matching official students found.</div></div></div></div>`;
  };
  const timeConflictReviewModal = () => {
    if(!state.timeConflictReview)return "";
    const record=[...recitalConflictRecords(),...sampleConflictRecords()].find((candidate)=>String(candidate.sampleId||candidate.student.id)===String(state.timeConflictReview));if(!record)return "";
    const assigned=!record.sample||Boolean(state.sampleConflictAssignments[record.sampleId]),options=[
      {key:"strong-fit",title:"Strong Fit",tone:"strong",description:"The dancer can attend normal drop-off and remain through parent pickup.",example:"Suggested · Recital A at 9:00 AM · Required 8:35–10:35 AM"},
      {key:"early",title:"Early Performance",tone:"early",description:"Place the routine near the beginning and privately approve pickup immediately afterward.",example:"Use when the dancer must leave before the recital ends"},
      {key:"late",title:"Late Arrival",tone:"late",description:"Place the routine near the end and create a private late check-in plan.",example:"Use when the dancer cannot attend normal backstage drop-off"},
      {key:"alternate-school",title:"Another School",tone:"alternate",description:"Perform the same routine with another eligible school taught by the same teacher.",example:"Requires space for 12 or fewer dancers and a compatible costume"},
      {key:"incompatible",title:"Not Compatible",tone:"incompatible",description:"No safe routine placement fits the family’s stated availability.",example:"Keep unassigned or discuss NO Recital with the family"}
    ];
    return `<div class="big-stage-modal stage-time-review-modal" role="dialog" aria-modal="true" aria-label="Review Time Conflict"><div class="big-stage-dialog"><div class="big-stage-dialog-head"><div><small>Internal Planning</small><h3>Resolve Time Conflict</h3><p>${esc(fullName(record.student))} · ${esc(record.details.note||record.details.window||record.details.response)}</p></div><button class="big-stage-close" type="button" data-stage-time-review-close aria-label="Close">×</button></div><section class="stage-ai-recommendation"><span>AI Suggestion</span><strong>Strong Fit · Recital A at 9:00 AM</strong><p>Normal backstage arrival is 8:35–8:55 AM. The estimated pickup window ends by 10:35 AM, fitting the submitted availability before 1:00 PM.</p></section><div class="stage-time-resolution-options">${options.map((option,index)=>`<article class="is-${option.tone}"><div><span>${index+1}</span><strong>${option.title}</strong></div><p>${option.description}</p><small>${option.example}</small><button type="button" data-stage-time-resolution="${option.key}" ${assigned?"":"disabled"}>${index===0?"Accept Suggestion":"Choose This Resolution"}</button></article>`).join("")}</div>${assigned?"":`<p class="stage-time-assignment-warning">Assign an official student before applying a resolution.</p>`}</div></div>`;
  };
  const acknowledgeConflict = async (key) => {
    const record=[...recitalConflictRecords(),...sampleConflictRecords()].find((candidate)=>String(candidate.sampleId||candidate.student.id)===String(key));if(!record||record.details.kind!=="no-recital")return;
    if(record.sample&&!state.sampleConflictAssignments[record.sampleId]){state.notice="Assign an official student before acknowledging this conflict.";render();return;}
    const information={...studentAdditionalInformation(record.student)},submittedDetails=[record.details.response,record.details.note].filter(Boolean).join(" — "),existing=String(information.no_recital_note||"").trim(),note=[existing,submittedDetails].filter(Boolean).filter((value,index,list)=>list.indexOf(value)===index).join("\n");
    const updated={...information,no_recital:true,no_recital_note:note,recital_conflict_acknowledged_at:new Date().toISOString(),recital_conflict_acknowledged_by:window.dtCurrentProfile?.name||window.dtCurrentProfile?.full_name||"Director"};record.student.additionalInformation=updated;record.student.additional_information=updated;
    if(record.sample)state.sampleConflictAcknowledged[record.sampleId]=true;
    if(typeof scheduleAppDataSave==="function")scheduleAppDataSave();
    if(document.body.dataset.tourMode!=="true"&&typeof saveSharedStudent==="function"){const saved=await saveSharedStudent(record.student,record.item.source||record.item);if(saved===false){state.notice="The NO Recital update could not be saved. Please try again.";render();return;}}
    state.notice=`${fullName(record.student)} marked NO Recital and the submitted details were added to their notes.`;render();
  };
  const conflictsView = () => {
    const liveRecords=recitalConflictRecords(),showSamples=document.body.dataset.tourMode==="true"&&!liveRecords.length,records=showSamples?sampleConflictRecords():liveRecords,noRecital=records.filter((record)=>record.details.kind==="no-recital").length,timeConflicts=records.length-noRecital,assigned=records.filter((record)=>record.recital).length;
    return `<section class="stage-conflicts"><header><div><small>Recital Planning</small><h4>Recital Conflicts</h4><p>Review dancers who will not participate or whose availability may affect show placement.</p></div><div class="stage-conflict-summary"><span><strong>${records.length}</strong>${showSamples?"Sample Flags":"Total Flags"}</span><span class="is-no-recital"><strong>${noRecital}</strong>NO Recital</span><span class="is-time"><strong>${timeConflicts}</strong>Time Conflicts</span><span class="is-assigned"><strong>${assigned}</strong>Assigned</span></div></header>${showSamples?`<div class="stage-conflict-sample-note"><strong>Sample Submissions</strong><span>These examples show how each answer from the conflict form will appear.</span></div>`:""}${records.length?`<div class="stage-conflict-list">${records.map(({student,item,details,show,recital,sample,sampleId})=>{const isAssigned=sample&&Boolean(state.sampleConflictAssignments[sampleId]),acknowledged=Boolean(state.sampleConflictAcknowledged[sampleId]||studentAdditionalInformation(student).recital_conflict_acknowledged_at),key=sampleId||student.id,reason=details.note||details.window||details.response||"No reason provided",resolution=state.sampleConflictResolutions[key]||studentAdditionalInformation(student).recital_conflict_resolution;return `<article class="is-${details.kind} ${sample?"is-sample":""} ${acknowledged||resolution?"is-acknowledged":""}">${sample?`<button class="stage-conflict-avatar ${isAssigned?"is-assigned":"is-add"}" type="button" data-stage-conflict-assign="${esc(sampleId)}" aria-label="${isAssigned?"Change":"Assign"} official student">${isAssigned?esc(boardDancerInitials(student)):"+"}</button>`:`<span class="stage-conflict-avatar">${esc(boardDancerInitials(student))}</span>`}<div class="stage-conflict-identity"><strong>${esc(fullName(student)||"Dancer")}${sample&&!isAssigned?`<em>Sample</em>`:isAssigned?`<em>Assigned</em>`:""}</strong><small>${esc(item.teacher)} - ${esc(item.school)} - ${esc(item.name)}</small></div><span class="stage-conflict-status">${esc(details.label)}</span><div class="stage-conflict-note"><p>${esc(reason)}</p></div><div class="stage-conflict-placement"><strong>${show?`Teacher Show ${show}`:"Teacher show not assigned"}</strong><small>${recital?`Recital ${recital}`:"Recital not assigned"}</small></div>${details.kind==="no-recital"?`<button class="stage-conflict-acknowledge" type="button" data-stage-conflict-acknowledge="${esc(key)}" ${sample&&!isAssigned||acknowledged?"disabled":""}>${acknowledged?"Acknowledged":"Acknowledge"}</button>`:`<button class="stage-conflict-review" type="button" data-stage-time-review="${esc(key)}">${resolution?"Resolved":"Review Options"}</button>`}</article>`;}).join("")}</div>`:`<div class="stage-empty"><h4>No Recital Conflicts Reported</h4><p>NO Recital selections and submitted time conflicts will appear here automatically.</p></div>`}${conflictAssignmentModal()}</section>`;
  };
  const matchedProductionShows = (lockedOnly=false) => ["A","B","C","D","E"].map((recital)=>{
    const allUnits = recitalUnits(recital);
    const units = lockedOnly ? allUnits.map(({group,classes})=>({
      group, classes:classes.filter((item)=>state.recitalLocks[recital]?.[item.teacherId])
    })).filter((unit)=>unit.classes.length) : allUnits;
    if (!units.length) return null;
    const classes = [...new Map(units.flatMap((unit)=>unit.classes).map((item)=>[item.id,item])).values()];
    const locked = allUnits.every((unit)=>unit.classes.every((item)=>state.recitalLocks[recital]?.[item.teacherId]));
    const lockedTeachers = [...new Map(classes.filter((item)=>state.recitalLocks[recital]?.[item.teacherId])
      .map((item)=>[item.teacherId,`${item.teacher} · Show ${state.recitalTeacherShows[recital][item.teacherId]}`])).values()];
    return {lockedTeachers,id:`recital-${recital}`,name:`Recital ${recital}`,recital,time:"Time not assigned",date:"Saturday, May 22, 2027",ready:locked?100:70,schools:new Set(classes.map((item)=>item.school)).size,performances:units.length,dancers:classes.reduce((sum,item)=>sum+item.count,0),derived:true};
  }).filter(Boolean);
  const productionConfig = (recital) => state.productionPlans[recital] || {};
  const productionUnits = (recital) => {
    normalizeCombinedShowAssignments(state.groups);
    const all=recitalUnits(recital),units=document.body.dataset.tourMode==="true"?all:all.map(unit=>({...unit,classes:unit.classes.filter(item=>state.recitalLocks[recital]?.[item.teacherId])})).filter(unit=>unit.classes.length);
    const performances=units.flatMap(unit=>{
      const present=new Map(unit.classes.map(item=>[item.id,item])),sets=(unit.group.stageSets||[]).map(set=>set.map(item=>present.get(item.id)).filter(Boolean)).filter(set=>set.length),seen=new Set(sets.flatMap(set=>set.map(item=>item.id)));
      unit.classes.filter(item=>!seen.has(item.id)).forEach(item=>sets.push([item]));
      return sets.map(classes=>({...unit,classes,key:JSON.stringify([unit.group.id,...classes.map(item=>item.id).sort()])}));
    });
    const order=productionConfig(recital).order||[];
    return performances.sort((a,b)=>{const ai=order.indexOf(a.key),bi=order.indexOf(b.key);return (ai<0?Infinity:ai)-(bi<0?Infinity:bi);});
  };
  const saveProductionPlan = async (recital,next) => {
    const previous=state.productionPlans[recital];state.productionPlans[recital]=next;
    if(!await savePlannerWorkspace()){
      if(previous)state.productionPlans[recital]=previous;else delete state.productionPlans[recital];
      state.notice="Production changes could not be saved. Please try again.";return false;
    }
    state.notice="Show production saved.";return true;
  };
  let draggedRecitalRow="",recitalOrderSaving=false;
  const reorderRecitalRows = async (id,targetId,direction=0) => {
    if(recitalOrderSaving)return false;
    const recital=state.activeRecital,units=recitalUnits(recital),order=units.map(unit=>unit.group.id),from=order.indexOf(id),to=targetId?order.indexOf(targetId):from+direction;
    if(from<0||to<0||to>=order.length||from===to)return false;
    order.splice(from,1);order.splice(to,0,id);
    const performances=productionUnits(recital).sort((a,b)=>order.indexOf(a.group.id)-order.indexOf(b.group.id));
    const previous=state.productionPlans[recital];recitalOrderSaving=true;let saved=false;
    try{saved=await saveProductionPlan(recital,{...productionConfig(recital),recitalRowOrder:order,order:performances.map(unit=>unit.key)});}catch(_){if(previous)state.productionPlans[recital]=previous;else delete state.productionPlans[recital];}finally{recitalOrderSaving=false;}
    state.notice=saved?"Performance order saved.":"The performance order could not be saved. Please try again.";render();return saved;
  };
  document.addEventListener("dragstart",event=>{const row=event.target.closest("[data-stage-recital-row]");if(!row||recitalCombineMode||event.target.closest("button"))return;draggedRecitalRow=row.dataset.stageRecitalRow;event.dataTransfer?.setData("text/plain",draggedRecitalRow);if(event.dataTransfer)event.dataTransfer.effectAllowed="move";row.classList.add("is-order-dragging");});
  document.addEventListener("dragover",event=>{const row=event.target.closest("[data-stage-recital-row]");if(row&&draggedRecitalRow){event.preventDefault();if(event.dataTransfer)event.dataTransfer.dropEffect="move";}});
  document.addEventListener("drop",async event=>{const row=event.target.closest("[data-stage-recital-row]");if(!row||!draggedRecitalRow)return;event.preventDefault();const id=draggedRecitalRow;draggedRecitalRow="";await reorderRecitalRows(id,row.dataset.stageRecitalRow);});
  document.addEventListener("dragend",()=>{draggedRecitalRow="";root()?.querySelectorAll(".is-order-dragging").forEach(row=>row.classList.remove("is-order-dragging"));});
  document.addEventListener("keydown",async event=>{const handle=event.target.closest("[data-recital-order-handle]");if(!handle||!["ArrowUp","ArrowDown"].includes(event.key))return;event.preventDefault();const id=handle.closest("[data-stage-recital-row]").dataset.stageRecitalRow;await reorderRecitalRows(id,null,event.key==="ArrowUp"?-1:1);Array.from(root()?.querySelectorAll("[data-stage-recital-row]")||[]).find(row=>row.dataset.stageRecitalRow===id)?.querySelector("[data-recital-order-handle]")?.focus();});
  const productionView = () => {
    const shows=matchedProductionShows(document.body.dataset.tourMode!=="true"),selected=shows.find(show=>show.id===state.productionShow);
    if(!selected)return `<div class="big-stage-toolbar"><div><h4>2027 Dance Techniques Recital</h4><p>Locked teacher shows appear here automatically. Build and assign shows in Recital Matching.</p></div><button class="primary" type="button" data-production-matching>Build Recitals</button></div><div class="big-stage-show-grid">${shows.map(show=>{const config=productionConfig(show.recital);return `<button class="big-stage-show-card" data-stage-production-show="${esc(show.id)}"><div class="big-stage-show-time">${esc(config.name||show.name)}</div><p>${esc(config.date||"2027-05-22")} · ${esc(config.time||"Time Not Assigned")}</p><small>${esc(config.venue||"Rockwall-Heath High School")}</small><div class="big-stage-show-meta"><div class="big-stage-stat"><strong>${show.schools}</strong><small>Schools</small></div><div class="big-stage-stat"><strong>${productionUnits(show.recital).length}</strong><small>Performances</small></div><div class="big-stage-stat"><strong>${show.dancers}</strong><small>Dancers</small></div></div></button>`;}).join("")}</div>${shows.length?"":'<div class="stage-empty"><h4>No Locked Shows Yet</h4><p>Select and lock teacher shows in Recital Matching to begin production.</p></div>'}`;
    const recital=selected.recital,config=productionConfig(recital),units=productionUnits(recital),details=config.routines||{};
    return `${state.notice?`<div class="big-stage-note" role="status">${esc(state.notice)}</div>`:""}<div class="big-stage-toolbar"><button class="secondary" type="button" data-stage-production-back>← All Shows</button><h4>${esc(config.name||selected.name)}</h4><button class="secondary" type="button" data-production-matching="${esc(recital)}">Edit Recital Assignments</button></div><form data-production-form="${esc(recital)}"><section class="stage-production-settings"><label>Show Name<input name="name" value="${esc(config.name||selected.name)}" required></label><label>Date<input type="date" name="date" value="${esc(config.date||"2027-05-22")}" required></label><label>Show Time<input type="time" name="time" value="${esc(config.time||"")}"></label><label>Venue<input name="venue" value="${esc(config.venue||"Rockwall-Heath High School")}"></label></section><div class="big-stage-toolbar"><div><h4>Performance Flow Order</h4><p>${units.length} performances · ${selected.dancers} dancers. Drag the grip to rearrange, or use Move Up and Move Down.</p></div><div class="big-stage-actions"><button class="primary" type="submit">Save Production</button></div></div><div class="stage-production-lineup">${units.map(({group,classes,key},index)=>{const item=details[key]||{};return `<article class="stage-production-routine" data-production-routine="${esc(key)}"><header><button type="button" draggable="true" data-production-drag="${esc(key)}" aria-label="Drag Performance ${index+1}" title="Drag to Reorder">⠿</button><strong>${index+1}. ${esc(group.theme||plannerRoutineLabel(group,classes))}</strong><div class="big-stage-actions"><button type="button" class="secondary" data-production-move="${esc(key)}" data-direction="-1" ${index===0?"disabled":""} aria-label="Move Performance ${index+1} Up">↑</button><button type="button" class="secondary" data-production-move="${esc(key)}" data-direction="1" ${index===units.length-1?"disabled":""} aria-label="Move Performance ${index+1} Down">↓</button><button type="button" class="secondary" data-production-layout="${esc(group.id)}" data-production-recital="${esc(recital)}">Edit Stage Layout</button></div></header><p>${[...new Set(classes.map(c=>c.teacher))].map(esc).join(" + ")} · ${classes.reduce((sum,c)=>sum+c.count,0)} dancers · ${esc(title(group.requirement))}</p><p>${classes.map(c=>`${esc(c.school)} — ${esc(c.name)}`).join("<br>")}</p><details><summary>Production Notes</summary><label class="stage-production-note-label"><span class="sr-only">Production Notes</span><textarea data-production-field="notes" rows="2">${esc(item.notes||"")}</textarea></label></details></article>`;}).join("")}</div><div class="big-stage-actions"><button class="primary" type="submit">Save Production</button></div></form>`;
  };
  const readProductionForm = () => {
    const form=root()?.querySelector("[data-production-form]");if(!form)return null;
    const recital=form.dataset.productionForm,previous=productionConfig(recital),next={...previous,routines:{...previous.routines}};
    for(const key of ["name","date","time","venue"])next[key]=form.elements.namedItem(key).value;
    form.querySelectorAll("[data-production-routine]").forEach(row=>{const data={};row.querySelectorAll("[data-production-field]").forEach(field=>data[field.dataset.productionField]=field.value);next.routines[row.dataset.productionRoutine]=data;});
    return {recital,next};
  };
  const reorderProduction = async (id,targetId,direction) => {
    const draft=readProductionForm();if(!draft)return;
    const order=productionUnits(draft.recital).map(unit=>unit.key),from=order.indexOf(id),to=targetId?order.indexOf(targetId):from+direction;
    if(from<0||to<0||to>=order.length||from===to)return;
    order.splice(from,1);order.splice(to,0,id);draft.next.order=order;
    if(await saveProductionPlan(draft.recital,draft.next))render();else window.alert(state.notice);
  };
  document.addEventListener("submit",async event=>{
    if(!event.target.matches("[data-production-form]"))return;event.preventDefault();
    const draft=readProductionForm();if(!draft)return;
    const buttons=[...event.target.querySelectorAll('[type="submit"]')];buttons.forEach(button=>button.disabled=true);
    if(await saveProductionPlan(draft.recital,draft.next))render();else {buttons.forEach(button=>button.disabled=false);window.alert(state.notice);}
  });
  let draggedProductionRoutine="";
  document.addEventListener("dragstart",event=>{const grip=event.target.closest("[data-production-drag]");if(!grip)return;draggedProductionRoutine=grip.dataset.productionDrag;event.dataTransfer?.setData("text/production-routine",draggedProductionRoutine);});
  document.addEventListener("dragover",event=>{if(draggedProductionRoutine&&event.target.closest("[data-production-routine]"))event.preventDefault();});
  document.addEventListener("drop",async event=>{const row=event.target.closest("[data-production-routine]");if(!row||!draggedProductionRoutine)return;event.preventDefault();const id=draggedProductionRoutine;draggedProductionRoutine="";await reorderProduction(id,row.dataset.productionRoutine);});
  document.addEventListener("dragend",()=>draggedProductionRoutine="");
  const decorateCombineToggles = () => {
    root()?.querySelectorAll(".stage-routine-row[data-stage-group]").forEach((row)=>{const group=state.groups.find((item)=>item.id===row.dataset.stageGroup);if(!group)return;row.querySelectorAll("[data-stage-board-class]").forEach((card)=>{const item=group.classes.find((candidate)=>candidate.id===card.dataset.stageBoardClass);if(!item)return;const handle=`<button type="button" class="stage-class-show-handle" draggable="true" data-stage-class-show-handle="${esc(item.id)}" aria-label="Drag ${esc(item.name)} to another show" title="Drag to Another Show"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1v14M1 8h14M8 1 5.5 3.5M8 1l2.5 2.5M8 15l-2.5-2.5M8 15l2.5-2.5M1 8l2.5-2.5M1 8l2.5 2.5M15 8l-2.5-2.5M15 8l-2.5 2.5"/></svg></button>`,combinedSet=group.stageSets.find((set)=>set.length>1&&set.some((member)=>member.id===item.id));if(combinedSet){const leader=combinedSet[0]?.id===item.id;if(leader)card.insertAdjacentHTML("afterbegin",`${handle}<button type="button" class="stage-combine-toggle is-combined" data-stage-uncombine-class="${esc(item.id)}">✓ Combined</button>`);else card.insertAdjacentHTML("afterbegin",`<span class="stage-combine-toggle-placeholder" aria-hidden="true"></span>`);return;}card.insertAdjacentHTML("afterbegin",handle);const candidate=combineOptionsFor(group,item)[0];if(candidate)card.insertAdjacentHTML("afterbegin",`<button type="button" class="stage-combine-toggle" data-stage-combine-class="${esc(item.id)}" data-stage-combine-with="${esc(candidate.id)}">Combine?</button>`);});});
  };
  const alignCombinedHeaderControls = () => {
    root()?.querySelectorAll(".stage-routine-row[data-stage-group]").forEach((row)=>{const group=state.groups.find((item)=>item.id===row.dataset.stageGroup);if(!group)return;group.stageSets.filter((set)=>set.length>1).forEach((set)=>{const cards=set.map((item)=>row.querySelector(`[data-stage-board-class="${CSS.escape(item.id)}"]`)).filter(Boolean),button=cards.map((card)=>card.querySelector(".stage-combine-toggle.is-combined")).find(Boolean),handle=cards.map((card)=>card.querySelector(".stage-class-show-handle")).find(Boolean),header=cards.map((card)=>card.querySelector(".stage-combined-age")).find(Boolean);cards.forEach((card)=>card.querySelector(".stage-combine-toggle-placeholder")?.remove());if(header&&(button||handle)){const controls=document.createElement("span");controls.className="stage-combined-controls";if(handle)controls.append(handle);if(button)controls.append(button);header.prepend(controls);}});});
  };
  const decorateRoutineTypeControls = () => {
    root()?.querySelectorAll(".stage-routine-row[data-stage-group]").forEach((row)=>{const group=state.groups.find((item)=>item.id===row.dataset.stageGroup),name=row.querySelector(".stage-routine-name"),song=name?.querySelector(".stage-routine-song");if(!group||!name||!song)return;song.insertAdjacentHTML("afterend",`<select class="stage-routine-type is-${esc(group.requirement)}" data-stage-routine-type aria-label="Routine Dance Type"><option value="ballet" ${group.requirement==="ballet"?"selected":""}>Ballet</option><option value="tap" ${group.requirement==="tap"?"selected":""}>Tap</option><option value="either" ${group.requirement==="either"?"selected":""}>Undecided</option></select>`);const summary=name.querySelector("small:last-of-type");if(summary)summary.textContent=summary.textContent.replace(/\s*·\s*\([^)]*\)(?:\s*·\s*\([^)]*\))*/g,"");});
  };
  const decoratePendingShowColumn = () => {
    const pending=state.pendingShows[state.boardTeacher],matrix=root()?.querySelector(".stage-routine-matrix");if(!pending||!matrix)return;
    const bands=matrix.querySelector(".stage-show-bands"),heads=matrix.querySelector(".stage-routine-column-heads"),schoolCount=heads?.querySelectorAll("[data-stage-school-header]").length||0;if(!bands||!heads)return;
    bands.querySelector(".stage-pending-show")?.remove();
    const schoolHeaders=[...heads.querySelectorAll("[data-stage-school-header]")],poolIndex=schoolHeaders.findIndex((header)=>!header.querySelector("[data-stage-school-show]")?.value),insertIndex=poolIndex<0?schoolCount:poolIndex,columnCount=schoolCount+1,width=`calc(180px + ${columnCount} * 225px)`,poolBand=bands.querySelector(".stage-show-band.is-unassigned");matrix.style.setProperty("--stage-school-count",String(columnCount));matrix.style.setProperty("--stage-matrix-width",width);bands.style.gridTemplateColumns=`180px repeat(${columnCount}, minmax(225px, 1fr))`;heads.style.gridTemplateColumns=`180px repeat(${columnCount}, minmax(225px, 1fr))`;
    bands.querySelectorAll(".stage-show-band[data-stage-band-start]").forEach((band)=>{const start=Number(band.dataset.stageBandStart),span=Number(band.dataset.stageBandSpan)||1;if(start>=insertIndex)band.style.gridColumn=`${start+3}/span ${span}`;});
    const topper=`<div class="stage-show-band stage-pending-show-column" draggable="true" data-stage-unplaced-show="${pending}" style="grid-column:${insertIndex+2}/span 1;--show-color:${esc(state.showColors[pending])}" title="Drag Show ${pending} onto a school"><i class="stage-show-resizer is-start" aria-hidden="true"></i><span>Show ${pending}</span><strong>0 Schools</strong><i class="stage-show-resizer is-end" aria-hidden="true"></i></div>`;poolBand?poolBand.insertAdjacentHTML("beforebegin",topper):bands.insertAdjacentHTML("beforeend",topper);
    const poolHeader=schoolHeaders[insertIndex],blankHeader=`<div class="stage-pending-school-column" data-stage-show-band="${pending}" aria-label="Drop a school into Show ${pending}"><strong>Drop school here</strong></div>`;poolHeader?poolHeader.insertAdjacentHTML("beforebegin",blankHeader):heads.insertAdjacentHTML("beforeend",blankHeader);
    matrix.querySelectorAll(".stage-routine-slots").forEach((slots)=>{slots.style.gridTemplateColumns=`repeat(${columnCount}, minmax(225px, 1fr))`;const at=slots.children[insertIndex],blank=`<div class="stage-routine-slot stage-pending-routine-slot" data-stage-show-band="${pending}" aria-label="Drop a school into Show ${pending}"></div>`;at?at.insertAdjacentHTML("beforebegin",blank):slots.insertAdjacentHTML("beforeend",blank);});
  };
  const decorateSchoolColumnDragging = () => root()?.querySelectorAll("[data-stage-school-header]").forEach((header)=>{header.draggable=true;header.title=`Drag ${header.dataset.stageSchoolHeader} onto a show`;});
  const activeStageSheetUnit = () => {
    const sheetId = String(state.stageSheetIndex || "");
    if (sheetId.startsWith("standalone:")) {
      const item = state.classes.find((candidate)=>candidate.id===sheetId.slice("standalone:".length));
      if (!item) return null;
      return {group:{name:item.routineName||item.name||"Routine",requirement:item.requirement||"either"},classes:[item],standalone:true,index:0};
    }
    const units = recitalUnits(state.activeRecital,state.stageSheetTeacher || "");
    const index = units.findIndex((unit)=>String(unit.group.id)===sheetId);
    return index < 0 ? null : {...units[index],standalone:false,index};
  };
  let selectedStageDancer = "";
  const stageSheetDraftKey = () => JSON.stringify([state.activeRecital,state.stageSheetIndex,state.stageSheetTeacher || ""]);
  const stageLayoutQuery = (request,key) => {
    return request.eq("season",key.season).eq("recital",key.recital).eq("routine_id",key.routine_id).eq("teacher_id",key.teacher_id);
  };
  const stageLayoutKey = () => {
    const unit = activeStageSheetUnit();
    if (document.body.dataset.tourMode === "true" || !unit || unit.standalone || unit.group.crossTeacher) return null;
    return {season:SEASON,recital:state.activeRecital,routine_id:unit.group.id,teacher_id:unit.classes[0].teacherId};
  };
  const openStageSheet = async (recital,sheetId,teacherId="") => {
    if (state.stageSheetIndex) return false;
    state.activeRecital = recital;
    state.stageSheetIndex = String(sheetId);
    state.stageSheetTeacher = teacherId;
    state.stageSheetPreview = false;
    selectedStageDancer = "";
    const layoutKey = stageLayoutKey();
    if (layoutKey) {
      state.stageSheetLoading = true;
      try {
        const {data,error} = await stageLayoutQuery(window.dtSupabase.from("recital_stage_layouts").select("layout,revision"),layoutKey).maybeSingle();
        if (error) throw error;
        state.stageSheetDrafts[stageSheetDraftKey()] = {patterns:{},...data?.layout};
        state.stageSheetRevision = data?.revision || null;
      } catch (error) {
        state.stageSheetIndex = "";
        state.stageSheetTeacher = "";
        throw error;
      } finally {
        state.stageSheetLoading = false;
      }
    }
    render();
    return true;
  };
  const saveStageLayout = async () => {
    const key = stageLayoutKey();
    if (!key) return;
    const {placingProps,...layout} = state.stageSheetDrafts[stageSheetDraftKey()] || {};
    const revision = crypto.randomUUID();
    const table = window.dtSupabase.from("recital_stage_layouts");
    const request = state.stageSheetRevision
      ? stageLayoutQuery(table.update({layout,revision}),key).eq("revision",state.stageSheetRevision)
      : table.insert({...key,layout,revision});
    const {data,error} = await request.select("revision").maybeSingle();
    if (error || !data) throw error || new Error("Stage layout changed on another device");
  };
  const stageSheetModalMarkup = () => {
    if(state.stageSheetIndex===""||state.stageSheetLoading)return "";
    const unit=activeStageSheetUnit();if(!unit)return "";
    const {group,classes,index,standalone}=unit,key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={start:"",placement:"",props:"",patterns:{}}),students=classes.flatMap((item)=>item.students||[]).filter((student)=>!isNoRecital(student)),patterns=["scales","rainbow","floral","sparkle","frog","daisy","checker","disco","mushroom","retro","stars","watercolor"],teachers=[...new Set(classes.map((item)=>item.teacher))],schools=[...new Set(classes.map((item)=>item.school))],routineName=String(group.name||`Routine ${index+1}`).replace(/^[^·]+·\s*/,"");
    return `<div class="big-stage-modal stage-sheet-modal" role="dialog" aria-modal="true" aria-label="Build Stage Sheet"><div class="big-stage-dialog"><div class="big-stage-dialog-head"><div><small>${standalone?"LEXI · STAGE SHEET":`RECITAL ${esc(state.activeRecital)} · ROUTINE ${index+1}`}</small><h3>Build Stage Sheet</h3><p>${esc(teachers.join(" + "))} · ${esc(routineName)} · ${esc(schools.join(" + "))}</p></div><button class="big-stage-close" type="button" data-stage-sheet-close aria-label="Close">×</button></div><div class="stage-sheet-editor"><section class="stage-sheet-fields"><label><span>Starting Position</span><textarea data-stage-sheet-field="start" placeholder="Example: Begin on dance house">${esc(draft.start)}</textarea></label><label><span>Stage Placement & Routine Notes</span><textarea data-stage-sheet-field="placement" placeholder="Example: First position feet, low fifth arms">${esc(draft.placement)}</textarea></label><label><span>Props & Special Instructions</span><textarea data-stage-sheet-field="props" placeholder="Example: Place apple in front of each dance house">${esc(draft.props)}</textarea></label></section><section class="stage-tape-builder"><header><div><h4>Stage Tape Lineup</h4><p>Choose a different patterned duct-tape square for each dancer so they know where to stand.</p></div><strong>${students.length} dancers</strong></header><div class="stage-tape-lineup">${students.map((student,studentIndex)=>{const studentKey=String(student.id||student.student_id||studentIndex),pattern=draft.patterns[studentKey]||patterns[studentIndex%patterns.length];return `<article><button type="button" class="stage-tape-square is-${pattern}" data-stage-tape-student="${esc(studentKey)}" data-stage-tape-pattern="${esc(pattern)}" aria-label="Change tape pattern for ${esc(fullName(student)||`Dancer ${studentIndex+1}`)}"></button><strong>${esc(fullName(student)||`Dancer ${studentIndex+1}`)}</strong><small>${esc(pattern.replace(/-/g," "))}</small></article>`;}).join("")||`<div class="stage-empty"><h4>No Dancers Listed</h4><p>Dancers will appear here from the class roster.</p></div>`}</div></section></div><footer class="stage-sheet-actions"><span data-stage-layout-status role="status"></span><button type="button" data-stage-sheet-close>Cancel</button><button type="button" class="is-primary" data-stage-sheet-save>Save Stage Sheet</button></footer></div></div>`;
  };
  const masterStageSheetEditorMarkup = () => {
    if(!state.masterStageSheet)return "";const defaults=["scales","rainbow","floral","sparkle","frog","daisy","checker","disco","mushroom","retro","stars","watercolor"],active=state.activeTapeSlot;
    const fillMarkup=(fill)=>fill?.url?`<img src="${esc(fill.url)}" alt="">`:`<span class="stage-tape-square is-${esc(fill?.pattern||"scales")}"></span>`;
    return `<div class="big-stage-modal stage-master-sheet-modal" role="dialog" aria-modal="true" aria-label="Master Stage Sheet"><div class="big-stage-dialog"><div class="big-stage-dialog-head"><div><small>Stage Planning</small><h3>Master Stage Sheet</h3><p>Build and reuse the patterned duct-tape marks used across every routine.</p></div><button class="big-stage-close" type="button" data-stage-master-close aria-label="Close">×</button></div><div class="stage-master-workspace"><section><h4>Stage Tape Squares</h4><p>Click a square to change its fill.</p><div class="stage-master-tape-grid">${defaults.map((pattern,index)=>{const slot=String(index+1),fill=state.masterTapeSlots[slot]||{pattern};return `<button type="button" class="${active===slot?"is-active":""}" data-stage-master-slot="${slot}">${fillMarkup(fill)}<strong>Square ${slot}</strong><small>Change Fill</small></button>`;}).join("")}</div></section><aside class="stage-fill-panel ${active?"is-open":""}"><h4>Change Fill</h4>${active?`<p>Choose an existing fill or upload a photo of patterned duct tape.</p><label class="stage-saved-fill-select"><span>Saved Fills</span><select data-stage-saved-fill><option value="">Choose a Saved Fill…</option>${defaults.map((pattern)=>`<option value="default:${pattern}">${esc(title(pattern))}</option>`).join("")}${state.savedTapeFills.map((fill,index)=>`<option value="saved:${index}">${esc(fill.name)}</option>`).join("")}</select></label><label class="stage-fill-upload"><span>Upload New Fill</span><input type="file" accept="image/*" data-stage-fill-upload><small>The uploaded picture will be saved automatically in Saved Fills.</small></label>`:`<p>Select a tape square to edit its fill.</p>`}</aside></div><footer class="stage-sheet-actions"><button type="button" data-stage-master-close>Close</button><button type="button" class="is-primary" data-stage-master-save>Save Master Stage Sheet</button></footer></div></div>`;
  };
  const masterStageSheetModalMarkup = () => {
    if(!state.masterStageSheet)return "";const defaults=["scales","rainbow","floral","sparkle","frog","daisy","checker","disco","mushroom","retro","stars","watercolor"],names=["Arora","Celine","Mirabella","Minnah","Autumn","Ash","Julianna","Arden","Amara","Nora","Michelle","James"],active=state.activeTapeSlot;
    const fillMarkup=(fill)=>fill?.url?`<img src="${esc(fill.url)}" alt="">`:`<span class="stage-tape-square is-${esc(fill?.pattern||"scales")}"></span>`;
    return `<div class="big-stage-modal stage-master-sheet-modal" role="dialog" aria-modal="true" aria-label="Master Stage Sheet"><div class="big-stage-dialog stage-sheet-preview-dialog"><div class="stage-sheet-preview-toolbar"><div><small>Master Stage Sheet · Demo</small><h3>Master Stage Sheet Editor</h3></div><button class="big-stage-close" type="button" data-stage-master-close aria-label="Close">×</button></div><article class="stage-sheet-paper"><header class="stage-sheet-title-block"><h2 data-stage-placeholder="recital">Recital Name / Time</h2><div class="stage-sheet-header-row"><div class="stage-sheet-routine-summary"><div class="stage-sheet-routine-heading"><span class="stage-sheet-order-number" data-stage-placeholder="order">#</span><strong data-stage-placeholder="routine">Routine Name</strong></div><div class="stage-sheet-routine-tags"><span class="stage-sheet-teacher-tag" data-stage-placeholder="teacher">Teacher</span><span class="stage-sheet-style-tag" data-stage-placeholder="style">Ballet / Tap / Undecided</span></div></div><div class="stage-sheet-class-summary"><strong data-stage-placeholder="school">School</strong><span data-stage-placeholder="class">Class</span><div><b data-stage-placeholder="dancers"># of Dancers</b><em data-stage-placeholder="boys"># Boys</em></div></div></div></header><section class="stage-sheet-directions"><p>Begin On Dance House<br><strong>1st Position Feet</strong><br><strong>Low 5th Arms</strong></p><div><b>*PROP</b><br>Put Apple In Front Of Each Dance<br>House, *Crier Far Enough That<br>They Don't Kick It</div></section><section class="stage-sheet-dancer-strip">${names.map((name,index)=>{const slot=String(index+1),fill=state.masterTapeSlots[slot]||{pattern:defaults[index]};return `<button type="button" class="${active===slot?"is-active":""}" data-stage-master-slot="${slot}">${fillMarkup(fill)}<strong>${esc(name)}</strong>${index===0?`<em>*Probably<br>Will Not Be<br>Here</em>`:index===1||index===2?`<em>*Crier</em>`:""}<small>Change Fill</small></button>`;}).join("")}</section></article>${active?`<aside class="stage-preview-fill-panel"><div><h4>Change Fill · ${esc(names[Number(active)-1]||`Square ${active}`)}</h4><p>Choose a saved pattern or upload a photo of duct tape.</p></div><label><span>Saved Fills</span><select data-stage-saved-fill><option value="">Choose a Saved Fill…</option>${defaults.map((pattern)=>`<option value="default:${pattern}">${esc(title(pattern))}</option>`).join("")}${state.savedTapeFills.map((fill,index)=>`<option value="saved:${index}">${esc(fill.name)}</option>`).join("")}</select></label><label><span>Upload New Fill</span><input type="file" accept="image/*" data-stage-fill-upload><small>Uploads are saved automatically in Saved Fills.</small></label></aside>`:""}<footer class="stage-sheet-actions"><button type="button" data-stage-master-close>Close</button><button type="button" class="is-primary" data-stage-master-save>Save Master Stage Sheet</button></footer></div></div>`;
  };
  const stagePrintSetupMarkup = () => {
    if(!state.stagePrintSetup)return "";const options=state.stagePrintOptions,teachers=[...new Set(state.classes.map((item)=>item.teacher).filter(Boolean))].sort(),schools=[...new Set(state.classes.map((item)=>item.school).filter(Boolean))].sort(),values=options.filterType==="teacher"?teachers:options.filterType==="school"?schools:["A","B","C","D","E"];
    const fieldChoices=[["recital","Recital name & time"],["routine","Order # & routine name"],["teacher","Teacher"],["style","Dance type"],["school","School"],["class","Class"],["counts","Dancer counts"]];
    return `<div class="big-stage-modal stage-print-setup-modal" role="dialog" aria-modal="true" aria-label="Print Blank Stage Sheets"><div class="big-stage-dialog"><div class="big-stage-dialog-head"><div><small>Print Blanks</small><h3>Prepare Stage Sheets</h3><p>Choose the layout, information, and routines to include.</p></div><button class="big-stage-close" type="button" data-stage-print-close aria-label="Close">×</button></div><div class="stage-print-setup"><section><h4>Rows</h4><label class="stage-print-row-choice"><input type="checkbox" data-stage-print-back-row ${options.backRow?"checked":""}><span><strong>Include Back Row</strong><small>Print both tape rows with space for notes between them.</small></span></label></section><section><h4>Automatically Populate</h4><div class="stage-print-field-grid">${fieldChoices.map(([key,label])=>`<label><input type="checkbox" data-stage-print-field="${key}" ${options.fields[key]?"checked":""}><span>${label}</span></label>`).join("")}</div></section><section><h4>Filter Sheets</h4><div class="stage-print-filter-row"><label><span>Filter By</span><select data-stage-print-filter-type><option value="all" ${options.filterType==="all"?"selected":""}>All Routines</option><option value="teacher" ${options.filterType==="teacher"?"selected":""}>Teacher</option><option value="school" ${options.filterType==="school"?"selected":""}>School</option><option value="recital" ${options.filterType==="recital"?"selected":""}>Recital</option></select></label>${options.filterType!=="all"?`<label><span>Choose ${esc(options.filterType)}</span><select data-stage-print-filter-value><option value="">All ${esc(options.filterType)}s</option>${values.map((value)=>`<option value="${esc(value)}" ${options.filterValue===value?"selected":""}>${options.filterType==="recital"?`Recital ${esc(value)}`:esc(value)}</option>`).join("")}</select></label>`:""}</div></section></div><footer class="stage-sheet-actions"><button type="button" data-stage-print-close>Cancel</button><button type="button" class="is-primary" data-stage-print-confirm>Print Stage Sheets</button></footer></div></div>`;
  };
  const stageFillChooserMarkup = () => {
    if(!state.masterStageSheet||!state.activeTapeSlot)return "";const defaults=["scales","rainbow","floral","sparkle","frog","daisy","checker","disco","mushroom","retro","stars","watercolor"],fillPreview=(fill)=>fill.url?`<img src="${esc(fill.url)}" alt="">`:`<span class="stage-tape-square is-${esc(fill.pattern)}"></span>`,gallery=[...defaults.map((pattern)=>({kind:"default",value:pattern,name:title(pattern),pattern})),...state.savedTapeFills.map((fill,index)=>({kind:"saved",value:String(index),...fill}))];
    return `<div class="big-stage-modal stage-fill-chooser-modal" role="dialog" aria-modal="true" aria-label="Change Tape Fill"><div class="big-stage-dialog"><div class="big-stage-dialog-head"><div><small>Stage Tape</small><h3>Change Fill</h3><p>Square ${esc(state.activeTapeSlot)}</p></div><button class="big-stage-close" type="button" data-stage-fill-close aria-label="Close">×</button></div><nav class="stage-fill-tabs" aria-label="Fill Choices"><button type="button" data-stage-fill-tab="new" aria-pressed="${state.stageFillTab==="new"}">New Fill</button><button type="button" data-stage-fill-tab="saved" aria-pressed="${state.stageFillTab==="saved"}">Saved Fills</button></nav>${state.stageFillTab==="new"?`<section class="stage-new-fill-form"><label><span>Fill Title</span><input type="text" data-stage-new-fill-title placeholder="Example: Pink Rainbow"></label><label><span>Upload New Fill</span><input type="file" accept="image/*" data-stage-new-fill-upload></label><p>Name the tape the way every teacher should refer to it.</p><button type="button" class="is-primary" data-stage-fill-create>Save & Apply Fill</button></section>`:`<section class="stage-saved-fill-gallery">${gallery.map((fill)=>`<button type="button" data-stage-fill-gallery-kind="${fill.kind}" data-stage-fill-gallery-value="${esc(fill.value)}"><strong>${esc(fill.name)}</strong>${fillPreview(fill)}</button>`).join("")}</section>`}</div></div>`;
  };
  const propManagementMarkup = () => {
    if(!state.propManagement)return "";
    return `<div class="big-stage-modal stage-prop-management-modal" role="dialog" aria-modal="true" aria-label="Prop Management"><div class="big-stage-dialog"><div class="big-stage-dialog-head"><div><small>Stage Props</small><h3>Prop Management</h3><p>Add reusable prop names and icon pictures for every routine.</p></div><button class="big-stage-close" type="button" data-stage-prop-management-close aria-label="Close">×</button></div><nav class="stage-fill-tabs" aria-label="Prop Management Choices"><button type="button" data-stage-prop-tab="new" aria-pressed="${state.propManagementTab==="new"}">New Prop</button><button type="button" data-stage-prop-tab="saved" aria-pressed="${state.propManagementTab==="saved"}">Saved Props</button></nav>${state.propManagementTab==="new"?`<section class="stage-new-prop-form"><label><span>Prop Title</span><input type="text" data-stage-new-prop-title placeholder="Example: Apple"></label><label><span>Icon</span><input type="file" accept="image/*" data-stage-new-prop-icon></label><button type="button" class="is-primary" data-stage-prop-create>Save Prop</button></section>`:`<section class="stage-saved-prop-gallery">${state.savedProps.map((prop)=>`<article>${propVisualMarkup(prop)}<strong>${esc(prop)}</strong></article>`).join("")}</section>`}</div></div>`;
  };
  const routineStageSheetPreviewMarkup = () => {
    if(!state.stageSheetPreview||state.stageSheetIndex==="")return "";const unit=activeStageSheetUnit();if(!unit)return "";const {group,classes,index}=unit,key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||{},patterns=["scales","rainbow","floral","sparkle","frog","daisy","checker","disco","mushroom","retro","stars","watercolor"],teachers=[...new Set(classes.map((item)=>item.teacher))],schools=[...new Set(classes.map((item)=>item.school))],classNames=[...new Set(classes.map((item)=>item.name))],students=classes.flatMap((item)=>item.students||[]),studentMap=new Map();classes.forEach((item)=>item.students.forEach((student,studentIndex)=>studentMap.set(String(student.id||student.student_id||`${item.id}:${studentIndex}`),{student,school:item.school,teacher:item.teacher})));const routineName=String(group.name||`Routine ${index+1}`).replace(/^[^·]+·\s*/,""),boys=students.filter((student)=>/^(boy|male)$/i.test(String(student.gender||student.sex||"").trim())).length,position=draft.position||{},row=(offset)=>`<div class="stage-routine-preview-lineup">${patterns.map((fallback,positionIndex)=>{const slot=String(offset+positionIndex+1),fill=state.masterTapeSlots[slot]||{pattern:fallback},fillTitle=fill.name||title(fill.pattern||fallback),assignment=studentMap.get(draft.assignments?.[slot]),student=assignment?.student,fillMarkup=fill.url?`<img src="${esc(fill.url)}" alt="${esc(fillTitle)}">`:`<span class="stage-tape-square is-${esc(fill.pattern||fallback)}"></span>`;return `<div><small>${esc(fillTitle)}</small>${fillMarkup}${student?`<span class="stage-roster-profile" style="border-color:${esc(teacherColor(assignment.teacher))}">${student.photo?`<img src="${esc(student.photo)}" alt="">`:esc(boardDancerInitials(student))}</span><strong>${esc(boardDancerName(student))}</strong>`:""}</div>`;}).join("")}</div>`;
    return `<div class="big-stage-modal stage-routine-preview-modal" role="dialog" aria-modal="true" aria-label="Stage Sheet Preview"><div class="big-stage-dialog stage-sheet-preview-dialog"><div class="stage-sheet-preview-toolbar"><div><small>Stage Sheet Preview</small><h3>${esc(routineName)}</h3></div><button class="big-stage-close" type="button" data-stage-preview-close aria-label="Close">×</button></div><article class="stage-sheet-paper stage-routine-preview-paper"><header class="stage-sheet-title-block"><h2>Recital ${esc(state.activeRecital)}</h2><div class="stage-sheet-header-row"><div class="stage-sheet-routine-summary"><div class="stage-sheet-routine-heading"><span class="stage-sheet-order-number" style="background:${esc(teacherColor(teachers[0]))}">${index+1}</span><strong>${esc(routineName)}</strong></div><div class="stage-sheet-routine-tags"><span class="stage-sheet-teacher-tag" style="background:${esc(teacherColor(teachers[0]))}">${esc(teachers.join(" + "))}</span><span class="stage-sheet-style-tag">${esc(group.requirement==="either"?"Undecided":title(group.requirement))}</span></div></div><div class="stage-sheet-class-summary"><strong>${esc(schools.join(" + "))}</strong><span>${esc(classNames.join(" + "))}</span><div>${boys?`<b>${students.length} Dancers</b>`:""}<i>${Math.max(0,students.length-boys)} Girls</i>${boys?`<em>${boys} Boys</em>`:""}</div></div></div></header><section class="stage-preview-notes"><div><h4>Beginning Position</h4><p><b>Feet:</b> ${esc(position.feet||"")}<br><b>Arms:</b> ${esc(position.arms||"")}<br><b>Facing:</b> ${esc(position.facing||"")}</p></div><div><h4>Staging Notes</h4><p>${esc(draft.placement||"")}</p></div>${draft.propsEnabled?`<div class="is-prop"><h4>${esc(draft.propTitle||"Props")} · Qty ${draft.propQuantity||1}</h4><p>${esc(draft.propInstructions||"")}</p></div>`:""}</section>${draft.backRow?row(12):""}<div class="stage-preview-center-star">CS</div>${row(0)}</article><footer class="stage-sheet-actions"><button type="button" data-stage-preview-close>Back to Editor</button><button type="button" class="is-primary" onclick="window.print()">Print Stage Sheet</button></footer></div></div>`;
  };
  const decorateRoutineReminderField = () => {
    const fields=document.querySelector(".stage-sheet-modal .stage-sheet-fields");
    if(!fields||fields.querySelector('[data-stage-sheet-field="reminder"]'))return;
    const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{}}),label=document.createElement("label");
    label.className="stage-dancer-reminder-field";
    label.innerHTML=`<span>Dancer Reminder</span><textarea data-stage-sheet-field="reminder" placeholder="Example: Big smiles and eyes up">${esc(draft.reminder||"")}</textarea>`;
    const props=fields.querySelector(".stage-props-editor");
    fields.insertBefore(label,props||null);
  };
  const decorateSelectedPropTools = () => {
    const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||{},quantity=document.querySelector(".stage-sheet-modal .stage-prop-quantity");
    if(!quantity||!draft.propTitle)return;
    const icon=document.createElement("span");
    icon.className="stage-selected-prop-icon";
    icon.setAttribute("aria-label",`${draft.propTitle} preview`);
    icon.innerHTML=propVisualMarkup(draft.propTitle);
    const button=document.createElement("button");
    button.type="button";
    button.className="stage-place-prop-button";
    button.dataset.stagePlaceProp="";
    button.textContent="Place Prop";
    quantity.append(icon,button);
  };
  const decorateRoutinePreviewReminder = () => {
    const paper=document.querySelector(".stage-routine-preview-paper");
    if(!paper)return;
    const key=stageSheetDraftKey(),reminder=String(state.stageSheetDrafts[key]?.reminder||"").trim();
    paper.classList.toggle("has-reminder",Boolean(reminder));
    paper.dataset.reminder=reminder;
    const summary=paper.querySelector(".stage-sheet-class-summary");
    if(summary)summary.dataset.reminder=reminder;
  };
  const decorateRoutinePreviewCrossouts = () => {
    const paper=document.querySelector(".stage-routine-preview-paper");
    if(!paper)return;
    const key=stageSheetDraftKey(),inactive=state.stageSheetDrafts[key]?.inactive||{};
    paper.querySelectorAll(".stage-routine-preview-lineup").forEach((lineup,rowIndex)=>{
      const offset=paper.querySelectorAll(".stage-routine-preview-lineup").length>1&&rowIndex===0?12:0;
      [...lineup.children].forEach((position,index)=>position.classList.toggle("is-crossed-out",Boolean(inactive[String(offset+index+1)])));
    });
  };
  const decorateRoutinePreviewProps = () => {
    const paper=document.querySelector(".stage-routine-preview-paper"),dialog=paper?.closest(".stage-routine-preview-modal .big-stage-dialog");
    if(!paper||!dialog)return;
    const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||{},quantity=Math.max(1,Number(draft.propQuantity)||1),title=draft.propTitle||"Prop";
    if(!draft.propsEnabled||!draft.propTitle)return;
    draft.propPlacements=Array.isArray(draft.propPlacements)?draft.propPlacements.slice(0,quantity):[];
    while(draft.propPlacements.length<quantity)draft.propPlacements.push(null);
    const icon=()=>propVisualMarkup(title);
    draft.propPlacements.forEach((placement,index)=>{if(!placement)return;paper.insertAdjacentHTML("beforeend",`<button type="button" draggable="true" class="stage-placed-prop" data-stage-preview-prop="${index}" style="left:${Number(placement.x)||50}%;top:${Number(placement.y)||50}%" aria-label="Move ${esc(title)} ${index+1}">${icon()}</button>`);});
    if(draft.placingProps){const unplaced=draft.propPlacements.map((placement,index)=>placement?"":`<button type="button" draggable="true" data-stage-preview-prop="${index}">${icon()}<small>${esc(title)} ${index+1}</small></button>`).join("");dialog.querySelector(".stage-sheet-preview-toolbar")?.insertAdjacentHTML("afterend",`<section class="stage-props-needing-placement"><div><h4>Props Needing Placement</h4><p>Drag each prop anywhere onto the stage sheet.</p></div><div>${unplaced||'<strong>All Props Placed</strong>'}</div></section>`);}
    dialog.querySelectorAll("[data-stage-preview-prop]").forEach((item)=>item.addEventListener("dragstart",(event)=>{event.dataTransfer.setData("text/stage-prop",item.dataset.stagePreviewProp);event.dataTransfer.effectAllowed="move";}));
    paper.addEventListener("dragover",(event)=>{if(event.dataTransfer.types.includes("text/stage-prop")){event.preventDefault();event.dataTransfer.dropEffect="move";}});
    paper.addEventListener("drop",(event)=>{const propIndex=Number(event.dataTransfer.getData("text/stage-prop"));if(!Number.isInteger(propIndex))return;event.preventDefault();const rect=paper.getBoundingClientRect();draft.propPlacements[propIndex]={x:Math.max(2,Math.min(98,((event.clientX-rect.left)/rect.width)*100)),y:Math.max(2,Math.min(98,((event.clientY-rect.top)/rect.height)*100))};render();});
  };
  const clearZeroBoyCounts = () => root()?.querySelectorAll(".stage-recital-boy-count").forEach((cell)=>{if(cell.textContent.trim()==="0")cell.textContent="";});
  const decorateStageSheetButtons = () => {
    const table=root()?.querySelector(".stage-recital-table");if(!table)return;
    const heads=table.querySelector(".stage-recital-column-heads");
    if(heads){const routine=[...heads.children].find(cell=>cell.textContent.trim()==="Routine");if(routine)heads.insertBefore(routine,heads.children[2]);}
    if(heads&&!heads.querySelector(".stage-sheet-heading"))heads.insertAdjacentHTML("beforeend",'<span class="stage-sheet-heading">Stage Sheet</span>');
    table.querySelectorAll(".stage-recital-routines>article").forEach((row,index)=>{const routine=row.querySelector(".stage-recital-routine-title");if(routine)row.insertBefore(routine,row.children[2]);if(!row.querySelector(".stage-sheet-button"))row.insertAdjacentHTML("beforeend",`<button type="button" class="stage-sheet-button" data-stage-sheet="${index}" aria-label="Edit Stage Sheet for Performance ${index+1}" title="Edit Stage Sheet"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m16 3 5 5-12 12-6 1 1-6Z M14 5l5 5" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`);});
  };
  const decorateRoutineTapeExclusions = () => {
    const modal=document.querySelector(".stage-sheet-modal"),unit=activeStageSheetUnit();if(!modal||!unit)return;const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{},inactive:{},assignments:{}});draft.inactive=draft.inactive||{};draft.assignments=draft.assignments||{};
    const lineup=modal.querySelector(".stage-tape-lineup"),patterns=["scales","rainbow","floral","sparkle","frog","daisy","checker","disco","mushroom","retro","stars","watercolor"],studentMap=new Map(),multiSchool=new Set(unit.classes.map((item)=>item.school)).size>1,combined=unit.classes.length>1;unit.classes.forEach((item)=>item.students.forEach((student,studentIndex)=>studentMap.set(String(student.id||student.student_id||`${item.id}:${studentIndex}`),{student,school:item.school,teacher:item.teacher})));Object.entries(draft.assignments).forEach(([slot,studentKey])=>{if(isNoRecital(studentMap.get(studentKey)?.student))delete draft.assignments[slot];});
    const shortName=(student)=>{const first=student.preferredName||student.firstName||"Dancer",last=String(student.lastName||"").trim();return `${first}${last?` ${last.charAt(0)}.`:""}`;},rowMarkup=(offset)=>patterns.map((fallback,position)=>{const slot=String(offset+position+1),fill=state.masterTapeSlots[slot]||{pattern:fallback},fillTitle=fill.name||title(fill.pattern||fallback),fillMarkup=fill.url?`<img class="stage-tape-square" src="${esc(fill.url)}" alt="${esc(fillTitle)}">`:`<span class="stage-tape-square is-${esc(fill.pattern||fallback)}" aria-label="${esc(fillTitle)}"></span>`,studentKey=draft.assignments[slot]||"",assignment=studentMap.get(studentKey),student=assignment?.student,crossed=Boolean(draft.inactive[slot]);return `<article class="${student?"is-assigned":"is-empty-position"} ${crossed?"is-crossed-out":""}" style="--roster-color:${esc(teacherColor(assignment?.teacher||"Teacher"))}" data-stage-tape-drop="${slot}" role="group" tabindex="0" aria-label="Tape Position ${slot}${student?` · ${esc(boardDancerName(student))}`:""}" ${student?`draggable="true" data-stage-assigned-student="${esc(studentKey)}"`:""}>${fillMarkup}${student?`<span class="stage-roster-profile ${combined?"is-combined":""}">${student.photo?`<img src="${esc(student.photo)}" alt="">`:esc(boardDancerInitials(student))}</span>`:""}<strong>${student?esc(multiSchool?shortName(student):boardDancerName(student)):"&nbsp;"}</strong>${student&&multiSchool?`<small class="stage-tape-student-school">${esc(assignment.school)}</small>`:""}<small class="stage-tape-fill-title">${esc(fillTitle)}</small><button type="button" class="stage-tape-exclude" data-stage-tape-exclude="${slot}" aria-label="${crossed?"Restore":"Cross out"} this tape position">×</button></article>`;}).join("");
    lineup.innerHTML=rowMarkup(0);lineup.insertAdjacentHTML("beforebegin",`<div class="stage-lineup-controls"><span class="stage-builder-center-star" aria-label="Center Stage">CS</span><button type="button" data-stage-routine-back-row>${draft.backRow?"− Remove Back Row":"+ Add Back Row"}</button></div>`);if(draft.backRow)lineup.insertAdjacentHTML("afterend",`<div class="stage-tape-lineup is-back-row">${rowMarkup(12)}</div>`);modal.querySelectorAll(".stage-tape-lineup article.is-assigned").forEach((article)=>{const profile=article.querySelector(".stage-roster-profile");if(!profile)return;profile.draggable=true;profile.dataset.stageAssignedStudent=article.dataset.stageAssignedStudent;profile.dataset.stageSourceSlot=article.dataset.stageTapeDrop;profile.setAttribute("title","Drag to Move This Dancer");});
  };
  const decorateRoutineStudentRoster = () => {
    const modal=document.querySelector(".stage-sheet-modal"),unit=activeStageSheetUnit();if(!modal||!unit)return;const {classes}=unit,teachers=[...new Set(classes.map((item)=>item.teacher))],schools=[...new Set(classes.map((item)=>item.school))],combined=classes.length>1,multiTeacher=teachers.length>1,multiSchool=schools.length>1,groups=[];
    classes.forEach((item)=>{const groupKey=multiTeacher?`teacher:${item.teacher}`:multiSchool?`school:${item.school}`:"routine",label=multiTeacher?`${item.teacher}'s Dancers`:multiSchool?`${item.school}'s Dancers`:"Routine Dancers";let group=groups.find((candidate)=>candidate.key===groupKey);if(!group){group={key:groupKey,label,teacher:item.teacher,students:[]};groups.push(group);}item.students.forEach((student,studentIndex)=>group.students.push({student,school:item.school,key:String(student.id||student.student_id||`${item.id}:${studentIndex}`)}));});
    const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{},assignments:{}}),assigned=new Set(Object.values(draft.assignments||{})),shortName=(student)=>{const first=student.preferredName||student.firstName||"Dancer",last=String(student.lastName||"").trim();return `${first}${last?` ${last.charAt(0)}.`:""}`;},markup=`<section class="stage-sheet-roster"><header><h4>Dancers Needing Placement</h4><p>Choose a dancer, then tap a tape square below. You can also drag dancers into place.</p></header><div class="stage-sheet-roster-groups">${groups.map((group)=>{const waiting=group.students.filter(({student,key})=>isNoRecital(student)||!assigned.has(key));return waiting.length?`<section style="--roster-color:${esc(teacherColor(group.teacher))}"><h5>${esc(group.label)}</h5><div>${waiting.map(({student,school,key:studentKey})=>{const noRecital=isNoRecital(student);return `<article class="${noRecital?"is-no-recital":""}" ${noRecital?"":`draggable="true" role="button" tabindex="0" aria-pressed="false" data-stage-roster-student="${esc(studentKey)}"`}><span class="stage-roster-profile ${combined?"is-combined":""}">${noRecital?"×":student.photo?`<img src="${esc(student.photo)}" alt="">`:esc(boardDancerInitials(student))}</span><strong>${esc(multiSchool?shortName(student):boardDancerName(student))}</strong>${multiSchool?`<small>${esc(school)}</small>`:""}</article>`;}).join("")}</div></section>`:"";}).join("")||`<p class="stage-roster-complete">All dancers have been placed.</p>`}</div></section>`;modal.querySelector(".stage-tape-builder")?.insertAdjacentHTML("beforebegin",markup);
  };
  const stagePositionSelector = "[data-stage-roster-student],[data-stage-tape-drop]";
  const paintStageDancerSelection = (modal) => {
    modal.querySelectorAll(stagePositionSelector).forEach((control) => {
      const selected = Boolean(selectedStageDancer) && selectedStageDancer === (control.dataset.stageRosterStudent || control.dataset.stageAssignedStudent);
      control.classList.toggle("is-stage-dancer-selected", selected);
      if (control.hasAttribute("data-stage-roster-student")) control.setAttribute("aria-pressed", String(selected));
    });
  };
  const assignStageDancer = (studentKey, targetSlot) => {
    const draft = state.stageSheetDrafts[stageSheetDraftKey()];
    if (!draft) return;
    const assignments = draft.assignments ||= {};
    for (const slot of Object.keys(assignments)) {
      if (assignments[slot] === studentKey) delete assignments[slot];
    }
    assignments[targetSlot] = studentKey;
    selectedStageDancer = "";
    render();
  };
  document.addEventListener("keydown", (event) => {
    if (!["Enter", " "].includes(event.key) || !event.target.matches?.(stagePositionSelector)) return;
    event.preventDefault();
    event.target.click();
  });
  const decorateRoutinePositionPrompts = () => {
    const modal=document.querySelector(".stage-sheet-modal"),field=modal?.querySelector('[data-stage-sheet-field="start"]'),notes=modal?.querySelector('[data-stage-sheet-field="placement"]'),props=modal?.querySelector('[data-stage-sheet-field="props"]'),key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{}});draft.position=draft.position||{feet:"",arms:"",facing:""};draft.propQuantity=Math.max(1,Number(draft.propQuantity)||1);if(field){const wrapper=document.createElement("div");wrapper.className="stage-beginning-field";wrapper.innerHTML=`<span>Beginning Position</span><div>${[["feet","Feet"],["arms","Arms"],["facing","Facing"]].map(([name,label])=>`<label><b>${label}:</b><input type="text" data-stage-position-field="${name}" value="${esc(draft.position[name]||"")}"></label>`).join("")}</div>`;field.closest("label")?.replaceWith(wrapper);}if(notes){const label=notes.closest("label")?.querySelector("span");if(label)label.textContent="Staging Notes";notes.placeholder="Example: Start 5 feet behind and skip up";}if(props){const section=document.createElement("section");section.className=`stage-props-editor ${draft.propsEnabled?"is-open":""}`;section.innerHTML=`<header><button type="button" data-stage-props-toggle aria-pressed="${Boolean(draft.propsEnabled)}"><span>Props</span><i></i></button></header>${draft.propsEnabled?`<div class="stage-props-body"><div class="stage-props-top"><label><span>Title</span><select data-stage-prop-select><option value="">Select a Prop…</option>${state.savedProps.map((prop)=>`<option value="${esc(prop)}" ${draft.propTitle===prop?"selected":""}>${esc(prop)}</option>`).join("")}<option value="__add__">+ Add Prop</option></select></label><div class="stage-prop-quantity"><span>Quantity</span><div><button type="button" data-stage-prop-quantity="-1" aria-label="Decrease Quantity">−</button><strong>${draft.propQuantity}</strong><button type="button" data-stage-prop-quantity="1" aria-label="Increase Quantity">+</button></div></div></div><label class="stage-prop-instructions"><span>Instructions</span><textarea data-stage-prop-instructions placeholder="Add placement, handling, or backstage instructions">${esc(draft.propInstructions||draft.props||"")}</textarea></label></div>`:""}`;const header=section.querySelector("header"),toggle=header?.querySelector("button"),toggleLabel=toggle?.querySelector("span");toggleLabel?.remove();toggle?.setAttribute("aria-label","Toggle Props");header?.insertAdjacentHTML("afterbegin","<span>Props</span>");props.closest("label")?.replaceWith(section);}
  };
  const decorateRoutinePreviewButton = () => {
    const button=document.querySelector('.stage-sheet-modal .stage-sheet-actions [data-stage-sheet-close]');if(!button)return;button.removeAttribute("data-stage-sheet-close");button.setAttribute("data-stage-sheet-preview","");button.textContent="Preview";
  };
  const decorateMasterStageSheetButton = () => {
    if(state.section!=="shows")return;const actions=root()?.querySelector(".big-stage-actions");if(!actions||actions.querySelector("[data-stage-master-sheet]"))return;
    const addShow=actions.querySelector("[data-stage-new]");const button='<button class="secondary" type="button" data-stage-master-sheet>Master Stage Sheet</button>';addShow?addShow.insertAdjacentHTML("beforebegin",button):actions.insertAdjacentHTML("beforeend",button);
  };
  const decorateMasterBackRow = () => {
    const modal=document.querySelector(".stage-master-sheet-modal");if(!modal)return;const toolbar=modal.querySelector(".stage-sheet-preview-toolbar");
    const printButton=modal.querySelector(".stage-sheet-actions [data-stage-master-close]");if(printButton){printButton.removeAttribute("data-stage-master-close");printButton.setAttribute("data-stage-master-print","");printButton.textContent="Print Blanks";}
    const fields=state.stagePrintOptions.fields,fieldMap={recital:["recital"],routine:["order","routine"],teacher:["teacher"],style:["style"],school:["school"],class:["class"],counts:["dancers","boys"]};modal.classList.toggle("hide-stage-counts",fields.counts===false);Object.entries(fieldMap).forEach(([field,placeholders])=>placeholders.forEach((placeholder)=>{const element=modal.querySelector(`[data-stage-placeholder="${placeholder}"]`);if(element)element.style.visibility=fields[field]===false?"hidden":"";}));
    if(!state.masterBackRow)return;const paper=modal.querySelector(".stage-sheet-paper"),front=paper?.querySelector(".stage-sheet-dancer-strip");if(!paper||!front||paper.querySelector(".is-back-row"))return;
    const defaults=["scales","rainbow","floral","sparkle","frog","daisy","checker","disco","mushroom","retro","stars","watercolor"],row=document.createElement("section");row.className="stage-sheet-dancer-strip is-back-row";row.innerHTML=defaults.map((pattern,index)=>{const slot=String(index+13),fill=state.masterTapeSlots[slot]||{pattern};return `<button type="button" class="${state.activeTapeSlot===slot?"is-active":""}" data-stage-master-slot="${slot}">${fill.url?`<img src="${esc(fill.url)}" alt="">`:`<span class="stage-tape-square is-${esc(fill.pattern||pattern)}"></span>`}<small>Change Fill</small></button>`;}).join("");front.insertAdjacentElement("beforebegin",row);front.insertAdjacentHTML("beforebegin",'<div class="stage-row-notes-space" aria-label="Back Row Notes Space"><span>Back Row Notes</span></div>');
  };
  const decorateMasterFillTitles = () => {
    const modal=document.querySelector(".stage-master-sheet-modal"),defaults=["scales","rainbow","floral","sparkle","frog","daisy","checker","disco","mushroom","retro","stars","watercolor"];if(!modal)return;modal.querySelectorAll("[data-stage-master-slot]").forEach((button)=>{if(button.querySelector(".stage-master-fill-title"))return;const slot=Number(button.dataset.stageMasterSlot),fallback=defaults[(slot-1)%defaults.length],fill=state.masterTapeSlots[String(slot)]||{pattern:fallback},label=fill.name||title(fill.pattern||fallback);button.insertAdjacentHTML("afterbegin",`<span class="stage-master-fill-title">${esc(label)}</span>`);});
  };
  const decorateMasterPropManagement = () => {
    const footer=document.querySelector(".stage-master-sheet-modal .stage-sheet-actions");
    if(!footer||footer.querySelector("[data-stage-prop-management]"))return;
    footer.insertAdjacentHTML("afterbegin",'<button type="button" class="stage-prop-management-button" data-stage-prop-management>Prop Management</button>');
  };
  const decorateLockedRecitalOptions = () => root()?.querySelectorAll("[data-stage-recital-teacher-show]").forEach((select)=>{const teacherId=select.dataset.stageRecitalTeacherShow;[...select.options].forEach((option)=>{const show=Number(option.value);if(!show)return;const locked=Object.entries(state.recitalTeacherShows).find(([letter,values])=>letter!==state.activeRecital&&Number(values[teacherId])===show&&state.recitalLocks[letter]?.[teacherId]);if(locked){option.disabled=true;option.textContent=`Show ${show} — Locked to Recital ${locked[0]}`;}});});
  const teacherPortalLock = () => state.teacherPortal ? Object.keys(state.recitalLocks).find((recital)=>Boolean(state.recitalLocks[recital]?.[state.boardTeacher])) || "" : "";
  const decorateTeacherPortal = () => {
    const app=root();if(!app||!state.teacherPortal)return;
    const lockedRecital=teacherPortalLock();app.classList.toggle("is-teacher-planner-locked",Boolean(lockedRecital));
    if(!lockedRecital)return;
    const shell=app.querySelector(".big-stage-shell");
    shell?.insertAdjacentHTML("afterbegin",`<div class="big-stage-note teacher-planner-lock-note"><strong>Locked in Director Dashboard</strong><span>Recital ${esc(lockedRecital)} is locked by the director. You can review this plan, but changes are turned off.</span></div>`);
    app.querySelectorAll("button,select,input,textarea").forEach((control)=>{control.disabled=true;control.setAttribute("aria-disabled","true");});
    app.querySelectorAll('[draggable="true"]').forEach((item)=>item.setAttribute("draggable","false"));
  };
  const fitTeacherStageSheet = () => {
    if (document.body.dataset.mode !== "teacher") return;
    const modal = document.querySelector(".stage-sheet-modal"), host = document.querySelector(".phone-screen");
    const dialog = modal?.querySelector(".big-stage-dialog");
    if (!host || !dialog) return;
    const rect = host.getBoundingClientRect(), top = Math.max(0,rect.top);
    const height = Math.max(0,Math.min(window.innerHeight-top,rect.height));
    if (!rect.width || !height) return;
    modal.classList.add("is-phone-landscape");
    host.append(modal);
    Object.assign(modal.style,{left:`${rect.left}px`,top:`${top}px`,width:`${rect.width}px`,height:`${height}px`});
    Object.assign(dialog.style,{width:`${height}px`,height:`${rect.width}px`});
  };
  const render = () => {
    if(!root())return;
    const previousSheet = document.querySelector(".stage-sheet-modal");
    const scroll = previousSheet?.querySelector(".big-stage-dialog")?.scrollTop || 0;
    const tapeScroll = previousSheet?.querySelector(".stage-tape-builder")?.scrollLeft || 0;
    previousSheet?.remove();document.querySelector(".stage-master-sheet-modal")?.remove();document.querySelector(".stage-print-setup-modal")?.remove();document.querySelector(".stage-fill-chooser-modal")?.remove();document.querySelector(".stage-routine-preview-modal")?.remove();document.querySelector(".stage-prop-management-modal")?.remove();
    const body=state.view==="board"?teacherPlanningBoard():state.view==="teacher"?teacherView():state.view==="school"?schoolView():state.view==="routine"?routineView():state.view==="conflicts"?conflictsView():showView();
    const conflictCount=unresolvedRecitalConflictCount();
    const matching=`<nav class="stage-view-tabs" aria-label="Recital Planning Views">${[["board","Planning Board",""],["teacher","Compatible Combos",""],["show","Recitals",""],["conflicts","Recital Conflicts",conflictCount]].map(([key,label,count])=>`<button class="${key==="conflicts"&&Number(count)>0?"has-alert":""}" data-stage-view="${key}" aria-pressed="${state.view===key}">${label}${count!==""?`<small>${count}</small>`:""}</button>`).join("")}</nav>${state.notice?`<div class="big-stage-note">${esc(state.notice)}</div>`:""}${state.view==="teacher"?filterMarkup():""}${state.loading?`<div class="stage-empty">Analyzing current classes, ages, recital needs, and family links…</div>`:body}`;
    root().innerHTML=`<div class="big-stage-shell"><nav class="stage-section-toggle" aria-label="The Big Stage Sections"><button data-stage-section="shows" aria-pressed="${state.section==="shows"}">Show Production</button><button data-stage-section="matching" aria-pressed="${state.section==="matching"}">Recital Matching</button></nav>${state.section==="shows"?productionView():matching}</div>`;decorateCombineToggles();alignCombinedHeaderControls();decorateRoutineTypeControls();decoratePendingShowColumn();decorateSchoolColumnDragging();clearZeroBoyCounts();decorateLockedRecitalOptions();decorateStageSheetButtons();decorateMasterStageSheetButton();decorateTeacherPortal();if(state.stageSheetIndex!==""){document.body.insertAdjacentHTML("beforeend",stageSheetModalMarkup());decorateRoutinePositionPrompts();decorateRoutineReminderField();decorateSelectedPropTools();decorateRoutineStudentRoster();decorateRoutineTapeExclusions();decorateRoutinePreviewButton();fitTeacherStageSheet();const sheet=document.querySelector(".stage-sheet-modal");if(sheet){paintStageDancerSelection(sheet);sheet.querySelector(".big-stage-dialog").scrollTop=scroll;sheet.querySelector(".stage-tape-builder").scrollLeft=tapeScroll;}}if(state.masterStageSheet)document.body.insertAdjacentHTML("beforeend",masterStageSheetModalMarkup());decorateMasterBackRow();decorateMasterFillTitles();decorateMasterPropManagement();if(state.stagePrintSetup)document.body.insertAdjacentHTML("beforeend",stagePrintSetupMarkup());if(state.activeTapeSlot)document.body.insertAdjacentHTML("beforeend",stageFillChooserMarkup());if(state.stageSheetPreview){document.body.insertAdjacentHTML("beforeend",routineStageSheetPreviewMarkup());decorateRoutinePreviewReminder();decorateRoutinePreviewCrossouts();decorateRoutinePreviewProps();}if(state.propManagement)document.body.insertAdjacentHTML("beforeend",propManagementMarkup());
  };
  const initialize = async (force=false) => {
    if(document.body.dataset.tourMode!=="true"&&!window.dtCurrentProfile?.id)return;
    if(!state.savedTapeFills.length){try{state.savedTapeFills=JSON.parse(localStorage.getItem("dt-master-stage-saved-fills")||"[]");}catch(error){state.savedTapeFills=[];}}
    try{const props=JSON.parse(localStorage.getItem("dt-stage-saved-props")||"null"),icons=JSON.parse(localStorage.getItem("dt-stage-prop-icons")||"{}");if(Array.isArray(props)&&props.length)state.savedProps=props;if(icons&&typeof icons==="object")state.propIcons=icons;}catch(error){console.warn("Saved props could not be loaded.",error);}
    if(state.loading)return;state.loading=true;render();
    try {
    const liveTeacherId = document.body.dataset.tourMode !== "true" && window.dtCurrentProfile?.role === "teacher"
      ? String(window.dtCurrentProfile.id) : "";
    state.classes=(document.body.dataset.tourMode==="true"?tourPlannerClasses():activeRosterClasses().flatMap(planningClassRecords))
      .filter((item)=>item.id&&(!liveTeacherId||item.teacherId===liveTeacherId));
    const workspace=force?null:await loadPlannerWorkspace(),persisted=force?state.groups.filter((group)=>["approved","modified","locked"].includes(group.decision)):workspace||await loadPersisted();
    const generated=generatedGroups(state.classes);
    state.groups=enforceStageCapacity(enforceUniqueRoutinePerSchool(mergePlans(generated,workspace||persisted)));state.persisted=true;state.loading=false;
    const adjusted=state.groups.some((group)=>group.schoolRuleAdjusted);
    state.notice=adjusted?"Classes at the same school were separated into different routines.":force?"Suggestions recalculated. Approved, modified, and locked decisions were preserved.":"";if(!state.showPlan||!Object.keys(state.showPlan.classShow||{}).length)buildShows(false);ensureRecitalAssignments();seedTourComboExample();rebuildCrossTeacherSuggestions();if(!adjusted&&!force)state.notice="";render();window.dispatchEvent(new CustomEvent("dt:recital-planner-ready"));
    } catch(error) { state.loading=false; console.error("Big Stage saved plans could not load",error); if(root())root().innerHTML=`<div class="stage-empty">Saved planning work could not load. Refresh to try again. No planning changes have been saved.</div>`; }
  };
  const refreshBoardGroup = (group) => {
    group.classes=group.classes.filter(Boolean);
    group.teacherIds=[...new Set(group.classes.map((item)=>item.teacherId))];
    group.requirement=group.classes[0]?.requirement||"either";
    group.stageSets=group.stageSets.map((set)=>set.filter((item)=>group.classes.some((candidate)=>candidate.id===item.id))).filter((set)=>set.length);
    const staged=new Set(group.stageSets.flatMap((set)=>set.map((item)=>item.id)));
    group.classes.filter((item)=>!staged.has(item.id)).forEach((item)=>group.stageSets.push([item]));
    group.relationship=group.stageSets.some((set)=>set.length>1)?"share":group.classes.length>1?"share":"separate";
    group.quality=qualityFor(group.classes);group.analysis=analysisFor(group.classes,group.crossTeacher);group.decision=group.decision==="suggested"?"modified":group.decision;
  };
  const combineBoardClasses = async (group,leftId) => {
    const left=group.classes.find(item=>item.id===leftId);if(!left)return;
    const members=[left,...combineOptionsFor(group,left)];if(members.length<2)return;
    if(members.reduce((sum,item)=>sum+item.count,0)>STAGE_CAP){state.notice="Classes cannot perform together with more than 12 dancers.";render();return;}
    rememberPlannerState();
    group.manualCombination=true;
    const combinedIds=new Set(members.map(item=>item.id));
    group.stageSets=group.stageSets.map(set=>set.filter(item=>!combinedIds.has(item.id))).filter(set=>set.length);
    group.stageSets.push(members);
    refreshBoardGroup(group);
    const fallback=members.every(item=>item.requirement===left.requirement)?left.requirement:"either";
    group.requirement=majorityRecitalRequirement(members,fallback);
    await persistGroup(group);
    await savePlannerWorkspace();
    state.notice=`${members.length} classes in the same show are combined.`;render();
  };
  document.addEventListener("change", async (event) => {
    if(event.target.matches("[data-stage-combo-open]")){
      const key=event.target.dataset.stageComboOpen,previous={...state.comboOpenSets};
      rememberPlannerState();state.comboOpenSets={...state.comboOpenSets,[key]:event.target.checked};
      if(!await savePlannerWorkspace()){state.comboOpenSets=previous;state.history.pop();event.target.checked=previous[key]===true;state.notice="Combo availability could not be saved. Please try again.";render();return;}
      rebuildCrossTeacherSuggestions();state.notice="Combo availability saved.";render();return;
    }

    const propSelect=event.target.closest("[data-stage-prop-select]");if(propSelect){const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{}});if(propSelect.value==="__add__"){const added=String(window.prompt("Add Prop Title","")||"").trim();if(added){if(!state.savedProps.includes(added))state.savedProps.push(added);draft.propTitle=added;}render();return;}draft.propTitle=propSelect.value;render();return;}
    const printBackRow=event.target.closest("[data-stage-print-back-row]");if(printBackRow){state.stagePrintOptions.backRow=printBackRow.checked;return;}
    const printField=event.target.closest("[data-stage-print-field]");if(printField){state.stagePrintOptions.fields[printField.dataset.stagePrintField]=printField.checked;return;}
    const printFilterType=event.target.closest("[data-stage-print-filter-type]");if(printFilterType){state.stagePrintOptions.filterType=printFilterType.value;state.stagePrintOptions.filterValue="";render();return;}
    const printFilterValue=event.target.closest("[data-stage-print-filter-value]");if(printFilterValue){state.stagePrintOptions.filterValue=printFilterValue.value;return;}
    const savedFill=event.target.closest("[data-stage-saved-fill]");if(savedFill&&savedFill.value&&state.activeTapeSlot){const [kind,value]=savedFill.value.split(":");state.masterTapeSlots[state.activeTapeSlot]=kind==="saved"?state.savedTapeFills[Number(value)]:{pattern:value};render();return;}
    const fillUpload=event.target.closest("[data-stage-fill-upload]");if(fillUpload?.files?.[0]&&state.activeTapeSlot){const file=fillUpload.files[0],url=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);}),suggested=file.name.replace(/\.[^.]+$/,"").trim()||`Saved Fill ${state.savedTapeFills.length+1}`,entered=window.prompt("Add a Fill Title",suggested),name=String(entered||suggested).trim()||suggested,fill={name,url};state.savedTapeFills.push(fill);state.masterTapeSlots[state.activeTapeSlot]=fill;try{localStorage.setItem("dt-master-stage-saved-fills",JSON.stringify(state.savedTapeFills));}catch(error){console.warn("Saved fill could not be stored locally.",error);}render();return;}
    const showColor=event.target.closest("[data-stage-show-color]");if(showColor){state.showColors[showColor.dataset.stageShowColor]=showColor.value;render();return;}
    const filter=event.target.closest("[data-stage-filter]");if(filter){state.filters[filter.dataset.stageFilter]=filter.value;render();return;}
    const recitalTeacherShow=event.target.closest("[data-stage-recital-teacher-show]");if(recitalTeacherShow){if(state.recitalSaving)return;const before=plannerSnapshot(),historyEntry=state.history[state.history.length-1];const recital=state.activeRecital,teacherId=recitalTeacherShow.dataset.stageRecitalTeacherShow,show=Number(recitalTeacherShow.value)||null,assignments=state.recitalTeacherShows[recital]||(state.recitalTeacherShows[recital]={});if(state.recitalLocks[recital]?.[teacherId]){state.notice="Unlock this teacher show before changing it.";render();return;}if(show){const partners=linkedTeacherShowsFor(teacherId,show),requested=[{teacherId,show},...partners],lockedConflict=Object.entries(state.recitalTeacherShows).find(([letter,values])=>letter!==recital&&requested.some((entry)=>Number(values[entry.teacherId])===entry.show&&state.recitalLocks[letter]?.[entry.teacherId]));if(lockedConflict){state.notice=`That teacher show is locked on Recital ${lockedConflict[0]}. Unlock it before moving it.`;render();return;}requested.forEach((entry)=>{Object.entries(state.recitalTeacherShows).forEach(([letter,values])=>{if(letter!==recital&&Number(values[entry.teacherId])===entry.show)delete values[entry.teacherId];});assignments[entry.teacherId]=entry.show;});state.notice=`Teacher show added to Recital ${recital}${partners.length?" with its linked show":""}.`;}else{delete assignments[teacherId];state.notice=`Teacher removed from Recital ${recital}.`;}await persistRecitalSelection(before,state.notice,historyEntry);return;}
    const schoolShow=event.target.closest("[data-stage-school-show]");if(schoolShow){const school=schoolShow.dataset.stageSchoolShow,show=Number(schoolShow.value)||null,linked=linkedCombinedSchools(school);setSchoolShow(school,show);state.notice=show?(linked.length>1?`${linked.join(" + ")} moved together to Show ${show}.`:`${school} moved to Show ${show}.`):`${linked.join(" + ")} moved to the Planning Pool.`;render();return;}
    const card=event.target.closest("[data-stage-group]");if(!card)return;const group=state.groups.find((item)=>item.id===card.dataset.stageGroup);if(!group)return;
    if(event.target.matches("[data-stage-routine-theme]")){group.theme=routineThemes.includes(event.target.value)?event.target.value:"";group.decision=group.decision==="suggested"?"modified":group.decision;await persistGroup(group);await savePlannerWorkspace();state.notice=group.theme?`${group.theme} selected as this routine’s theme.`:"Routine theme cleared.";render();return;}
    if(event.target.matches("[data-stage-routine-song]")){const song=recitalPlaylistSongs().find((item)=>item.id===event.target.value);group.songId=song?.id||"";group.songTitle=song?.title||"";group.decision=group.decision==="suggested"?"modified":group.decision;await persistGroup(group);state.notice=song?`${song.title} assigned to this routine.`:"Song assignment cleared.";render();return;}
    if(event.target.matches("[data-stage-routine-type]")){group.requirement=event.target.value;group.decision=group.decision==="suggested"?"modified":group.decision;await persistGroup(group);state.notice=`Routine marked ${event.target.value==="either"?"Undecided":title(event.target.value)}. Individual class designations were not changed.`;render();return;}
    if(event.target.matches("[data-stage-relation]")){group.relationship=event.target.value;group.decision="modified";if(group.crossTeacher&&group.relationship!=="combine")group.showsLinked=false;group.stageSets=group.relationship==="combine"?[group.classes]:group.classes.map((item)=>[item]);if(group.relationship==="combine"&&group.classes.reduce((sum,item)=>sum+item.count,0)>STAGE_CAP){group.relationship="share";group.stageSets=bestCombineSets(group.classes);state.notice="That full combine exceeds 12 dancers, so it remains shared choreography with safe stage groups.";}await persistGroup(group);render();}
    if(event.target.matches("[data-stage-link-shows-choice]")){group.showsLinked=event.target.checked;state.notice=group.showsLinked?`${group.classes.map((item,index)=>`${item.teacher} Show ${group.teacherShows?.[index]||state.schoolShows[`${item.teacherId}::${item.school}`]||state.showPlan?.classShow?.[item.id]||"?"}`).join(" + ")} linked for the same recital.`:"The teacher shows will remain independent.";render();return;}
    if(event.target.matches("[data-stage-owner]")){group.owner=event.target.value;group.decision=group.decision==="suggested"?"modified":group.decision;await persistGroup(group);render();}
  });
  const undoClickTargets="[data-stage-recalculate],[data-stage-build-shows],[data-stage-add-routine],[data-stage-remove-routine],[data-stage-add-show],[data-stage-combine-class],[data-stage-uncombine-class],[data-stage-link-shows],[data-stage-recital-lock],[data-stage-approve],[data-stage-lock],[data-stage-reject],[data-stage-reject-match]";
  document.addEventListener("click",(event)=>{if(state.recitalSaving&&event.target.closest("[data-stage-recital-lock]"))return;if(event.target.closest(undoClickTargets))rememberPlannerState();},true);
  document.addEventListener("change",(event)=>{if(state.recitalSaving&&event.target.closest("[data-stage-recital-teacher-show]"))return;if(event.target.closest("[data-stage-school-show],[data-stage-show-color],[data-stage-routine-theme],[data-stage-routine-song],[data-stage-routine-type],[data-stage-relation],[data-stage-link-shows-choice],[data-stage-recital-teacher-show]"))rememberPlannerState();},true);
  document.addEventListener("drop",(event)=>{if((state.draggedSchool||state.draggedShow||state.draggedClass)&&event.target.closest("[data-stage-show-band],[data-stage-unplaced-show],[data-stage-school-header],[data-stage-drop-group]"))rememberPlannerState();},true);
  document.addEventListener("input",(event)=>{const propInstructions=event.target.closest("[data-stage-prop-instructions]");if(propInstructions){const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{}});draft.propInstructions=propInstructions.value;return;}const positionField=event.target.closest("[data-stage-position-field]");if(positionField){const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{}});draft.position=draft.position||{};draft.position[positionField.dataset.stagePositionField]=positionField.value;return;}const sheetField=event.target.closest("[data-stage-sheet-field]");if(sheetField){const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{}});draft[sheetField.dataset.stageSheetField]=sheetField.value;return;}if(!event.target.matches("[data-stage-conflict-search]"))return;const query=String(event.target.value||"").trim().toLowerCase(),modal=event.target.closest(".stage-conflict-assignment-modal"),buttons=[...modal.querySelectorAll(".stage-conflict-student-options [data-stage-conflict-search-text]")];let visible=0;buttons.forEach((button)=>{const match=!query||button.dataset.stageConflictSearchText.includes(query);button.hidden=!match;if(match)visible+=1;});const empty=modal.querySelector(".stage-conflict-no-results");if(empty)empty.hidden=visible>0;});
  document.addEventListener("click", async (event) => {
    if(event.target.closest("[data-stage-prop-management]")){state.propManagement=true;state.propManagementTab="new";render();return;}
    if(event.target.closest("[data-stage-prop-management-close]")){state.propManagement=false;render();return;}
    const propTab=event.target.closest("[data-stage-prop-tab]");if(propTab){state.propManagementTab=propTab.dataset.stagePropTab;render();return;}
    if(event.target.closest("[data-stage-prop-create]")){const modal=event.target.closest(".stage-prop-management-modal"),name=String(modal?.querySelector("[data-stage-new-prop-title]")?.value||"").trim(),file=modal?.querySelector("[data-stage-new-prop-icon]")?.files?.[0];if(!name){modal?.querySelector("[data-stage-new-prop-title]")?.focus();return;}if(!state.savedProps.includes(name))state.savedProps.push(name);if(file)state.propIcons[name]=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);});state.propManagementTab="saved";render();return;}
    if(event.target.closest("[data-stage-routine-back-row]")){const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{}});draft.backRow=!draft.backRow;if(!draft.backRow)Object.keys(draft.assignments||{}).filter((slot)=>Number(slot)>12).forEach((slot)=>delete draft.assignments[slot]);render();return;}
    if(event.target.closest("[data-stage-props-toggle]")){const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{}});draft.propsEnabled=!draft.propsEnabled;render();return;}
    const propQuantity=event.target.closest("[data-stage-prop-quantity]");if(propQuantity){const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{}});draft.propQuantity=Math.max(1,(Number(draft.propQuantity)||1)+Number(propQuantity.dataset.stagePropQuantity));render();return;}
    const stageSheet=event.target.closest("[data-stage-sheet]");
    if (stageSheet) {
      const unit = recitalUnits(state.activeRecital)[Number(stageSheet.dataset.stageSheet)];
      if (unit) {
        try { await openStageSheet(state.activeRecital,unit.group.id); }
        catch { state.notice="The stage layout couldn’t load. Please try again.";render(); }
      }
      return;
    }
    if(event.target.closest("[data-stage-place-prop]")){const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{}});draft.placingProps=true;state.stageSheetPreview=true;render();return;}
    if(event.target.closest("[data-stage-sheet-preview]")){const key=stageSheetDraftKey();if(state.stageSheetDrafts[key])state.stageSheetDrafts[key].placingProps=false;state.stageSheetPreview=true;render();return;}
    if(event.target.closest("[data-stage-preview-close]")){const key=stageSheetDraftKey();if(state.stageSheetDrafts[key])state.stageSheetDrafts[key].placingProps=false;state.stageSheetPreview=false;render();return;}
    if(event.target.closest("[data-stage-sheet-close]")){if(state.stageSheetSaving)return;state.stageSheetPreview=false;state.stageSheetIndex="";state.stageSheetTeacher="";render();return;}
    const saveSheet = event.target.closest("[data-stage-sheet-save]");
    if (saveSheet) {
      if (state.stageSheetSaving) return;
      const sheet = saveSheet.closest(".stage-sheet-modal");
      const controls = [...sheet.querySelectorAll("button,input,select,textarea")].filter((control)=>!control.disabled);
      const status = sheet.querySelector("[data-stage-layout-status]");
      const shared = Boolean(stageLayoutKey());
      state.stageSheetSaving = true;
      controls.forEach((control)=>{ control.disabled=true; });
      try {
        await saveStageLayout();
        state.stageSheetIndex="";
        state.stageSheetTeacher="";
        state.stageSheetPreview=false;
        if (state.section === "matching") state.notice = shared ? "Stage layout saved." : "Stage layout kept for this session.";
        render();
        if (shared) window.dispatchEvent(new CustomEvent("dt:stage-layout-saved"));
      } catch {
        status.textContent = "The layout couldn’t be saved. Your edits are still here.";
      } finally {
        state.stageSheetSaving=false;
        controls.forEach((control)=>{ control.disabled=false; });
      }
      return;
    }
    const tapeExclude=event.target.closest("[data-stage-tape-exclude]");if(tapeExclude){const key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{},inactive:{}}),studentKey=tapeExclude.dataset.stageTapeExclude;draft.inactive=draft.inactive||{};draft.inactive[studentKey]=!draft.inactive[studentKey];render();return;}
    const position = event.target.closest(stagePositionSelector);
    if (position && !state.stageSheetSaving) {
      const modal = position.closest(".stage-sheet-modal");
      if (!modal) return;
      const student = position.dataset.stageRosterStudent || position.dataset.stageAssignedStudent;
      const target = position.dataset.stageTapeDrop;
      if (target && selectedStageDancer && selectedStageDancer !== student) assignStageDancer(selectedStageDancer,target);
      else if (student) {
        selectedStageDancer = selectedStageDancer === student ? "" : student;
        paintStageDancerSelection(modal);
      }
      return;
    }
    const tape=event.target.closest("[data-stage-tape-student]");if(tape){const patterns=["scales","rainbow","floral","sparkle","frog","daisy","checker","disco","mushroom","retro","stars","watercolor"],current=patterns.indexOf(tape.dataset.stageTapePattern),next=patterns[(current+1)%patterns.length],key=stageSheetDraftKey(),draft=state.stageSheetDrafts[key]||(state.stageSheetDrafts[key]={patterns:{}});draft.patterns=draft.patterns||{};draft.patterns[tape.dataset.stageTapeStudent]=next;tape.className=`stage-tape-square is-${next}`;tape.dataset.stageTapePattern=next;tape.closest("article")?.querySelector("small")?.replaceChildren(next);return;}
    if(event.target.closest("[data-stage-master-sheet]")){state.masterStageSheet=true;state.activeTapeSlot="";render();return;}
    if(event.target.closest("[data-stage-back-row]")){state.masterBackRow=!state.masterBackRow;state.activeTapeSlot="";render();return;}
    const fillTab=event.target.closest("[data-stage-fill-tab]");if(fillTab){state.stageFillTab=fillTab.dataset.stageFillTab;render();return;}
    const galleryFill=event.target.closest("[data-stage-fill-gallery-kind]");if(galleryFill&&state.activeTapeSlot){state.masterTapeSlots[state.activeTapeSlot]=galleryFill.dataset.stageFillGalleryKind==="saved"?state.savedTapeFills[Number(galleryFill.dataset.stageFillGalleryValue)]:{pattern:galleryFill.dataset.stageFillGalleryValue};state.activeTapeSlot="";render();return;}
    if(event.target.closest("[data-stage-fill-close]")){state.activeTapeSlot="";render();return;}
    if(event.target.closest("[data-stage-fill-create]")&&state.activeTapeSlot){const modal=event.target.closest(".stage-fill-chooser-modal"),file=modal?.querySelector("[data-stage-new-fill-upload]")?.files?.[0],name=String(modal?.querySelector("[data-stage-new-fill-title]")?.value||"").trim();if(!name||!file){window.alert("Add a Fill Title and choose an image before saving.");return;}const url=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);}),fill={name,url};state.savedTapeFills.push(fill);state.masterTapeSlots[state.activeTapeSlot]=fill;try{localStorage.setItem("dt-master-stage-saved-fills",JSON.stringify(state.savedTapeFills));}catch(error){console.warn("Saved fill could not be stored locally.",error);}state.activeTapeSlot="";state.stageFillTab="saved";render();return;}
    const masterSlot=event.target.closest("[data-stage-master-slot]");if(masterSlot){state.activeTapeSlot=masterSlot.dataset.stageMasterSlot;render();return;}
    if(event.target.closest("[data-stage-master-print]")){state.stagePrintSetup=true;render();return;}
    if(event.target.closest("[data-stage-print-close]")){state.stagePrintSetup=false;render();return;}
    if(event.target.closest("[data-stage-print-confirm]")){state.masterBackRow=state.stagePrintOptions.backRow;state.stagePrintSetup=false;render();window.setTimeout(()=>window.print(),50);return;}
    if(event.target.closest("[data-stage-master-close]")){state.masterStageSheet=false;state.activeTapeSlot="";render();return;}
    if(event.target.closest("[data-stage-master-save]")){try{localStorage.setItem("dt-stage-saved-props",JSON.stringify(state.savedProps));localStorage.setItem("dt-stage-prop-icons",JSON.stringify(state.propIcons));}catch(error){console.warn("Props could not be saved locally.",error);}state.masterStageSheet=false;state.activeTapeSlot="";state.notice="Master Stage Sheet and prop library saved.";render();return;}
    if(event.target.closest("[data-stage-undo]")){if(state.recitalSaving)return;const previous=state.history[state.history.length-1],before=plannerSnapshot();if(undoPlannerState()){if(previous?.autoSaveRecital){const saved=await persistRecitalSelection(before,state.notice);if(!saved){state.history.push(previous);render();}}else render();}return;}
    if(event.target.closest("[data-stage-save-work]")){if(state.recitalSaving)return;const button=event.target.closest("[data-stage-save-work]");state.saveStatus="saving";button.textContent="Saving…";button.disabled=true;const saved=await savePlannerWorkspace();state.saveStatus=saved?"saved":"error";state.notice=saved?"Planning workspace saved. It will be restored after refresh.":"The planner could not be saved. Please try again.";render();window.setTimeout(()=>{if(state.saveStatus!==(saved?"saved":"error"))return;state.saveStatus="";const current=root()?.querySelector("[data-stage-save-work]");if(current){current.textContent="Save Work";current.className="stage-save-button is-idle";}},2500);return;}
    if(event.target.closest("[data-stage-enter-fullscreen]")){try{await document.documentElement.requestFullscreen?.();}catch(error){console.warn("True fullscreen was unavailable; using the enlarged planner view.",error);}state.fullscreen=true;render();return;}
    if(event.target.closest("[data-stage-exit-fullscreen]")){if(document.fullscreenElement)await document.exitFullscreen?.();state.fullscreen=false;render();return;}
    const separateRecital=event.target.closest("[data-stage-separate-recital]");if(separateRecital){openRecitalSeparation(separateRecital.dataset.stageSeparateRecital);return;}
    if(event.target.closest("[data-recital-combine-mode]")){recitalCombineMode=!recitalCombineMode;recitalCombineSelection.clear();render();return;}
    const selectRecital=event.target.closest("[data-recital-select]");if(selectRecital){const id=selectRecital.dataset.recitalSelect;if(recitalCombineSelection.has(id))recitalCombineSelection.delete(id);else{const units=recitalUnits(state.activeRecital),total=units.filter(unit=>recitalCombineSelection.has(unit.group.id)||unit.group.id===id).flatMap(unit=>unit.classes).reduce((sum,item)=>sum+item.count,0);if(total>STAGE_CAP){state.notice="Combined performances cannot exceed 12 dancers.";render();return;}recitalCombineSelection.add(id);}render();return;}
    if(event.target.closest("[data-recital-combine-review]")){openRecitalCombine();return;}
    const unusedRoutine=event.target.closest("[data-stage-unused-routine]");if(unusedRoutine){openUnusedRoutineThemes(Number(unusedRoutine.dataset.stageUnusedRoutine));return;}
    const comboInspector=event.target.closest("[data-stage-combo-inspect]");if(comboInspector){openComboInspector(comboInspector.dataset.stageComboInspect);return;}
    const section=event.target.closest("[data-stage-section]");if(section){state.section=section.dataset.stageSection;render();return;}
    const matching=event.target.closest("[data-production-matching]");if(matching){const draft=readProductionForm();if(draft&&!await saveProductionPlan(draft.recital,draft.next)){window.alert(state.notice);return;}state.section="matching";state.view="show";if(matching.dataset.productionMatching)state.activeRecital=matching.dataset.productionMatching;render();return;}
    const moveProduction=event.target.closest("[data-production-move]");if(moveProduction){await reorderProduction(moveProduction.dataset.productionMove,null,Number(moveProduction.dataset.direction));return;}
    const productionLayout=event.target.closest("[data-production-layout]");if(productionLayout){const draft=readProductionForm();if(draft&&!await saveProductionPlan(draft.recital,draft.next)){window.alert(state.notice);return;}try{await openStageSheet(productionLayout.dataset.productionRecital,productionLayout.dataset.productionLayout);}catch{state.notice="The stage layout could not load. Please try again.";render();}return;}
    const production=event.target.closest("[data-stage-production-show]");if(production){state.productionShow=production.dataset.stageProductionShow;render();return;}
    if(event.target.closest("[data-stage-production-back]")){const draft=readProductionForm();if(draft&&!await saveProductionPlan(draft.recital,draft.next)){window.alert(state.notice);return;}state.productionShow="";render();return;}
    const view=event.target.closest("[data-stage-view]");if(view){state.view=view.dataset.stageView;if(state.view==="teacher")rebuildCrossTeacherSuggestions();render();return;}
    const conflictAssign=event.target.closest("[data-stage-conflict-assign]");if(conflictAssign){state.conflictAssignment=conflictAssign.dataset.stageConflictAssign;render();return;}
    if(event.target.closest("[data-stage-conflict-assign-close]")){state.conflictAssignment="";render();return;}
    const conflictStudent=event.target.closest("[data-stage-conflict-student]");if(conflictStudent){const choice=officialStudentOptions().find(({student})=>String(student.id)===conflictStudent.dataset.stageConflictStudent);if(choice){state.sampleConflictAssignments[state.conflictAssignment]=choice;state.conflictAssignment="";state.notice=`${fullName(choice.student)} assigned to the sample conflict.`;render();}return;}
    const conflictAcknowledge=event.target.closest("[data-stage-conflict-acknowledge]");if(conflictAcknowledge){await acknowledgeConflict(conflictAcknowledge.dataset.stageConflictAcknowledge);return;}
    const timeReview=event.target.closest("[data-stage-time-review]");if(timeReview){state.timeConflictReview=timeReview.dataset.stageTimeReview;render();return;}
    if(event.target.closest("[data-stage-time-review-close]")){state.timeConflictReview="";render();return;}
    const timeResolution=event.target.closest("[data-stage-time-resolution]");if(timeResolution){const key=state.timeConflictReview,record=[...recitalConflictRecords(),...sampleConflictRecords()].find((candidate)=>String(candidate.sampleId||candidate.student.id)===String(key));if(record){const resolution=timeResolution.dataset.stageTimeResolution,information={...studentAdditionalInformation(record.student),recital_conflict_resolution:resolution,recital_conflict_resolved_at:new Date().toISOString(),recital_conflict_resolved_by:window.dtCurrentProfile?.name||"Director"};if(resolution==="incompatible"){information.no_recital=true;information.no_recital_note=[information.no_recital_note,record.details.note||record.details.response].filter(Boolean).join("\n");}record.student.additionalInformation=information;record.student.additional_information=information;state.sampleConflictResolutions[key]=resolution;state.timeConflictReview="";state.notice=`Time conflict resolved as ${title(resolution.replace(/-/g," "))}.`;render();}return;}
    const recitalTab=event.target.closest("[data-stage-recital-tab]");if(recitalTab){recitalCombineMode=false;recitalCombineSelection.clear();state.activeRecital=recitalTab.dataset.stageRecitalTab;render();return;}
    const recitalLock=event.target.closest("[data-stage-recital-lock]");if(recitalLock){if(state.recitalSaving)return;const before=plannerSnapshot(),historyEntry=state.history[state.history.length-1];const recital=state.activeRecital,teacherId=recitalLock.dataset.stageRecitalLock,locks=state.recitalLocks[recital]||(state.recitalLocks[recital]={}),show=state.recitalTeacherShows[recital]?.[teacherId];if(!show)return;locks[teacherId]=!locks[teacherId];state.notice=locks[teacherId]?`Teacher show locked on Recital ${recital}.`:`Teacher show unlocked on Recital ${recital}.`;await persistRecitalSelection(before,state.notice,historyEntry);return;}
    if(event.target.closest("[data-stage-clear-filters]")){state.filters={teacher:"",school:"",requirement:""};render();return;}
    const teacherFilter=event.target.closest("[data-stage-teacher]");if(teacherFilter){state.filters.teacher=teacherFilter.dataset.stageTeacher;render();return;}
    const boardTeacher=event.target.closest("[data-stage-board-teacher]");if(boardTeacher){state.boardTeacher=boardTeacher.dataset.stageBoardTeacher;render();return;}
    if(event.target.closest("[data-stage-add-routine]")){const load=teacherLoad().find((item)=>item.id===state.boardTeacher),number=state.groups.filter((group)=>group.emptyForTeacher===state.boardTeacher||group.classes.some((item)=>item.teacherId===state.boardTeacher)).length+1;state.groups.push({id:crypto.randomUUID(),name:`${load?.name||"Teacher"} · New Routine ${number}`,requirement:"either",relationship:"separate",quality:"possible",decision:"modified",owner:"shared",teacherIds:[state.boardTeacher],crossTeacher:false,classes:[],stageSets:[],analysis:{reasons:[]},emptyForTeacher:state.boardTeacher});state.notice="New routine row added. Drag a class into it when you are ready.";render();return;}
    const removeRoutine=event.target.closest("[data-stage-remove-routine]");if(removeRoutine){const group=state.groups.find((item)=>item.id===removeRoutine.dataset.stageRemoveRoutine),teacherClasses=group?.classes.filter((item)=>item.teacherId===state.boardTeacher)||[];if(!group)return;if(teacherClasses.length){state.notice="Move every class out of this routine before removing it.";render();return;}state.groups=state.groups.filter((item)=>item!==group);state.notice="Empty routine removed.";render();return;}
    if(event.target.closest("[data-stage-add-show]")){const used=new Set(state.classes.filter((item)=>item.teacherId===state.boardTeacher).map((item)=>showForSchool(item.school)).filter(Boolean)),number=[1,2,3,4,5].find((candidate)=>!used.has(candidate));if(!number){state.notice="All five teacher-show toppers are already in the planner.";render();return;}state.pendingShows[state.boardTeacher]=number;state.notice=`Show ${number} is ready. Drag its topper onto a school.`;render();return;}
    const combine=event.target.closest("[data-stage-combine-class]");if(combine){const group=state.groups.find((item)=>item.classes.some((candidate)=>candidate.id===combine.dataset.stageCombineClass));if(group)await combineBoardClasses(group,combine.dataset.stageCombineClass);return;}
    const uncombine=event.target.closest("[data-stage-uncombine-class]");if(uncombine){const group=state.groups.find((item)=>item.classes.some((candidate)=>candidate.id===uncombine.dataset.stageUncombineClass)),set=group?.stageSets.find((items)=>items.length>1&&items.some((item)=>item.id===uncombine.dataset.stageUncombineClass));if(group&&set){group.stageSets=group.stageSets.filter((items)=>items!==set);set.forEach((item)=>group.stageSets.push([item]));refreshBoardGroup(group);await persistGroup(group);state.notice="The classes are separate again and can be dragged individually.";render();}return;}
    if(event.target.closest("[data-stage-recalculate]")){await initialize(true);return;}
    if(event.target.closest("[data-stage-build-shows]")){buildShows(true);state.view="show";render();return;}
    const card=event.target.closest("[data-stage-group]");if(!card)return;const group=state.groups.find((item)=>item.id===card.dataset.stageGroup);if(!group)return;
    if(event.target.closest("[data-stage-link-shows]")){group.showsLinked=!group.showsLinked;state.notice=group.showsLinked?`${group.classes.map((item,index)=>`${item.teacher} Show ${group.teacherShows?.[index]||state.schoolShows[`${item.teacherId}::${item.school}`]||state.showPlan?.classShow?.[item.id]||"?"}`).join(" + ")} linked for the same recital.`:"The teacher shows are no longer linked.";render();return;}
    if(event.target.closest("[data-stage-approve]")){if(!group.manualCombination&&hasSchoolConflict(group.classes)){state.notice="Two classes at the same school cannot perform the same routine.";render();return;}if(String(group.id).startsWith("cross-")){group.requirement=majorityRecitalRequirement(group.classes,group.requirement);group.id=crypto.randomUUID();}group.decision="approved";await persistGroup(group);state.notice=`${group.name} approved.`;render();}
    if(event.target.closest("[data-stage-lock]")){if(!group.manualCombination&&hasSchoolConflict(group.classes)){state.notice="Two classes at the same school cannot perform the same routine.";render();return;}if(String(group.id).startsWith("cross-")){group.requirement=majorityRecitalRequirement(group.classes,group.requirement);group.id=crypto.randomUUID();}group.decision="locked";await persistGroup(group);state.notice=`${group.name} locked. Recalculation will preserve it.`;render();}
    if(event.target.closest("[data-stage-reject-match]")){
      if(!group.crossTeacher||group.decision!=="suggested")return;
      const previousGroups=[...state.groups],previousRejected=[...state.rejectedMatches];
      state.rejectedMatches=[...new Set([...state.rejectedMatches,matchRejectionKey(group.classes)])];
      state.groups=state.groups.filter(item=>item!==group);
      const saved=await savePlannerWorkspace();
      if(!saved){state.groups=previousGroups;state.rejectedMatches=previousRejected;state.history.pop();state.notice="The rejected match could not be saved. Please try again.";render();return;}
      rebuildCrossTeacherSuggestions();state.notice="Match rejected. Both classes remain available for other combinations.";render();return;
    }
    if(event.target.closest("[data-stage-reject]")){group.decision="rejected";group.relationship="separate";if(!String(group.id).startsWith("cross-"))await persistGroup(group);state.notice=`${group.name} will stay separate.`;render();}
  });
  document.addEventListener("dragstart",(event)=>{const rosterStudent=event.target.closest("[data-stage-roster-student]"),assignedStudent=event.target.closest("[data-stage-assigned-student]");if(rosterStudent||assignedStudent){const dragItem=rosterStudent||assignedStudent,studentKey=dragItem.dataset.stageRosterStudent||dragItem.dataset.stageAssignedStudent,sourceSlot=dragItem.dataset.stageSourceSlot||dragItem.closest("[data-stage-tape-drop]")?.dataset.stageTapeDrop||"";event.dataTransfer?.setData("text/stage-student",studentKey);if(sourceSlot)event.dataTransfer?.setData("text/stage-source-slot",sourceSlot);if(event.dataTransfer)event.dataTransfer.effectAllowed="move";dragItem.classList.add("is-dragging");return;}const showTopper=event.target.closest("[data-stage-unplaced-show]");if(showTopper){state.draggedShow=Number(showTopper.dataset.stageUnplacedShow);event.dataTransfer?.setData("text/show-number",String(state.draggedShow));if(event.dataTransfer)event.dataTransfer.effectAllowed="move";showTopper.classList.add("is-dragging");return;}const schoolHeader=event.target.closest("[data-stage-school-header][draggable='true']");if(schoolHeader){state.draggedSchool=schoolHeader.dataset.stageSchoolHeader;event.dataTransfer?.setData("text/school",state.draggedSchool);if(event.dataTransfer)event.dataTransfer.effectAllowed="move";schoolHeader.classList.add("is-dragging");return;}if(event.target.closest(".stage-board-dancers")||event.target.closest(".stage-combine-toggle")||event.target.closest(".stage-combo-open")){event.preventDefault();return;}const showHandle=event.target.closest("[data-stage-class-show-handle]"),card=event.target.closest("[data-stage-board-class][draggable='true']");if(!card)return;state.draggedByShowHandle=Boolean(showHandle);state.draggedClass=card.dataset.stageBoardClass;const source=state.groups.find((group)=>group.classes.some((item)=>item.id===state.draggedClass)),combined=source?.stageSets.find((set)=>set.length>1&&set.some((item)=>item.id===state.draggedClass));state.draggedClasses=combined?combined.map((item)=>item.id):[state.draggedClass];document.querySelectorAll("[data-stage-board-class]").forEach((item)=>{if(state.draggedClasses.includes(item.dataset.stageBoardClass))item.classList.add("is-dragging");});event.dataTransfer?.setData("text/plain",state.draggedClass);if(event.dataTransfer)event.dataTransfer.effectAllowed="move";});
  document.addEventListener("dragend",()=>{document.querySelectorAll(".is-dragging,.is-drag-target,.is-show-drop-target").forEach((item)=>item.classList.remove("is-dragging","is-drag-target","is-show-drop-target"));state.draggedClass="";state.draggedClasses=[];state.draggedSchool="";state.draggedShow=0;state.draggedByShowHandle=false;});
  document.addEventListener("pointerdown",(event)=>{const handle=event.target.closest("[data-stage-show-resize]"),band=handle?.closest("[data-stage-show-band]");if(!handle||!band||!band.dataset.stageShowBand)return;event.preventDefault();rememberPlannerState();const matrix=band.closest(".stage-routine-matrix"),headers=[...matrix.querySelectorAll(".stage-routine-column-heads>div")].slice(1),schools=orderedBoardSchools([...new Set(state.classes.filter((item)=>item.teacherId===state.boardTeacher).map((item)=>item.school))],state.groups.filter((group)=>group.decision!=="rejected"&&group.classes.some((item)=>item.teacherId===state.boardTeacher)&&!group.crossTeacher));const show=Number(band.dataset.stageShowBand),start=Number(band.dataset.stageBandStart),end=start+Number(band.dataset.stageBandSpan)-1,edge=handle.dataset.stageShowResize;handle.setPointerCapture?.(event.pointerId);band.classList.add("is-resizing");const finish=(upEvent)=>{const centers=headers.map((header)=>{const rect=header.getBoundingClientRect();return rect.left+rect.width/2;}),nearest=centers.reduce((best,center,index)=>Math.abs(center-upEvent.clientX)<Math.abs(centers[best]-upEvent.clientX)?index:best,0),nextStart=edge==="start"?Math.min(nearest,end):start,nextEnd=edge==="end"?Math.max(nearest,start):end;schools.forEach((school,index)=>{const was=index>=start&&index<=end,isNow=index>=nextStart&&index<=nextEnd;if(isNow)setSchoolShow(school,show);else if(was&&showForSchool(school)===show)setSchoolShow(school,null);});handle.releasePointerCapture?.(upEvent.pointerId);handle.removeEventListener("pointerup",finish);handle.removeEventListener("pointercancel",finish);state.notice=`Show ${show} now includes ${nextEnd-nextStart+1} school${nextEnd-nextStart===0?"":"s"}.`;render();};handle.addEventListener("pointerup",finish);handle.addEventListener("pointercancel",finish);});
  document.addEventListener("dragover",(event)=>{const tapeSlot=event.target.closest("[data-stage-tape-drop]");if(!tapeSlot||!event.dataTransfer?.types.includes("text/stage-student"))return;event.preventDefault();tapeSlot.classList.add("is-drag-target");event.dataTransfer.dropEffect="move";});
  document.addEventListener("dragleave",(event)=>event.target.closest("[data-stage-tape-drop]")?.classList.remove("is-drag-target"));
  document.addEventListener("drop",(event)=>{const tapeSlot=event.target.closest("[data-stage-tape-drop]");if(!tapeSlot)return;const studentKey=event.dataTransfer?.getData("text/stage-student");if(!studentKey)return;event.preventDefault();assignStageDancer(studentKey,tapeSlot.dataset.stageTapeDrop);});
  document.addEventListener("dragover",(event)=>{const slot=event.target.closest("[data-stage-drop-group]");if(!slot||!state.draggedClass)return;event.preventDefault();slot.classList.add("is-drag-target");if(event.dataTransfer)event.dataTransfer.dropEffect="move";});
  document.addEventListener("dragover",(event)=>{const band=event.target.closest("[data-stage-show-band],[data-stage-unplaced-show]");if(!band||!(band.dataset.stageShowBand||band.dataset.stageUnplacedShow)||(!state.draggedSchool&&!state.draggedClass))return;event.preventDefault();band.classList.add("is-show-drop-target");if(event.dataTransfer)event.dataTransfer.dropEffect="move";});
  document.addEventListener("dragleave",(event)=>event.target.closest("[data-stage-show-band],[data-stage-unplaced-show]")?.classList.remove("is-show-drop-target"));
  document.addEventListener("drop",async(event)=>{const band=event.target.closest("[data-stage-show-band],[data-stage-unplaced-show]");if(!band||!(band.dataset.stageShowBand||band.dataset.stageUnplacedShow)||(!state.draggedSchool&&!state.draggedClass))return;event.preventDefault();const show=Number(band.dataset.stageShowBand||band.dataset.stageUnplacedShow),wasPending=Boolean(band.dataset.stageUnplacedShow);if(state.draggedSchool){const school=state.draggedSchool,linked=linkedCombinedSchools(school);setSchoolShow(school,show);if(wasPending)delete state.pendingShows[state.boardTeacher];state.draggedSchool="";state.notice=linked.length>1?`${linked.join(" + ")} moved together to Show ${show} because their classes share the stage.`:`${school} moved to Show ${show}.`;render();return;}const classIds=state.draggedClasses.length?state.draggedClasses:[state.draggedClass],items=classIds.map((id)=>state.classes.find((item)=>item.id===id)).filter(Boolean);if(!items.length)return;if(items.length>1){setSchoolShow(items[0].school,show);if(wasPending)delete state.pendingShows[state.boardTeacher];const affected=state.groups.filter((group)=>group.classes.some((item)=>classIds.includes(item.id)));await Promise.all(affected.map(persistGroup));state.draggedClass="";state.draggedClasses=[];state.notice=`${[...new Set(items.map((item)=>item.school))].join(" + ")} moved together under Show ${show}.`;render();return;}const label=`${items[0].name} from ${items[0].school}`;if(!window.confirm(`Separate ${label} from the rest of the school?`)){state.notice="The class stayed with the rest of its school.";render();return;}if(siblingSplitFor(classIds,show)){window.alert("Denied: Siblings can not be on more than 1 Show.");state.notice="Denied: Siblings can not be on more than 1 Show.";render();return;}classIds.forEach((id)=>setClassShow(id,show));if(wasPending)delete state.pendingShows[state.boardTeacher];const affected=state.groups.filter((group)=>group.classes.some((item)=>classIds.includes(item.id)));await Promise.all(affected.map(persistGroup));state.draggedClass="";state.draggedClasses=[];state.notice=`${items.map((item)=>item.name).join(" + ")} separated from the rest of ${items[0].school} and moved to Show ${show}.`;render();});
  document.addEventListener("dragover",(event)=>{const school=event.target.closest("[data-stage-school-header]");if(!school||!state.draggedShow)return;event.preventDefault();school.classList.add("is-show-drop-target");if(event.dataTransfer)event.dataTransfer.dropEffect="move";});
  document.addEventListener("dragleave",(event)=>event.target.closest("[data-stage-school-header]")?.classList.remove("is-show-drop-target"));
  document.addEventListener("drop",(event)=>{const schoolHeader=event.target.closest("[data-stage-school-header]");if(!schoolHeader||!state.draggedShow)return;event.preventDefault();const school=schoolHeader.dataset.stageSchoolHeader,show=state.draggedShow;setSchoolShow(school,show);delete state.pendingShows[state.boardTeacher];state.draggedShow=0;state.notice=`${school} placed in Show ${show}. Drag the topper edges to include neighboring schools.`;render();});
  document.addEventListener("dragleave",(event)=>event.target.closest("[data-stage-drop-group]")?.classList.remove("is-drag-target"));
  const moveRoutineClasses = async (source,target,items,performWith) => {
    if(performWith&&items.some(item=>stageShowKey(item)!==stageShowKey(performWith))){state.notice="Classes in different shows cannot perform together. Assign them to the same show first.";render();return;}
    if(performWith){const partners=target.stageSets.find(set=>set.some(item=>item.id===performWith.id))||[performWith];if([...partners,...items].reduce((sum,item)=>sum+item.count,0)>STAGE_CAP){state.notice="Classes cannot perform together with more than 12 dancers.";render();return;}}
    rememberPlannerState();
    const moveIds=new Set(items.map(item=>item.id));
    source.emptyForTeacher=items[0].teacherId;
    source.classes=source.classes.filter(item=>!moveIds.has(item.id));
    source.stageSets=source.stageSets.map(set=>set.filter(item=>!moveIds.has(item.id))).filter(set=>set.length);
    target.classes.push(...items);
    if(performWith){
      const existing=target.stageSets.find(set=>set.some(item=>item.id===performWith.id))||[performWith];
      const joined=new Set(existing.map(item=>item.id));
      target.stageSets=target.stageSets.filter(set=>!set.some(item=>joined.has(item.id)));
      target.stageSets.push([...existing,...items]);
      target.manualCombination=true;
    }else target.stageSets.push(items);
    refreshBoardGroup(source);refreshBoardGroup(target);
    await Promise.all([persistGroup(source),persistGroup(target)]);
    await savePlannerWorkspace();
    state.notice=performWith?"These classes will perform together. Their rosters remain separate.":`Classes moved to ${target.name}.`;
    render();
  };
  document.addEventListener("drop",async(event)=>{
    const slot=event.target.closest("[data-stage-drop-group]");if(!slot)return;
    event.preventDefault();
    const classId=state.draggedClass||event.dataTransfer?.getData("text/plain"),source=state.groups.find(group=>group.classes.some(item=>item.id===classId)),target=state.groups.find(group=>group.id===slot.dataset.stageDropGroup),moveIds=state.draggedClasses.length?state.draggedClasses:[classId],items=source?.classes.filter(item=>moveIds.includes(item.id))||[];
    if(!items.length||!source||!target)return;
    const cardId=event.target.closest("[data-stage-board-class]")?.dataset.stageBoardClass;
    const sameSchool=target.classes.filter(candidate=>items.some(item=>schoolKey(candidate.school)===schoolKey(item.school))&&!moveIds.includes(candidate.id));
    const performWith=sameSchool.find(item=>item.id===cardId)||sameSchool[0];
    if(source===target&&!performWith)return;
    if(performWith&&!window.confirm("Perform Together?\n\nThese classes will share the stage, while keeping their separate class rosters."))return;
    await moveRoutineClasses(source,target,items,performWith);
  });
  document.addEventListener("toggle",(event)=>{const details=event.target.closest?.(".stage-board-dancers");if(!details||syncingDancerDetails)return;const row=details.closest(".stage-routine-row[data-stage-group]"),card=details.closest("[data-stage-board-class]"),group=state.groups.find((item)=>item.id===row?.dataset.stageGroup),source=group?.classes.find((item)=>item.id===card?.dataset.stageBoardClass);if(!row||!source)return;const show=showForSchool(source.school);if(!show)return;syncingDancerDetails=true;row.querySelectorAll(".stage-board-dancers").forEach((other)=>{const otherCard=other.closest("[data-stage-board-class]"),otherClass=group.classes.find((item)=>item.id===otherCard?.dataset.stageBoardClass);if(otherClass&&showForSchool(otherClass.school)===show)other.open=details.open;});syncingDancerDetails=false;},true);
  document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement&&state.fullscreen){state.fullscreen=false;render();}});
  document.addEventListener("keydown",(event)=>{if(event.key==="Escape"&&state.fullscreen){state.fullscreen=false;render();}});
  window.mountTeacherBigStagePlanner=async(container,teacherLabel="Teacher")=>{
    const app=root();if(!app||!container)return;
    state.teacherPortal=true;state.section="matching";state.view="board";state.notice="";
    container.innerHTML="";
    container.append(app);
    if(!state.classes.length)await initialize(false);
    const normalized=String(teacherLabel||"").replace(/^ms\.?\s*/i,"").trim().toLowerCase();
    const teacher=teacherLoad().find((item)=>String(item.name||"").replace(/^ms\.?\s*/i,"").trim().toLowerCase()===normalized)||teacherLoad().find((item)=>String(item.name||"").toLowerCase().includes(normalized));
    if (document.body.dataset.tourMode !== "true" && window.dtCurrentProfile?.role === "teacher") {
      state.boardTeacher = String(window.dtCurrentProfile.id);
    } else if (teacher) state.boardTeacher=teacher.id;
    render();
  };
  window.unmountTeacherBigStagePlanner=()=>{
    const app=root();if(!app||!state.teacherPortal)return;
    state.teacherPortal=false;app.classList.remove("is-teacher-planner-locked");
    if(directorRootParent){if(directorRootNextSibling?.parentElement===directorRootParent)directorRootParent.insertBefore(app,directorRootNextSibling);else directorRootParent.append(app);}
    render();
  };
  window.getTeacherLockedRecitalShows = (teacherId) => Object.entries(state.recitalLocks)
    .filter(([,locks])=>locks[teacherId])
    .map(([recital])=>({recital,show:Number(state.recitalTeacherShows[recital]?.[teacherId])}))
    .filter(({show})=>show>=1&&show<=5);
  window.getTeacherLockedRecitalClasses = (teacherId) => window.getTeacherLockedRecitalShows(teacherId)
    .flatMap(({recital,show})=>recitalUnits(recital,String(teacherId)).flatMap(({group,classes})=>classes.map((item)=>({
      ...item.source,id:item.id,stageSheetId:item.id,name:item.name,schoolName:item.school,students:item.students,
      recitalShow:show,recitalLetter:recital,routineName:plannerRoutineLabel(group,classes),
      recitalRequirement:group.requirement,combined:classes.length>1
    }))));
  window.openTeacherStageSheetEditor=async({classId="",teacherId="",recital="",teacherLabel="",school="",className="",allowStandalone=false}={})=>{
    while (state.loading) await new Promise((resolve)=>setTimeout(resolve,50));
    if(!state.classes.length)await initialize(false);
    const tour = document.body.dataset.tourMode === "true";
    const owner = window.dtCurrentProfile?.role === "teacher" && !tour ? String(window.dtCurrentProfile.id) : String(teacherId);
    const normalizedTeacher = String(teacherLabel).replace(/^ms\.?\s*/i,"").trim().toLowerCase();
    const candidates = state.classes.filter((item)=>!owner||tour||item.teacherId===owner);
    const candidate = candidates.find((item)=>item.id===String(classId))
      || candidates.find((item)=>item.sourceClassId===String(classId))
      || candidates.find((item)=>item.school===school&&item.name===className
        && String(item.teacher).replace(/^ms\.?\s*/i,"").trim().toLowerCase()===normalizedTeacher);
    if (!candidate) return false;
    const locks = window.getTeacherLockedRecitalShows(candidate.teacherId);
    const letters = recital ? [recital] : tour ? ["A","B","C","D","E"] : locks.map((entry)=>entry.recital);
    for (const letter of letters) {
      if (!tour && !locks.some((entry)=>entry.recital===letter)) continue;
      const unit = recitalUnits(letter,candidate.teacherId).find((entry)=>entry.classes.some((item)=>item.id===candidate.id));
      if (unit) return openStageSheet(letter,unit.group.id,candidate.teacherId);
    }
    if (!recital && allowStandalone && normalizedTeacher==="lexi") {
      return openStageSheet(state.activeRecital,`standalone:${candidate.id}`);
    }
    return false;
  };
  window.getTeacherRecitalClassAssignment=(classId)=>{
    const id=String(classId||""),matches=state.groups.filter((group)=>!group.crossTeacher&&group.decision!=="rejected"&&group.classes.some((item)=>String(item.id)===id||String(item.sourceClassId)===id));
    if(!matches.length)return null;
    const requirements=[...new Set(matches.map((group)=>String(group.requirement||"either").toLowerCase()))];
    const group=matches[0],plannerClass=group.classes.find((item)=>String(item.id)===id||String(item.sourceClassId)===id),show=group.showAssignments?.[plannerClass?.id]||state.showPlan?.classShow?.[plannerClass?.id]||state.schoolShows[`${plannerClass?.teacherId}::${plannerClass?.school}`]||null;
    return {requirement:requirements.length===1?requirements[0]:"either",show:Number(show)||null,routineName:plannerRoutineLabel(group,[plannerClass].filter(Boolean))};
  };
  window.refreshTeacherRecitalPlanner=async()=>{
    while(state.loading)await new Promise((resolve)=>setTimeout(resolve,50));
    await initialize(false);
  };
  window.dancerRequiresRecitalMeasurements = (student) => recitalConflictDetails(student)?.kind !== "no-recital";
  window.renderBigStage=()=>initialize(false);
  initialize(false);
})();
