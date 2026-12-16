(function () {
  "use strict";
  const D = window.GAME_DATA;
  const SAVE_KEY = "gogoroll_html_save_v1";
  const SETUP_DRAFT_KEY = "gogoroll_html_setup_draft_v1";
  const ACH_KEY = "gogoroll_html_achievements_v1";
  const ENDING_SEEN_KEY = "gogoroll_html_endings_v1";
  const BEST_2048_KEY = "gogoroll_html_2048_best_v1";
  const BEST_SNAKE_KEY = "gogoroll_html_snake_best_v1";
  const PHONE_SUPPORTED = ["second_class", "words", "stocks", "loan", "courses", "chat", "video", "browser", "shop", "store", "delivery", "oj", "forum", "2048", "snake", "dailyrun", "jumprope"];
  const PHONE_UNSUPPORTED = ["music"];
  const ATTR_KEYS = Object.keys(D.ATTRIBUTES);
  const NORMAL_BUFFS = Object.keys(D.BUFFS).filter(k => !D.MEDAL_TRAIT_KEYS.includes(k));
  const MAJOR_LIST = [...new Set(Object.values(D.MAJOR_COLLEGES).flatMap(cols => Object.values(cols).flat()))];
  const SUBJECT_LABELS = D.GAOKAO_ELECTIVE_NAMES;
  const MAIN_LABELS = { physics: "物理", history: "历史" };
  const ALL_ELECTIVES = ["physics", "history", "biology", "chemistry", "geography", "politics", "technology"];
  const GENDERS = ["男", "女", "其他"];
  const ENDINGS = {
    star: { title: "两条路都亮着", sub: "绩点和比赛，你都没有放弃。" },
    maker: { title: "把想法做出来", sub: "你做出了一个真的有人用的东西。" },
    scholar: { title: "稳稳落地", sub: "没有惊天动地，但每一步都算数。" },
    ordinary_light: { title: "有过一次闪光", sub: "至少有一个瞬间，你觉得自己做到了。" },
    ordinary: { title: "普通的一学期", sub: "课上了，考试考了，日子就这么过去了。" },
    fail: { title: "未能毕业", sub: "有些课，你终究没能追上。" },
    secondclass: { title: "二课缺项", sub: "课程过了，二课分却没有达到毕业要求。" },
    burnout: { title: "灯灭了", sub: "你把最后一口气也用完了。" }
  };

  let S = null;
  let setup = null;
  let screen = "title";
  let tab = "today";
  let phoneApp = "";
  let pendingEvent = null;
  let achievements = new Set(loadStoredList(ACH_KEY));
  let endingsSeen = new Set(loadStoredList(ENDING_SEEN_KEY));
  let snakeTimer = null;
  const AUTO_OPTIONS = {
    classMode: [
      ["prob80", "80%概率上课"],
      ["always", "不逃课"],
      ["slack", "不逃课但摸鱼"],
      ["normal", "不逃课普通"],
      ["serious", "不逃课认真听讲"]
    ],
    freeMode: [
      ["random", "纯随机"],
      ["study80", "80%概率学习"],
      ["relax", "不学习纯放松"]
    ],
    studyMode: [
      ["weak", "学习薄弱内容"],
      ["kaoyan", "备战考研"],
      ["gpa", "提升绩点"]
    ]
  };
  const AUTO_GROUP_INFO = [
    ["classMode", "上课策略", "按节判定；「80%概率上课」每节课有 80% 概率去上，未去按缺勤；其余策略保证出勤，「不逃课」按普通课堂结算；每节到课消耗 1 个行动点。"],
    ["freeMode", "空闲时间", "每个空闲行动点单独判定；「80%概率学习」未学习时休息；「不学习纯放松」空闲时只休息。"],
    ["studyMode", "学习逻辑", "学习薄弱内容：掌握度最低的课程；备战考研：英语与专业核心课；提升绩点：优先补按学分和预计等级最拉低绩点的课程。"]
  ];
  const AUTO_DURATIONS = [7, 14, 30];
  let autoConfig = { days: 7, classMode: "normal", freeMode: "study80", studyMode: "weak" };
  let autoRunning = false;
  let autoStopRequested = false;

  const $ = id => document.getElementById(id);
  const rnd = n => Math.floor(Math.random() * n);
  const pick = arr => arr[rnd(arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round2 = v => Math.round((Number(v) + Number.EPSILON) * 100) / 100;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const moneyText = v => "¥" + round2(v).toLocaleString("zh-CN", { maximumFractionDigits: 2 });
  const bg = name => `<div class="background" style="background-image:url('assets/backgrounds/bg_${name}.jpg')"></div><div class="veil"></div>`;

  function log(text, type) {
    if (!S) return;
    S.log.unshift({ text, type: type || "" });
    if (S.log.length > 80) S.log.length = 80;
  }
  function loadStoredList(key) {
    try { const v = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function saveStoredList(key, list) {
    try { localStorage.setItem(key, JSON.stringify([...list])); } catch (e) {}
  }
  function unlockAchievement(key) {
    if (!D.ACHIEVEMENTS[key] || achievements.has(key)) return;
    achievements.add(key);
    saveStoredList(ACH_KEY, achievements);
    log(`成就解锁：${D.ACHIEVEMENTS[key][0]}。`, "gold");
  }
  function recordEnding(key) {
    endingsSeen.add(key);
    saveStoredList(ENDING_SEEN_KEY, endingsSeen);
    unlockAchievement("first_ending");
    if (endingsSeen.size >= 8) unlockAchievement("all_endings");
  }
  function weekOf(day) { return Math.floor((day - 1) / 7) + 1; }
  function weekdayOf(day) { return (day - 1) % 7; }
  const WEEKDAY_LONG = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  function defaultEnrollmentYear(year, semester) {
    return new Date().getFullYear() - Math.max(1, Number(year) || 1) + (semester === "秋季学期" ? 1 : 0);
  }
  function semesterStartDate(year, semester) {
    const enrollment = S && Number.isFinite(S.enrollmentYear) ? S.enrollmentYear : defaultEnrollmentYear(year, semester);
    const academicYear = enrollment + Math.max(1, Number(year) || 1) - 1;
    const start = semester === "秋季学期"
      ? new Date(academicYear, 8, 2)
      : new Date(academicYear + 1, 2, 3);
    start.setDate(start.getDate() + ((8 - start.getDay()) % 7));
    return start;
  }
  function dateForDay(day) {
    const start = semesterStartDate(S ? S.year : 1, S ? S.semester : "秋季学期");
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    d.setDate(d.getDate() + Math.max(0, (Number(day) || 1) - 1));
    return d;
  }
  function calendarDateLabel(day) {
    const d = dateForDay(day == null && S ? S.day : day);
    return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAY_LONG[d.getDay()]}`;
  }
  function courseSessions(c) {
    if (c.weeklySessions && c.weeklySessions > 0) return c.weeklySessions;
    if (Array.isArray(c.schedule) && c.schedule.length) return c.schedule.length;
    return 1;
  }
  function courseSlot(c, index) {
    if (Array.isArray(c.schedule) && c.schedule[index]) return c.schedule[index];
    return { day: Number.isInteger(c.day) ? c.day : 0, period: index };
  }
  function courseActive(c, week) {
    const w = week == null ? (S ? weekOf(S.day) : 1) : week;
    const start = c.startWeek || 1;
    const end = c.endWeek || 16;
    return start <= w && w <= end;
  }
  function weekSessions(week) {
    if (!S) return [];
    const w = week == null ? weekOf(S.day) : week;
    const out = [];
    for (const c of S.courses) {
      if (!courseActive(c, w)) continue;
      for (let i = 0; i < courseSessions(c); i++) {
        const slot = courseSlot(c, i);
        if (slot.week && slot.week !== w) continue;
        out.push({ course: c, index: i, slot });
      }
    }
    return out.sort((a, b) => a.slot.day - b.slot.day || a.slot.period - b.slot.period || String(a.course.id).localeCompare(String(b.course.id)));
  }
  function todaySessions() {
    if (!S) return [];
    return weekSessions(weekOf(S.day)).filter(s => s.slot.day === S.weekday);
  }
  function sessionRecordKey(c, index, week) {
    const w = week == null ? (S ? weekOf(S.day) : 1) : week;
    return `${w}:${index}`;
  }
  function sessionStatus(c, index) {
    return (c.sessionLog && c.sessionLog[sessionRecordKey(c, index)]) || "";
  }
  function periodTimeText(period) {
    return (D.PERIOD_TIMES && D.PERIOD_TIMES[period]) || "";
  }
  function sessionTimeText(c, index) {
    const slot = courseSlot(c, index);
    const day = D.WEEKDAYS[slot.day] || "周一";
    const period = (slot.period == null ? index : slot.period) + 1;
    const time = periodTimeText(slot.period);
    return `${day} 第${period}节${time ? " " + time : ""}`;
  }
  function sessionShortText(c, index) {
    const slot = courseSlot(c, index);
    const day = D.WEEKDAYS[slot.day] || "周一";
    const weekText = slot.week ? `第${slot.week}周 ` : "";
    return `${weekText}${day} 第${(slot.period == null ? index : slot.period) + 1}节`;
  }
  function courseScheduleText(c) {
    const parts = [];
    for (let i = 0; i < courseSessions(c); i++) parts.push(sessionShortText(c, i));
    return parts.join("；");
  }
  function baseDayAp() {
    return Math.max(0, (D.DAY_SLOTS || 12) - (D.DAY_SLEEP || 4));
  }
  function maxApForToday() {
    let ap = baseDayAp();
    if (S && S.researchProject && S.weekday === 4) ap -= 1;
    return Math.max(0, ap);
  }
  function internshipPeriodActive() {
    return !!(S && S.internshipFound && !S.internshipDone);
  }
  function universityResearchMultiplier() {
    if (!S) return 1;
    let mult = 1;
    if (S.majorTier === "重本") mult += 0.10;
    if (S.universityKeyDiscipline) mult += 0.15;
    if (S.universityNationalLab) mult += 0.25;
    return mult;
  }
  function universityJobBonus() {
    if (!S) return 0;
    let bonus = 0;
    if (S.majorTier === "重本") bonus += 4;
    if (S.universityKeyDiscipline) bonus += 3;
    if (S.universityNationalLab) bonus += 2;
    return Math.min(10, bonus);
  }
  function playerGpaTop20() {
    if (S.majorRank && S.majorRankTotal) {
      return S.majorRank <= Math.max(1, Math.floor(S.majorRankTotal * 0.2));
    }
    return computeGpa() >= 3.6;
  }
  function awardCount() {
    return (S.awards || []).filter(a => a.indexOf("完赛") < 0 && a.indexOf("打星") < 0).length;
  }
  function programYears(major) {
    return (major && (D.FIVE_YEAR_MAJORS.includes(major) || major.includes("基础医学"))) ? 5 : 4;
  }
  function majorCategory(major) {
    for (const cat of Object.keys(D.MAJOR_COLLEGES)) {
      for (const [college, majors] of Object.entries(D.MAJOR_COLLEGES[cat])) {
        if (majors.includes(major)) return cat;
      }
    }
    return "工学";
  }
  function resolveMajorOwner(major) {
    for (const [cat, colleges] of Object.entries(D.MAJOR_COLLEGES || {})) {
      for (const [college, majors] of Object.entries(colleges || {})) {
        if (majors.includes(major)) return { category: cat, college };
      }
    }
    return null;
  }
  function applyMajorChoice(major) {
    const owner = resolveMajorOwner(major);
    setup.major = major;
    setup.majorCategory = owner ? owner.category : "";
    setup.majorCollege = owner ? owner.college : "";
    setup.majorStage = "major";
  }
  function randomMajorSelection() {
    const hierarchy = D.MAJOR_COLLEGES || {};
    const categories = Object.keys(hierarchy).filter(cat =>
      Object.values(hierarchy[cat] || {}).some(majors => majors.some(m => isMajorOk(m))));
    if (!categories.length) return null;
    const category = pick(categories);
    const colleges = Object.entries(hierarchy[category] || {})
      .filter(([, majors]) => majors.some(m => isMajorOk(m)));
    if (!colleges.length) return null;
    const [college, majors] = pick(colleges);
    const validMajors = majors.filter(m => isMajorOk(m));
    if (!validMajors.length) return null;
    return { category, college, major: pick(validMajors) };
  }
  function normalizeMajorSelection() {
    if (!setup) return;
    const hierarchy = D.MAJOR_COLLEGES || {};
    if (setup.major) {
      const owner = resolveMajorOwner(setup.major);
      if (owner) {
        setup.majorCategory = owner.category;
        setup.majorCollege = owner.college;
      } else {
        setup.major = "";
      }
    }
    if (setup.majorCategory && !hierarchy[setup.majorCategory]) {
      setup.majorCategory = "";
      setup.majorCollege = "";
    }
    if (!setup.majorCategory) setup.majorCollege = "";
    else if (setup.majorCollege && !(hierarchy[setup.majorCategory] || {})[setup.majorCollege]) setup.majorCollege = "";
    if (!["category", "college", "major"].includes(setup.majorStage)) setup.majorStage = "category";
    if (setup.majorStage === "college" && !setup.majorCategory) setup.majorStage = "category";
    if (setup.majorStage === "major" && (!setup.majorCategory || !setup.majorCollege)) {
      setup.majorStage = setup.majorCategory ? "college" : "category";
    }
  }
  function subjectKeys() {
    const obj = S || setup;
    const electives = Array.isArray(obj.electives) ? obj.electives : [];
    if ((obj.province && D.GAOKAO_33_PROVINCES.includes(obj.province))) return electives;
    return [obj.primary, ...electives];
  }
  function isMajorOk(major) {
    const req = D.MAJOR_SUBJECT_REQUIREMENTS[major] || [];
    const selected = new Set(subjectKeys());
    return req.every(k => selected.has(k));
  }
  function familyTraitCount(keys) { return keys.filter(k => D.FAMILY_TRAIT_KEYS.includes(k)).length; }
  function statTierLabel(key, value) {
    const labels = (D.ATTR_TIER_LABELS && D.ATTR_TIER_LABELS[key]) || [];
    if (!labels.length) return "";
    const thresholds = D.ATTR_TIER_THRESHOLDS || [];
    const v = Math.max(0, Math.floor(Number(value) || 0));
    let label = labels[0];
    for (let i = 0; i < thresholds.length && i < labels.length; i++) {
      if (v >= thresholds[i]) label = labels[i];
    }
    return label;
  }
  function traitName(table, key) {
    if (key === "beautiful") return (setup ? setup.gender : S.gender) === "男" ? "貌若潘安" : "闭月羞花";
    return table[key] ? table[key].name : key;
  }
  function traitCost() {
    const obj = setup || S;
    return (obj.buffs || []).reduce((n, k) => n + (D.BUFFS[k] ? D.BUFFS[k].cost : 0), 0) + medalTotalCost(obj.medals || []);
  }
  function medalCountOf(key, medals) {
    return (medals || []).filter(m => m.key === key).length;
  }
  function highestMedal(medals) {
    for (const k of D.MEDAL_TRAIT_KEYS) if (medalCountOf(k, medals) > 0) return k;
    return "";
  }
  function medalTotalCost(medals) {
    const highest = highestMedal(medals);
    let total = 0;
    for (const k of D.MEDAL_TRAIT_KEYS) {
      const n = medalCountOf(k, medals);
      if (!n) continue;
      total += k === highest ? D.MEDAL_BASE_COSTS[k] + (n - 1) * D.MEDAL_EXTRA_COSTS[k] : n * D.MEDAL_EXTRA_COSTS[k];
    }
    return total;
  }
  function medalFloorFor(name, cfg) {
    const medals = (cfg && cfg.medals) || [];
    let floor = 0;
    for (const m of medals) {
      const table = D.MEDAL_SUBJECT_FLOORS[m.key] || {};
      const value = table[m.subject];
      if (typeof value === "object" && value) {
        for (const [sub, f] of Object.entries(value)) if (sub === name) floor = Math.max(floor, f);
      } else if (m.subject === name && value) floor = Math.max(floor, value);
      if (m.subject === "信息学" && cfg && cfg.foreign === "英语" && name === "外语") {
        floor = Math.max(floor, (m.key === "silver_medal" || m.key === "bronze_medal") ? 60 : 30);
      }
    }
    return floor;
  }
  function traitGrant() {
    const obj = setup || S;
    return (obj.debuffs || []).reduce((n, k) => n + (D.DEBUFFS[k] ? D.DEBUFFS[k].grant : 0), 0);
  }
  function attrBudget() {
    return D.ATTR_BUDGET + traitGrant() - traitCost();
  }
  function selectedSubjectLabelSet() {
    return new Set(subjectKeys());
  }
  function familyRelationship() {
    const keys = [...(S ? S.buffs : setup.buffs), ...(S ? S.debuffs : setup.debuffs)];
    for (const k of keys) if (D.FAMILY_TRAIT_KEYS.includes(k) && D.FAMILY_RELATION_MULTIPLIERS[k]) return D.FAMILY_RELATION_MULTIPLIERS[k];
    return ["普通", 1.0];
  }
  function allowanceFromFamily() {
    const fam = S ? S.pstats.family : setup.pstats.family;
    const [name, mult] = familyRelationship();
    if (fam < 10) return 0;
    if (name === "深渊" && fam < 200) return 0;
    return Math.round(30000 * Math.min(fam, 200) / 200 * mult);
  }
  function initPhoneApps() {
    const apps = ["chat", "courses", "video", "browser", "shop", "store"];
    if (!(S.year === 1 && S.semester === "秋季学期")) apps.unshift("second_class");
    return apps;
  }
  function npcGivenName(gender) {
    const neutral = D.NPC_GIVEN_NEUTRAL || ["予安", "清和", "明澈"];
    if (gender === "男") return pick(Math.random() < 0.62 ? (D.NPC_GIVEN_MALE || neutral) : neutral);
    if (gender === "女") return pick(Math.random() < 0.72 ? (D.NPC_GIVEN_FEMALE || neutral) : neutral);
    return pick(neutral);
  }
  function npcRandomName(used, gender, province) {
    for (let i = 0; i < 100; i++) {
      const surname = pick(D.NPC_SURNAMES || ["林", "沈", "顾", "江", "陆", "周"]);
      const name = surname + npcGivenName(gender);
      if (!used.has(name)) { used.add(name); return name; }
    }
    return "同学" + (used.size + 1);
  }
  function randomPlayerName() {
    const used = new Set();
    for (let i = 0; i < 60; i++) {
      const name = npcRandomName(used, setup.gender, setup.province);
      if (name !== "莫任") return name;
    }
    return "莫任";
  }
  function setupNameDice() {
    if (!setup) return;
    const name = randomPlayerName();
    setup.name = name;
    saveSetupDraft();
    showModal(`<div class="label">NAME / 姓名骰子</div><h2>骰子在桌上滚了几圈</h2>
      <p class="muted">或许，你的名字是「${esc(name)}」。</p>
      <div class="choice-list">
        <button class="choice-btn" onclick="GG.confirmNameDice()">就是这个</button>
        <button class="choice-btn" onclick="GG.setupNameDice()">再骰一次</button>
        <button class="choice-btn" onclick="GG.setupNameSelf()">还是自己写</button>
      </div>`);
  }
  function setupNameSelf() {
    closeModal();
    setTimeout(() => {
      const input = document.getElementById("setupName");
      if (input) { input.focus(); input.select(); }
    }, 30);
  }
  function sampleUnique(list, n) {
    const pool = list.slice(), out = [];
    while (out.length < n && pool.length) out.push(pool.splice(rnd(pool.length), 1)[0]);
    return out;
  }
  function setupRollRegion() {
    const provinces = Object.keys(D.PROVINCES || {});
    if (!provinces.length) return;
    if ((setup.regionStage || "province") === "province") {
      setup.province = pick(provinces);
      const cityPool = citiesForProvince(setup.province);
      setup.city = cityPool.length === 1 ? cityPool[0] : "";
      if (D.GAOKAO_33_PROVINCES.includes(setup.province)) {
        setup.primary = "physics";
        setup.electives = ["physics", "chemistry", "biology"];
      } else {
        setup.primary = "physics";
        setup.electives = ["chemistry", "biology"];
      }
      setup.regionStage = "city";
      renderSetup();
      return;
    }
    const cityPool = citiesForProvince(setup.province);
    if (!cityPool.length) return;
    setup.city = pick(cityPool);
    renderSetup();
    const place = setup.city === setup.province ? setup.province : `${setup.province} ${setup.city}`;
    showModal(`<div class="label">REGION / 生源地</div><h2>你来自${esc(place)}</h2>
      <div class="modal-actions"><button class="btn primary" onclick="GG.confirmRegionDice()">下一步</button></div>`);
  }
  function randomForeignLanguage() {
    const languages = D.FOREIGN_LANGUAGES || [];
    if (!languages.length) return "英语";
    if (!languages.includes("英语")) return pick(languages);
    if (Math.random() < 0.9) return "英语";
    const others = languages.filter(x => x !== "英语");
    return others.length ? pick(others) : "英语";
  }
  function setupRollSubjects() {
    setup.foreign = randomForeignLanguage();
    if (setupMode() === "3+3") {
      setup.primary = "physics";
      setup.electives = sampleUnique(ALL_ELECTIVES, 3);
    } else {
      setup.primary = pick(["physics", "history"]);
      const pool = ALL_ELECTIVES.filter(k => k !== "physics" && k !== "history");
      setup.electives = sampleUnique(pool, 2);
    }
    renderSetup();
  }
  function showSubjectsDiceResult() {
    const mode = setupMode();
    const picks = mode === "3+3" ? setup.electives.slice() : [setup.primary, ...setup.electives];
    const subjectText = picks.map(k => SUBJECT_LABELS[k] || k).join(" + ");
    showModal(`<div class="label">SUBJECTS / 高中科目</div><h2>骰子决定了你的高中科目</h2>
      <p class="muted">外语语种：<strong class="gold">${esc(setup.foreign)}</strong></p>
      <p class="muted">选科（${esc(mode)}）：<strong class="gold">${esc(subjectText)}</strong></p>
      <div class="modal-actions"><button class="btn primary" onclick="GG.confirmSubjectDice()">下一步</button></div>`);
  }
  function setupDecideSubjects() {
    if (!setup || setup.step !== 4) return;
    setupRollSubjects();
    showSubjectsDiceResult();
  }
  function setupRollTraits() {
    // 1. 先随机代价特质（debuff），并锁定结果；同一类家庭关系只保留一个。
    let debuffs = sampleUnique(Object.keys(D.DEBUFFS), rnd(3));
    const familyDebuffs = debuffs.filter(k => D.FAMILY_TRAIT_KEYS.includes(k));
    if (familyDebuffs.length > 1) {
      const keep = pick(familyDebuffs);
      debuffs = debuffs.filter(k => !D.FAMILY_TRAIT_KEYS.includes(k) || k === keep);
    }
    setup.debuffs = debuffs;
    // 2. 再随机优势特质（buff）；有家庭关系 debuff 时排除家庭关系 buff。
    const buffPool = setup.debuffs.some(k => D.FAMILY_TRAIT_KEYS.includes(k))
      ? NORMAL_BUFFS.filter(k => !D.FAMILY_TRAIT_KEYS.includes(k))
      : NORMAL_BUFFS;
    let buffs = sampleUnique(buffPool, rnd(3));
    if (buffs.length > 1) {
      const family = buffs.filter(k => D.FAMILY_TRAIT_KEYS.includes(k));
      if (family.length > 1) {
        const keep = pick(family);
        buffs = buffs.filter(k => !D.FAMILY_TRAIT_KEYS.includes(k) || k === keep);
      }
    }
    setup.buffs = buffs;
    // 3. 最后随机奖牌：档位和竞赛学科都随机。
    setup.medals = [];
    const medalCount = rnd(3);
    for (let i = 0; i < medalCount; i++) {
      setup.medals.push({
        key: pick(D.MEDAL_TRAIT_KEYS),
        subject: pick(D.COMPETITION_SUBJECTS)
      });
    }
    // 点数超出上限时，先随机去掉优势特质，再随机去掉奖牌。
    while (setup.buffs.length && attrBudget() < 0) setup.buffs.splice(rnd(setup.buffs.length), 1);
    while (setup.medals.length && attrBudget() < 0) setup.medals.pop();
    renderSetup();
  }
  function setupRollMajor() {
    if (!setup || setup.step !== 7) return;
    const stage = setup.majorStage || "category";
    if (stage === "category") {
      const categories = Object.keys(D.MAJOR_COLLEGES || {});
      if (!categories.length) return;
      setup.majorCategory = pick(categories);
      setup.majorCollege = "";
      setup.major = "";
      setup.majorStage = "college";
      renderSetup();
      return;
    }
    if (stage === "college") {
      const category = D.MAJOR_COLLEGES[setup.majorCategory] || {};
      const colleges = Object.keys(category);
      if (!colleges.length) return setupError("先选择一个大类。");
      setup.majorCollege = pick(colleges);
      setup.major = "";
      setup.majorStage = "major";
      renderSetup();
      return;
    }
    const category = D.MAJOR_COLLEGES[setup.majorCategory] || {};
    const majors = category[setup.majorCollege] || [];
    const validMajors = majors.filter(m => isMajorOk(m));
    if (!validMajors.length) return setupError("当前二级学院没有符合你选科的专业。");
    applyMajorChoice(pick(validMajors));
    renderSetup();
  }
  function showMajorDiceResult() {
    showModal(`<div class="label">MAJOR / 专业</div><h2>骰子决定了你的专业</h2>
      <p class="muted">大类：<strong class="gold">${esc(setup.majorCategory)}</strong></p>
      <p class="muted">二级学院：<strong class="gold">${esc(setup.majorCollege)}</strong></p>
      <p class="muted">专业：<strong class="gold">${esc(setup.major)}</strong></p>
      <div class="modal-actions"><button class="btn primary" onclick="GG.confirmMajorDice()">高考查分</button></div>`);
  }
  function setupDecideMajor() {
    if (!setup || setup.step !== 7) return;
    const choice = randomMajorSelection();
    if (!choice) return setupError("当前选科没有可报专业。");
    applyMajorChoice(choice.major);
    renderSetup();
    showMajorDiceResult();
  }
  function setupDice() {
    if (!setup) return;
    const step = setup.step || 1;
    if (step === 1) { window.GG.setupDiceGender(); return; }
    if (step === 2) return setupNameDice();
    if (step === 3) return setupRollRegion();
    if (step === 4) return setupRollSubjects();
    if (step === 5) return setupRollTraits();
    if (step === 6) { window.GG.setupRollAttrs(); return; }
    if (step === 7) return setupRollMajor();
  }
  function modeDice() {
    setup.academic = Math.random() < 0.5;
    setup.romance = Math.random() < 0.5;
    renderModeSetup();
  }
  function citiesForProvince(province) {
    return (D.PROVINCE_CITIES && D.PROVINCE_CITIES[province]) || [];
  }
  function hometownText(province, city) {
    if (!city || city === province) return province || "";
    return (province || "") + city;
  }
  function randomHometown() {
    const provinces = Object.keys(D.PROVINCES || {});
    const h = pick(provinces) || "江苏";
    const cities = citiesForProvince(h);
    return { hometown: h, hometownCity: pick(cities.length ? cities : ["本地"]) };
  }
  function npcStats() {
    const s = {};
    for (const k of (D.NPC_STATS || ["math", "code", "write", "speak", "reliability", "social"])) s[k] = 1 + rnd(8);
    const focus = pick(Object.keys(s));
    s[focus] = Math.min(8, s[focus] + 1 + rnd(2));
    return s;
  }
  function generatePeople() {
    const used = new Set([S.name]);
    const majors = MAJOR_LIST;
    const make = (id, gender, major, year, role, extra) => {
      const home = randomHometown();
      return {
        id, name: npcRandomName(used, gender, home.hometown), gender, major, year,
        yearName: (D.YEAR_NAMES || {})[year] || year + "年级",
        hometown: home.hometown, hometownCity: home.hometownCity,
        role: role || "", stats: npcStats(), trust: 0, isRoommate: false, ...extra
      };
    };
    const list = [];
    for (let i = 0; i < 6; i++) {
      const gender = pick(["男", "女"]);
      list.push(make("n" + i, gender, pick(majors), 1 + rnd(3), ""));
    }
    ["班长", "团支书"].forEach((role, i) => {
      const gender = pick(["男", "女"]);
      list.push(make("o" + i, gender, S.major, S.year, role));
    });
    const personalities = [
      ["话很多", "从早到晚都能找到话题，宿舍一般不会太安静。"],
      ["爱打游戏", "电脑风扇声经常响到半夜，但人很好说话。"],
      ["每天早起", "六点半就起床，偶尔会顺手帮你带早饭。"],
      ["考研党", "桌上永远堆着书，作息规律得有点吓人。"],
      ["本地人", "熟悉这座城市，知道哪家店便宜又好吃。"],
      ["睡觉打呼", "人很随和，就是晚上需要一点适应时间。"]
    ];
    const roommates = [];
    for (let i = 0; i < 3; i++) {
      const [personality, desc] = pick(personalities);
      const gender = S.gender === "女" ? "女" : "男";
      const major = Math.random() < 0.8 ? S.major : pick(majors);
      const year = Math.random() < 0.82 ? S.year : 1 + rnd(4);
      const home = personality === "本地人" ? { hometown: "亚热", hometownCity: "落江林" } : randomHometown();
      const name = npcRandomName(used, gender, home.hometown);
      const rm = {
        id: "m" + i, name, gender, major, year, yearName: (D.YEAR_NAMES || {})[year] || year + "年级",
        hometown: home.hometown, hometownCity: home.hometownCity, role: "舍友", stats: npcStats(),
        trust: 0, isRoommate: true, personality, desc
      };
      roommates.push(rm); list.push(rm);
    }
    S.roster = list;
    S.roommates = roommates;
    S.classOfficers = list.filter(p => p.role === "班长" || p.role === "团支书");
    log("三个人各自占了一张床，桌上已经摆满了东西。");
    for (const m of roommates) log(`${m.name}，${m.major}，${m.yearName}。来自${m.hometown}${m.hometownCity}，${m.personality}。${m.desc}`);
    log("互相报了名字，宿舍就算正式住满了。");
  }
  function makeRomanceCandidates() {
    if (S && S.roster && S.roster.length) {
      const pool = S.roster.filter(p => !p.isRoommate);
      const out = [];
      const used = new Set();
      while (out.length < Math.min(3, pool.length)) {
        const p = pick(pool);
        if (used.has(p.id)) continue;
        used.add(p.id);
        out.push({ id: "r" + out.length, personId: p.id, name: p.name, desc: p.personality || p.role || "认识的人" });
      }
      if (out.length) return out;
    }
    const surnames = ["林", "沈", "顾", "江", "陆", "周", "许", "唐"];
    const descs = ["同班同学", "图书馆常客", "社团里认识的人", "隔壁宿舍的人"];
    const names = new Set();
    const out = [];
    while (out.length < 3) {
      const name = pick(surnames) + pick(D.NPC_GIVEN_NEUTRAL);
      if (names.has(name)) continue;
      names.add(name);
      out.push({ id: "r" + out.length, name, desc: pick(descs) });
    }
    return out;
  }
  function romanceTarget() {
    return S && S.romanceTarget ? (S.romanceCandidates || []).find(x => x.id === S.romanceTarget) || null : null;
  }
  function addStat(key, n) {
    if (!S) return;
    S.pstats[key] = Math.max(0, (S.pstats[key] || 0) + n);
  }
  function adjustPressure(n) {
    if (!S) return;
    S.pressure = clamp((S.pressure || 0) + n, 0, 100);
  }
  function addSecond(category, points, reason) {
    if (!S || !points || !D.SECOND_CLASS_CATEGORIES[category]) return;
    S.secondClass.total += points;
    S.secondClass.by[category] = (S.secondClass.by[category] || 0) + points;
    S.secondClass.sem[category] = (S.secondClass.sem[category] || 0) + points;
    S.secondClass.semTotal += points;
    S.secondClass.ledger.unshift({ cat: category, points, reason, week: weekOf(S.day), semester: S.semester, year: S.year });
    if (S.secondClass.ledger.length > 120) S.secondClass.ledger.length = 120;
  }
  function secondClassReady() {
    return S.secondClass.total >= 100 && Object.keys(D.SECOND_CLASS_CATEGORIES).every(k => (S.secondClass.by[k] || 0) > 0);
  }
  function archiveSecond() {
    S.secondClass.records.unshift({ year: S.year, semester: S.semester, total: S.secondClass.semTotal, by: { ...S.secondClass.sem } });
    S.secondClass.semTotal = 0;
    S.secondClass.sem = {};
  }
  function saveGame() {
    if (!S) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
  }
  function saveSetupDraft() {
    if (!setup) return;
    try { localStorage.setItem(SETUP_DRAFT_KEY, JSON.stringify(setup)); } catch (e) {}
  }
  function loadSetupDraft() {
    try {
      const raw = localStorage.getItem(SETUP_DRAFT_KEY);
      if (!raw) return null;
      const draft = JSON.parse(raw);
      if (!draft || !draft.pstats) return null;
      if (draft.city === undefined) {
        const cities = citiesForProvince(draft.province);
        if (cities.length) draft.city = cities[0];
      }
      if (draft.regionStage !== "province" && draft.regionStage !== "city") draft.regionStage = "province";
      if (Object.prototype.hasOwnProperty.call(draft, "genderRevealed")) {
        if (draft.genderRevealed === false && (draft.step || 1) === 1) draft.gender = "";
        delete draft.genderRevealed;
      }
      if (!GENDERS.includes(draft.gender)) draft.gender = "";
      return draft;
    } catch (e) { return null; }
  }
  function clearSetupDraft() {
    try { localStorage.removeItem(SETUP_DRAFT_KEY); } catch (e) {}
  }
  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      S = JSON.parse(raw);
      if (!S || !S.pstats) return false;
      screen = S.ended ? "ending" : "game";
      tab = "today";
      normalizeLoadedState();
      if (screen === "game") {
        if (S.researchOffer && !S.researchProject) showResearchDecision();
        else maybeInternshipEvent();
      }
      return true;
    } catch (e) { return false; }
  }
  function normalizeLoadedState() {
    if (!S) return;
    if (!Array.isArray(S.courses)) S.courses = [];
    for (const c of S.courses) {
      if (!c.teacher) c.teacher = "老师";
      if (!Array.isArray(c.schedule) || !c.schedule.length) {
        c.schedule = [{ day: Number.isInteger(c.day) ? c.day : 0, period: 0 }];
        c.weeklySessions = 1;
        c.startWeek = 1;
        c.endWeek = 16;
        c.duration = "full";
      }
      if (!c.weeklySessions) c.weeklySessions = c.schedule.length;
      if (!c.startWeek) c.startWeek = 1;
      if (!c.endWeek) c.endWeek = 16;
      if (!c.sessionLog) c.sessionLog = {};
      if (!Number.isFinite(c.knowledge)) c.knowledge = 30;
      if (!Number.isFinite(c.classesHeld)) c.classesHeld = 0;
      if (!Number.isFinite(c.classesPresent)) c.classesPresent = 0;
      if (!Number.isFinite(c.attendance)) c.attendance = 100;
    }
    if (!["slack", "normal", "serious"].includes(S.classModeToday)) S.classModeToday = "normal";
    if (typeof S.courseIntroPending !== "boolean") S.courseIntroPending = false;
    if (!Number.isFinite(S.enrollmentYear)) S.enrollmentYear = defaultEnrollmentYear(S.year, S.semester);
    if (typeof S.lastGpa !== "number") S.lastGpa = 0;
    if (typeof S.researchPoints !== "number") S.researchPoints = 0;
    if (typeof S.internshipProgress !== "number") S.internshipProgress = 0;
    if (typeof S.internshipPerformance !== "number") S.internshipPerformance = 0;
    if (typeof S.thesisProgress !== "number") S.thesisProgress = 0;
    S.weekday = weekdayOf(S.day);
    S.week = weekOf(S.day);
    if (S.researchOffer && S.researchProject) S.researchOffer = false;
    if ((S.version || 0) < 3) {
      // 旧版存档还是 3 行动点/天、整天课程合并结算。升级后从当天的 8 点基础重新开始，
      // 课程表会按新的逐节结构重建。
      S.ap = maxApForToday();
      S.version = 3;
    }
  }
  function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
  function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
  function currentDateLabel() {
    if (!S) return "";
    return `第${S.year}学年 ${S.semester} · ${calendarDateLabel(S.day)} · 第${weekOf(S.day)}周 · 第${S.day}/112天`;
  }
  function isSoftcoreCap(course) {
    return S && !S.academic && !course.isEasy;
  }
  function cStat(course) {
    return S.pstats[D.STAT_ALIAS[course.stat] || course.stat] || 0;
  }
  function updateStocksForDay() {
    if (!S) return;
    if (!S.stock.prices) S.stock.prices = {};
    for (const [id, info] of Object.entries(D.STOCKS)) {
      if (!S.stock.prices[id]) S.stock.prices[id] = info.price;
    }
    if (S.stock.lastDay === S.day) return;
    for (const id of Object.keys(D.STOCKS)) {
      const p = S.stock.prices[id] || D.STOCKS[id].price;
      S.stock.prices[id] = Math.max(1, round2(p * (1 + (Math.random() * 0.18 - 0.09))));
    }
    S.stock.lastDay = S.day;
  }
  function stockFee(amount) { return round2(amount * D.STOCK_FEE_RATE); }
  function bestValue(key) {
    try { return Number(localStorage.getItem(key) || 0) || 0; } catch (e) { return 0; }
  }
  function saveBest(key, value) {
    try { if (value > bestValue(key)) localStorage.setItem(key, String(value)); } catch (e) {}
  }
  function g2048Ensure() {
    if (!S.g2048 || !Array.isArray(S.g2048.board) || S.g2048.board.length !== 16) g2048New();
  }
  function g2048New() {
    S.g2048 = { board: new Array(16).fill(0), score: 0 };
    g2048Spawn(); g2048Spawn();
    refreshPhoneContent();
  }
  function g2048Spawn() {
    const empty = S.g2048.board.map((v, i) => v === 0 ? i : -1).filter(i => i >= 0);
    if (empty.length) S.g2048.board[pick(empty)] = Math.random() < 0.1 ? 4 : 2;
  }
  function g2048MergeLine(vals) {
    const arr = vals.filter(v => v), out = [];
    let gain = 0, i = 0;
    while (i < arr.length) {
      if (i + 1 < arr.length && arr[i] === arr[i + 1]) { const v = arr[i] * 2; out.push(v); gain += v; i += 2; }
      else { out.push(arr[i]); i += 1; }
    }
    while (out.length < 4) out.push(0);
    return { out, gain };
  }
  function g2048Move(dir) {
    if (!S || !S.g2048) return;
    g2048Ensure();
    const old = S.g2048.board.slice();
    let gain = 0;
    for (let line = 0; line < 4; line++) {
      let idx;
      if (dir === "left") idx = [0, 1, 2, 3].map(x => line * 4 + x);
      else if (dir === "right") idx = [3, 2, 1, 0].map(x => line * 4 + x);
      else if (dir === "up") idx = [0, 1, 2, 3].map(y => y * 4 + line);
      else idx = [3, 2, 1, 0].map(y => y * 4 + line);
      const merged = g2048MergeLine(idx.map(i => S.g2048.board[i]));
      gain += merged.gain;
      idx.forEach((i, j) => S.g2048.board[i] = merged.out[j]);
    }
    if (S.g2048.board.some((v, i) => v !== old[i])) {
      S.g2048.score += gain;
      saveBest(BEST_2048_KEY, S.g2048.score);
      g2048Spawn();
    }
    refreshPhoneContent();
  }
  function g2048Over() {
    const b = S.g2048.board;
    if (b.some(v => v === 0)) return false;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = b[y * 4 + x];
      if (x < 3 && b[y * 4 + x + 1] === v) return false;
      if (y < 3 && b[(y + 1) * 4 + x] === v) return false;
    }
    return true;
  }
  function snakeEnsure() {
    if (!S.snake || !Array.isArray(S.snake.body) || !S.snake.body.length) snakeNew();
  }
  function snakeSpawnFood() {
    const empty = [];
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
      if (!S.snake.body.some(p => p[0] === x && p[1] === y)) empty.push([x, y]);
    }
    S.snake.food = empty.length ? pick(empty) : null;
  }
  function snakeNew() {
    S.snake = { body: [[5, 6], [4, 6], [3, 6]], dir: "right", food: null, score: 0, alive: true, running: false };
    snakeSpawnFood();
    stopSnakeTimer();
    refreshPhoneContent();
  }
  function snakeSetDir(dir) {
    if (!S || !S.snake) return;
    snakeEnsure();
    const opposite = { up: "down", down: "up", left: "right", right: "left" };
    if (!S.snake.alive) return;
    if (opposite[dir] !== S.snake.dir) S.snake.dir = dir;
    S.snake.running = true;
    startSnakeTimer();
    refreshPhoneContent();
  }
  function snakeToggle() {
    if (!S || !S.snake) return;
    snakeEnsure();
    if (!S.snake.alive) snakeNew();
    else S.snake.running = !S.snake.running;
    if (S.snake.running) startSnakeTimer(); else stopSnakeTimer();
    refreshPhoneContent();
  }
  function snakeStep() {
    if (!S || !S.snake || !S.snake.running || !S.snake.alive) return;
    const b = S.snake;
    const head = b.body[0];
    const delta = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b.dir];
    const nx = head[0] + delta[0], ny = head[1] + delta[1];
    if (nx < 0 || nx >= 12 || ny < 0 || ny >= 12 || b.body.some((p, i) => i < b.body.length - 1 && p[0] === nx && p[1] === ny)) {
      b.alive = false; b.running = false; stopSnakeTimer(); refreshPhoneContent(); return;
    }
    b.body.unshift([nx, ny]);
    if (b.food && b.food[0] === nx && b.food[1] === ny) {
      b.score += 1; saveBest(BEST_SNAKE_KEY, b.score); snakeSpawnFood();
    } else b.body.pop();
    refreshPhoneContent();
  }
  function startSnakeTimer() {
    if (snakeTimer) return;
    snakeTimer = setInterval(() => {
      if (!S || !S.snake || !S.snake.running || phoneApp !== "snake") { stopSnakeTimer(); return; }
      snakeStep();
    }, 160);
  }
  function stopSnakeTimer() {
    if (snakeTimer) { clearInterval(snakeTimer); snakeTimer = null; }
  }
  function refreshPhoneContent() {
    if (!phoneApp) return;
    const el = document.querySelector(".phone-content");
    if (el) el.innerHTML = phoneAppHtml(phoneApp);
  }

  // ---------------------------------------------------------------------------
  // Setup
  // ---------------------------------------------------------------------------
  function makeSetup() {
    const p = {};
    ATTR_KEYS.forEach(k => p[k] = D.ATTR_BASE);
    const major = "计算机科学与技术";
    const owner = resolveMajorOwner(major) || { category: "", college: "" };
    return {
      name: "莫任", gender: "", province: "江苏", city: "南京", regionStage: "province", foreign: "英语",
      primary: "physics", electives: ["chemistry", "biology"],
      buffs: [], debuffs: [], medals: [], pstats: p,
      major, majorCategory: owner.category, majorCollege: owner.college, majorStage: "category", academic: false, romance: false, step: 1
    };
  }
  function setupMode() {
    return setup && D.GAOKAO_33_PROVINCES.includes(setup.province) ? "3+3" : "3+1+2";
  }
  function setupSubjectsHtml() {
    const mode = setupMode();
    const labels = SUBJECT_LABELS;
    const chips = keys => keys.map(k => `<button class="chip ${setup.electives.includes(k) ? "on" : ""}" onclick="GG.setupSubject('${k}')">${labels[k] || k}</button>`).join("");
    if (mode === "3+3") {
      return `<div class="small-note">本省实行 3+3，选择 3 门选科（当前 ${setup.electives.length}/3）。</div><div class="row" style="margin-top:8px">${chips(ALL_ELECTIVES)}</div>`;
    }
    const electiveKeys = ALL_ELECTIVES.filter(k => k !== "physics" && k !== "history");
    return `<div class="small-note">本省实行 3+1+2：首选 1 门，再选 2 门（当前再选 ${setup.electives.length}/2）。</div>
      <div class="row" style="margin-top:8px">
        ${["physics", "history"].map(k => `<button class="chip ${setup.primary === k ? "on" : ""}" onclick="GG.setupPrimary('${k}')">首选：${MAIN_LABELS[k]}</button>`).join("")}
      </div>
      <div class="row" style="margin-top:8px">${chips(electiveKeys)}</div>`;
  }
  function setupTraitHtml() {
    const buff = NORMAL_BUFFS.map(k => {
      const t = D.BUFFS[k];
      return `<div class="trait ${setup.buffs.includes(k) ? "on" : ""}" onclick="GG.setupTrait('buffs','${k}')">
        <div><div class="tname">${esc(traitName(D.BUFFS, k))} <span class="gold">-${t.cost}</span></div><div class="tdesc">${esc(t.desc)}</div></div>
      </div>`;
    }).join("");
    const debuff = Object.keys(D.DEBUFFS).map(k => {
      const t = D.DEBUFFS[k];
      return `<div class="trait ${setup.debuffs.includes(k) ? "on" : ""}" onclick="GG.setupTrait('debuffs','${k}')">
        <div><div class="tname">${esc(traitName(D.DEBUFFS, k))} <span class="green">+${t.grant}</span></div><div class="tdesc">${esc(t.desc)}</div></div>
      </div>`;
    }).join("");
    return `<div class="grid g2"><div class="subcard"><div class="label">优势 BUFF</div><div class="trait-list">${buff}</div></div>
      <div class="subcard"><div class="label">代价 DEBUFF</div><div class="trait-list">${debuff}</div></div></div>`;
  }
  function setupMedalsHtml() {
    return D.MEDAL_TRAIT_KEYS.map(k => {
      const t = D.BUFFS[k];
      const picked = setup.medals.filter(m => m.key === k).map(m => m.subject);
      return `<div class="subcard" style="margin-top:10px">
        <div class="row" style="justify-content:space-between"><b>${esc(t.name)}</b><span class="small-note">第一块 -${D.MEDAL_BASE_COSTS[k]}，之后每块 -${D.MEDAL_EXTRA_COSTS[k]}</span></div>
        <div class="small-note">${esc(t.desc)}</div>
        <div class="row" style="margin-top:8px">${D.COMPETITION_SUBJECTS.map(s => `<button class="chip ${picked.includes(s) ? "on" : ""}" onclick="GG.setupMedal('${k}','${s}')">${s}</button>`).join("")}</div>
      </div>`;
    }).join("");
  }
  function setupAttrsHtml() {    const budget = attrBudget();
    const sum = ATTR_KEYS.reduce((n, k) => n + setup.pstats[k], 0);
    return `<div class="small-note">总点数 ${budget} · 已分配 ${sum} · 剩余 <span class="${budget - sum === 0 ? "green" : "red"}">${budget - sum}</span>（单维 0–100）</div>
      ${ATTR_KEYS.map(k => `<div class="attr-row">
        <div>${D.ATTRIBUTES[k]}</div>
        <div class="meter"><i style="width:${setup.pstats[k]}%"></i></div>
        <div class="attr-val">${setup.pstats[k]}</div>
        <div class="attr-controls">
          <button class="btn tiny" onclick="GG.setupAttr('${k}',-5)">-5</button>
          <button class="btn tiny" onclick="GG.setupAttr('${k}',5)">+5</button>
        </div>
      </div>`).join("")}
      <div class="row" style="margin-top:10px">
        <button class="btn small" onclick="GG.setupResetAttrs()">重置基础</button>
        <span class="small-note">用下方「投个骰子」重新随机分配。</span>
      </div>`;
  }
  function renderSetup() {
    if (!setup) setup = makeSetup();
    if (!setup.step) setup.step = 1;
    normalizeMajorSelection();
    setup.step = Math.max(1, Math.min(7, setup.step));
    const step = setup.step;
    const mode = setupMode();
    const majorStage = setup.majorStage || "category";
    const stepNames = ["性别", "姓名", "地区", "高中科目", "特质", "十维属性", "专业"];
    if (step === 7 && setup.major && !isMajorOk(setup.major)) setup.major = "";
    const need = D.MAJOR_SUBJECT_REQUIREMENTS[setup.major] || [];
    const needText = need.length ? need.map(k => SUBJECT_LABELS[k] || k).join(" + ") : (setup.major ? "不限" : "未选择");
    const majorChosen = !!setup.major;
    const majorValid = majorChosen && isMajorOk(setup.major);
    const progress = stepNames.map((name, i) => `<div class="wizard-step ${i + 1 === step ? "on" : i + 1 < step ? "done" : ""}"><span>${i + 1}</span>${name}</div>`).join("");
    let content = "";
    if (step === 1) {
      content = `<div class="section"><div class="label">STEP 1 / 性别</div><h2>你的性别？</h2>
        <div class="row" style="margin-bottom:12px">
          <button class="btn" onclick="GG.setupDiceGender()">投个骰子</button>
          <span class="small-note">点击后弹窗显示性别，确认后进入下一步。</span>
        </div>
        <div id="genderOptions">
          <label class="field" style="max-width:280px"><span>性别</span><select class="input" onchange="GG.setupGender(this.value)">
            <option value="" ${setup.gender ? "" : "selected"}>---</option>
            ${GENDERS.map(g => `<option value="${g}" ${g === setup.gender ? "selected" : ""}>${g}</option>`).join("")}
          </select></label>
        </div>
      </div>`;
    } else if (step === 2) {
      content = `<div class="section"><div class="label">STEP 2 / 姓名</div><h2>你的名字？</h2>
        <div class="row" style="margin-bottom:12px">
          <button class="btn" onclick="GG.setupDice()">投个骰子</button>
        </div>
        <label class="field" style="max-width:420px"><span>姓名</span><input id="setupName" class="input" value="${esc(setup.name)}" maxlength="12" oninput="GG.setName(this.value)"></label>
        <div class="small-note" style="margin-top:10px">姓名之后可以进入地区选择。</div>
      </div>`;
    } else if (step === 3) {
      const provinces = Object.keys(D.PROVINCES || {});
      const cities = citiesForProvince(setup.province);
      const cityValid = !!setup.city && cities.includes(setup.city);
      const hometown = cityValid ? hometownText(setup.province, setup.city) : `${setup.province || "未选择省份"}（未选择城市）`;
      const regionStage = setup.regionStage === "city" ? "city" : "province";
      if (regionStage === "province") {
        content = `<div class="section"><div class="label">STEP 3 / 地区 · 选择省份</div><h2>你从哪里来？</h2>
          <div class="row" style="margin-bottom:12px">
            <button class="btn" onclick="GG.setupDice()">投个骰子</button>
            <span class="small-note">随机选择一个生源省份。</span>
          </div>
          <div class="label" style="margin-top:12px">生源省份</div>
          <div class="chip-grid">${provinces.map(p => `<button class="chip ${p === setup.province ? "on" : ""}" onclick="GG.setupProvince('${esc(p)}')">${esc(p)}</button>`).join("")}</div>
          <div class="small-note" style="margin-top:10px">先选择省级地区，下一步再选择城市。</div>
        </div>`;
      } else {
        content = `<div class="section"><div class="label">STEP 3 / 地区 · 选择城市</div><h2>你从哪里来？</h2>
          <div class="row" style="margin-bottom:12px">
            <button class="btn" onclick="GG.setupDice()">投个骰子</button>
            <span class="small-note">随机选择城市，弹窗确认后进入下一步。</span>
          </div>
          <div class="row" style="justify-content:space-between;align-items:center;margin-top:12px">
            <div class="label" style="margin:0">生源城市${setup.province ? ` · ${esc(setup.province)}` : ""}</div>
            <button class="btn small ghost" onclick="GG.setupRegionBack()">重新选择省份</button>
          </div>
          ${cities.length ? `<div class="chip-grid" style="margin-top:8px">${cities.map(c => `<button class="chip ${cityValid && c === setup.city ? "on" : ""}" onclick="GG.setupCity('${esc(c)}')">${esc(c)}</button>`).join("")}</div>` : '<div class="small-note" style="margin-top:8px">该地区暂无城市选项。</div>'}
          <div class="small-note" style="margin-top:10px">当前生源地：<span class="${cityValid ? "gold" : "red"}">${esc(hometown)}</span></div>
          <div class="small-note" style="margin-top:4px">地区决定高考模式：3+3 或 3+1+2，也会影响专业录取线。</div>
        </div>`;
      }
    } else if (step === 4) {
      content = `<div class="section"><div class="label">STEP 4 / 高考选科</div><h2>你考了什么？</h2>
        <div class="row" style="margin-bottom:8px">
          <button class="btn" onclick="GG.setupDice()">投个骰子</button>
        </div>
        <div class="row" style="margin-bottom:12px">
          <button class="btn" onclick="GG.setupDecideSubjects()">投个决定骰</button>
        </div>
        <label class="field" style="max-width:220px"><span>外语语种</span><select class="input" onchange="GG.setupForeign(this.value)">${D.FOREIGN_LANGUAGES.map(x => `<option ${x===setup.foreign?"selected":""}>${x}</option>`).join("")}</select></label>
        <div class="section" style="padding-top:8px">${setupSubjectsHtml()}</div>
        <div class="small-note">当前模式：${mode === "3+3" ? "3+3" : "3+1+2"}。选科数量不对时不能进入下一步。</div>
      </div>`;
    } else if (step === 5) {
      content = `<div class="section"><div class="label">STEP 5 / 特质</div><h2>特质选择</h2>
        <div class="row" style="margin-bottom:12px">
          <button class="btn" onclick="GG.setupDice()">投个骰子</button>
        </div>
        ${setupTraitHtml()}
        <div class="small-note" style="margin-top:8px">特质预算影响属性总点数：<span class="${attrBudget() < 0 ? "red" : "gold"}">${attrBudget()}</span>（基础 ${D.ATTR_BUDGET}）</div>
        <div class="label" style="margin-top:16px">奖牌</div>
        ${setupMedalsHtml()}
      </div>`;
    } else if (step === 6) {
      content = `<div class="section"><div class="label">STEP 6 / 十维属性</div><h2>把点数分完</h2>
        ${setupAttrsHtml()}
      </div>`;
    } else {
      const stageLabel = majorStage === "category" ? "大类" : majorStage === "college" ? "二级学院" : "专业";
      const diceNote = majorStage === "category" ? "只随机当前这一步的大类。"
        : majorStage === "college" ? "只随机当前这一步的二级学院。"
        : "只随机当前二级学院里的一个可选专业。";
      let stageContent = "";
      if (majorStage === "category") {
        const categories = Object.keys(D.MAJOR_COLLEGES || {});
        stageContent = `<div class="label" style="margin-top:6px">选择大类</div>
          <div class="chip-grid" style="margin-top:8px">${categories.map(c => `<button class="chip ${c === setup.majorCategory ? "on" : ""}" onclick="GG.setupMajorCategory('${esc(c)}')">${esc(c)}</button>`).join("")}</div>`;
      } else if (majorStage === "college") {
        const colleges = Object.keys(D.MAJOR_COLLEGES[setup.majorCategory] || {});
        stageContent = `<div class="small-note" style="margin-top:6px">已选大类：<span class="gold">${esc(setup.majorCategory)}</span></div>
          <div class="label" style="margin-top:12px">选择二级学院</div>
          <div class="chip-grid wide" style="margin-top:8px">${colleges.map(c => `<button class="chip ${c === setup.majorCollege ? "on" : ""}" onclick="GG.setupMajorCollege('${esc(c)}')">${esc(c)}</button>`).join("")}</div>
          <div class="row" style="margin-top:12px"><button class="btn ghost small" onclick="GG.setupMajorBack()">返回大类</button></div>`;
      } else {
        const majors = ((D.MAJOR_COLLEGES[setup.majorCategory] || {})[setup.majorCollege] || []);
        const noEligible = majors.length > 0 && !majors.some(m => isMajorOk(m));
        stageContent = `<div class="small-note" style="margin-top:6px">已选：<span class="gold">${esc(setup.majorCategory)}</span> → <span class="gold">${esc(setup.majorCollege)}</span></div>
          <div class="label" style="margin-top:12px">选择专业</div>
          <div class="chip-grid wide" style="margin-top:8px">${majors.map(m => `<button class="chip ${m === setup.major ? "on" : ""}" onclick="GG.setupMajor('${esc(m)}')">${esc(m)}</button>`).join("")}</div>
          ${noEligible ? '<div class="small-note" style="margin-top:8px"><span class="red">当前二级学院没有符合你选科的专业，请返回重新选择。</span></div>' : ""}
          <div class="row" style="margin-top:12px"><button class="btn ghost small" onclick="GG.setupMajorBack()">返回二级学院</button></div>
          <div class="small-note" style="margin-top:8px">当前专业要求：${esc(needText)}　${majorChosen ? (majorValid ? '<span class="green">符合</span>' : '<span class="red">不符合</span>') : '<span class="red">请选择专业</span>'}</div>`;
      }
      content = `<div class="section"><div class="label">STEP 7 / 专业 · ${stageLabel}</div><h2>去哪个专业？</h2>
        <div class="row" style="margin-bottom:8px">
          <button class="btn" onclick="GG.setupDice()">投个骰子</button>
          <span class="small-note">${diceNote}</span>
        </div>
        <div class="row" style="margin-bottom:12px">
          <button class="btn" onclick="GG.setupDecideMajor()">投个决定骰</button>
          <span class="small-note">随机决定大类、二级学院和专业，弹窗显示结果后进入高考。</span>
        </div>
        ${stageContent}
        <div class="small-note" style="margin-top:10px">选定专业后进入高考分数分配；这一步只决定专业。</div>
      </div>`;
    }
    $("app").innerHTML = `${bg("gate")}
      <div class="screen" style="align-items:flex-start"><div class="setup-wrap">
        <div class="card setup-card">
          <div class="setup-head">
            <div><div class="label">CHARACTER / 开局 · 第 ${step}/7 步</div><h1 style="font-size:38px">角色初始属性</h1></div>
            <button class="btn ghost" onclick="GG.backTitle()">返回标题</button>
          </div>
          <div class="wizard-progress">${progress}</div>
          <div class="wizard-panel">${content}</div>
          <div class="section">
            <div class="wizard-nav">
              ${step === 6 ? '<button class="btn" onclick="GG.setupDice()">投个骰子</button>' : ""}
              <div class="spacer"></div>
              <button class="btn primary" onclick="GG.setupNext()">${step === 7 && majorStage === "major" ? "进入高考" : "下一步"}</button>
            </div>
            <div id="setupMsg" class="small-note red" style="margin-top:10px"></div>
          </div>
        </div>
      </div></div>`;
    saveSetupDraft();
  }
  function setupError(msg) {
    const e = $("setupMsg");
    if (e) e.textContent = msg;
  }
  function showMajorBlocked(major) {
    const req = D.MAJOR_SUBJECT_REQUIREMENTS[major] || [];
    const needText = req.map(k => SUBJECT_LABELS[k] || k).join(" + ");
    const haveText = subjectKeys().map(k => SUBJECT_LABELS[k] || k).join(" + ");
    showModal(`<div class="label">不能选择</div><h2>高考选科对不上</h2>
      <p class="muted">「${esc(major)}」要求：${esc(needText || "不限")}</p>
      <p class="muted">你当前的高考选科：${esc(haveText)}</p>
      <p class="red">科目对不上，不能选择这个专业。</p>
      <div class="modal-actions"><button class="btn primary" onclick="GG.closeModal()">知道了</button></div>`);
  }
  function setupGoTo(step) {
    setup.step = step;
    saveSetupDraft();
    if (window.__SETUP_STEP_NUM) {
      window.location.href = "setup-" + step + ".html";
      return;
    }
    render();
  }
  function setupNext() {
    const step = setup.step || 1;
    const mode = setupMode();
    if (step === 1) {
      if (!GENDERS.includes(setup.gender)) return setupError("先选择性别。");
      setupGoTo(2); return;
    }
    if (step === 2) {
      if (!setup.name || !setup.name.trim()) return setupError("先写一个名字。");
      setupGoTo(3); return;
    }
    if (step === 3) {
      if ((setup.regionStage || "province") !== "city") {
        if (!setup.province) return setupError("先选择一个生源省份。");
        setup.regionStage = "city";
        renderSetup();
        return;
      }
      const cities = citiesForProvince(setup.province);
      if (!setup.province) return setupError("先选择一个生源省份。");
      if (cities.length && !cities.includes(setup.city)) return setupError("再选择一个生源城市。");
      setupGoTo(4); return;
    }
    if (step === 4) {
      const ok = mode === "3+3" ? setup.electives.length === 3 : (!!setup.primary && setup.electives.length === 2);
      if (!ok) return setupError(mode === "3+3" ? "3+3 需要选满 3 门选科。" : "3+1+2 需要首选 1 门，再选 2 门。");
      setupGoTo(5); return;
    }
    if (step === 5) {
      const familyCount = familyTraitCount([...setup.buffs, ...setup.debuffs]);
      if (familyCount > 1) return setupError("家庭关系类特质只能选择一个。");
      if (attrBudget() < 0) return setupError("特质点数已经超了，先选一些代价。");
      setupGoTo(6); return;
    }
    if (step === 6) {
      const sum = ATTR_KEYS.reduce((n, k) => n + setup.pstats[k], 0);
      if (sum !== attrBudget()) return setupError(`属性点还没有分完，剩余 ${attrBudget() - sum}。`);
      if (ATTR_KEYS.some(k => setup.pstats[k] < 0 || setup.pstats[k] > 100)) return setupError("属性需要在0到100之间。");
      setupGoTo(7); return;
    }
    if (step === 7) {
      if (setup.majorStage === "category") {
        if (!setup.majorCategory) return setupError("先选择一个大类。");
        window.GG.setupMajorCategory(setup.majorCategory);
        return;
      }
      if (setup.majorStage === "college") {
        if (!setup.majorCollege) return setupError("先选择一个二级学院。");
        window.GG.setupMajorCollege(setup.majorCollege);
        return;
      }
      if (!setup.major) return setupError("请选择一个专业。");
      if (!isMajorOk(setup.major)) { showMajorBlocked(setup.major); return; }
      window.GG.startGame();
    }
  }
  function setupBack() {
    if (!setup) return;
    if ((setup.step || 1) > 1) { setupGoTo(setup.step - 1); }
    else window.GG.backTitle();
  }
  function setupSubjectChange() {
    const mode = setupMode();
    if (mode === "3+3") {
      setup.electives = setup.electives.slice(0, 3);
    } else {
      setup.primary = setup.primary || "physics";
      setup.electives = setup.electives.filter(k => k !== "physics" && k !== "history").slice(0, 2);
    }
    renderSetup();
  }

  // ---------------------------------------------------------------------------
  // Game state / course generation
  // ---------------------------------------------------------------------------
  function majorCutoff(major) {
    const topMedical = ["临床医学", "口腔医学"];
    const topCS = ["计算机", "人工智能", "软件"];
    const topHuman = ["金融", "法学"];
    const high = ["数学", "统计", "电子", "通信", "自动化", "英语", "经济", "会计", "新闻"];
    const low = ["护理", "药学", "农学", "农林", "石油", "地质", "采矿", "材料", "化工", "环境", "生物", "土木", "水利", "水产", "林学"];
    let base = 540;
    if (topMedical.some(k => major.includes(k))) base = 655;
    else if (topCS.some(k => major.includes(k))) base = 640;
    else if (topHuman.some(k => major.includes(k))) base = 625;
    else if (high.some(k => major.includes(k))) base = 600;
    else if (low.some(k => major.includes(k))) base = 485;
    const adjust = (D.PROVINCES[setup.province] && D.PROVINCES[setup.province].adjust) || 0;
    return clamp(base + adjust + rnd(17) - 8, 430, 690);
  }
  function gaokaoSubjects(cfg) {
    const obj = cfg || setup;
    const list = D.GAOKAO_MAIN_SUBJECTS.map(s => ({ key: s.key, name: s.key === "english" ? "外语" : s.name, max: s.max, min: s.min }));
    if (D.GAOKAO_33_PROVINCES.includes(obj.province)) {
      obj.electives.slice(0, 3).forEach((k, i) => list.push({ key: "elective" + (i + 1), name: SUBJECT_LABELS[k] || k, max: 100, min: 30 }));
    } else {
      list.push({ key: "primary", name: SUBJECT_LABELS[obj.primary] || obj.primary, max: 100, min: 30 });
      obj.electives.slice(0, 2).forEach((k, i) => list.push({ key: "elective" + (i + 1), name: SUBJECT_LABELS[k] || k, max: 100, min: 30 }));
    }
    for (const s of list) s.min = Math.max(s.min, medalFloorFor(s.name, obj));
    return list;
  }
  function beginGaokao() {
    const cutoff = majorCutoff(setup.major);
    let base = Math.min(750, cutoff + 1 + rnd(20));
    if (setup.medals.some(m => m.key === "silver_medal")) base = Math.max(180, base - D.SILVER_ADMISSION_DISCOUNT);
    const floor = gaokaoSubjects(setup).reduce((n, s) => n + s.min, 0);
    base = Math.max(base, floor);
    setup.gaokaoBudget = Math.min(750, base);
    setup.gaokaoScores = {};
    for (const s of gaokaoSubjects(setup)) setup.gaokaoScores[s.key] = s.min;
    screen = "gaokao";
    render();
  }
  function gaokaoTotalNow() {
    return gaokaoSubjects().reduce((n, s) => n + (setup.gaokaoScores[s.key] || 0), 0);
  }
  function gaokaoRemaining() {
    return Math.max(0, (setup.gaokaoBudget || 0) - gaokaoTotalNow());
  }
  function renderGaokao() {
    const subjects = gaokaoSubjects();
    const total = gaokaoTotalNow(), rem = gaokaoRemaining();
    const rows = subjects.map(s => {
      const v = setup.gaokaoScores[s.key] || s.min;
      return `<div class="score-row">
        <div>${esc(s.name)}</div>
        <div class="meter"><i style="width:${Math.min(100, v / s.max * 100)}%"></i></div>
        <div class="score-actions row">
          <button class="btn small" onclick="GG.gaokaoAdjust('${s.key}',-5)">-5</button>
          <button class="btn small" onclick="GG.gaokaoAdjust('${s.key}',-1)">-1</button>
          <button class="btn small" onclick="GG.gaokaoAdjust('${s.key}',1)">+1</button>
          <button class="btn small" onclick="GG.gaokaoAdjust('${s.key}',5)">+5</button>
          <span class="small-note">${s.min}–${s.max}</span>
        </div>
        <div class="attr-val">${v}</div>
      </div>`;
    }).join("");
    $("app").innerHTML = `${bg("gate")}
      <div class="screen" style="align-items:flex-start"><div class="setup-wrap">
        <div class="card setup-card">
          <div class="setup-head"><div><div class="label">GAOKAO / 高考</div><h1 style="font-size:38px">把手里的分数分完</h1>
          <div class="muted" style="margin-top:6px">${esc(setup.province)} · 专业「${esc(setup.major)}」 · 省控/专业线约 ${setup.gaokaoBudget}</div></div>
          <button class="btn ghost" onclick="GG.gaokaoBack()">返回选专业</button></div>
          <div class="section"><div class="small-note">预算 ${setup.gaokaoBudget} · 已分配 ${total} · 剩余 <span class="${rem===0?"green":"red"}">${rem}</span> · 每科只能在最低分和满分之间分配</div>
            ${rows}
          </div>
          <div class="section"><div class="row">
            <button class="btn small" onclick="GG.gaokaoRoll()">投个骰子分配</button>            <button class="btn small" onclick="GG.gaokaoReset()">重置最低分</button>
            <div class="spacer"></div>
            <button class="btn primary" onclick="GG.finishGaokao()">确认分数</button>
          </div><div id="gaokaoMsg" class="small-note red" style="margin-top:8px"></div>
          <div class="small-note" style="margin-top:6px">高考分数会影响入学后的隐藏属性；分数未分完不能开始学年。</div></div>
        </div>
      </div></div>`;
  }
  function gaokaoAdjust(key, delta) {
    const s = gaokaoSubjects().find(x => x.key === key);
    if (!s) return;
    let v = setup.gaokaoScores[key] || s.min;
    if (delta > 0) v = Math.min(s.max, v + Math.min(delta, gaokaoRemaining()));
    else v = Math.max(s.min, v + delta);
    setup.gaokaoScores[key] = v;
    render();
  }
  function gaokaoReset() {
    for (const s of gaokaoSubjects()) setup.gaokaoScores[s.key] = s.min;
    render();
  }
  function gaokaoRoll() {
    for (const s of gaokaoSubjects()) setup.gaokaoScores[s.key] = s.min;
    let left = gaokaoRemaining();
    let guard = 0;
    while (left > 0 && guard++ < 100000) {
      const open = gaokaoSubjects()
        .filter(s => setup.gaokaoScores[s.key] < s.max)
        .map(s => ({ s, weight: s.max - setup.gaokaoScores[s.key] }));
      if (!open.length) break;
      const totalWeight = open.reduce((n, item) => n + item.weight, 0);
      if (totalWeight <= 0) break;
      let roll = Math.random() * totalWeight;
      let chosen = open[open.length - 1].s;
      for (const item of open) {
        roll -= item.weight;
        if (roll <= 0) { chosen = item.s; break; }
      }
      setup.gaokaoScores[chosen.key] += 1;
      left -= 1;
    }
    render();
  }
  function gaokaoBack() { screen = "setup"; render(); }
  function gaokaoError(msg) { const e = $("gaokaoMsg"); if (e) e.textContent = msg; }
  function finishGaokao() {
    if (gaokaoTotalNow() !== setup.gaokaoBudget) return gaokaoError("分数还没有分完。");
    if (gaokaoSubjects().some(s => (setup.gaokaoScores[s.key] || 0) < s.min || (setup.gaokaoScores[s.key] || 0) > s.max)) return gaokaoError("有科目超出范围。");
    screen = "mode";
    render();
  }
  function renderModeSetup() {
    const mode = setupMode();
    $("app").innerHTML = `${bg("dawn")}
      <div class="screen" style="align-items:flex-start"><div class="setup-wrap">
        <div class="card setup-card">
          <div class="label">MODE / 开学前</div>
          <h1 style="font-size:38px">这学期怎么过？</h1>
          <p class="muted">${esc(setup.name)} · ${esc(setup.major)} · ${esc(setup.province)} ${mode === "3+3" ? "3+3" : "3+1+2"} · 高考 ${setup.gaokaoBudget} 分</p>
          <div class="section"><div class="label">学期模式</div>
            <div class="row">
              <button class="chip ${setup.academic?"on":""}" onclick="GG.setupMode('academic')">丰富学业系统（硬核）</button>
              <button class="chip ${setup.romance?"on":""}" onclick="GG.setupMode('romance')">恋爱系统</button>
              <button class="btn small" onclick="GG.modeDice()">投个骰子</button>
            </div>
          </div>
          <div class="section"><div class="row">
            <button class="btn" onclick="GG.modeBack()">返回高考</button>
            <div class="spacer"></div>
            <button class="btn primary" onclick="GG.modeStart()">开始这学期</button>
          </div></div>
        </div>
      </div></div>`;
  }
  function modeStart() {
    buildState();
    screen = "game"; tab = "today";
    saveGame();
    clearSetupDraft();
    if (window.__SETUP_STEP_NUM) {
      window.location.href = "index.html?play=1";
      return;
    }
    render();
  }
  function modeBack() { screen = "gaokao"; render(); }
  function applyGaokaoBonuses() {
    const bonuses = {
      "语文": { eloquence: 10, observation: 10, willpower: 10, intelligence: 10 },
      "外语": { observation: 10, willpower: 10, eloquence: 10, intelligence: 10 },
      "数学": { intelligence: 30, willpower: 10 },
      "物理": { intelligence: 15, willpower: 15 },
      "历史": { intelligence: 10, observation: 10, eloquence: 10 },
      "化学": { intelligence: 10, willpower: 10 },
      "政治": { intelligence: 5, observation: 10, eloquence: 5 },
      "地理": { intelligence: 5, observation: 8, willpower: 7 },
      "技术": { intelligence: 10, willpower: 10 },
      "生物": { willpower: 10, observation: 5, intelligence: 5 }
    };
    const high = {
      "语文": { eloquence: 5, observation: 5, willpower: 5, intelligence: 5 },
      "外语": { observation: 7, willpower: 8, eloquence: 8, intelligence: 7 },
      "数学": { intelligence: 20, willpower: 8 },
      "物理": { intelligence: 10, willpower: 10 },
      "历史": { intelligence: 7, observation: 7, eloquence: 7 },
      "化学": { intelligence: 7, observation: 7, eloquence: 7 },
      "政治": { intelligence: 7, observation: 7, eloquence: 7 },
      "地理": { intelligence: 5, observation: 5, eloquence: 5 },
      "技术": { intelligence: 5, willpower: 5 },
      "生物": { willpower: 5, observation: 5, intelligence: 5 }
    };
    const middle = {
      "语文": { eloquence: 3, observation: 3, willpower: 3, intelligence: 3 },
      "外语": { eloquence: 5, observation: 5, willpower: 5, intelligence: 5 },
      "数学": { intelligence: 10, willpower: 5 }
    };
    const penalties = { "语文": { eloquence: -10, observation: -10 }, "数学": { intelligence: -20 }, "外语": { willpower: -20 }, "物理": { intelligence: -10 }, "化学": { intelligence: -5 }, "生物": { intelligence: -5 }, "政治": { observation: -10, eloquence: -10 }, "历史": { observation: -10, eloquence: -10 }, "地理": { willpower: -10 }, "技术": { intelligence: -10, willpower: -10 } };
    const extra = { "语文": { eloquence: -20, observation: -10 }, "数学": { intelligence: -30 }, "外语": { willpower: -20, eloquence: -10 } };
    const low25 = { "语文": { eloquence: -10, observation: -10 }, "数学": { intelligence: -20 }, "外语": { willpower: -10, eloquence: -10 } };
    const subjects = gaokaoSubjects(S);
    for (const s of subjects) {
      const name = s.name, score = S.gaokaoScores[s.key] || 0, max = s.max;
      let tier = null;
      if (score >= max) tier = bonuses[name];
      else if (max === 150 && score >= 140) tier = high[name];
      else if (max === 150 && score >= 130) tier = middle[name];
      else if (max === 100 && score >= 90) tier = high[name];
      if (tier) {
        for (const [k, v] of Object.entries(tier)) S.pstats[k] = (S.pstats[k] || 0) + v;
      } else if (score < max * 0.5) {
        for (const [k, v] of Object.entries(penalties[name] || {})) S.pstats[k] = Math.max(0, (S.pstats[k] || 0) + v);
        if (max === 150 && score < 50) for (const [k, v] of Object.entries(extra[name] || {})) S.pstats[k] = Math.max(0, (S.pstats[k] || 0) + v);
        if (max === 150 && score < 25) for (const [k, v] of Object.entries(low25[name] || {})) S.pstats[k] = Math.max(0, (S.pstats[k] || 0) + v);
      }
    }
    if (subjects.length && subjects.every(s => (S.gaokaoScores[s.key] || 0) >= s.max * 0.7)) {
      for (const k of ["eloquence", "observation", "stress", "intelligence", "willpower"]) S.pstats[k] = (S.pstats[k] || 0) + 15;
    } else if (subjects.length && subjects.every(s => (S.gaokaoScores[s.key] || 0) >= s.max * 0.6)) {
      for (const k of ["eloquence", "observation", "stress", "intelligence", "willpower"]) S.pstats[k] = (S.pstats[k] || 0) + 10;
    }
  }
  function generateCourses() {
    if (isFinalSemester()) {
      S.courses = [];
      return;
    }
    const cat = majorCategory(S.major);
    const cores = (D.CATEGORY_CORES[cat] || D.CATEGORY_CORES["工学"] || []).slice();
    const idx = ((S.year - 1) * 2 + (S.semester === "秋季学期" ? 0 : 1));
    const picked = [];
    for (let i = 0; i < 3 && cores.length; i++) picked.push(cores[(idx + i) % cores.length]);
    picked.push(["大学英语", 3, "write", "general"]);
    const waterSet = D.WATER_COURSES[String(S.year <= 2 ? S.year : 2)] || D.WATER_COURSES["1"] || [];
    if (waterSet[0]) picked.push(waterSet[0]);
    const pe = D.PE_COURSES[String(S.year % 2 === 0 ? 2 : 1)] || D.PE_COURSES["1"];
    if (pe) picked.push(pe);
    const used = new Set();
    const teacherPool = D.TEACHER_NAMES || [];
    const usedTeachers = new Set();
    const periodCount = (D.PERIOD_TIMES || []).length || 6;
    const availableSlots = [];
    for (let d = 0; d < 7; d++) for (let p = 0; p < periodCount; p++) availableSlots.push({ day: d, period: p });
    const shuffle = arr => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = rnd(i + 1);
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    };
    shuffle(availableSlots);
    const weightedChoice = candidates => {
      const weights = candidates.map(slot => slot.day >= 5 ? 0.3 : 1);
      const total = weights.reduce((n, w) => n + w, 0);
      let roll = Math.random() * total;
      for (let i = 0; i < candidates.length; i++) {
        roll -= weights[i];
        if (roll <= 0) return candidates[i];
      }
      return candidates[candidates.length - 1];
    };
    S.courses = [];
    picked.slice(0, 6).forEach((entry, i) => {
      const name = entry[0], credits = entry[1] || 2, stat = entry[2] || "write";
      if (used.has(name)) return;
      used.add(name);
      const kind = entry[3] || "major";
      const isWater = kind === "water" || /体育|心理健康|劳动|形势|军事|国家安全/.test(name);
      const isPE = kind === "pe" || name.indexOf("体育") >= 0;
      let teacher = "老师";
      if (teacherPool.length) {
        for (let k = 0; k < 20; k++) {
          const candidate = pick(teacherPool) + "老师";
          if (!usedTeachers.has(candidate) || usedTeachers.size >= teacherPool.length) { teacher = candidate; break; }
        }
      }
      usedTeachers.add(teacher);

      // 移植原版课程表：学分决定每周节数，部分课程只在前/后八周或固定周出现。
      let weeklySessions;
      if (isPE) weeklySessions = 1;
      else if (credits <= 1) weeklySessions = 1;
      else weeklySessions = credits >= 4 ? 3 : 2;
      const fixedWeeks = D.COURSE_FIXED_WEEKS[name];
      const totalSessions = D.COURSE_TOTAL_SESSIONS[name];
      let duration = D.COURSE_DURATIONS[name] || "full";
      if (fixedWeeks && fixedWeeks.length) {
        weeklySessions = fixedWeeks.length;
        duration = "fixed";
      } else if (totalSessions) {
        weeklySessions = totalSessions;
        duration = "sparse";
      }
      let startWeek = 1;
      let endWeek = 16;
      if (duration === "first8") { startWeek = 1; endWeek = 8; }
      else if (duration === "last8") { startWeek = 9; endWeek = 16; }
      else if (duration === "fixed") {
        startWeek = Math.min(...fixedWeeks);
        endWeek = Math.max(...fixedWeeks);
      }
      let sessionWeeks = [];
      if (duration === "fixed") {
        sessionWeeks = fixedWeeks.slice();
      } else if (duration === "sparse") {
        const weekPool = [];
        for (let w = 2; w <= 15; w++) weekPool.push(w);
        shuffle(weekPool);
        sessionWeeks = weekPool.slice(0, weeklySessions).sort((a, b) => a - b);
      }
      const chosen = [];
      for (let s = 0; s < weeklySessions; s++) {
        const usedDays = new Set(chosen.map(x => x.day));
        let candidates = availableSlots.filter(slot => !usedDays.has(slot.day));
        if (isPE) candidates = candidates.filter(slot => slot.period < 4);
        if (chosen.some(slot => slot.day >= 5)) candidates = candidates.filter(slot => slot.day < 5);
        if (!candidates.length) candidates = availableSlots.filter(slot => slot.day < 5);
        if (!candidates.length) candidates = availableSlots.slice();
        const slot = weightedChoice(candidates);
        chosen.push({ ...slot, ...(sessionWeeks[s] != null ? { week: sessionWeeks[s] } : {}) });
        const ai = availableSlots.findIndex(x => x.day === slot.day && x.period === slot.period);
        if (ai >= 0) availableSlots.splice(ai, 1);
      }
      chosen.sort((a, b) => (a.week || 0) - (b.week || 0) || a.day - b.day || a.period - b.period);
      const schedule = chosen.map(slot => Object.assign({ day: slot.day, period: slot.period }, slot.week != null ? { week: slot.week } : {}));
      S.courses.push({
        id: "c" + i, name, credits, stat, kind, day: schedule.length ? schedule[0].day : i % 5, teacher,
        isWater, isPE,
        peGoal: 50, peRunCount: 0, peRopeCount: 0, peRequirementDone: false,
        weeklySessions, startWeek, endWeek, duration, schedule, sessionLog: {},
        knowledge: 28 + rnd(14), attendance: 100, classesHeld: 0, classesPresent: 0,
        attendedToday: false, midterm: null, final: null, grade: null
      });
      S.courses[S.courses.length - 1].isEasy = isWater || isPE || credits <= 2;
    });
  }
  function rollUniversityTier() {
    const tiers = Object.entries(D.UNIVERSITY_TIERS || {});
    if (!tiers.length) return { key: "", profile: { name: "" }, majorTier: "" };
    const hasSilver = (setup.medals || []).some(m => m.key === "silver_medal");
    let candidates = tiers.filter(([, p]) => !(hasSilver && p.all_key));
    if (!candidates.length) candidates = tiers;
    const total = candidates.reduce((n, [, p]) => n + (p.weight || 1), 0);
    let roll = Math.random() * total;
    let chosen = candidates[candidates.length - 1];
    for (const entry of candidates) {
      roll -= entry[1].weight || 1;
      if (roll <= 0) { chosen = entry; break; }
    }
    const [key, profile] = chosen;
    let majorTier;
    if (profile.all_key) majorTier = "重本";
    else if (key === "ordinary") majorTier = "普本";
    else majorTier = pick(["重本", "普本"]);
    return { key, profile, majorTier };
  }
  function buildState() {
    const p = {};
    ATTR_KEYS.forEach(k => p[k] = setup.pstats[k]);
    for (const k of setup.buffs) for (const [a, v] of Object.entries(D.BUFFS[k].effects || {})) p[a] = Math.max(0, (p[a] || 0) + v);
    for (const k of setup.debuffs) for (const [a, v] of Object.entries(D.DEBUFFS[k].effects || {})) p[a] = Math.max(0, (p[a] || 0) + v);
    const topMedal = highestMedal(setup.medals);
    if (topMedal) for (const [a, v] of Object.entries(D.BUFFS[topMedal].effects || {})) p[a] = Math.max(0, (p[a] || 0) + v);
    const py = Math.min(3, programYears(setup.major));
    S = {
      version: 3, name: setup.name.trim() || "莫任", gender: setup.gender, province: setup.province, city: setup.city || "",
      foreign: setup.foreign, primary: setup.primary, electives: setup.electives.slice(),
      major: setup.major, year: 1 + rnd(py), semester: pick(["秋季学期", "春季学期"]),
      pstats: p, buffs: setup.buffs.slice(), debuffs: setup.debuffs.slice(), medals: setup.medals.map(m => ({ ...m })),
      academic: setup.academic, romance: setup.romance,
      roster: [], roommates: [], romanceCandidates: [], romanceTarget: "", romancePoints: 0,
      gaokaoScores: { ...(setup.gaokaoScores || {}) }, gaokaoTotal: 0, money: 800, monthlyAllowance: 0,
      pressure: 20, inspiration: 0, day: 1, weekday: 0, week: 1, ap: baseDayAp(), classModeToday: "normal", lastGpa: 0,
      majorRank: 0, majorRankTotal: 0,
      courses: [], awards: [], signups: [], compDone: [], prep: {},
      studyXp: { algorithm: 0, math: 0, politics: 0, major: 0, english: 0 },
      clubId: null, clubPoints: 0, clubJoinedWeek: 0, clubFairSeen: false, usedEvents: [], midtermDone: false, finalDone: false,
      researchOffer: false, researchOfferTeacher: "", researchProject: false, researchPoints: 0,
      internshipFound: false, internshipCompany: "", internshipRole: "", internshipProgress: 0,
      internshipDone: false, internshipPerformance: 0, internshipMentor: "", internshipIntroSeen: false,
      internship25Seen: false, internship60Seen: false, internshipFinishSeen: false, internshipHonor: false,
      thesisProgress: 0, thesisDone: false,
      secondClass: { total: 0, by: {}, sem: {}, semTotal: 0, ledger: [], records: [] },
      phoneApps: [], phoneUsed: {}, stock: { prices: {}, shares: {}, cost: {}, lastDay: 0 },
      peApp: "", peTaskStamp: "", onlinePoliticsVideo: false, onlinePoliticsQuiz: false, onlinePoliticsScore: 0,
      g2048: { board: [], score: 0 }, snake: { body: [], dir: "right", food: null, score: 0, alive: true, running: false },
      loan: { principal: 0, due: 0, dueDay: 0 }, log: [], ended: null, grades: {}, roommateIntroPending: true, courseIntroPending: true,
      cet4: false, cet6: false, cet4Awarded: false, cet6Awarded: false,
      bg: "dorm", faculty: majorCategory(setup.major)
    };
    S.enrollmentYear = defaultEnrollmentYear(S.year, S.semester);
    const tierRoll = rollUniversityTier();
    S.universityTier = tierRoll.key;
    S.universityName = tierRoll.profile.name || "";
    S.universityAllKey = !!tierRoll.profile.all_key;
    S.majorTier = tierRoll.majorTier;
    S.universityKeyDiscipline = !!tierRoll.profile.key_discipline;
    S.universityNationalLab = !!tierRoll.profile.national_lab;
    S.monthlyAllowance = allowanceFromFamily();
    generatePeople();
    S.phoneApps = initPhoneApps();
    S.peApp = pick(["dailyrun", "jumprope"]);
    if (!S.phoneApps.includes(S.peApp)) S.phoneApps.push(S.peApp);
    if (S.romance) {
      S.romanceCandidates = makeRomanceCandidates();
      S.romanceTarget = S.romanceCandidates[0].id;
    }
    S.gaokaoTotal = Object.values(S.gaokaoScores).reduce((n, v) => n + Number(v || 0), 0);
    applyGaokaoBonuses();
    if (!(S.year === 1 && S.semester === "秋季学期")) {
      // Ren'Py roll_player_rank()：高考加成之后，非大一秋季开局生成入学前的专业排名与绩点。
      const total = 90 + rnd(91);
      const academic = ((S.pstats.intelligence || 0) + (S.pstats.willpower || 0) + (S.pstats.stress || 0)) / 3;
      const percentile = clamp(0.10 + academic / 100 * 0.55 + Math.random() * 0.30, 0.03, 0.97);
      S.majorRankTotal = total;
      S.majorRank = Math.max(1, Math.floor(1 + (1 - percentile) * (total - 1)));
      S.lastGpa = Math.round((0.8 + percentile * 3.2) * 100) / 100;
    }
    S.cet4 = S.year > 1 || Math.random() < 0.25;
    if (S.cet4) {
      if (!S.cet4Awarded) addSecond("language", S.major === "英语" ? 4 : 10, "通过四级");
      S.cet4Awarded = true;
    }
    generateCourses();
    updateStocksForDay();
    log(`你被落江林大学${S.major}专业录取了。`);
    log(`你来自${hometownText(S.province, S.city)}。`);
    if (S.majorRank) log(`上学期你的专业排名是 ${S.majorRank} / ${S.majorRankTotal}，绩点 ${S.lastGpa}。`);
    log(`新学期开始：${S.year}年级 ${S.semester}，每月生活费 ${moneyText(S.monthlyAllowance)}。`);
  }

  // ---------------------------------------------------------------------------
  // Actions / day
  // ---------------------------------------------------------------------------
  function dayCourses() {
    if (!S) return [];
    const seen = new Set();
    const list = [];
    for (const sess of todaySessions()) {
      if (!seen.has(sess.course.id)) { seen.add(sess.course.id); list.push(sess.course); }
    }
    return list;
  }
  function classModeLabel(mode) {
    return mode === "serious" ? "认真听讲" : mode === "slack" ? "摸鱼" : "正常听课";
  }
  function seriousFocusChance() {
    const wp = S && S.pstats ? (S.pstats.willpower || 0) : 50;
    return Math.max(0.15, Math.min(0.92, wp * 0.009));
  }
  function updateCourseAttendance(c) {
    c.attendance = c.classesHeld ? Math.round((c.classesPresent || 0) / c.classesHeld * 100) : 100;
  }
  function skipSessionRecord(c, index) {
    if (!S || sessionStatus(c, index)) return false;
    c.sessionLog = c.sessionLog || {};
    c.sessionLog[sessionRecordKey(c, index)] = "skipped";
    c.classesHeld = (c.classesHeld || 0) + 1;
    updateCourseAttendance(c);
    return true;
  }
  function resolveSessionAttendance(c, index, mode) {
    if (!S || !c || internshipPeriodActive()) return false;
    const active = todaySessions().find(sess => sess.course.id === c.id && sess.index === index);
    if (!active) return false;
    if (sessionStatus(c, index)) return false;
    if (S.ap < 1) return false;
    let effective = mode === "slack" || mode === "serious" ? mode : "normal";
    let lostFocus = false;
    if (effective === "serious" && Math.random() >= seriousFocusChance()) {
      effective = "slack";
      lostFocus = true;
    }
    c.sessionLog = c.sessionLog || {};
    c.sessionLog[sessionRecordKey(c, index)] = "attended";
    S.ap -= 1;
    c.classesHeld = (c.classesHeld || 0) + 1;
    c.classesPresent = (c.classesPresent || 0) + 1;
    updateCourseAttendance(c);
    const easy = !!c.isEasy;
    let gain;
    if (effective === "serious") {
      gain = easy ? 5 : 3;
      addStat("willpower", -1);
    } else if (effective === "slack") {
      gain = 1;
      addStat("willpower", 1);
    } else {
      gain = easy ? 3 : 1;
    }
    c.knowledge = Math.min(100, (c.knowledge || 0) + gain);
    S.bg = "class";
    unlockAchievement("first_class");
    if (lostFocus) log("你本来想认真听，但意志跟不上，还是走神了。", "");
    log(`你上《${c.name}》课${classModeLabel(effective)}，掌握度 +${gain}。`, "good");
    maybeResearchOfferFromClass([c]);
    return true;
  }
  function finalizeDaySessions() {
    if (!S) return;
    for (const sess of todaySessions()) {
      if (!sessionStatus(sess.course, sess.index)) skipSessionRecord(sess.course, sess.index);
    }
  }
  function newWeekEvents() {
    const w = weekOf(S.day);
    if ([5, 9, 13].includes(w)) {
      if (S.monthlyAllowance > 0) {
        S.money = round2(S.money + S.monthlyAllowance);
        log(`第${w}周，家里打来生活费 ${moneyText(S.monthlyAllowance)}。`, "good");
      } else {
        log(`第${w}周，家里没有打来生活费。`, "bad");
      }
    }
    const food = 260 + rnd(81);
    adjustPressure(2);
    if (S.money >= food) { S.money = round2(S.money - food); log(`本周伙食费 ${moneyText(food)}。`); }
    else { S.money = 0; addStat("fitness", -4); addStat("stress", -4); log(`生活费不足，本周吃得很少。`, "bad"); }
    if (S.researchProject) {
      S.researchPoints = (S.researchPoints || 0) + 2;
      addSecond("academic", 1, "实验室周会");
      log("实验室周会：科研点 +2，学术科技二课 +1。", "good");
    }
    if (!S.cet4 && S.studyXp.english >= 30 && Math.random() < 0.3) {
      S.cet4 = true;
      if (!S.cet4Awarded) { addSecond("language", S.major === "英语" ? 4 : 10, "通过四级"); S.cet4Awarded = true; }
      log("四级出分了。你过了。", "gold");
    } else if (S.cet4 && !S.cet6 && S.year >= 2 && S.studyXp.english >= 55 && Math.random() < 0.25) {
      S.cet6 = true;
      if (!S.cet6Awarded) { addSecond("language", S.major === "英语" ? 4 : 10, "通过六级"); S.cet6Awarded = true; }
      log("六级出分了。你也过了。", "gold");
    }
    if (w === 8 && !S.midtermDone) {
      if (S.courses.length) {
        runMidterms();
        return;
      }
      S.midtermDone = true;
    }
    if (maybeRomanceEvent()) return;
    if (Math.random() < 0.3) maybeWeeklyEvent();
  }
  function eventCheck(stat, difficulty) {
    const key = D.STAT_ALIAS[stat] || stat;
    let value;
    if (key === "eloquence") value = ((S.pstats.eloquence || 0) + (S.pstats.appearance || 0)) / 2;
    else value = S.pstats[key] || 0;
    let mod = Math.floor((value - 50) / 10);
    if (S.pstats.fitness <= 15) mod -= 4;
    else if (S.pstats.fitness <= 30) mod -= 2;
    const chance = clamp(Math.round(50 + (mod - (difficulty - 10)) * 6), 5, 95);
    return Math.random() * 100 < chance;
  }
  function eventAdjustCourse(delta) {
    if (!S.courses.length) return;
    const c = pick(S.courses);
    c.knowledge = clamp(c.knowledge + delta, 0, 100);
    log(`《${c.name}》的掌握度 ${delta > 0 ? "+" : ""}${delta}。`, delta < 0 ? "bad" : "good");
  }
  function eventSimple(title, text) {
    pendingEvent = { title, text, choices: [["继续", () => {}]] };
    showEventModal();
  }
  function openClubFair() {
    showModal(clubFairHtml(), true);
  }
  function maybeWeeklyEvent() {
    const ids = D.EVENT_IDS || ["sleep", "canteen", "club", "walk"];
    const pool = ids.filter(id => !(S.usedEvents || []).includes(id));
    if (!pool.length) { log("这一周没有发生什么特别的事。"); return; }
    const id = pick(pool);
    S.usedEvents = S.usedEvents || [];
    S.usedEvents.push(id);
    if (id === "sleep") return eventSleep();
    if (id === "canteen") return eventCanteen();
    if (id === "club") return eventClub();
    return eventWalk();
  }
  function eventSleep() {
    S.bg = "dorm";
    pendingEvent = {
      title: "宿舍夜谈",
      text: "晚上十二点，宿舍的灯还亮着。有人在打游戏，有人在刷短视频，你的闹钟定在早上七点。",
      choices: [
        ["早点睡，明天还要上课。", () => { addStat("fitness", 1); addStat("willpower", 1); log("你关掉手机，戴上耳塞。第二天醒来，脑子比平时清楚一点。", "good"); }],
        ["再看一会儿手机。", () => { addStat("fitness", -1); addStat("willpower", -1); log("你本来只想看五分钟，抬头的时候已经一点半了。", "bad"); }],
        ["干脆把明天的课也翘了。", () => { addStat("fitness", 1); addStat("willpower", -1); eventAdjustCourse(-3); log("你睡到了自然醒。去教室的同学发消息说，老师点了名。", "bad"); }]
      ]
    };
    showEventModal();
  }
  function eventCanteen() {
    S.bg = "street";
    const person = S.roster && S.roster.length ? pick(S.roster) : null;
    const who = person ? person.name : "一个认识的人";
    pendingEvent = {
      title: "食堂偶遇",
      text: `食堂门口排着很长的队。你端着餐盘，突然看见${who}。`,
      choices: [
        ["坐过去一起吃。", () => {
          if (eventCheck("social", 8)) {
            addStat("eloquence", 1);
            if (person) person.trust = Math.min(5, (person.trust || 0) + 1);
            log("你们从课表聊到比赛，又聊到食堂哪个窗口最难吃。", "good");
            log("起身的时候，你发现自己记住了对方的一个小习惯。", "good");
          } else {
            addStat("willpower", -1);
            log("你们聊了几句，发现彼此不太熟，也不太知道该说什么。", "bad");
            log("饭吃完得很快。", "");
          }
        }],
        ["假装没看见。", () => { addStat("willpower", -1); log("你低头找了个角落坐下。手机里的视频突然变得很好看。", "bad"); }],
        ["端着饭回宿舍。", () => { addStat("fitness", 1); log("你决定不把午饭变成社交。回去的路上，阳光很好。", "good"); }]
      ]
    };
    showEventModal();
  }
  function eventClub() {
    S.bg = "street";
    if (S.clubId) {
      eventSimple("百团大战", `路两边摆满了展台，有人在发传单，有人在弹吉他。${D.CLUBS[S.clubId].name}的展台也在里面。你过去打了个招呼，没有再多报别的社团。`);
      return;
    }
    if (S.clubFairSeen) {
      eventSimple("百团大战", "百团大战已经结束了。展台撤走，路边只剩下几张被踩皱的传单。");
      return;
    }
    if (S.year !== 1) {
      S.clubFairSeen = true;
      eventSimple("百团大战", "你从人群边上走过去，没有停。大二以后，社团招新更像是校园里的一场热闹。");
      return;
    }
    S.clubFairSeen = true;
    log("百团大战。路两边摆满了展台，有人在发传单，有人在弹吉他。", "gold");
    log("这是大一才有的正式招新。你沿着路边慢慢看，每个展台都在努力让人停下。");
    openClubFair();
  }
  function eventWalk() {
    S.bg = "roof";
    pendingEvent = {
      title: "天台",
      text: "晚上，你一个人去了天台。风把楼下的声音吹得很远。手机里有几条没回的消息。",
      choices: [
        ["给一个很久没联系的朋友发消息。", () => { addStat("willpower", 1); log("你打了很长一段，又删到只剩一句：「最近怎么样？」", "good"); log("对方回得很快：「还行。你呢？」", "good"); }],
        ["在天台上坐到宿舍关门。", () => { addStat("willpower", 1); addStat("fitness", -1); log("你什么也没做。只是看着远处的灯一盏一盏灭掉。", ""); }],
        ["回去继续做事。", () => { addStat("intelligence", 1); addStat("willpower", -1); log("你回到工位，打开电脑。屏幕亮起来的时候，你觉得自己至少还有点用。", ""); }]
      ]
    };
    showEventModal();
  }
  function showEventModal() {
    if (!pendingEvent) return;
    const ev = pendingEvent;
    const choices = ev.choices.map((c, i) => `<button class="choice-btn" onclick="GG.eventChoice(${i})">${esc(c[0])}</button>`).join("");
    showModal(`<div class="label">EVENT / 事件</div><h2>${esc(ev.title)}</h2><p class="muted">${esc(ev.text).replace(/\n/g, "<br>")}</p><div class="choice-list">${choices}</div>`);
  }
  function endDay() {
    if (!S || S.ended) return;
    if (S.pressure >= 100) { endGame("burnout"); return; }
    finalizeDaySessions();
    S.day += 1;
    S.weekday = weekdayOf(S.day);
    S.ap = maxApForToday();
    S.classModeToday = "normal";
    updateStocksForDay();
    if (S.day > 112) { finishSemester(); return; }
    if (S.weekday === 0) newWeekEvents();
    saveGame();
    render();
  }
  function attendAllTodayClasses(mode) {
    let any = false;
    for (const sess of todaySessions()) {
      if (autoModalOpen()) break;
      if (sessionStatus(sess.course, sess.index)) continue;
      if (S.ap < 1) break;
      if (resolveSessionAttendance(sess.course, sess.index, mode)) any = true;
    }
    return any;
  }
  function goClass() {
    if (!S) return;
    if (internshipPeriodActive()) { log("实习期间你不在校内，课程全部按缺席处理。", "bad"); saveGame(); render(); return; }
    if (!todaySessions().length) { log("今天没有课。", ""); return; }
    if (!attendAllTodayClasses("normal")) return;
    saveGame();
    render();
  }
  function attendSession(id, index) {
    if (!S || screen !== "game") return;
    const c = S.courses.find(x => x.id === id);
    if (!c) return;
    if (resolveSessionAttendance(c, index, S.classModeToday || "normal")) {
      saveGame();
      render();
    }
  }
  function skipSession(id, index) {
    if (!S || screen !== "game") return;
    const c = S.courses.find(x => x.id === id);
    if (!c) return;
    const active = todaySessions().find(sess => sess.course.id === c.id && sess.index === index);
    if (!active || sessionStatus(c, index)) return;
    if (skipSessionRecord(c, index)) {
      log(`你逃了《${c.name}》：${sessionShortText(c, index)}。`, "bad");
      saveGame();
      render();
    }
  }
  function setClassModeToday(mode) {
    if (!S || !["slack", "normal", "serious"].includes(mode)) return;
    S.classModeToday = mode;
    saveGame();
    render();
  }
  function openStudy() {
    if (!S || S.ap < 1) return;
    if (!S.courses.length) { log("这学期没有课可以自习。", ""); saveGame(); render(); return; }
    const list = S.courses.map(c => `<button class="choice-btn" onclick="GG.studyCourse('${c.id}')">${esc(c.name)}　掌握 ${c.knowledge}%</button>`).join("");
    showModal(`<div class="label">STUDY / 自习</div><h2>今天学哪一门？</h2><div class="choice-list">${list}</div>`);
  }
  function studyCourse(id) {
    if (!S || S.ap < 1) return;
    const c = S.courses.find(x => x.id === id);
    if (!c) return;
    S.ap -= 1;
    const gain = 4 + rnd(4) + Math.max(0, Math.floor(cStat(c) / 50));
    c.knowledge = Math.min(100, c.knowledge + gain);
    addStat("willpower", -1);
    S.bg = "library";
    log(`你在图书馆自习《${c.name}》：掌握 +${gain}，现在 ${c.knowledge}%。`, "good");
    closeModal();
    saveGame();
    render();
  }
  function englishStudy() {
    if (!S || S.ap < 1) return;
    S.ap -= 1;
    S.studyXp.english = Math.min(100, S.studyXp.english + 2 + rnd(2));
    S.bg = "library";
    log(`你学了一轮英语，英语学习进度到 ${S.studyXp.english}。`);
    saveGame(); render();
  }
  function rest() {
    if (!S || S.ap < 1) return;
    S.ap -= 1; adjustPressure(-5); addStat("fitness", 1); addStat("willpower", 1); S.bg = "dorm";
    log("你休息了一会儿，压力降了一些。", "good"); saveGame(); render();
  }
  function sport() {
    if (!S || S.ap < 1) return;
    S.ap -= 1; addStat("fitness", 2); addStat("willpower", 1); adjustPressure(-1); S.bg = "roof";
    log("你去操场跑了几圈，体能和意志 +。", "good"); addSecond("culture", 1, "体育锻炼"); saveGame(); render();
  }
  function social() {
    if (!S || S.ap < 1) return;
    if (internshipPeriodActive()) { log("实习期间你不在校内，暂时约不了同学。", "bad"); saveGame(); render(); return; }
    S.ap -= 1; addStat("eloquence", 1); addStat("observation", 1); adjustPressure(-1); S.bg = "street";
    log("你和同学吃了顿饭，聊了会儿天。", "good"); saveGame(); render();
  }
  function openRomancePicker() {
    if (!S || !S.romance) return;
    const list = (S.romanceCandidates || []).map(p => `<button class="choice-btn" onclick="GG.chooseRomance('${p.id}')">${esc(p.name)} — ${esc(p.desc)}</button>`).join("");
    showModal(`<div class="label">ROMANCE / 心动对象</div><h2>这学期，你想把谁放在心上？</h2><div class="choice-list">${list}</div>`);
  }
  function chooseRomance(id) {
    if (!S || !S.romance) return;
    const p = (S.romanceCandidates || []).find(x => x.id === id);
    if (!p) return;
    S.romanceTarget = id;
    log(`你把${p.name}记在了心上。`, "gold");
    closeModal();
  }
  function romanceAction() {
    if (!S || !S.romance) return;
    if (!romanceTarget()) { openRomancePicker(); return; }
    if (S.ap < 1) return;
    S.ap -= 1; S.romancePoints = (S.romancePoints || 0) + 1; S.bg = "street";
    const p = romanceTarget();
    log(`你和${p.name}一起在校园里走了走。好感 ${S.romancePoints}。`, "good");
    saveGame(); render();
  }
  function phoneRomanceChat() {
    if (!S || !S.romance || !romanceTarget()) return;
    if (S.phoneUsed.chat === S.day) return;
    S.phoneUsed.chat = S.day; S.romancePoints = (S.romancePoints || 0) + 1;
    const p = romanceTarget();
    const person = (S.roster || []).find(x => x.id === p.personId);
    if (person) person.trust = Math.min(5, (person.trust || 0) + 1);
    log(`你和${p.name}聊了一会儿。好感 ${S.romancePoints}。`, "gold");
    saveGame(); openPhone("chat");
  }
  function phoneChatMessages() {
    const messages = [
      "辅导员：这周记得看群里的通知，别错过截止时间。",
      "课程群：下周的作业已经发到星慕课程通。"
    ];
    if (S.roster && S.roster.length) messages.push(`${pick(S.roster).name}：今天去不去食堂？`);
    if (S.roommates && S.roommates.length) messages.push(`${pick(S.roommates).name}：回宿舍的时候帮我带瓶水。`);
    if (S.romance && romanceTarget()) messages.push(`${romanceTarget().name}：晚上有空吗？`);
    return messages;
  }
  function maybeRomanceEvent() {
    if (!S || !S.romance || !romanceTarget() || (S.romancePoints || 0) < 5) return false;
    if (Math.random() >= 0.35) return false;
    const p = romanceTarget();
    pendingEvent = {
      title: "周末邀约",
      text: `周末，${p.name}问你要不要一起出去走走。`,
      choices: [
        ["一起出去", () => { S.romancePoints += 2; addStat("willpower", 2); log(`你们在外面待了一下午。好感 ${S.romancePoints}。`, "gold"); }],
        ["这周先算了", () => { S.romancePoints = Math.max(0, S.romancePoints - 1); log("你说这周太忙，改天再说。", ""); }]
      ]
    };
    showEventModal();
    return true;
  }
  function explore() {
    if (!S || S.ap < 1) return;
    if (internshipPeriodActive()) { log("实习期间你不在校内，没机会在校园里转转。", "bad"); saveGame(); render(); return; }
    S.ap -= 1; S.bg = "street";
    maybeWeeklyEvent();
    saveGame(); render();
  }
  function prepAction() {
    if (!S || S.ap < 1) return;
    if (!S.signups.length) { log("你还没有报名比赛。", "bad"); return; }
    const id = S.signups.find(x => !S.compDone.includes(x)) || S.signups[0];
    S.prep[id] = (S.prep[id] || 0) + 1; S.ap -= 1;
    log(`你为「${compName(id)}」准备了一轮。`, "good"); saveGame(); render();
  }
  function compName(id) { const c = D.COMPETITIONS.find(x => x.id === id); return c ? c.name : id; }
  function clubLevel() {
    if (S.clubPoints >= 70) return "核心";
    if (S.clubPoints >= 40) return "骨干";
    if (S.clubPoints >= 20) return "活跃";
    return "新人";
  }
  function joinClubPrompt() {
    if (!S) return;
    const clubs = Object.entries(D.CLUBS).map(([id, c]) => `<button class="choice-btn" onclick="GG.joinClub('${id}')">${esc(c.icon || "")} ${esc(c.name)} — ${esc(c.desc)}</button>`).join("");
    showModal(`<div class="label">CLUB / 社团</div><h2>加入哪个社团？</h2><div class="small-note">日常版入口；正式事件是百团大战。</div><div class="choice-list">${clubs}</div>`);
  }
  function clubFairHtml() {
    const cards = Object.entries(D.CLUBS).map(([id, c]) => `<div class="subcard" style="border-left:3px solid ${c.color || "var(--gold)"}">
      <div class="row" style="justify-content:space-between"><div><b style="color:${c.color || "var(--gold)"}">${esc(c.icon || "")} ${esc(c.name)}</b><div class="small-note">${esc(c.desc)}</div></div>
      <button class="btn primary small" onclick="GG.clubFairJoin('${id}')">加入</button></div>
    </div>`).join("");
    return `<div class="label">CLUBS / 百团大战</div><h2>挑一个你愿意留下的地方</h2><p class="small-note">大一才有这次正式招新。只能加入一个社团。</p>${cards}<div class="modal-actions"><button class="btn" onclick="GG.clubFairSkip()">只是看看</button></div>`;
  }
  function joinClub(id, fromFair) {
    if (!S || !D.CLUBS[id] || S.clubId) return;
    S.clubId = id; S.clubPoints = 0; S.clubJoinedWeek = weekOf(S.day); S.bg = "street";
    S.clubFairSeen = true;
    const c = D.CLUBS[id];
    addSecond(c.second_class || "culture", 2, "加入" + c.name);
    if (!fromFair) log(`你加入了${c.name}。`, "good");
    closeModal(); saveGame(); render();
  }
  function clubFairJoin(id) {
    const c = D.CLUBS[id];
    if (!c || !S) return;
    log(`你在${c.name}的报名表上写下了名字。`);
    const medals = S.medals || [];
    if (id === "acm") {
      if (medals.some(m => m.key === "silver_medal")) {
        log("「银牌？Ag爷怎么来垃圾二本了？」负责人把报名表收好，看起来十分困惑。");
      } else if (medals.some(m => m.key === "bronze_medal")) {
        log("「铜牌？」负责人挑了挑眉，「Cu爷也是爷……但怎么沦落到垃圾二本了？」");
      } else if (medals.some(m => m.key === "provincial_first")) {
        log("负责人看了看你的省一。「省一？起码能证明你会敲代码。」他把你分到了基础训练组。");
      }
    }
    joinClub(id, true);
    addStat("eloquence", 1);
    log(`你在${c.name}的第一次活动里认识了几个新面孔。`, "good");
    saveGame(); render();
  }
  function clubFairSkip() {
    if (!S) return;
    S.clubFairSeen = true;
    log("你拿了几张传单，最后没有填任何一张报名表。");
    closeModal();
  }
  function clubAction() {
    if (!S) return;
    if (internshipPeriodActive()) { log("实习期间你不在校内，暂时没法参加社团活动。", "bad"); saveGame(); render(); return; }
    if (!S.clubId) { joinClubPrompt(); return; }
    if (S.ap < 1) return;
    S.ap -= 1; S.bg = "street";
    const c = D.CLUBS[S.clubId];
    const oldLevel = clubLevel();
    const gain = 3 + rnd(4);
    S.clubPoints += gain;
    addSecond(c.second_class || "culture", 1, c.name + "活动");
    for (const [stat, value] of Object.entries(c.effects || {})) addStat(D.STAT_ALIAS[stat] || stat, value);
    addStat("willpower", -1);
    if (Math.random() < 0.25) S.inspiration = Math.min(3, (S.inspiration || 0) + 1);
    const newLevel = clubLevel();
    if (newLevel !== oldLevel) {
      addStat("eloquence", 2);
      log(`你在${c.name}忙了一下午，社团积分 +${gain}，升到了「${newLevel}」。`, "gold");
    } else {
      log(`你在${c.name}参加了一次活动，社团积分 +${gain}。`, "good");
    }
    saveGame(); render();
  }
  function maybeResearchOfferFromClass(list) {
    if (!S || S.researchProject || S.researchOffer) return false;
    if (weekOf(S.day) >= 16) return false;
    if (!list || !list.length) return false;
    if (!playerGpaTop20()) return false;
    // Ren'Py：min(0.10, 0.02 * present_count + max(0, (observation - 50) / 800)) * 学校科研倍率，封顶 0.25。
    const chance = Math.min(0.10, 0.02 * list.length + Math.max(0, ((S.pstats.observation || 0) - 50) / 800)) * universityResearchMultiplier();
    if (Math.random() >= Math.min(0.25, chance)) return false;
    const teachers = list.map(c => c.teacher).filter(Boolean);
    S.researchOffer = true;
    S.researchOfferTeacher = teachers.length ? pick(teachers) : "老师";
    log(`${S.researchOfferTeacher}下课后叫住你，问你要不要进实验室帮点忙。`, "gold");
    showResearchDecision();
    return true;
  }
  function showResearchDecision() {
    if (!S || !S.researchOffer) return;
    const teacher = S.researchOfferTeacher || "老师";
    pendingEvent = {
      title: "科研邀请",
      text: `${teacher}下课后叫住你：“实验室最近缺人手，你要不要来看看？”\n去了，每周要固定占掉一个行动空档；但能接触到一点真正的研究。`,
      choices: [
        ["跟老师去实验室看看", () => {
          S.researchProject = true; S.researchOffer = false; S.researchOfferTeacher = teacher;
          S.researchPoints = (S.researchPoints || 0) + 3;
          addSecond("academic", 4, "加入实验室");
          unlockAchievement("researcher");
          log("你答应了下来。从下周开始，每周要去实验室开一次例会。", "gold");
        }],
        ["这学期先顾好自己", () => {
          S.researchOffer = false;
          log("你谢过老师，说自己这学期时间已经排满了。", "");
        }]
      ]
    };
    showEventModal();
  }
  function jobSearch() {
    if (!S || S.ap < 1) return;
    if (S.year < 4) { log("实习一般到大四才开始找。", "bad"); return; }
    if (S.internshipFound) { log("你已经在实习了。", ""); return; }
    S.ap -= 1; S.bg = "street";
    adjustPressure(3);
    addStat("willpower", -2);
    // Ren'Py：45 + int(compute_gpa()*10) + min(20, 获奖数*6) + int((willpower-50)/10) + 学校就业加成。
    const chance = 45 + Math.trunc(computeGpa() * 10) + Math.min(20, awardCount() * 6) + Math.trunc(((S.pstats.willpower || 0) - 50) / 10) + universityJobBonus();
    if (Math.random() * 100 <= chance) {
      S.internshipFound = true;
      S.internshipCompany = pick(D.INTERNSHIP_COMPANIES);
      S.internshipRole = pick(D.INTERNSHIP_ROLES);
      S.internshipMentor = pick(D.INTERNSHIP_MENTORS || ["带教"]);
      S.internshipProgress = 0; S.internshipDone = false; S.internshipPerformance = 0;
      S.internshipIntroSeen = false; S.internship25Seen = false; S.internship60Seen = false;
      S.internshipFinishSeen = false; S.internshipHonor = false;
      addSecond("practice", 2, "获得实习机会");
      log(`你拿到了${S.internshipCompany}的${S.internshipRole}实习机会。带教是${S.internshipMentor}，接下来可以正式进入实习线。`, "gold");
      saveGame();
      showInternshipIntro();
      render();
      return;
    }
    log("你投了几份简历，面试了一圈，暂时还没有回音。", "");
    saveGame(); render();
  }
  function showInternshipIntro() {
    if (!S || S.internshipIntroSeen) return;
    S.internshipIntroSeen = true;
    const mentor = S.internshipMentor || "带教";
    showModal(`<div class="label">INTERNSHIP / 实习</div><h2>${esc(S.internshipCompany)} · ${esc(S.internshipRole)}</h2>
      <p class="muted">你拿到了${esc(S.internshipCompany)}的${esc(S.internshipRole)}实习机会。</p>
      <p class="muted">带教是${esc(mentor)}。从今天开始，行动栏里会多出「实习」。</p>
      <p class="muted">每次实习会推进实习进度，并领取 ¥80 补贴，同时增加一点压力。</p>
      <p class="muted">实习进度达到 100 后完成，这段经历会留在你的大学生活里。</p>
      <div class="modal-actions"><button class="btn primary" onclick="GG.closeModal()">开始实习</button></div>`);
  }
  function internshipAction() {
    if (!S || S.ap < 1 || !S.internshipFound || S.internshipDone) return;
    S.ap -= 1; S.bg = "train";
    const tasks = (D.INTERNSHIP_TASKS && D.INTERNSHIP_TASKS[S.internshipRole]) || ["完成了今天的工作"];
    const task = pick(tasks);
    const gain = Math.max(3, 8 + Math.trunc(((S.pstats.willpower || 0) - 50) / 10) + rnd(4));
    S.internshipProgress = Math.min(100, S.internshipProgress + gain);
    S.money = round2(S.money + 80);
    adjustPressure(2);
    if ((S.pstats.willpower || 0) >= 60) S.internshipPerformance = Math.min(10, (S.internshipPerformance || 0) + 1);
    if (S.internshipProgress >= 100) {
      S.internshipDone = true;
      log(`你在${S.internshipCompany}的${S.internshipRole}实习结束：${task}。补贴到账 ¥80，等待带教${S.internshipMentor}给你最终评价。`, "gold");
    } else {
      log(`你在${S.internshipCompany}做${S.internshipRole}，今天${task}。实习进度 +${gain}（${S.internshipProgress}/100），收到补贴 ¥80。`, "good");
    }
    maybeInternshipEvent();
    saveGame(); render();
  }
  function maybeInternshipEvent() {
    if (!S || !S.internshipFound) return false;
    if (S.internshipDone) {
      if (!S.internshipFinishSeen) { showInternshipFinish(); return true; }
      if (!S.internshipIntroSeen) { showInternshipIntro(); return true; }
      return false;
    }
    if (!S.internshipIntroSeen) { showInternshipIntro(); return true; }
    if (S.internshipProgress >= 60 && !S.internship60Seen) { showInternship60(); return true; }
    if (S.internshipProgress >= 25 && !S.internship25Seen) { showInternship25(); return true; }
    return false;
  }
  function showInternshipFinish() {
    const perf = S.internshipPerformance || 0;
    let evaluation;
    if (perf >= 4) evaluation = "评价表上写着“上手快、交付可靠”。带教说，如果以后有岗位，欢迎你再回来。";
    else if (perf >= 2) evaluation = "评价表上写着“基本完成交办任务”。不算惊艳，但这段经历是真的。";
    else evaluation = "评价表上写着“还需要更多主动沟通”。你知道自己还有不少地方没做好。";
    pendingEvent = {
      title: "实习结束",
      text: `实习结束。${S.internshipMentor || "带教"}把评价表递给你。\n${evaluation}\n至少这一段实习，从投简历到交接收尾，都是你自己走完的。`,
      choices: [["收下评价", () => {
        S.internshipFinishSeen = true;
        S.internshipHonor = perf >= 4;
        addSecond("work", 6, "完成实习");
        unlockAchievement("first_internship");
        log("至少这一段实习，从投简历到交接收尾，都是你自己走完的。", "gold");
      }]]
    };
    showEventModal();
  }
  function showInternship25() {
    pendingEvent = {
      title: "实习中期",
      text: `${S.internshipMentor || "带教"}把你叫到工位旁：“熟悉得差不多了，接下来想不想碰点真东西？”`,
      choices: [
        ["接下核心模块，自己啃", () => {
          S.internship25Seen = true;
          S.internshipPerformance += 2; adjustPressure(2);
          log("你接下了一个核心模块。需求文档不长，但每跑一次都要等很久。", "good");
          log("你花了两天把调用链理清，第一次提交时手心全是汗。", "good");
        }],
        ["先把文档和测试补齐", () => {
          S.internship25Seen = true;
          S.internshipPerformance += 1;
          log("你先把接口文档和测试补齐。活不算亮眼，但后面的人少踩了不少坑。", "good");
        }],
        ["主动申请旁听评审", () => {
          S.internship25Seen = true;
          S.internshipPerformance += 1; adjustPressure(1);
          log("你举手申请旁听评审。会上没人指望你发言，但你记了满满两页。", "good");
        }]
      ]
    };
    showEventModal();
  }
  function showInternship60() {
    pendingEvent = {
      title: "实习冲刺",
      text: `项目进入交付前一周。${S.internshipMentor || "带教"}在群里发了一句：“这版得稳一点。”`,
      choices: [
        ["加班赶进度", () => {
          S.internship60Seen = true;
          S.internshipPerformance += 2; adjustPressure(5);
          log("你连着几天留到最后，把该补的功能和边界情况都补上了。", "bad");
          log("第二天早上，办公室只剩清洁阿姨和你桌上的咖啡杯。", "bad");
        }],
        ["找带教申请调整范围", () => {
          S.internship60Seen = true;
          adjustPressure(1);
          log(`你去找${S.internshipMentor || "带教"}说明了情况。对方想了想，同意砍掉一个不急的模块。`, "");
        }],
        ["砍掉非核心功能，先保交付", () => {
          S.internship60Seen = true;
          S.internshipPerformance += 1; adjustPressure(1);
          log("你把非核心功能列出来，逐条和带教确认，最后保住了主流程。", "good");
        }]
      ]
    };
    showEventModal();
  }
  function isFinalSemester() {
    return !!S && S.semester === "春季学期" && S.year >= programYears(S.major);
  }
  function thesisAction() {
    if (!S || S.ap < 1) return;
    if (!isFinalSemester()) { log("现在还不是最后一学期，暂时不用做毕业设计。", "bad"); return; }
    if (S.thesisDone) { log("毕业设计已经完成。", ""); return; }
    S.ap -= 1; S.bg = "library";
    const gain = Math.max(4, 8 + Math.floor((S.pstats.intelligence - 50) / 10) + Math.floor((S.pstats.willpower - 50) / 20) + rnd(4));
    S.thesisProgress = Math.min(100, S.thesisProgress + gain);
    adjustPressure(1);
    if (S.thesisProgress >= 100) {
      S.thesisDone = true;
      addSecond("academic", 4, "完成毕业设计");
      log("毕业设计完成了。最后一学期以论文收尾，你可以准备毕业了。", "gold");
    } else log(`你在图书馆推进毕业设计，进度 +${gain}（${S.thesisProgress}/100）。`, "");
    saveGame(); render();
  }
  function secondClassAction() {
    if (!S || S.ap < 1) return;
    const opts = [
      ["thought", "思政学习"], ["practice", "社会实践"], ["volunteer", "志愿服务"],
      ["culture", "文体活动"], ["work", "学生工作"]
    ];
    const html = `<div class="label">SECOND CLASS / 二课活动</div><h2>参加一项活动</h2><div class="small-note">每次消耗 1 个行动点，获得对应类别的二课分。</div><div class="choice-list">${opts.map(([k, n]) => `<button class="choice-btn" onclick="GG.doSecondActivity('${k}')">${n}</button>`).join("")}</div>`;
    showModal(html);
  }
  function doSecondActivity(cat) {
    if (!S || S.ap < 1) return;
    S.ap -= 1; addSecond(cat, 1, "二课活动");
    log(`你完成了一项${D.SECOND_CLASS_CATEGORIES[cat].name}活动。`, "good");
    closeModal(); saveGame(); render();
  }

  // ---------------------------------------------------------------------------
  // Semester / exams / endings
  // ---------------------------------------------------------------------------
  function scoreCourse(c, midterm) {
    if (c.examBanned) return 0;
    const base = c.knowledge * 0.7 + c.attendance * 0.3;
    const statBonus = (cStat(c) - 50) * 0.15;
    let score = Math.round(clamp(base + statBonus + (rnd(17) - 8), 0, 100));
    if (!midterm && c.isPE) {
      const ratio = Math.min(1, Math.max(c.peRunCount || 0, c.peRopeCount || 0) / (c.peGoal || 50));
      score = Math.round(clamp(score, 0, 100) * 0.8 + ratio * 20);
    }
    if (isSoftcoreCap(c)) score = Math.min(score, 85);
    return score;
  }
  function runExams(midterm) {
    for (const c of S.courses) {
      if (midterm && c.hasNoMidterm) continue;
      const sc = scoreCourse(c, midterm);
      if (midterm) c.midterm = sc;
      else {
        c.final = sc;
        let total = (c.midterm != null ? c.midterm * 0.3 : 0) + sc * 0.7;
        if (c.midterm == null) total = sc;
        if (isSoftcoreCap(c)) total = Math.min(total, 85);
        c.grade = total >= 90 ? "A" : total >= 80 ? "B" : total >= 70 ? "C" : total >= 60 ? "D" : "F";
        S.grades[c.id] = c.grade;
      }
    }
  }
  function computeGpa() {
    const pts = { A: 4, B: 3, C: 2, D: 1, F: 0 };
    let weighted = 0, credits = 0, graded = 0;
    for (const c of S.courses) {
      const g = c.grade || (c.final != null ? "F" : null);
      if (!g) continue;
      weighted += pts[g] * c.credits;
      credits += c.credits;
      graded += 1;
    }
    if (!graded) return S.lastGpa || 0;
    return Math.round(weighted / credits * 100) / 100;
  }
  function runMidterms() {
    S.midtermDone = true;
    runExams(true);
    const rows = S.courses.map(c => `<tr><td>${esc(c.name)}</td><td>${c.midterm}</td></tr>`).join("");
    log("期中考试结束。", "gold");
    showModal(`<div class="label">MIDTERM / 期中</div><h2>期中成绩</h2><table class="table"><thead><tr><th>课程</th><th>分数</th></tr></thead><tbody>${rows}</tbody></table><div class="modal-actions"><button class="btn primary" onclick="GG.closeModal()">继续</button></div>`);
  }
  function finishSemester() {
    if (!S || S.ended) return;
    const finalSem = isFinalSemester();
    const finalNoCourses = finalSem && S.courses.length === 0;
    let gpa;
    let scholarship = 0;
    let rows = "";
    if (finalNoCourses) {
      S.finalDone = true;
      gpa = S.lastGpa || 0;
    } else {
      runExams(false);
      S.finalDone = true;
      gpa = computeGpa();
      S.lastGpa = gpa;
      if (!S.courses.some(c => c.grade === "F")) {
        if (gpa >= 3.8) scholarship = 5000;
        else if (gpa >= 3.5) scholarship = 3000;
        else if (gpa >= 3.0) scholarship = 1500;
      }
      S.scholarship = scholarship;
      S.money = round2(S.money + scholarship);
      if (scholarship > 0) unlockAchievement("scholarship");
      if (!S.courses.some(c => c.grade === "F")) unlockAchievement("all_pass");
      if (gpa >= 3.7) unlockAchievement("high_gpa");
      rows = S.courses.map(c => `<tr><td>${esc(c.name)}</td><td>${c.midterm ?? "-"}</td><td>${c.final}</td><td>${c.grade}</td></tr>`).join("");
    }
    archiveSecond();
    saveGame();
    if (finalNoCourses) {
      const researchLine = S.researchProject ? `<p class="small-note blue">科研：实验室经历 ・ ${S.researchPoints || 0} 点</p>` : "";
      showModal(`<div class="label">GRADUATION / 毕业审核</div><h2>${S.year}年级 ${S.semester}结束</h2>
        <p class="muted">最后一学期没有课程，时间已经留给了毕业设计。</p>
        <p>毕业设计：<strong class="${S.thesisDone ? "green" : "gold"}">${S.thesisDone ? "已完成" : `进度 ${S.thesisProgress || 0}/100`}</strong></p>
        <p>GPA：<strong class="gold">${gpa}</strong>　·　二课累计：<strong class="gold">${S.secondClass.total}</strong>（本学期 +${S.secondClass.records[0] ? S.secondClass.records[0].total : 0}）</p>
        ${researchLine}
        <p class="small-note">毕业要求：二课总分≥100，且八类每类≥1。${secondClassReady() ? "当前已达标。" : "当前尚未达标。"}</p>
        <div class="modal-actions"><button class="btn primary" onclick="GG.graduate()">毕业审核</button></div>`, true);
      return;
    }
    const researchLine = S.researchProject ? `<p class="small-note blue">科研：实验室经历 ・ ${S.researchPoints || 0} 点</p>` : "";
    showModal(`<div class="label">REPORT / 学期报告</div><h2>${S.year}年级 ${S.semester}结束</h2>
      <table class="table"><thead><tr><th>课程</th><th>期中</th><th>期末</th><th>等级</th></tr></thead><tbody>${rows}</tbody></table>
      <p>GPA：<strong class="gold">${gpa}</strong>　·　奖学金：<strong class="gold">${scholarship ? moneyText(scholarship) : "无"}</strong></p>
      ${researchLine}
      <p class="small-note">二课累计 ${S.secondClass.total}，本学期 +${S.secondClass.records[0] ? S.secondClass.records[0].total : 0}。</p>
      <div class="modal-actions"><button class="btn primary" onclick="${finalSem ? "GG.graduate()" : "GG.nextSemester()"}">${finalSem ? "毕业审核" : "继续下一学期"}</button></div>`, true);
  }
  function roommateSignature() {
    return (S && S.roommates ? S.roommates : [])
      .map(rm => [rm.id, rm.name, rm.gender, rm.major, rm.year, rm.hometown, rm.hometownCity, rm.personality].join("~"))
      .join("|");
  }
  function nextSemester() {
    closeModal();
    const roommatesBefore = roommateSignature();
    if (S.semester === "秋季学期") {
      S.semester = "春季学期";
    } else {
      S.semester = "秋季学期";
      S.year += 1;
    }
    S.day = 1; S.weekday = 0; S.ap = maxApForToday(); S.classModeToday = "normal"; S.courseIntroPending = false; S.midtermDone = false; S.finalDone = false;
    S.courses = []; S.grades = {};
    S.signups = []; S.compDone = []; S.prep = {}; S.phoneUsed = {};
    if (!(S.year === 1 && S.semester === "秋季学期") && !S.phoneApps.includes("second_class")) S.phoneApps.unshift("second_class");
    generateCourses();
    S.bg = "dorm";
    S.roommateIntroPending = roommateSignature() !== roommatesBefore;
    log(`新学期开始：${S.year}年级 ${S.semester}。`, "gold");
    if (isFinalSemester()) log("这是最后一学期。课程已经结束，默认把时间留给毕业设计。", "gold");
    saveGame(); render();
  }
  function endingKey() {
    if (S.courses.some(c => c.grade === "F")) return "fail";
    if (!secondClassReady()) return "secondclass";
    const gpa = S.lastGpa || computeGpa();
    if (S.awards.length >= 3 && gpa >= 3.2 && S.pstats.willpower >= 55) return "star";
    if (S.awards.some(a => a.indexOf("大创") >= 0 || a.indexOf("互联网+") >= 0) && gpa >= 2.5) return "maker";
    if (gpa >= 3.5) return "scholar";
    if (S.awards.length >= 1) return "ordinary_light";
    return "ordinary";
  }
  function graduate() {
    closeModal();
    if (!secondClassReady()) {
      endGame("secondclass");
      return;
    }
    endGame(endingKey());
  }
  function endGame(key) {
    S.ended = key;
    recordEnding(key);
    saveGame();
    screen = "ending";
    render();
  }
  function renderEnding() {
    const key = S.ended || "ordinary";
    const meta = ENDINGS[key] || ENDINGS.ordinary;
    const awards = S.awards.length ? S.awards.join("、") : "无";
    $("app").innerHTML = `${bg("dawn")}
      <div class="screen"><div class="card title-wrap">
        <div class="label">ENDING</div>
        <h1>${esc(meta.title)}</h1>
        <p class="sub">${esc(meta.sub)}</p>
        <div class="subcard" style="text-align:left;max-width:650px;margin:0 auto">
          <p>${esc(S.name)}　·　${esc(S.major)}　·　${S.year}年级</p>
          <p class="muted">GPA ${S.lastGpa || computeGpa()}　·　二课 ${S.secondClass.total}　·　奖项 ${esc(awards)}</p>
          <p class="muted small-note">科研 ${S.researchPoints || 0} 点　·　实习：${S.internshipFound ? (S.internshipDone ? (S.internshipHonor ? "优秀" : "已完成") : "进行中") : "未找到"}　·　毕业设计：${S.thesisDone ? "已完成" : "未完成"}</p>
          <p class="muted small-note">你走完了这段大学时间。背景、课程、竞赛、手机和宿舍，都留在了这个网页里。</p>
        </div>
        <div class="title-actions" style="margin-top:24px">
          <button class="btn primary" onclick="GG.restart()">重新开始</button>
          <button class="btn" onclick="GG.backTitle()">回到标题</button>
        </div>
      </div></div>`;
  }

  // ---------------------------------------------------------------------------
  // Competitions
  // ---------------------------------------------------------------------------
  function signupComp(id) {
    const comp = D.COMPETITIONS.find(x => x.id === id);
    if (!comp || S.compDone.includes(id) || S.signups.includes(id)) return;
    if (comp.semester !== S.semester) { log(`「${comp.name}」不在这个学期举行。`, "bad"); render(); return; }
    if (weekOf(S.day) > comp.signup_deadline) { log(`「${comp.name}」报名已经截止。`, "bad"); render(); return; }
    if (S.money < comp.fee) { log("报名费不够。", "bad"); render(); return; }
    S.money = round2(S.money - comp.fee);
    S.signups.push(id);
    unlockAchievement("first_competition");
    log(`你报名了「${comp.name}」，支付报名费 ${moneyText(comp.fee)}。`, "gold");
    saveGame(); render();
  }
  function statMod(key) {
    const k = D.STAT_ALIAS[key] || key;
    return Math.floor(((S.pstats[k] || 50) - 50) / 10);
  }
  function runCompetition(id, strategy) {
    const comp = D.COMPETITIONS.find(x => x.id === id);
    if (!comp || !S.signups.includes(id) || S.compDone.includes(id)) return;
    const week = weekOf(S.day);
    if (!comp.weeks.includes(week)) { log(`现在不是「${comp.name}」的比赛周。`, "bad"); render(); return; }
    let score = 0, max = comp.phases.length * 2;
    for (const phase of comp.phases) {
      const base = (strategy === "bold" ? phase.bold.base : phase.safe.base) + 0;
      const roll = 1 + rnd(6) + 1 + rnd(6) + statMod(phase.stat) + Math.min(3, S.prep[id] || 0);
      const success = roll >= base;
      if (success) score += strategy === "bold" ? 2 : 1;
      log(`「${comp.name}」${phase.title}：${roll} vs ${base} ${success ? "成功" : "失败"}。`, success ? "good" : "bad");
    }
    const ratio = score / max;
    const award = ratio >= 0.8 ? "一等奖" : ratio >= 0.55 ? "二等奖" : ratio >= 0.3 ? "三等奖" : "完赛";
    S.compDone.push(id);
    S.prep[id] = 0;
    if (award !== "完赛") {
      unlockAchievement("first_award");
      const title = `${comp.short} ・ ${comp.level}${award}`;
      S.awards.push(title);
      const pts = comp.id === "math" ? (award === "一等奖" ? 15 : award === "二等奖" ? 10 : 8)
        : (comp.id === "modeling" || comp.id === "wuyi_modeling") && award === "一等奖" ? 10
        : award === "一等奖" ? 6 : award === "二等奖" ? 4 : 2;
      const cat = (comp.id === "dachuang" || comp.id === "internet") ? "innovation" : "academic";
      addSecond(cat, pts, "竞赛：" + title);
      const prize = comp.id === "icpc" && (award === "一等奖" ? 600 : award === "二等奖" ? 300 : award === "三等奖" ? 150 : 0) || 0;
      if (prize) { S.money = round2(S.money + prize); log(`竞赛奖金 ${moneyText(prize)} 到账。`, "gold"); }
      log(`你在「${comp.name}」拿到${award}：${title}。二课 +${pts}。`, "gold");
    } else {
      log(`「${comp.name}」完赛，没有获奖。`, "");
    }
    saveGame();
    render();
    showModal(`<div class="label">COMPETITION / 竞赛</div><h2>${esc(comp.name)}</h2><p>最终得分 ${score}/${max}，结果：<strong class="gold">${award}</strong></p><div class="modal-actions"><button class="btn primary" onclick="GG.closeModal()">继续</button></div>`);
  }

  // ---------------------------------------------------------------------------
  // Phone
  // ---------------------------------------------------------------------------
  function openPhone(app) {
    phoneApp = app || "";
    if (phoneApp !== "snake") stopSnakeTimer();
    if (S) {
      if (phoneApp === "2048") g2048Ensure();
      if (phoneApp === "snake") snakeEnsure();
    }
    const apps = S.phoneApps.filter(k => PHONE_SUPPORTED.includes(k) && k !== "store" || k === "store").map(k => {
      const a = D.PHONE_APPS[k] || { icon: "?", name: k };
      return `<button class="app-btn" onclick="GG.openPhone('${k}')"><span class="ico">${esc(a.icon)}</span><small>${esc(a.name)}</small></button>`;
    }).join("");
    const content = phoneApp ? phoneAppHtml(phoneApp) : `<p class="small-note">选择应用。手机屏幕很小，但也装得下大学生活。</p>`;
    showModal(`<div class="phone-shell">
      <div class="phone-top"><span>GOgO 手机</span><button class="btn tiny" onclick="GG.closeModal()">关闭</button></div>
      <div class="app-grid">${apps}</div>
      <div class="phone-content">${content}</div>
    </div>`);
    if (phoneApp === "snake" && S && S.snake.running) startSnakeTimer();
  }
  function peCourse() {
    return (S.courses || []).find(c => c.isPE && !c.peRequirementDone) || null;
  }
  function peAppName() { return S.peApp === "jumprope" ? "校园跳绳" : "每日跑"; }
  function peTaskKey() { return `${S.year}|${S.semester}|${S.day}`; }
  function phonePeTask() {
    if (!S || !S.peApp) return;
    const c = peCourse();
    if (!c) { log("这学期没有还需要完成的体育课外任务。", ""); return; }
    if (S.peTaskStamp === peTaskKey()) { log("今天已经记录过了，明天再来。", ""); return; }
    if (S.ap < 1) { log("今天没有行动点了。", "bad"); return; }
    S.ap -= 1;
    if (S.peApp === "dailyrun") c.peRunCount = (c.peRunCount || 0) + 1;
    else c.peRopeCount = (c.peRopeCount || 0) + 1;
    S.peTaskStamp = peTaskKey();
    const count = Math.max(c.peRunCount || 0, c.peRopeCount || 0), goal = c.peGoal || 50;
    if (count >= goal) {
      c.peRequirementDone = true;
      addSecond("culture", 2, "体育课外任务达标");
      log(`${peAppName()}完成，体育课外任务达标。`, "gold");
    } else {
      log(`${peAppName()} +1，当前 ${count}/${goal}。`, "good");
    }
    saveGame(); refreshPhoneContent();
  }
  function onlinePoliticsWatch() {
    if (!S || S.onlinePoliticsVideo) return;
    if (S.ap < 1) { log("今天没有行动点了。", "bad"); return; }
    S.ap -= 1; S.onlinePoliticsVideo = true;
    log("形势与政策视频看完了，占 1 个行动轮。", "good");
    saveGame(); openPhone("courses");
  }
  function onlinePoliticsQuiz() {
    if (!S || !S.onlinePoliticsVideo || S.onlinePoliticsQuiz) return;
    if (S.ap < 1) { log("今天没有行动点了。", "bad"); return; }
    S.ap -= 1; S.onlinePoliticsQuiz = true;
    S.onlinePoliticsScore = 60 + rnd(41);
    addSecond("thought", 1, "完成思政学习");
    log(`形势与政策答题完成：${S.onlinePoliticsScore} 分。`, "gold");
    saveGame(); openPhone("courses");
  }
  function coursesPhoneHtml() {
    let html = `<h3>星慕课程通</h3>`;
    if (S.year === 4 && !S.internshipFound) {
      html += `<div class="subcard"><b>形势与政策（网络课程）</b><div class="small-note">不需要出勤，在课程通看完视频并完成答题即可。</div>`;
      if (!S.onlinePoliticsVideo) html += `<button class="btn small" style="margin-top:6px" onclick="GG.onlinePoliticsWatch()">观看视频（占 1 个行动轮）</button>`;
      else html += `<div class="small-note green">视频已看完</div>`;
      if (S.onlinePoliticsVideo && !S.onlinePoliticsQuiz) html += `<button class="btn small" style="margin-top:6px" onclick="GG.onlinePoliticsQuiz()">开始答题（占 1 个行动轮）</button>`;
      else if (S.onlinePoliticsQuiz) html += `<div class="small-note green">答题完成：${S.onlinePoliticsScore} 分</div>`;
      html += `</div>`;
    }
    html += S.courses.map(c => `<div class="small-note">${esc(c.name)} · 掌握 ${c.knowledge}% · 出勤 ${c.attendance}%${c.isPE ? ` · ${peAppName()} ${Math.max(c.peRunCount || 0, c.peRopeCount || 0)}/${c.peGoal || 50}` : ""}</div>`).join("");
    return html;
  }
  function peAppHtml(app) {
    const c = (S.courses || []).find(x => x.isPE) || null;
    const count = c ? Math.max(c.peRunCount || 0, c.peRopeCount || 0) : 0;
    const goal = c ? (c.peGoal || 50) : 50;
    const doneToday = S.peTaskStamp === peTaskKey();
    return `<h3>${app === "dailyrun" ? "每日跑" : "校园跳绳"}</h3>
      ${!c ? '<p class="small-note">这学期没有体育课，暂时不需要课外锻炼。</p>' : c.peRequirementDone ? '<p class="green">体育课外任务已完成。</p>' : `<p class="small-note">目标 ${goal} 次 · 当前 ${count} 次 · 每次记录占 1 个行动轮，完成度计入体育课 20 分。</p>${doneToday ? '<p class="green">今天已经记录过了，明天再来。</p>' : `<button class="btn primary" onclick="GG.phonePeTask()">记录一次（占 1 个行动轮）</button>`}`}`;
  }
  function phoneAppHtml(app) {
    if (app === "second_class") return secondClassHtml();
    if (app === "stocks") return stockHtml();
    if (app === "loan") return loanHtml();
    if (app === "shop") return shopHtml();
    if (app === "words") return `<h3>背单词</h3><p class="small-note">每天可以背一组单词，英语学习进度 +3。</p><button class="btn primary" onclick="GG.phoneWords()" ${S.phoneUsed.words === S.day ? "disabled" : ""}>背一组</button>`;
    if (app === "store") return storeHtml();
    if (app === "dailyrun" || app === "jumprope") return peAppHtml(app);
    if (app === "courses") return coursesPhoneHtml();
    if (app === "chat") {
      const msgs = phoneChatMessages().map(m => `<div class="small-note">・${esc(m)}</div>`).join("");
      return `<h3>聊聊</h3><div class="subcard">${msgs}</div><button class="btn primary" onclick="GG.phoneChat()" ${S.phoneUsed.chat === S.day ? "disabled" : ""}>聊聊</button>${S.romance ? `<p class="small-note" style="margin-top:10px">心动对象：${esc(romanceTarget() ? romanceTarget().name : "未选择")} · 好感 ${S.romancePoints || 0}</p>${romanceTarget() ? `<button class="btn" onclick="GG.phoneRomanceChat()" ${S.phoneUsed.chat === S.day ? "disabled" : ""}>和${esc(romanceTarget().name)}聊天</button>` : ""}<button class="btn small" style="margin-left:6px" onclick="GG.openRomancePicker()">更换心动对象</button>` : ""}`;
    }
    if (app === "video") return `<h3>红果网课</h3><p class="small-note">看一节课，最低掌握课程的知识 +1。</p><button class="btn primary" onclick="GG.phoneVideo()" ${S.phoneUsed.video === S.day ? "disabled" : ""}>看课</button>`;
    if (app === "browser") return `<h3>浏览器</h3><p class="small-note">刷一会儿网页。</p><button class="btn primary" onclick="GG.phoneBrowse()" ${S.phoneUsed.browser === S.day ? "disabled" : ""}>刷新</button>`;
    if (app === "delivery") return `<h3>外卖</h3><p class="small-note">花 ${moneyText(25)} 点一份外卖：体能 +3，压力 +2。</p><button class="btn primary" onclick="GG.phoneDelivery()" ${S.phoneUsed.delivery === S.day ? "disabled" : ""}>点外卖</button>`;
    if (app === "oj") return `<h3>OJ</h3><p class="small-note">刷一道算法题：算法学习进度 +2，随机一门课掌握 +1。</p><button class="btn primary" onclick="GG.phoneOJ()" ${S.phoneUsed.oj === S.day ? "disabled" : ""}>刷题</button>`;
    if (app === "forum") return `<h3>校园论坛</h3><p class="small-note">看看匿名版上的帖子。</p><button class="btn primary" onclick="GG.phoneForum()" ${S.phoneUsed.forum === S.day ? "disabled" : ""}>逛论坛</button>`;
    if (app === "2048") {
      const b = S.g2048.board;
      const cells = b.map(v => `<div class="g2048-cell" style="background:${v === 0 ? "rgba(255,255,255,.05)" : v <= 4 ? "rgba(232,194,122,.25)" : v <= 16 ? "rgba(232,194,122,.48)" : "rgba(255,107,107,.45)"}">${v || ""}</div>`).join("");
      return `<h3>2048</h3><div class="small-note">得分 ${S.g2048.score} · 最高 ${bestValue(BEST_2048_KEY)}</div>
        <div class="g2048-grid">${cells}</div>
        <div class="row" style="justify-content:center;margin-top:8px"><button class="btn small" onclick="GG.g2048Move('left')">←</button><button class="btn small" onclick="GG.g2048Move('up')">↑</button><button class="btn small" onclick="GG.g2048Move('down')">↓</button><button class="btn small" onclick="GG.g2048Move('right')">→</button></div>
        ${g2048Over() ? '<p class="red">棋盘满了，没有可移动的方向。</p>' : ""}
        <div style="text-align:center;margin-top:8px"><button class="btn small" onclick="GG.g2048New()">重开一局</button></div>`;
    }
    if (app === "snake") {
      const sn = S.snake;
      let cells = "";
      for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
        const isHead = sn.body[0] && sn.body[0][0] === x && sn.body[0][1] === y;
        const isBody = sn.body.some(p => p[0] === x && p[1] === y && !(isHead && p === sn.body[0]));
        const isFood = sn.food && sn.food[0] === x && sn.food[1] === y;
        cells += `<div class="snake-cell ${isHead ? "head" : isBody ? "body" : isFood ? "food" : ""}">${isFood ? "●" : ""}</div>`;
      }
      return `<h3>贪吃蛇</h3><div class="small-note">得分 ${sn.score} · 最高 ${bestValue(BEST_SNAKE_KEY)}</div>
        <div class="snake-grid">${cells}</div>
        <div class="row" style="justify-content:center;margin-top:8px"><button class="btn small" onclick="GG.snakeSetDir('left')">←</button><button class="btn small" onclick="GG.snakeSetDir('up')">↑</button><button class="btn small" onclick="GG.snakeSetDir('down')">↓</button><button class="btn small" onclick="GG.snakeSetDir('right')">→</button></div>
        <div class="row" style="justify-content:center;margin-top:8px"><button class="btn small" onclick="GG.snakeToggle()">${sn.running ? "暂停" : "开始"}</button><button class="btn small" onclick="GG.snakeNew()">重开</button></div>
        ${sn.alive ? "" : '<p class="red" style="text-align:center">撞到了，按重开再来。</p>'}`;
    }
    return `<p class="small-note">这个应用还没有移植到纯网页版。</p>`;
  }
  function secondClassHtml() {
    const cats = Object.keys(D.SECOND_CLASS_CATEGORIES).map(k => `<div class="row" style="justify-content:space-between"><span style="color:${D.SECOND_CLASS_CATEGORIES[k].color}">${D.SECOND_CLASS_CATEGORIES[k].name}</span><span class="mono">${S.secondClass.by[k] || 0}</span></div>`).join("");
    const rec = S.secondClass.ledger.slice(0, 8).map(r => `<div class="small-note">第${r.week}周 · ${esc(r.reason)} +${r.points}</div>`).join("") || `<div class="small-note">还没有记录。</div>`;
    return `<h3>二课空间</h3><p>累计 <strong class="gold">${S.secondClass.total}</strong> · 本学期 +${S.secondClass.semTotal}</p>
      <div class="subcard">${cats}</div><div class="small-note" style="margin-top:8px">毕业：总分≥100，且八类每类≥1。</div>
      <div class="subcard" style="margin-top:8px">${rec}</div>`;
  }
  function stockHtml() {
    updateStocksForDay();
    const rows = Object.entries(D.STOCKS).map(([id, info]) => {
      const p = S.stock.prices[id] || info.price;
      const sh = S.stock.shares[id] || 0;
      const cost = S.stock.cost[id] || 0;
      const pnl = round2(p * sh - cost);
      const buttons = [10, 100, 1000].map(n => `<button class="btn tiny" onclick="GG.stockBuy('${id}',${n})">买${n}</button>`).join("");
      const sells = [10, 100, 1000].map(n => `<button class="btn tiny" onclick="GG.stockSell('${id}',${n})">卖${n}</button>`).join("");
      return `<div class="subcard"><div class="row" style="justify-content:space-between"><b>${esc(info.name)}</b><span class="gold">${moneyText(p)}</span></div>
        <div class="small-note">持有 ${sh} 股 · 成本 ${moneyText(cost)} · 浮动 ${pnl >= 0 ? "+" : ""}${moneyText(pnl)}</div>
        <div class="row" style="margin-top:6px">${buttons}</div><div class="row" style="margin-top:6px">${sells}</div></div>`;
    }).join("");
    return `<h3>掌上证券</h3><p class="small-note">现金 ${moneyText(S.money)} · 买卖双向手续费 0.1%</p>${rows}`;
  }
  function loanHtml() {
    const l = S.loan;
    return `<h3>借钱呗</h3><p class="small-note">借 30 天，到期还本金的 102%。</p>
      ${l.principal ? `<p class="red">借款 ${moneyText(l.principal)} · 应还 ${moneyText(l.due)} · 第${l.dueDay}天到期</p><button class="btn" onclick="GG.loanRepay()">还清</button>`
        : `<div class="row">${[500, 1000, 2000].map(a => `<button class="btn" onclick="GG.loanBorrow(${a})">借 ${a}</button>`).join("")}</div>`}`;
  }
  function shopHtml() {
    return `<h3>买买买</h3>${Object.entries(D.PHONE_SHOP).map(([key, item]) => `<div class="subcard"><b>${esc(item.name)}</b> <span class="gold">${moneyText(item.cost)}</span><div class="small-note">${esc(item.desc)}</div><button class="btn tiny" style="margin-top:6px" onclick="GG.buyItem('${key}')">购买</button></div>`).join("")}`;
  }
  function storeHtml() {
    const opt = D.PHONE_OPTIONAL.filter(k => PHONE_SUPPORTED.includes(k) && k !== "store");
    return `<h3>应用商店</h3>${opt.map(k => {
      const a = D.PHONE_APPS[k] || { name: k, icon: "?" };
      const installed = S.phoneApps.includes(k);
      return `<div class="row" style="justify-content:space-between;margin:8px 0"><span>${esc(a.icon)} ${esc(a.name)}</span>${installed ? '<span class="green">已安装</span>' : `<button class="btn tiny" onclick="GG.installApp('${k}')">安装</button>`}</div>`;
    }).join("")}`;
  }
  function phoneWords() {
    if (S.phoneUsed.words === S.day) return;
    S.phoneUsed.words = S.day; S.studyXp.english = Math.min(100, S.studyXp.english + 3);
    log("你背了一组单词，英语学习进度 +3。", "good"); saveGame(); openPhone("words");
  }
  function phoneChat() {
    if (S.phoneUsed.chat === S.day) return;
    S.phoneUsed.chat = S.day; addStat("eloquence", 1); addStat("observation", 1);
    log("你在群里聊了几句，心情放松了一点。", "good"); saveGame(); openPhone("chat");
  }
  function phoneVideo() {
    if (S.phoneUsed.video === S.day) return;
    const c = S.courses.length ? S.courses[rnd(S.courses.length)] : null;
    if (c) c.knowledge = Math.min(100, c.knowledge + 1);
    S.phoneUsed.video = S.day;
    log("你看完了一节网课。", "good"); saveGame(); openPhone("video");
  }
  function phoneBrowse() {
    if (S.phoneUsed.browser === S.day) return;
    S.phoneUsed.browser = S.day; adjustPressure(-1);
    log("你刷了一会儿网页，放松了一点，但也浪费了一点时间。", ""); saveGame(); openPhone("browser");
  }
  function phoneDelivery() {
    if (S.phoneUsed.delivery === S.day) return;
    if (S.money < 25) { log("生活费不够点外卖。", "bad"); openPhone("delivery"); return; }
    S.phoneUsed.delivery = S.day; S.money = round2(S.money - 25);
    addStat("fitness", 3); addStat("stress", 2);
    log("你点了一份外卖，吃得很满足。", "good"); saveGame(); openPhone("delivery");
  }
  function phoneOJ() {
    if (S.phoneUsed.oj === S.day) return;
    S.phoneUsed.oj = S.day; S.studyXp.algorithm = Math.min(100, S.studyXp.algorithm + 2);
    if (S.courses.length) { const c = S.courses[rnd(S.courses.length)]; c.knowledge = Math.min(100, c.knowledge + 1); }
    log("你刷了一道算法题。", "good"); saveGame(); openPhone("oj");
  }
  function phoneForum() {
    if (S.phoneUsed.forum === S.day) return;
    S.phoneUsed.forum = S.day;
    if (Math.random() < 0.5) { adjustPressure(1); addStat("observation", 1); log("你在论坛上看了几个帖子，没忍住笑了。", ""); }
    else { addStat("willpower", 1); adjustPressure(-1); log("你在论坛上看到一些经验，心情平静了一点。", "good"); }
    saveGame(); openPhone("forum");
  }
  function installApp(k) {
    if (!S.phoneApps.includes(k)) { S.phoneApps.push(k); log(`已安装：${D.PHONE_APPS[k].name}。`, "good"); }
    saveGame(); openPhone("store");
  }
  function stockBuy(sid, n) {
    const p = S.stock.prices[sid];
    if (!p) return;
    const amount = round2(p * n), fee = stockFee(amount), total = round2(amount + fee);
    if (S.money < total) { log(`生活费不够买入 ${n} 股。`, "bad"); saveGame(); openPhone("stocks"); return; }
    S.money = round2(S.money - total);
    S.stock.shares[sid] = (S.stock.shares[sid] || 0) + n;
    S.stock.cost[sid] = round2((S.stock.cost[sid] || 0) + amount);
    log(`买入 ${D.STOCKS[sid].name} ${n} 股，成交 ${moneyText(amount)}，手续费 ${moneyText(fee)}。`, "good");
    saveGame(); openPhone("stocks");
  }
  function stockSell(sid, n) {
    const held = S.stock.shares[sid] || 0, p = S.stock.prices[sid];
    if (held < n) { log(`持股不足 ${n} 股。`, "bad"); saveGame(); openPhone("stocks"); return; }
    const amount = round2(p * n), fee = stockFee(amount), income = round2(amount - fee);
    S.money = round2(S.money + income);
    S.stock.shares[sid] = held - n;
    const oldCost = S.stock.cost[sid] || 0;
    S.stock.cost[sid] = round2(Math.max(0, oldCost - (oldCost / held) * n));
    log(`卖出 ${D.STOCKS[sid].name} ${n} 股，成交 ${moneyText(amount)}，手续费 ${moneyText(fee)}，到账 ${moneyText(income)}。`, "gold");
    saveGame(); openPhone("stocks");
  }
  function loanBorrow(a) {
    if (S.loan.principal > 0) return;
    S.loan.principal = a; S.loan.due = Math.round(a * 1.02); S.loan.dueDay = S.day + 30;
    S.money = round2(S.money + a); log(`借款 ${moneyText(a)} 到账。`, "gold"); saveGame(); openPhone("loan");
  }
  function loanRepay() {
    if (!S.loan.principal) return;
    if (S.money < S.loan.due) { log("生活费不够还清借款。", "bad"); openPhone("loan"); return; }
    S.money = round2(S.money - S.loan.due);
    log(`已还清借款 ${moneyText(S.loan.due)}。`, "good");
    S.loan = { principal: 0, due: 0, dueDay: 0 };
    saveGame(); openPhone("loan");
  }
  function buyItem(k) {
    const item = D.PHONE_SHOP[k]; if (!item) return;
    const key = "shop:" + k;
    if (S.phoneUsed[key] === S.day) return;
    if (S.money < item.cost) { log("生活费不够。", "bad"); openPhone("shop"); return; }
    S.money = round2(S.money - item.cost); S.phoneUsed[key] = S.day;
    if (k === "gift" && S.romance && romanceTarget()) {
      S.romancePoints = (S.romancePoints || 0) + 3;
      log(`你把礼物送给了${romanceTarget().name}。好感 ${S.romancePoints}。`, "gold");
    } else {
      if (k === "snack") { addStat("fitness", 2); addStat("stress", 1); }
      if (k === "coffee") { addStat("willpower", 2); addStat("stress", 1); }
      if (k === "stationery") { S.studyXp[Object.keys(S.studyXp)[0]] = Math.min(100, S.studyXp[Object.keys(S.studyXp)[0]] + 2); }
      log(`你买了${item.name}。`, "good");
    }
    saveGame(); openPhone("shop");
  }

  // ---------------------------------------------------------------------------
  // Modals / rendering
  // ---------------------------------------------------------------------------
  function showModal(html, wide) {
    $("modal-root").innerHTML = `<div class="modal-backdrop"><div class="modal ${wide ? "wide" : ""}">${html}</div></div>`;
  }
  function closeModal() {
    stopSnakeTimer();
    phoneApp = "";
    $("modal-root").innerHTML = "";
    if (!S || !S.ended) render();
  }
  function renderTitle() {
    $("app").innerHTML = `${bg("gate")}
      <div class="screen"><div class="card title-wrap">
        <div class="label">上赛博大学，<br>蹲电子大牢。</div>
        <h1>GoGoRoll<br>竞赛喽</h1>
        <p class="sub">欢迎报考落江林大学！<br>落江林大学位于亚热省落江林市，是一所学科门类齐全的综合大学。</p>
        <div class="title-actions">
          <button class="btn primary" onclick="GG.newGame()">开始新游戏</button>
          ${hasSave() ? '<button class="btn" onclick="GG.continueGame()">继续上次存档</button>' : ""}
          <button class="btn ghost" onclick="GG.showAbout()">说明</button>
        </div>
      </div></div>`;
  }
  function renderGame() {
    if (!S || S.ended) { if (S && S.ended) renderEnding(); return; }
    S.week = weekOf(S.day);
    S.weekday = weekdayOf(S.day);
    const tabs = [["today","今日"],["courses","课程"],["competitions","竞赛"],["people","人物"],["profile","角色"],["achievements","成就"],["rules","规则"]];
    const tabHtml = tabs.map(([k, n]) => `<button class="tab ${tab===k?"on":""}" onclick="GG.setTab('${k}')">${n}</button>`).join("")
      + `<button class="tab" onclick="GG.openPhone()">手机</button>`;
    $("app").innerHTML = `${bg(S.bg || "dorm")}
      <div class="game-wrap">
        <header class="topbar">
          <div class="brand">GoGoRoll</div>
          <div class="topmeta">
            <span class="pill">${esc(S.name)} · ${esc(S.major)}</span>
            <span class="pill">${S.year}年级 · ${S.semester}</span>
            <span class="pill">${currentDateLabel()}</span>
            <span class="pill green">${moneyText(S.money)}</span>
            <span class="pill">行动 ${S.ap}/${maxApForToday()}</span>
            ${S.researchProject ? '<span class="pill blue">科研</span>' : ""}
            ${S.internshipFound ? `<span class="pill ${S.internshipDone ? "green" : "gold"}">${S.internshipDone ? (S.internshipHonor ? "优秀实习" : "实习完成") : "实习中"}</span>` : ""}
            ${isFinalSemester() ? `<span class="pill gold">${S.thesisDone ? "毕设完成" : "毕设中"}</span>` : ""}
          </div>
          <div class="spacer"></div>
          <button class="btn small" onclick="GG.openTimetable()">课表</button>
          <button class="btn small" onclick="GG.saveNow()">保存</button>
          <button class="btn small ghost" onclick="GG.backTitle()">标题</button>
        </header>
        <div class="game-body">
          <aside class="hud">
            <div class="hud-card">
              <div class="small-note">本月生活费</div>
              <div class="hud-big ${S.monthlyAllowance ? "gold" : "red"}">${moneyText(S.monthlyAllowance)}</div>
              <div class="small-note">当前现金 ${moneyText(S.money)}</div>
            </div>
            <div class="hud-card">
              <div class="row" style="justify-content:space-between"><span class="small-note">压力</span><span>${S.pressure}/100</span></div>
              <div class="statbar"><i style="width:${S.pressure}%;background:${S.pressure>60?"var(--red)":"linear-gradient(90deg,var(--green),var(--gold))"}"></i></div>
              <div class="small-note" style="margin-top:10px">二课 ${S.secondClass.total}</div>
              <div class="statbar"><i style="width:${Math.min(100,S.secondClass.total)}%"></i></div>
            </div>
            <div class="hud-card">
              ${ATTR_KEYS.map(k => `<div class="statline"><span>${D.ATTRIBUTES[k]}</span><b>${statTierLabel(k, S.pstats[k])}</b></div>`).join("")}
            </div>
          </aside>
          <main class="main-panel">
            <nav class="tabs">${tabHtml}</nav>
            <section class="content">${tabContent()}</section>
          </main>
        </div>
      </div>`;
  }
  function tabContent() {
    if (tab === "courses") return coursesHtml();
    if (tab === "competitions") return competitionsHtml();
    if (tab === "people") return peopleHtml();
    if (tab === "profile") return profileHtml();
    if (tab === "achievements") return achievementsHtml();
    if (tab === "rules") return rulesHtml();
    return todayHtml();
  }
  function actionButton(label, desc, fn, disabled) {
    return `<button class="action" onclick="${fn}" ${disabled ? "disabled" : ""}><strong>${label}</strong><span>${desc}</span></button>`;
  }
  function todayHtml() {
    const sessionsToday = todaySessions();
    const offCampus = internshipPeriodActive();
    const labDay = S.researchProject && S.weekday === 4;
    const jobBtn = S.year >= 4 && !S.internshipFound ? actionButton("找实习","投简历、跑面试", "GG.jobSearch()", S.ap < 1) : "";
    const internBtn = S.internshipFound && !S.internshipDone ? actionButton("实习","推进实习进度，领取补贴", "GG.internshipAction()", S.ap < 1) : "";
    const thesisBtn = isFinalSemester() && !S.thesisDone ? actionButton("毕业设计","推进毕业设计", "GG.thesisAction()", S.ap < 1) : "";
    const romanceBtn = S.romance ? actionButton(S.romanceTarget ? "约会" : "选择心动对象", S.romanceTarget ? `和${(romanceTarget()||{}).name||"心动对象"}相处` : "开启恋爱系统后选择", "GG.romanceAction()", S.ap < 1 && !!S.romanceTarget) : "";
    const classText = sessionsToday.length ? `今天有 ${sessionsToday.length} 节课：${sessionsToday.map(s => `${s.course.name}（${s.course.teacher || "老师"}）`).join("、")}` : "今天没有课";
    const classModeChips = [["serious", "认真听讲"], ["normal", "普通"], ["slack", "摸鱼"]]
      .map(([mode, label]) => `<button class="chip ${(S.classModeToday || "normal") === mode ? "on" : ""}" onclick="GG.setClassModeToday('${mode}')">${label}</button>`).join("");
    const classRows = sessionsToday.map(sess => {
      const c = sess.course, index = sess.index;
      const st = sessionStatus(c, index);
      let actions;
      if (st === "attended") actions = '<span class="pill green">已到课</span>';
      else if (st === "skipped") actions = '<span class="pill red">已逃课</span>';
      else if (offCampus) actions = '<span class="pill red">实习缺勤</span>';
      else actions = `<button class="btn small primary" onclick="GG.attendSession('${c.id}',${index})" ${S.ap < 1 ? "disabled" : ""}>去上课</button><button class="btn small ghost" onclick="GG.skipSession('${c.id}',${index})">逃课</button>`;
      return `<div class="subcard" style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap">
          <div><strong>${esc(c.name)}</strong><div class="small-note">${sessionTimeText(c, index)} · ${esc(c.teacher || "老师")}</div></div>
          <div class="row">${actions}</div>
        </div>`;
    }).join("");
    const notes = [];
    if (offCampus) notes.push('<span class="red">实习期间不在校内：课程全部按缺席处理，不能参加社团、社交和探索。</span>');
    if (labDay) notes.push('<span class="blue">实验室例会固定占用 1 个行动空档。</span>');
    if (isFinalSemester()) notes.push('<span class="gold">最后一学期：课程已经结束，时间留给毕业设计。</span>');
    const logs = S.log.slice(0, 8).map(x => `<div class="log-line ${x.type}">${esc(x.text)}</div>`).join("");
    return `<div class="row" style="justify-content:space-between;align-items:flex-start">
        <div><div class="label">TODAY / 今日</div><h2>${currentDateLabel()}</h2></div>
        <div class="small-note" style="text-align:right">${classText}${notes.map(n => `<br>${n}`).join("")}</div>
      </div>
      <div class="section">
        <div class="row" style="justify-content:space-between;align-items:center;gap:8px">
          <div class="label">TODAY CLASSES / 今日课程</div>
          <div class="row"><span class="small-note">听课状态</span>${classModeChips}<button class="btn small ghost" onclick="GG.openTimetable()">本周课表</button></div>
        </div>
        <div class="small-note" style="margin:6px 0 10px">每天基础 ${baseDayAp()} 行动点；每上 1 节课消耗 1 点，没上的课按缺勤处理。听课状态影响这节课的掌握度与意志。</div>
        <div class="choice-list">${classRows || '<div class="small-note">今天没有课。</div>'}</div>
      </div>
      <div class="action-grid">
        ${actionButton("自习","选择一门课，提升掌握", "GG.openStudy()", S.ap < 1 || !S.courses.length)}
        ${actionButton("英语学习","提升英语学习进度，备考四六级", "GG.englishStudy()", S.ap < 1)}
        ${actionButton("备赛","为已报名的比赛做准备", "GG.prepAction()", S.ap < 1 || !S.signups.length)}
        ${actionButton(S.clubId ? "社团活动" : "加入社团", offCampus ? "实习期间不在校内" : (S.clubId ? "积累社团积分和二课" : "选择一个社团"), "GG.clubAction()", (S.ap < 1 && !!S.clubId) || offCampus)}
        ${actionButton("二课活动","思政/实践/志愿/文体/学生工作", "GG.secondClassAction()", S.ap < 1)}
        ${actionButton("运动","体能和意志 +，压力 -", "GG.sport()", S.ap < 1)}
        ${actionButton("休息","压力下降", "GG.rest()", S.ap < 1)}
        ${actionButton("社交", offCampus ? "实习期间不在校内" : "口才/观察 +", "GG.social()", S.ap < 1 || offCampus)}
        ${actionButton("探索", offCampus ? "实习期间不在校内" : "在校园里转转", "GG.explore()", S.ap < 1 || offCampus)}
        ${jobBtn}
        ${internBtn}
        ${thesisBtn}
        ${romanceBtn}
      </div>
      <div class="nav-buttons">
        <button class="btn" onclick="GG.openAutoWeek()">自动推进</button>
        <button class="btn primary" onclick="GG.endDay()">结束今天</button>
      </div>
      <div class="section"><div class="label">ACTION LOG / 近期记录</div><div class="log">${logs || '<div class="small-note">还没有记录。</div>'}</div></div>`;
  }
  function timetableModalHtml() {
    const week = weekOf(S.day);
    const cells = {};
    for (const sess of weekSessions(week)) {
      const key = `${sess.slot.day}:${sess.slot.period}`;
      if (!cells[key]) cells[key] = [];
      cells[key].push(sess);
    }
    const periodCount = (D.PERIOD_TIMES || []).length || 6;
    let rows = "";
    for (let p = 0; p < periodCount; p++) {
      let row = `<tr><th>第${p + 1}节<div class="small-note">${esc(periodTimeText(p))}</div></th>`;
      for (let day = 0; day < 7; day++) {
        const list = cells[`${day}:${p}`] || [];
        const content = list.length
          ? list.map(sess => `<strong>${esc(sess.course.name)}</strong><div class="small-note">${esc(sess.course.teacher || "老师")}</div>`).join("")
          : '<span class="small-note">—</span>';
        row += `<td>${content}</td>`;
      }
      row += "</tr>";
      rows += row;
    }
    return `<div class="label">TIMETABLE / 课表</div>
      <h2>第${week}周的课表</h2>
      <p class="small-note">周次决定课程是否开课；周六、周日也可能排课。</p>
      <div class="timetable-wrap"><table class="timetable">
        <thead><tr><th>节次 / 时间</th>${D.WEEKDAYS.map(d => `<th>${d}</th>`).join("")}</tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <div class="modal-actions"><button class="btn primary" onclick="GG.closeModal()">关闭</button></div>`;
  }
  function openTimetable() {
    if (!S) return;
    showModal(timetableModalHtml(), true);
  }
  function autoOptionLabel(group, value) {
    const found = (AUTO_OPTIONS[group] || []).find(([v]) => v === value);
    return found ? found[1] : value;
  }
  function autoPlanSummary(plan) {
    return `上课：${autoOptionLabel("classMode", plan.classMode)} · 空闲：${autoOptionLabel("freeMode", plan.freeMode)} · 学习：${autoOptionLabel("studyMode", plan.studyMode)}`;
  }
  function autoWeekModalHtml() {
    const days = AUTO_DURATIONS.includes(Number(autoConfig.days)) ? Number(autoConfig.days) : 7;
    const durationButtons = AUTO_DURATIONS.map(d =>
      `<button class="chip ${days === d ? "on" : ""}" onclick="GG.setAutoDays(${d})">${d} 天</button>`).join("");
    const sections = AUTO_GROUP_INFO.map(([group, title, note]) => {
      const buttons = AUTO_OPTIONS[group].map(([value, label]) =>
        `<button class="chip ${autoConfig[group] === value ? "on" : ""}" onclick="GG.setAutoOption('${group}','${value}')">${label}</button>`).join("");
      return `<div class="section"><div class="label">${title}</div>
        <div class="row" style="margin-top:8px">${buttons}</div>
        <div class="small-note" style="margin-top:6px">${note}</div></div>`;
    }).join("");
    return `<div class="label">AUTO / 自动推进</div>
      <h2>自动推进 ${days} 天</h2>
      <div class="section"><div class="label">自动时长</div>
        <div class="row" style="margin-top:8px">${durationButtons}</div>
        <div class="small-note" style="margin-top:6px">从当前时刻起自动推进 ${days} 天（包含今天剩余行动点）。推进时会弹出实时记录窗口，逐日显示具体行动和结果，可中途停止；遇到需要选择的事件、考试、科研邀请、实习事件或学期结束时暂停。</div>
      </div>
      ${sections}
      <div class="modal-actions">
        <button class="btn" onclick="GG.closeModal()">取消</button>
        <button class="btn primary" onclick="GG.startAutoWeek()">开始自动推进</button>
      </div>`;
  }
  function openAutoWeekModal() {
    if (!S || screen !== "game" || autoRunning) return;
    showModal(autoWeekModalHtml(), true);
  }
  function autoModalOpen() {
    const el = $("modal-root");
    return !!(el && el.innerHTML && el.innerHTML.trim());
  }
  function autoShouldStop() {
    return !S || screen !== "game" || !!S.ended || autoModalOpen();
  }
  function autoWait(ms) {
    const override = Number(window.__GG_AUTO_DELAY_MS);
    const delay = Number.isFinite(override) ? Math.max(0, override) : ms;
    return new Promise(resolve => setTimeout(resolve, delay));
  }
  function autoNewLogs(seen) {
    const out = [];
    for (const entry of S.log || []) {
      if (seen.has(entry)) break;
      out.push(entry);
    }
    return out.reverse();
  }
  function autoDayLabel(day) {
    return `${calendarDateLabel(day)} · 第${weekOf(day)}周 · 第 ${day} 天`;
  }
  function autoFeedDayHtml(day, entries) {
    const stamp = calendarDateLabel(day);
    const lines = entries.map(entry => `<div class="log-line ${esc(entry.type || "")}">${stamp} ${esc(entry.text)}</div>`).join("");
    return lines || `<div class="small-note">${stamp} 今天没有新的行动记录。</div>`;
  }
  function autoWindowHtml(state) {
    const { plan, days, startDay, completed, feedHtml, mode } = state;
    const running = mode === "running";
    const done = mode === "done";
    const title = running ? `自动推进 ${days} 天` : done ? `自动执行了 ${days} 天` : "自动推进已停止";
    const status = running ? "自动推进中" : done ? "自动完成" : "已手动停止";
    const statusClass = running ? "" : done ? " done" : " stopped";
    let progress;
    if (done) progress = `已从第 ${startDay} 天推进到第 ${S.day} 天。`;
    else if (running) progress = `已完成 ${completed} / ${days} 天。${autoDayLabel(startDay + completed)}`;
    else progress = `已完成 ${completed} / ${days} 天，自动推进已手动停止。`;
    const footer = running
      ? `<button class="btn" id="auto-stop-btn" onclick="GG.stopAutoWeek()">停止自动推进</button>`
      : `<button class="btn primary" onclick="GG.closeAutoWindow()">继续</button>`;
    return `<div class="auto-head">
        <div><div class="label">AUTO / 自动推进</div><h2>${title}</h2></div>
        <div style="text-align:right"><div class="auto-status${statusClass}">${status}</div><div class="small-note" style="margin-top:4px">${progress}</div></div>
      </div>
      <div class="small-note" style="margin-top:6px">${esc(autoPlanSummary(plan))}</div>
      <div class="auto-feed" id="auto-feed" aria-live="polite">${feedHtml || '<div class="small-note">正在准备今天的行动……</div>'}</div>
      <div class="modal-actions">${footer}</div>`;
  }
  function autoRenderWindow(state) {
    const el = $("auto-root");
    if (!el) return;
    el.innerHTML = `<div class="auto-backdrop"><div class="modal auto-window">${autoWindowHtml(state)}</div></div>`;
    const feed = $("auto-feed");
    if (feed && typeof feed.scrollHeight === "number") feed.scrollTop = feed.scrollHeight;
  }
  function autoCloseWindow() {
    const el = $("auto-root");
    if (el) el.innerHTML = "";
  }
  function autoStopNow() {
    if (!autoRunning) return;
    autoStopRequested = true;
    const btn = $("auto-stop-btn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "正在停止……";
    }
  }
  function autoCourseProjection(c) {
    const base = (c.knowledge || 0) * 0.7 + (c.attendance == null ? 100 : c.attendance) * 0.3;
    const statBonus = (cStat(c) - 50) * 0.15;
    let finalScore = clamp(base + statBonus, 0, 100);
    let total = c.midterm != null ? c.midterm * 0.3 + finalScore * 0.7 : finalScore;
    if (isSoftcoreCap(c)) total = Math.min(total, 85);
    const points = total >= 90 ? 4 : total >= 80 ? 3 : total >= 70 ? 2 : total >= 60 ? 1 : 0;
    return { total, points };
  }
  function autoStudyPick(studyMode) {
    if (!S) return null;
    const open = S.courses.filter(c => c.knowledge < 100 && !c.examBanned);
    if (studyMode === "kaoyan") {
      const majorPool = open.filter(c => (c.kind || "major") === "major" && !c.isPE && !c.isWater);
      const english = S.studyXp.english || 0;
      const lowestMajor = majorPool.length ? Math.min(...majorPool.map(c => c.knowledge)) : null;
      if (english < 100 && (lowestMajor === null || english <= lowestMajor)) return { type: "english" };
      if (majorPool.length) {
        const target = majorPool.slice().sort((a, b) => a.knowledge - b.knowledge || (b.credits || 2) - (a.credits || 2))[0];
        return { type: "course", id: target.id };
      }
      if (english < 100) return { type: "english" };
      return null;
    }
    if (!open.length) return null;
    if (studyMode === "gpa") {
      const target = open.slice().sort((a, b) => {
        const pa = autoCourseProjection(a), pb = autoCourseProjection(b);
        const priA = (4 - pa.points) * (a.credits || 2);
        const priB = (4 - pb.points) * (b.credits || 2);
        if (priB !== priA) return priB - priA;
        if (pa.total !== pb.total) return pa.total - pb.total;
        return a.knowledge - b.knowledge;
      })[0];
      return { type: "course", id: target.id };
    }
    const target = open.slice().sort((a, b) => a.knowledge - b.knowledge || (b.credits || 2) - (a.credits || 2))[0];
    return { type: "course", id: target.id };
  }
  function autoStudyStep(studyMode) {
    if (!S || S.ap < 1) return false;
    const target = autoStudyPick(studyMode);
    if (!target) return false;
    if (target.type === "english") englishStudy();
    else studyCourse(target.id);
    return true;
  }
  function autoFreeActionIds(studyMode) {
    const ids = ["rest", "sport", "second"];
    if (autoStudyPick(studyMode)) ids.push("study");
    if ((S.studyXp.english || 0) < 100) ids.push("english");
    if (!internshipPeriodActive()) {
      ids.push("social", "explore");
      if (S.clubId) ids.push("club");
    }
    if (S.signups.some(id => !S.compDone.includes(id))) ids.push("prep");
    if (S.romance && romanceTarget()) ids.push("romance");
    if (S.year >= 4 && !S.internshipFound) ids.push("job");
    if (S.internshipFound && !S.internshipDone) ids.push("intern");
    if (isFinalSemester() && !S.thesisDone) ids.push("thesis");
    return ids;
  }
  function autoPerformFreeAction(id, studyMode) {
    switch (id) {
      case "study": return autoStudyStep(studyMode);
      case "english": englishStudy(); return true;
      case "rest": rest(); return true;
      case "sport": sport(); return true;
      case "social": social(); return true;
      case "explore": explore(); return true;
      case "club": clubAction(); return true;
      case "second": doSecondActivity(pick(["thought", "practice", "volunteer", "culture", "work"])); return true;
      case "prep": prepAction(); return true;
      case "romance": romanceAction(); return true;
      case "job": jobSearch(); return true;
      case "intern": internshipAction(); return true;
      case "thesis": thesisAction(); return true;
      default: return false;
    }
  }
  function autoSpendFreePoint(plan) {
    if (!S || S.ap < 1) return;
    if (plan.freeMode === "relax") {
      rest();
      return;
    }
    if (plan.freeMode === "study80") {
      if (Math.random() < 0.8 && autoStudyStep(plan.studyMode)) return;
      rest();
      return;
    }
    const ids = autoFreeActionIds(plan.studyMode);
    const id = ids.length ? pick(ids) : "rest";
    const apBefore = S.ap;
    autoPerformFreeAction(id, plan.studyMode);
    if (S.ap === apBefore && !autoModalOpen()) rest();
  }
  function autoProcessClasses(plan) {
    if (!S) return;
    const sessions = todaySessions();
    if (!sessions.length) return;
    if (internshipPeriodActive()) {
      log("实习期间不在校内，今天的课按缺席处理。", "bad");
      return;
    }
    for (const sess of sessions) {
      if (autoShouldStop()) break;
      const c = sess.course;
      if (sessionStatus(c, sess.index)) continue;
      let mode = plan.classMode;
      let attend = true;
      if (mode === "prob80") {
        attend = Math.random() < 0.8;
        mode = "normal";
      } else if (mode === "always") {
        mode = "normal";
      }
      if (attend && S.ap >= 1) {
        resolveSessionAttendance(c, sess.index, mode);
      } else if (skipSessionRecord(c, sess.index)) {
        log(`没去上《${c.name}》：${sessionShortText(c, sess.index)}，按缺勤处理。`, "bad");
      }
      if (autoShouldStop()) break;
    }
  }
  async function startAutoWeek() {
    if (!S || screen !== "game" || autoRunning) return;
    const days = AUTO_DURATIONS.includes(Number(autoConfig.days)) ? Number(autoConfig.days) : 7;
    const plan = { ...autoConfig, days };
    const startDay = S.day;
    autoRunning = true;
    autoStopRequested = false;
    closeModal();
    log(`自动推进 ${days} 天开始：${autoPlanSummary(plan)}。`, "gold");
    let completed = 0;
    let stoppedBySystem = false;
    let stoppedByUser = false;
    let autoError = null;
    let feedHtml = "";
    let seen = new Set(S.log || []);
    autoRenderWindow({ plan, days, startDay, completed, feedHtml, mode: "running" });
    try {
      await autoWait(150);
      for (let i = 0; i < days; i++) {
        if (autoStopRequested) { stoppedByUser = true; break; }
        const dayNo = startDay + i;
        autoProcessClasses(plan);
        if (autoShouldStop()) { stoppedBySystem = true; break; }
        let guard = 0;
        while (S.ap > 0 && !autoShouldStop() && guard++ < 16) autoSpendFreePoint(plan);
        if (autoShouldStop()) { stoppedBySystem = true; break; }
        endDay();
        if (autoShouldStop()) { stoppedBySystem = true; break; }
        completed++;
        const entries = autoNewLogs(seen);
        seen = new Set(S.log || []);
        feedHtml += autoFeedDayHtml(dayNo, entries);
        autoRenderWindow({ plan, days, startDay, completed, feedHtml, mode: "running" });
        if (autoStopRequested && i < days - 1) { stoppedByUser = true; break; }
        if (i < days - 1) await autoWait(240);
      }
    } catch (e) {
      autoError = e;
    } finally {
      autoRunning = false;
    }
    if (autoError) {
      autoCloseWindow();
      if (S) { log("自动推进中断。", "bad"); saveGame(); render(); }
      throw autoError;
    }
    const completedAll = completed === days && !stoppedBySystem && !stoppedByUser;
    if (S) {
      if (completedAll) log(`自动推进 ${days} 天结束。`, "gold");
      else if (stoppedBySystem && screen === "game" && autoModalOpen()) log("自动推进已暂停：先处理当前的事件或阶段。", "");
      else if (stoppedByUser) log(`自动推进已手动停止（已完成 ${completed} / ${days} 天）。`, "");
    }
    if (S) saveGame();
    render();
    const canShowWindow = S && screen === "game" && !S.ended && !autoModalOpen();
    if (completedAll && canShowWindow) {
      autoRenderWindow({ plan, days, startDay, completed, feedHtml, mode: "done" });
    } else if (stoppedByUser && canShowWindow) {
      autoRenderWindow({ plan, days, startDay, completed, feedHtml, mode: "stopped" });
    } else {
      autoCloseWindow();
    }
  }
  function coursesHtml() {
    if (!S.courses.length) {
      const msg = isFinalSemester() ? "最后一学期课程已经结束，时间留给毕业设计。" : "这学期没有课程。";
      return `<div class="label">COURSES / 课程</div><h2>这学期的课</h2><p class="small-note">${msg}</p>`;
    }
    const rows = S.courses.map(c => `<div class="course-item">
      <div class="ctop"><span class="ctitle">${esc(c.name)}</span><span class="small-note">${c.credits} 学分 · ${esc(c.teacher || "老师")} · ${esc(courseScheduleText(c))}</span></div>
      <div class="meter"><i style="width:${c.knowledge}%"></i></div>
      <div class="row"><span class="small-note">掌握 ${c.knowledge}%</span><span class="small-note">出勤 ${c.attendance}%</span><span class="small-note">期中 ${c.midterm ?? "-"}</span><span class="small-note">期末 ${c.final ?? "-"}</span><span class="small-note">等级 ${c.grade ?? "-"}</span></div>
      ${c.isPE ? `<div class="small-note ${c.peRequirementDone ? "green" : "gold"}">体育课外任务：${c.peRequirementDone ? "已完成" : `${peAppName()} ${Math.max(c.peRunCount || 0, c.peRopeCount || 0)}/${c.peGoal || 50}（占体育课 20 分）`}</div>` : ""}
    </div>`).join("");
    const offNote = internshipPeriodActive() ? '<p class="small-note red">实习期间不在校内，这些课都按缺席处理。</p>' : "";
    return `<div class="label">COURSES / 课程</div><h2>这学期的课</h2><p class="small-note">课程掌握、出勤和属性决定卷面分；基础模式非简单课程最高85。</p>${offNote}${rows}`;
  }
  function competitionsHtml() {
    const rows = D.COMPETITIONS.map(comp => {
      const signed = S.signups.includes(comp.id), done = S.compDone.includes(comp.id);
      const thisSem = comp.semester === S.semester;
      const inWeek = comp.weeks.includes(weekOf(S.day));
      const canSign = !signed && !done && thisSem && weekOf(S.day) <= comp.signup_deadline;
      const canRun = signed && !done && inWeek;
      return `<div class="competition-item">
        <h3>${esc(comp.name)} <span class="tag">${esc(comp.level)}</span><span class="tag">${esc(comp.semester)}</span></h3>
        <div class="small-note">报名截止第${comp.signup_deadline}周 · 比赛周：${comp.weeks.join("/")} · 报名费 ${moneyText(comp.fee)}</div>
        <div class="row" style="margin-top:8px">
          ${done ? '<span class="green">已完成</span>' : signed ? '<span class="gold">已报名</span>' : canSign ? `<button class="btn tiny" onclick="GG.signupComp('${comp.id}')">报名</button>` : `<span class="small-note">${thisSem ? "已过报名期" : "下学期举行"}</span>`}
          ${canRun ? `<button class="btn tiny" onclick="GG.runCompetition('${comp.id}','safe')">稳妥参赛</button><button class="btn tiny" onclick="GG.runCompetition('${comp.id}','bold')">冒险参赛</button>` : ""}
          ${signed && !done ? `<span class="small-note">准备次数 ${S.prep[comp.id] || 0}</span>` : ""}
        </div>
      </div>`;
    }).join("");
    return `<div class="label">COMPETITIONS / 竞赛</div><h2>比赛通知</h2><p class="small-note">当前第${weekOf(S.day)}周。报名费从现金扣除；比赛周内可以参赛。</p>${rows}`;
  }
  function profileHtml() {
    const attrs = ATTR_KEYS.map(k => `<div class="statline"><span>${D.ATTRIBUTES[k]}</span><b>${statTierLabel(k, S.pstats[k])}</b></div>`).join("");
    const buffs = S.buffs.length ? S.buffs.map(k => traitName(D.BUFFS, k)).join("、") : "无";
    const debuffs = S.debuffs.length ? S.debuffs.map(k => traitName(D.DEBUFFS, k)).join("、") : "无";
    const rec = S.secondClass.records.slice(0, 8).map(r => `<div class="small-note">${r.year}级 ${r.semester}：+${r.total}</div>`).join("") || '<div class="small-note">还没有学期记录。</div>';
    return `<div class="label">CHARACTER / 角色</div><h2>${esc(S.name)}</h2>
      <p class="muted">${esc(S.major)} · ${S.year}年级 · ${esc(S.semester)}　·　压力 ${S.pressure}/100</p>
      <div class="grid g2"><div class="subcard">${attrs}</div><div class="subcard">
        <p>优势：${esc(buffs)}</p><p>代价：${esc(debuffs)}</p>
        <p>奖牌：${S.medals.length ? S.medals.map(m => traitName(D.BUFFS, m.key) + "（" + m.subject + "）").join("、") : "无"}</p>
        <p>现金：${moneyText(S.money)}　生活费：${moneyText(S.monthlyAllowance)}</p>
        <p>二课：${S.secondClass.total}　奖项：${S.awards.length}</p>
        <p>高考总分：${S.gaokaoTotal}　四级：${S.cet4?"已过":"未过"}　六级：${S.cet6?"已过":"未过"}</p>
        <p>生源地：${esc(hometownText(S.province, S.city))}</p>
        <p>学校层次：${esc(S.universityName || "未记录")}${S.majorTier ? ` · 专业层次：${S.majorTier}` : ""}</p>
        <p>上学期排名：${S.majorRank ? `${S.majorRank} / ${S.majorRankTotal}` : "无"}　·　上学期 GPA：${S.lastGpa > 0 ? S.lastGpa : "无"}</p>
        <p>社团：${S.clubId ? D.CLUBS[S.clubId].name + " · " + clubLevel() + " · " + S.clubPoints + " 分" : "未加入"}</p>
        <p>科研：${S.researchProject ? "实验室经历 · " + (S.researchPoints || 0) + " 点" : "未加入实验室"}</p>
        <p>实习：${S.internshipFound ? `${S.internshipCompany} · ${S.internshipRole} · ${S.internshipProgress}/100${S.internshipDone ? (S.internshipHonor ? " · 优秀" : " · 已完成") : " · 进行中"}` : "未找到"}</p>
        <p>毕业设计：${S.thesisDone ? "已完成" : (isFinalSemester() ? `进行中 ${S.thesisProgress || 0}/100` : "未开始")}</p>
      </div></div>
      <div class="section"><div class="label">每学期二课</div>${rec}</div>
      ${S.romance ? `<div class="section"><div class="label">恋爱</div><p>心动对象：${esc((romanceTarget() || {}).name || "未选择")} · 好感 ${S.romancePoints || 0}</p></div>` : ""}`;
  }
  function achievementsHtml() {
    const entries = Object.entries(D.ACHIEVEMENTS || {});
    const got = entries.filter(([k]) => achievements.has(k)).length;
    const cards = entries.map(([key, val]) => `<div class="subcard" style="opacity:${achievements.has(key) ? 1 : .48};border-color:${achievements.has(key) ? "rgba(232,194,122,.55)" : "rgba(255,255,255,.08)"}">
      <div class="row" style="justify-content:space-between"><b>${esc(val[0])}</b><span class="${achievements.has(key) ? "gold" : "small-note"}">${achievements.has(key) ? "已解锁" : "未解锁"}</span></div>
      <div class="small-note">${esc(val[1])}</div>
    </div>`).join("");
    return `<div class="label">ACHIEVEMENTS / 成就</div><h2>已解锁 ${got}/${entries.length}</h2>
      <p class="small-note">成就和结局记录保存在这个浏览器里，不随存档删除。已见结局 ${endingsSeen.size}/8。</p>
      <div class="grid g2">${cards}</div>`;
  }
  function talkToPerson(id) {
    if (!S || S.ap < 1) return;
    const p = (S.roster || []).find(x => x.id === id);
    if (!p) return;
    S.ap -= 1;
    p.trust = Math.min(5, (p.trust || 0) + 1);
    const text = p.isRoommate ? `你和舍友${p.name}聊了几句。` : `你和${p.name}聊了几句。`;
    log(`${text}信任 ${p.trust}/5。`, "good");
    saveGame(); render();
  }
  function peopleHtml() {
    const personCard = p => `<div class="subcard">
      <div class="row" style="justify-content:space-between"><b>${esc(p.name)}</b><span class="small-note">${p.isRoommate ? "舍友" : esc(p.role || "同学")}</span></div>
      <div class="small-note">${esc(p.gender)} · ${esc(p.major)} · ${esc(p.yearName)} · ${esc(p.hometown)}${esc(p.hometownCity)}</div>
      ${p.personality ? `<div class="small-note">${esc(p.personality)}：${esc(p.desc || "")}</div>` : ""}
      <div class="row" style="justify-content:space-between;margin-top:6px"><span class="small-note">信任 ${p.trust || 0}/5</span><button class="btn tiny" onclick="GG.talkToPerson('${p.id}')">聊几句</button></div>
    </div>`;
    const roommates = (S.roommates || []).map(personCard).join("");
    const others = (S.roster || []).filter(p => !p.isRoommate);
    const officers = others.filter(p => p.role === "班长" || p.role === "团支书").map(personCard).join("");
    const classmates = others.filter(p => !p.role).map(personCard).join("");
    return `<div class="label">PEOPLE / 人物</div><h2>宿舍与班级</h2>
      <p class="small-note">你和他们一起上课、吃饭、参加社团。信任达到 5 后仍是朋友。</p>
      <div class="section"><div class="label">舍友</div><div class="grid g3">${roommates}</div></div>
      ${officers ? `<div class="section"><div class="label">班委</div><div class="grid g2">${officers}</div></div>` : ""}
      <div class="section"><div class="label">同学</div><div class="grid g3">${classmates}</div></div>`;
  }
  function showRoommateIntro() {
    if (!S || !S.roommates || !S.roommates.length) return;
    const line = S.year === 1 && S.semester === "秋季学期"
      ? "军训刚刚结束，你马上要上大学阶段的第一节课了。你刚认识你的这些舍友——"
      : "你回到宿舍，见到了阔别整个假期的几位舍友——";
    const cards = S.roommates.map(rm => `<div class="subcard">
      <div class="row" style="justify-content:space-between"><b>${esc(rm.name)}</b><span class="small-note">舍友</span></div>
      <div class="small-note">${esc(rm.major)} · ${esc(rm.yearName)} · 来自${esc(hometownText(rm.hometown, rm.hometownCity))}</div>
      <div class="small-note">${esc(rm.personality || "")}${rm.personality ? "：" : ""}${esc(rm.desc || "")}</div>
    </div>`).join("");
    showModal(`<div class="label">DORM / 宿舍</div>
      <p style="font-size:16px;line-height:1.9;margin:12px 0 16px">${esc(line)}</p>
      <div class="grid g3">${cards}</div>
      <div class="modal-actions"><button class="btn primary" onclick="GG.roommateIntroDone()">继续</button></div>`, true);
  }
  function showCourseIntro() {
    if (!S) return;
    const names = (S.courses || []).map(c => c.name).join("、") || "暂无课程";
    const count = (S.courses || []).length;
    showModal(`<div class="label">CAMPUS / 开学</div>
      <h2>课程表与二课</h2>
      <p style="font-size:15px;line-height:1.9;margin:10px 0">你在教务系统查看课程表——${esc(names)}，一共${count}门课。</p>
      <p style="font-size:15px;line-height:1.9;margin:10px 0">课业之外，你还可以参加一些比赛或者活动。<br>参加活动或比赛得奖都可能获得二课分。</p>
      <p style="font-size:15px;line-height:1.9;margin:10px 0">二课分分为思想成长、社会实践、创新创业、学术科技竞赛、志愿服务、文体活动、工作履历、外语证书八类，总分无上限，毕业要求总分至少100分且八类每类至少1分。</p>
      <p style="font-size:15px;line-height:1.9;margin:10px 0">二课学分在每学期的综测中占比20%，综测里超过100分按100分算，影响奖学金和推免资格。<br>每学期的二课分都会记录在案，争取推免或奖学金的学生基本都会拉满二课分。</p>
      <div class="modal-actions"><button class="btn primary" onclick="GG.closeModal()">继续</button></div>`, true);
  }
  function roommateIntroDone() {
    closeModal();
    if (S && S.courseIntroPending) {
      S.courseIntroPending = false;
      saveGame();
      showCourseIntro();
    }
  }
  function rulesHtml() {
    return `<div class="label">HOW TO PLAY / 玩法</div><h2>游戏说明</h2>
      <ul class="muted">
        <li>每天基础 8 个行动点（12 个行动轮扣掉 4 个睡觉轮）；每上 1 节课消耗 1 点，其他大多消耗 1 点；实验室例会固定在周五再占用 1 个行动空档。</li>
        <li>课表按周展示节次和时间；今日页面逐节选择去上课或逃课，并可选择认真听讲 / 普通 / 摸鱼。没处理的课按缺勤处理。</li>
        <li>第 8 周期中，第 16 周期末；期末成绩和平时掌握/出勤有关。</li>
        <li>学校层次在开局随机抽取（有银牌时不会抽到「全专业重本」档位），会影响科研邀请倍率和找实习成功率；入学前的专业排名会用来判断科研邀请资格。</li>
        <li>科研：去上课时，如果专业排名在前 20%（没有排名时按 GPA ≥ 3.6），有概率被任课老师叫进实验室。加入后每周获得 2 点科研和 1 点学术科技二课，每周五的实验室例会占 1 个行动空档。</li>
        <li>实习：大四且还没找到实习时可以「找实习」。实习期间不在校内，所有课程按缺席处理，不能参加社团、社交和探索；每次实习推进进度并领取 ¥80 补贴，进度达到 25 / 60 / 100 时会触发实习事件。</li>
        <li>毕业设计：最后一学期没有课程，时间留给毕业设计；完成后获得 4 点学术科技二课。</li>
        <li>二课分八类，总分无上限；毕业要求总分≥100且每类≥1。</li>
        <li>学期结束后按 GPA 评奖学金，并继续下一学期直到毕业。</li>
        <li>存档在浏览器 localStorage 中；换浏览器不会同步。</li>
      </ul>
      <p class="small-note">科研、实习、毕业设计、课表与逐节课程安排已对照 Ren'Py 2.64 源码补齐；代课、点名等其余系统仍在继续迁移。</p>`;
  }
  function showAbout() {
    showModal(`<div class="label">ABOUT</div><h2>关于本作</h2>
    <p class="muted">
    本作全名《GoGoRoll竞赛喽 本科竞赛模拟》，是一款无聊又坐牢的大学模拟游戏。<br>以防万一您想给我打钱，我的爱发电地址是<br>
    <a href="https://afdian.com/a/Fanvonlight"
       target="_blank"
       rel="noopener noreferrer">https://afdian.com/a/Fanvonlight</a>。
  </p>
    <div class="modal-actions"><button class="btn primary" onclick="GG.closeModal()">知道了</button></div>`);
  }
  function render() {
    if (screen === "title") renderTitle();
    else if (screen === "setup") renderSetup();
    else if (screen === "gaokao") renderGaokao();
    else if (screen === "mode") renderModeSetup();
    else if (screen === "ending") renderEnding();
    else if (S) {
      renderGame();
      if (S.roommateIntroPending) {
        S.roommateIntroPending = false;
        saveGame();
        showRoommateIntro();
      }
    }
    else renderTitle();
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------
  window.GG = {    newGame() {
      clearSetupDraft();
      setup = makeSetup();
      saveSetupDraft();
      window.location.href = "setup-1.html";
    },
    continueGame() { if (loadGame()) render(); },
    backTitle() {
      if (S) saveGame();
      if (setup) saveSetupDraft();
      window.location.href = "index.html";
    },
    restart() {
      clearSave();
      clearSetupDraft();
      S = null;
      setup = makeSetup();
      saveSetupDraft();
      window.location.href = "setup-1.html";
    },
    showAbout,
    closeModal,
    roommateIntroDone,
    setTab(t) { tab = t; render(); },
    saveNow() { saveGame(); if (S) log("游戏已保存。", "good"); render(); },
    openAutoWeek() { openAutoWeekModal(); },
    setAutoOption(group, value) {
      const options = AUTO_OPTIONS[group];
      if (!options || !options.some(([v]) => v === value)) return;
      autoConfig[group] = value;
      openAutoWeekModal();
    },
    setAutoDays(days) {
      const value = Number(days);
      if (!AUTO_DURATIONS.includes(value)) return;
      autoConfig.days = value;
      openAutoWeekModal();
    },
    startAutoWeek,
    stopAutoWeek() { autoStopNow(); },
    closeAutoWindow() { autoCloseWindow(); },
    attendSession, skipSession, setClassModeToday, openTimetable,
    // setup
    setName(v) { setup.name = v; saveSetupDraft(); },
    setupGender(v) { setup.gender = v; renderSetup(); },    setupForeign(v) { setup.foreign = v; renderSetup(); },
    setupNameDice, setupNameSelf,
    confirmNameDice() {
      if (!setup || setup.step !== 2) return;
      if (!setup.name || !setup.name.trim()) return;
      closeModal();
      setupNext();
    },
    setupDiceGender() {
      const r = 1 + rnd(100);
      setup.gender = r <= 48 ? "男" : r <= 95 ? "女" : "其他";
      renderSetup();
      showModal(`<div class="label">GENDER / 性别</div><h2>你的性别</h2>
        <p class="muted">你默默注视着骰子翻滚，你当然记得你的性别——<strong class="gold">${esc(setup.gender)}</strong>。</p>
        <div class="modal-actions"><button class="btn primary" onclick="GG.confirmGenderDice()">下一步</button></div>`);
    },
    confirmGenderDice() {
      if (!setup || setup.step !== 1) return;
      closeModal();
      setupNext();
    },
    setupProvince(v) {
      setup.province = v;
      if (D.GAOKAO_33_PROVINCES.includes(v)) { setup.electives = ["physics", "chemistry", "biology"]; setup.primary = "physics"; }
      else { setup.primary = "physics"; setup.electives = ["chemistry", "biology"]; }
      const cities = citiesForProvince(v);
      if (!cities.includes(setup.city)) setup.city = cities.length === 1 ? cities[0] : "";
      setup.regionStage = "city";
      renderSetup();
    },
    setupCity(v) {
      if (!setup) return;
      if (!citiesForProvince(setup.province).includes(v)) return;
      setup.city = v;
      renderSetup();
    },
    setupRegionBack() {
      if (!setup) return;
      setup.regionStage = "province";
      renderSetup();
    },
    confirmRegionDice() {
      if (!setup || setup.step !== 3 || setup.regionStage !== "city") return;
      closeModal();
      setupNext();
    },
    confirmSubjectDice() {
      if (!setup || setup.step !== 4) return;
      closeModal();
      setupNext();
    },
    confirmMajorDice() {
      if (!setup || setup.step !== 7) return;
      closeModal();
      setupNext();
    },
    setupPrimary(k) { setup.primary = k; setup.electives = setup.electives.filter(x => x !== "physics" && x !== "history").slice(0, 2); renderSetup(); },
    setupSubject(k) {
      const idx = setup.electives.indexOf(k);
      if (idx >= 0) setup.electives.splice(idx, 1);
      else {
        const max = setupMode() === "3+3" ? 3 : 2;
        if (setupMode() !== "3+3" && (k === "physics" || k === "history")) return;
        if (setup.electives.length < max) setup.electives.push(k);
      }
      renderSetup();
    },
    setupMajor(v) {
      if (!v) { setup.major = ""; renderSetup(); return; }
      if (!isMajorOk(v)) { renderSetup(); showMajorBlocked(v); return; }
      applyMajorChoice(v);
      renderSetup();
    },
    setupMajorCategory(v) {
      if (!setup) return;
      if (v && !(D.MAJOR_COLLEGES && D.MAJOR_COLLEGES[v])) return;
      setup.majorCategory = v;
      setup.majorCollege = "";
      setup.major = "";
      setup.majorStage = v ? "college" : "category";
      renderSetup();
    },
    setupMajorCollege(v) {
      if (!setup || !setup.majorCategory) return;
      const colleges = D.MAJOR_COLLEGES[setup.majorCategory] || {};
      if (!v || !colleges[v]) return;
      setup.majorCollege = v;
      setup.major = "";
      setup.majorStage = "major";
      renderSetup();
    },
    setupMajorBack() {
      if (!setup) return;
      if (setup.majorStage === "major") {
        setup.major = "";
        setup.majorStage = "college";
      } else if (setup.majorStage === "college") {
        setup.majorCollege = "";
        setup.major = "";
        setup.majorStage = "category";
      }
      renderSetup();
    },
    setupNext, setupBack, setupDice, setupDecideSubjects, setupDecideMajor,
    setupTrait(kind, key) {
      const idx = setup[kind].indexOf(key);
      if (idx >= 0) { setup[kind].splice(idx, 1); renderSetup(); return; }
      if (D.FAMILY_TRAIT_KEYS.includes(key)) {
        setup.buffs = setup.buffs.filter(k => !D.FAMILY_TRAIT_KEYS.includes(k));
        setup.debuffs = setup.debuffs.filter(k => !D.FAMILY_TRAIT_KEYS.includes(k));
      }
      setup[kind].push(key);
      renderSetup();
    },
    setupAttr(k, delta) {
      if (delta > 0) {
        const rem = attrBudget() - ATTR_KEYS.reduce((n, key) => n + setup.pstats[key], 0);
        delta = Math.min(delta, rem, 100 - setup.pstats[k]);
      } else delta = Math.max(delta, -setup.pstats[k]);
      setup.pstats[k] += delta;
      renderSetup();
    },
    setupRollAttrs() {
      ATTR_KEYS.forEach(k => setup.pstats[k] = 0);
      let rem = attrBudget();
      let guard = 0;
      while (rem > 0 && guard++ < 100000) {
        const ks = ATTR_KEYS.filter(k => setup.pstats[k] < 100);
        if (!ks.length) break;
        const k = pick(ks), step = Math.min(rem, 1 + rnd(10), 100 - setup.pstats[k]);
        setup.pstats[k] += step; rem -= step;
      }
      renderSetup();
    },
    setupResetAttrs() { ATTR_KEYS.forEach(k => setup.pstats[k] = D.ATTR_BASE); renderSetup(); },
    setupMode(k) { setup[k] = !setup[k]; if (screen === "mode") renderModeSetup(); else renderSetup(); },
    modeStart, modeBack, modeDice,
    setupMedal(key, subject) {
      const idx = setup.medals.findIndex(m => m.key === key && m.subject === subject);
      if (idx >= 0) setup.medals.splice(idx, 1);
      else setup.medals.push({ key, subject });
      renderSetup();
    },
    gaokaoAdjust, gaokaoReset, gaokaoRoll, gaokaoBack, finishGaokao,
    startGame() {
      if (!setup.name || !setup.name.trim()) return setupError("先写一个名字。");
      if (!GENDERS.includes(setup.gender)) return setupError("请选择性别。");
      if (!setup.province) return setupError("请选择生源省份。");
      const cityList = citiesForProvince(setup.province);
      if (cityList.length && !cityList.includes(setup.city)) return setupError("请选择生源城市。");
      const mode = setupMode();
      if (mode === "3+3" ? setup.electives.length !== 3 : (setup.electives.length !== 2 || !setup.primary)) return setupError("选科数量不对。");
      if (!MAJOR_LIST.includes(setup.major)) return setupError("专业不存在。");
      if (!isMajorOk(setup.major)) return setupError("你的选科不满足这个专业。");
      if (familyTraitCount([...setup.buffs, ...setup.debuffs]) > 1) return setupError("家庭关系类特质只能选择一个。");
      if (attrBudget() < 0) return setupError("特质点数已经超了，先选一些代价。");
      if (ATTR_KEYS.reduce((n, k) => n + setup.pstats[k], 0) !== attrBudget()) return setupError("属性点数还没有分完。");
      if (ATTR_KEYS.some(k => setup.pstats[k] < 0 || setup.pstats[k] > 100)) return setupError("属性需要在0到100之间。");
      beginGaokao();
    },
    // day actions
    goClass, openStudy, studyCourse, englishStudy, rest, sport, social, explore, prepAction, clubAction, joinClubPrompt, joinClub, clubFairJoin, clubFairSkip, secondClassAction, doSecondActivity, endDay,
    jobSearch, internshipAction, thesisAction, romanceAction, chooseRomance, phoneRomanceChat, openRomancePicker,
    talkToPerson,
    eventChoice(i) { if (!pendingEvent) return; const ev = pendingEvent; pendingEvent = null; if (ev.choices[i] && ev.choices[i][1]) ev.choices[i][1](); closeModal(); if (S) { saveGame(); render(); } },
    // competitions
    signupComp, runCompetition,
    // phone
    openPhone, stockBuy, stockSell, loanBorrow, loanRepay, buyItem, installApp,
    phoneWords, phoneChat, phoneVideo, phoneBrowse, phoneDelivery, phoneOJ, phoneForum,
    phonePeTask, onlinePoliticsWatch, onlinePoliticsQuiz,
    g2048Move, g2048New, snakeSetDir, snakeToggle, snakeNew,
    // semester
    nextSemester, graduate
  };
  // These are used by the public API wrappers and modal handlers.
  window.GG.goClass = goClass;
  window.addEventListener("keydown", function (e) {
    if (!phoneApp || !S) return;
    const tag = (e.target && e.target.tagName || "").toLowerCase();
    if (["input", "textarea", "select"].includes(tag)) return;
    const dir = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", a: "left", d: "right", w: "up", s: "down", A: "left", D: "right", W: "up", S: "down" }[e.key];
    if (!dir) return;
    if (phoneApp === "2048") { e.preventDefault(); g2048Move(dir); }
    else if (phoneApp === "snake") { e.preventDefault(); snakeSetDir(dir); }
  });
  // Initial render: multi-page setup or index/title/game.
  const setupPageStep = Number(window.__SETUP_STEP_NUM || 0);
  const params = new URLSearchParams(window.location.search);
  if (setupPageStep) {
    setup = loadSetupDraft() || makeSetup();
    setup.step = setupPageStep;
    screen = "setup";
    render();
  } else if (params.get("play") === "1") {
    if (!loadGame()) screen = "title";
    if (window.history && history.replaceState) window.history.replaceState(null, "", window.location.pathname + window.location.hash);
    render();
  } else {
    render();
  }
})();
