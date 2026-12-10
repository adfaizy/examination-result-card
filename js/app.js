(() => {
  const STORAGE_KEY = "sips-resultcard-extras-v1";
  const CLASS_KEY = "sips-resultcard-class-v1";
  const VIEW_KEY = "sips-resultcard-view-v1";
  const PHOTO_EXTS = ["jpg", "jpeg", "png", "webp", "gif", "bmp", "jfif", "tif", "tiff", "avif", "heic", "heif", "svg", "ico", "dib"];

  const state = {
    school: null,
    subjects: [],
    students: [],
    grading: [],
    selectedRoll: null,
    resultCardDir: null,
    tabulationDir: null,
    projectDir: null,
    photosDir: null,
    classes: [],
    selectedClass: localStorage.getItem(CLASS_KEY) || "",
    viewMode: localStorage.getItem(VIEW_KEY) === "tabulation" ? "tabulation" : "card",
  };

  const el = {
    list: document.getElementById("studentList"),
    cardHost: document.getElementById("cardHost"),
    printRoot: document.getElementById("printRoot"),
    mobilePick: document.getElementById("mobilePick"),
    btnPrevStudent: document.getElementById("btnPrevStudent"),
    btnNextStudent: document.getElementById("btnNextStudent"),
    excelFile: document.getElementById("excelFile"),
    photoFile: document.getElementById("photoFile"),
    cameraFile: document.getElementById("cameraFile"),
    editModal: document.getElementById("editModal"),
    editName: document.getElementById("editName"),
    editFather: document.getElementById("editFather"),
    editDob: document.getElementById("editDob"),
    editPhotoPreview: document.getElementById("editPhotoPreview"),
    editPhotoPh: document.getElementById("editPhotoPh"),
    cameraModal: document.getElementById("cameraModal"),
    cameraVideo: document.getElementById("cameraVideo"),
    cameraCanvas: document.getElementById("cameraCanvas"),
    cameraShot: document.getElementById("cameraShot"),
    cameraHint: document.getElementById("cameraHint"),
    btnSnapCamera: document.getElementById("btnSnapCamera"),
    btnRetakeCamera: document.getElementById("btnRetakeCamera"),
    btnUseCamera: document.getElementById("btnUseCamera"),
  };

  let cameraStream = null;
  let cameraBlob = null;

  function loadExtras() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function saveExtras(extras) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(extras));
  }

  function nameKey(name) {
    return String(name || "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function extrasKey(student) {
    const roll = student && typeof student === "object" ? student.roll : student;
    const name = student && typeof student === "object" ? nameKey(student.name) : "";
    const cls = classFolderName();
    return name ? `${cls}::${roll}::${name}` : `${cls}::${roll}`;
  }

  function extrasFor(student) {
    const extras = loadExtras();
    if (student && typeof student === "object") {
      const named = extras[extrasKey(student)];
      if (named) return named;
      const classRoll = extras[`${classFolderName()}::${student.roll}`];
      if (classRoll && nameKey(classRoll.studentName || "") === nameKey(student.name)) return classRoll;
      return {};
    }
    return extras[`${classFolderName()}::${student}`] || {};
  }

  function mergeStudent(student) {
    const extra = extrasFor(student);
    const extraFather =
      extra.studentName && nameKey(extra.studentName) !== nameKey(student.name) ? "" : extra.fatherName;
    const fromFile = extra.photoFile ? extra.photoFile : "";
    return {
      ...student,
      fatherName: extraFather || student.fatherName || "",
      admissionNo: extra.admissionNo || student.admissionNo || "",
      photo: extra.photo || student.photo || fromFile || "",
    };
  }

  function photoExtFromFile(file) {
    const fromName = (String(file.name || "").split(".").pop() || "").toLowerCase();
    if (PHOTO_EXTS.includes(fromName)) return fromName === "jpeg" ? "jpg" : fromName;
    const map = {
      "image/jpeg": "jpg",
      "image/jpg": "jpg",
      "image/pjpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "image/bmp": "bmp",
      "image/x-ms-bmp": "bmp",
      "image/tiff": "tif",
      "image/avif": "avif",
      "image/heic": "heic",
      "image/heif": "heif",
      "image/svg+xml": "svg",
      "image/x-icon": "ico",
      "image/vnd.microsoft.icon": "ico",
    };
    return map[file.type] || "jpg";
  }

  function isImageFile(file) {
    if (!file) return false;
    if (file.type && file.type.startsWith("image/")) return true;
    const ext = (String(file.name || "").split(".").pop() || "").toLowerCase();
    return PHOTO_EXTS.includes(ext);
  }

  function photoRelPath(roll, ext) {
    return `photos/${classFolderName()}/${roll}.${ext}`;
  }

  function revokeIfBlob(url) {
    if (url && String(url).startsWith("blob:")) URL.revokeObjectURL(url);
  }

  function initials(name) {
    return String(name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase();
  }

  function ordinal(n) {
    const num = Number(n);
    if (!num) return "—";
    const v = num % 100;
    if (v >= 11 && v <= 13) return `${num}th`;
    const map = { 1: "st", 2: "nd", 3: "rd" };
    return `${num}${map[num % 10] || "th"}`;
  }

  // A student passes only when every subject reaches the pass mark.
  const PASS_MARK = 33;

  function failedSubjects(student) {
    return (student.marks || []).filter((m) => {
      const total = Number(m.total);
      const obtained = Number(m.obtained);
      if (!(total > 0) || !Number.isFinite(obtained)) return false;
      return (obtained / total) * 100 < PASS_MARK;
    });
  }

  function computeResult(student) {
    if (failedSubjects(student).length) return "FAIL";
    const pct = Number(student.percentage);
    if (Number.isFinite(pct) && pct < PASS_MARK) return "FAIL";
    return "PASS";
  }

  function subjectGrade(pct) {
    if (pct >= 91) return "A+";
    if (pct >= 81) return "A";
    if (pct >= 71) return "B+";
    if (pct >= 61) return "B";
    if (pct >= 51) return "C";
    if (pct >= 41) return "D";
    if (pct >= 33) return "E";
    return "F";
  }

  function gradeClass(grade) {
    const g = String(grade || "").replace("+", "p").toLowerCase();
    return `g-${g || "f"}`;
  }

  function remarks(student) {
    if (String(student.result).toUpperCase() === "FAIL") {
      return "Must work harder. Extra attention and regular study are required.";
    }
    const pct = Number(student.percentage) || 0;
    if (pct >= 91) return "Outstanding performance. Keep it up!";
    if (pct >= 81) return "Excellent, Well Done.";
    if (pct >= 71) return "Very Good. Keep improving.";
    if (pct >= 61) return "Good. A little more effort will help.";
    if (pct >= 51) return "Satisfactory. Work Hard!";
    if (pct >= 33) return "Work Hard! Need more practice.";
    return "Must work harder.";
  }

  function formatPct(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return "0%";
    return `${v % 1 === 0 ? v : v.toFixed(2)}%`;
  }

  function formatDob(value) {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function cellStr(v) {
    if (v == null || v === "") return "";
    return String(v).replace(/\s+/g, " ").trim();
  }

  function cellNum(v) {
    if (v == null || v === "") return 0;
    if (typeof v === "number") return v;
    const n = Number(String(v).replace(/%/g, "").trim());
    return Number.isFinite(n) ? n : 0;
  }

  function selectedStudent() {
    return state.students.find((s) => s.roll === state.selectedRoll) || state.students[0] || null;
  }

  function filteredStudents() {
    return state.students;
  }

  function assignPositions(students) {
    const ranked = [...students].sort((a, b) => {
      const byPct = Number(b.percentage || 0) - Number(a.percentage || 0);
      if (byPct) return byPct;
      const byMarks = Number(b.obtained || 0) - Number(a.obtained || 0);
      if (byMarks) return byMarks;
      return Number(a.roll || 0) - Number(b.roll || 0);
    });
    let place = 0;
    let lastKey = null;
    ranked.forEach((student) => {
      const key = `${Number(student.percentage || 0)}|${Number(student.obtained || 0)}`;
      if (key !== lastKey) {
        place += 1;
        lastKey = key;
      }
      student.position = place;
    });
    return students;
  }

  function printBlockReason(student) {
    if (!student) return "No student selected.";
    const obtained = Number(student.obtained);
    const total = Number(student.total);
    if (!Number.isFinite(obtained)) {
      return `Roll ${student.roll}: obtained marks are invalid.`;
    }
    if (obtained < 0) {
      return `Roll ${student.roll}: obtained marks (${obtained}) are less than zero.`;
    }
    if (Number.isFinite(total) && total > 0 && obtained > total) {
      return `Roll ${student.roll}: obtained marks (${obtained}) are greater than total (${total}).`;
    }
    for (const m of student.marks || []) {
      const o = Number(m.obtained);
      const t = Number(m.total);
      const sub = m.subject || "Subject";
      if (!Number.isFinite(o)) {
        return `Roll ${student.roll}: invalid marks in ${sub}.`;
      }
      if (o < 0) {
        return `Roll ${student.roll}: ${sub} marks (${o}) are less than zero.`;
      }
      if (Number.isFinite(t) && t > 0 && o > t) {
        return `Roll ${student.roll}: ${sub} marks (${o}) are greater than total (${t}).`;
      }
    }
    return "";
  }

  function isPrintBlocked(student) {
    return Boolean(printBlockReason(student));
  }

  function printableStudents(list) {
    return (list || []).filter((s) => !isPrintBlocked(s));
  }

  function renderStats() {
    assignPositions(state.students);
    const pass = state.students.filter((s) => String(s.result).toUpperCase() === "PASS").length;
    const fail = state.students.length - pass;
    document.getElementById("statTotal").textContent = state.students.length;
    document.getElementById("statPass").textContent = pass;
    document.getElementById("statFail").textContent = fail;
    let schoolTotal = 0;
    let schoolPass = 0;
    (state.classes || []).forEach((cls) => {
      (cls.students || []).forEach((s) => {
        schoolTotal += 1;
        if (String(s.result).toUpperCase() === "PASS") schoolPass += 1;
      });
    });
    if (!schoolTotal && state.students.length) {
      schoolTotal = state.students.length;
      schoolPass = pass;
    }
    const schoolFail = schoolTotal - schoolPass;
    const schoolTotalEl = document.getElementById("schoolTotal");
    const schoolPassEl = document.getElementById("schoolPass");
    const schoolFailEl = document.getElementById("schoolFail");
    if (schoolTotalEl) schoolTotalEl.textContent = schoolTotal;
    if (schoolPassEl) schoolPassEl.textContent = schoolPass;
    if (schoolFailEl) schoolFailEl.textContent = schoolFail;
  }

  function renderList() {
    const rows = filteredStudents();
    if (el.list) {
      el.list.innerHTML = rows
        .map((s) => {
          const active = s.roll === state.selectedRoll ? "active" : "";
          const status = String(s.result).toUpperCase() === "PASS" ? "pass" : "fail";
          const blocked = isPrintBlocked(s);
          return `
          <div class="student-item ${active}${blocked ? " blocked" : ""}" data-roll="${s.roll}" title="${blocked ? escapeHtml(printBlockReason(s)) : ""}">
            <span class="roll-badge">${s.roll}</span>
            <span>
              <span class="name">${escapeHtml(s.name)}</span>
              <span class="meta">${ordinal(s.position)} · ${formatPct(s.percentage)}</span>
            </span>
            <span class="chips">
              <span class="chip grade">${escapeHtml(s.grade || "—")}</span>
              <span class="chip ${status}">${escapeHtml(s.result || "")}</span>
              ${
                blocked
                  ? `<span class="chip blocked">Blocked</span>`
                  : `<button class="chip print-mini" type="button" data-print-roll="${s.roll}">Print</button>`
              }
            </span>
          </div>`;
        })
        .join("");
    }

    if (el.mobilePick) {
      el.mobilePick.innerHTML = state.students
        .map(
          (s) =>
            `<option value="${s.roll}" ${s.roll === state.selectedRoll ? "selected" : ""}>${s.roll}. ${escapeHtml(s.name)}</option>`
        )
        .join("");
    }
  }

  function escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function splitClass(className) {
    const parts = String(className || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length < 2) {
      return { name: parts[0] || "", section: "" };
    }
    return { name: parts.slice(0, -1).join(" "), section: parts[parts.length - 1] };
  }

  function sessionYear(school) {
    const raw = `${school.examCurrent || ""} ${school.session || (window.RESULT_DATA && window.RESULT_DATA.session) || ""}`;
    const range = raw.match(/(20\d{2})\s*[-–\/]\s*(20\d{2})/);
    if (range) return `${range[1]}-${range[2]}`;
    const year = raw.match(/20\d{2}/);
    if (year) {
      const start = Number(year[0]);
      return `${start}-${start + 1}`;
    }
    return "2025-2026";
  }

  function cardHTML(student) {
    const school = state.school;
    const cls = splitClass(school.className);
    const photo = student.photo
      ? `<img src="${student.photo}" alt="Photograph of ${escapeHtml(student.name)}" />`
      : `<div class="photo-placeholder"><span class="initials">${escapeHtml(initials(student.name))}</span><small>Add student photo</small></div>`;
    const father = student.fatherName
      ? escapeHtml(student.fatherName)
      : `<span class="empty">—</span>`;
    const admission = student.admissionNo
      ? escapeHtml(student.admissionNo)
      : `<span class="empty">—</span>`;
    const statusClass = String(student.result).toUpperCase() === "PASS" ? "pass" : "fail";

    const markRows = student.marks
      .map((m, i) => {
        const pct = m.total ? (m.obtained / m.total) * 100 : 0;
        const g = subjectGrade(pct);
        const bad =
          !Number.isFinite(Number(m.obtained)) ||
          Number(m.obtained) < 0 ||
          (Number(m.total) > 0 && Number(m.obtained) > Number(m.total));
        const failedSubject = Number(m.total) > 0 && pct < PASS_MARK;
        const rowClass = [bad ? "mark-bad" : "", failedSubject ? "mark-fail" : ""]
          .filter(Boolean)
          .join(" ");
        return `<tr class="${rowClass}">
          <td>${i + 1}</td>
          <td class="sub">${escapeHtml(m.subject)}</td>
          <td>${m.total}</td>
          <td>${m.obtained}</td>
          <td>${formatPct(pct)}</td>
          <td class="${gradeClass(g)}">${g}</td>
        </tr>`;
      })
      .join("");

    const failed = failedSubjects(student);
    const failNote = failed.length
      ? `<p class="fail-note">Failed in ${failed
          .map(
            (m) =>
              `${escapeHtml(m.subject)} (${formatPct(m.total ? (m.obtained / m.total) * 100 : 0)})`
          )
          .join(", ")}</p>`
      : "";

    const gradeLine = (state.grading || [])
      .map(
        (g) =>
          `<span class="grade-item"><small>${escapeHtml(g.range)}</small><b>${escapeHtml(g.grade)}</b></span>`
      )
      .join("");

    const subjectCount = (student.marks || []).length;
    const marksDensity = densityClassForCount(subjectCount);

    return `
      <article class="result-card ${marksDensity}" data-roll="${student.roll}" data-subjects="${subjectCount}">
        <svg class="ornament tl" viewBox="0 0 80 80"><path fill="none" stroke="currentColor" stroke-width="2.2" d="M8 72 V18 Q8 8 18 8 H72"/><path fill="none" stroke="currentColor" stroke-width="1.2" d="M16 72 V24 Q16 16 24 16 H72"/><circle cx="18" cy="18" r="2.4" fill="currentColor"/><path fill="currentColor" d="M28 12c6 0 10 6 10 6s4-6 10-6c-2 8-10 11-10 11S30 20 28 12z"/></svg>
        <svg class="ornament tr" viewBox="0 0 80 80"><path fill="none" stroke="currentColor" stroke-width="2.2" d="M8 72 V18 Q8 8 18 8 H72"/><path fill="none" stroke="currentColor" stroke-width="1.2" d="M16 72 V24 Q16 16 24 16 H72"/><circle cx="18" cy="18" r="2.4" fill="currentColor"/><path fill="currentColor" d="M28 12c6 0 10 6 10 6s4-6 10-6c-2 8-10 11-10 11S30 20 28 12z"/></svg>
        <svg class="ornament bl" viewBox="0 0 80 80"><path fill="none" stroke="currentColor" stroke-width="2.2" d="M8 72 V18 Q8 8 18 8 H72"/><path fill="none" stroke="currentColor" stroke-width="1.2" d="M16 72 V24 Q16 16 24 16 H72"/><circle cx="18" cy="18" r="2.4" fill="currentColor"/><path fill="currentColor" d="M28 12c6 0 10 6 10 6s4-6 10-6c-2 8-10 11-10 11S30 20 28 12z"/></svg>
        <svg class="ornament br" viewBox="0 0 80 80"><path fill="none" stroke="currentColor" stroke-width="2.2" d="M8 72 V18 Q8 8 18 8 H72"/><path fill="none" stroke="currentColor" stroke-width="1.2" d="M16 72 V24 Q16 16 24 16 H72"/><circle cx="18" cy="18" r="2.4" fill="currentColor"/><path fill="currentColor" d="M28 12c6 0 10 6 10 6s4-6 10-6c-2 8-10 11-10 11S30 20 28 12z"/></svg>
        <div class="card-inner">
          <header class="card-head">
            <div class="logo-wrap">
              <img src="${(window.CARD_IMAGES && window.CARD_IMAGES.logo) || "assets/school-logo.png"}" alt="School logo" />
            </div>
            <div class="school-block">
              <p class="kicker">Unity · Faith · Discipline</p>
              <h2>${escapeHtml(school.name)}</h2>
              <p class="exam">${escapeHtml(school.examCurrent)}</p>
              <div class="badge">Consolidated Result Statement</div>
              <p class="class-meta">
                <span>${escapeHtml(cls.section ? `${cls.name}-${cls.section}` : (cls.name || school.className))}</span>
              </p>
            </div>
            <div class="photo-frame" data-photo-roll="${student.roll}" title="Click to add student photo">
              ${photo}
              <div class="photo-caption">STUDENT PHOTO</div>
            </div>
          </header>
          <div class="gold-rule"></div>
          <div class="info-grid">
            <div class="info-row"><span class="lbl">Student Name</span><span class="val">${escapeHtml(student.name)}</span></div>
            <div class="info-row"><span class="lbl">Roll No.</span><span class="val">${student.roll}</span></div>
            <div class="info-row"><span class="lbl">Father’s Name</span><span class="val ${student.fatherName ? "" : "empty"}">${father}</span></div>
            <div class="info-row"><span class="lbl">Class Strength</span><span class="val">${school.totalStudents || state.students.length}</span></div>
            <div class="info-row"><span class="lbl">Admission No</span><span class="val ${student.admissionNo ? "" : "empty"}">${admission}</span></div>
            <div class="info-row"><span class="lbl">Session</span><span class="val">${escapeHtml(sessionYear(school))}</span></div>
          </div>
          <div class="marks-zone">
            <h3 class="section-title">Statement of Marks</h3>
            <table class="marks">
              <thead>
                <tr>
                  <th>Sr.</th>
                  <th>Subject</th>
                  <th>Total</th>
                  <th>Obtained</th>
                  <th>%</th>
                  <th>Grade</th>
                </tr>
              </thead>
              <tbody>${markRows}</tbody>
              <tfoot>
                <tr>
                  <td colspan="2">TOTAL</td>
                  <td>${student.total}</td>
                  <td>${student.obtained}</td>
                  <td>${formatPct(student.percentage)}</td>
                  <td class="${gradeClass(student.grade)}">${escapeHtml(student.grade)}</td>
                </tr>
              </tfoot>
            </table>
            ${failNote}
            <div class="summary">
              <div class="box"><span>Obtained</span><b>${student.obtained} / ${student.total}</b></div>
              <div class="box"><span>Percentage</span><b>${formatPct(student.percentage)}</b></div>
              <div class="box"><span>Grade</span><b>${escapeHtml(student.grade)}</b></div>
              <div class="box"><span>Position</span><b>${ordinal(student.position)}</b></div>
              <div class="box ${statusClass}"><span>Status</span><b>${escapeHtml(student.result)}</b></div>
            </div>
          </div>
          <div class="lower">
            <div class="panel panel-grades">
              <h3>Grading Scale</h3>
              <div class="grade-line">${gradeLine}</div>
            </div>
            <div class="panel panel-remarks">
              <h3>Teacher Remarks</h3>
              <div class="remarks">${escapeHtml(remarks(student))}</div>
            </div>
          </div>
          <div class="signs">
            <div class="sign">
              <div class="sign-space" aria-hidden="true"></div>
              <div class="line"></div>
              <div class="who">${escapeHtml(school.teacher)}</div>
              <div class="role">${escapeHtml(school.teacherTitle)}</div>
            </div>
            <div class="sign sign-principal">
              <div class="sign-space">
                <img class="sign-img" src="${(window.CARD_IMAGES && window.CARD_IMAGES.principalSign) || "assets/principal-sign.png"}" alt="Principal signature" />
              </div>
              <div class="line"></div>
              <div class="who">${escapeHtml(school.principal)}</div>
              <div class="role">${escapeHtml(school.principalTitle)}</div>
            </div>
            <img class="seal" src="${(window.CARD_IMAGES && window.CARD_IMAGES.seal) || "assets/school-seal.png"}" alt="Principal office seal" />
          </div>
        </div>
      </article>`;
  }


  function navList() {
    const rows = filteredStudents();
    return rows.length ? rows : state.students;
  }

  function stepStudent(dir) {
    const list = navList();
    if (!list.length) return;
    const idx = list.findIndex((s) => s.roll === state.selectedRoll);
    const next = list[(idx < 0 ? 0 : idx + dir + list.length) % list.length];
    if (next) selectRoll(next.roll);
  }

  function syncNavButtons() {
    const list = navList();
    const one = list.length <= 1;
    if (el.btnPrevStudent) el.btnPrevStudent.disabled = one;
    if (el.btnNextStudent) el.btnNextStudent.disabled = one;
  }

  function rankedStudentsList() {
    assignPositions(state.students);
    return [...state.students].sort((a, b) => {
      const byPos = Number(a.position || 0) - Number(b.position || 0);
      if (byPos) return byPos;
      const byPct = Number(b.percentage || 0) - Number(a.percentage || 0);
      if (byPct) return byPct;
      const byMarks = Number(b.obtained || 0) - Number(a.obtained || 0);
      if (byMarks) return byMarks;
      return Number(a.roll || 0) - Number(b.roll || 0);
    });
  }

  function syncViewChrome() {
    const isTab = state.viewMode === "tabulation";
    document.body.classList.toggle("view-tabulation", isTab);
    document.body.classList.toggle("view-card", !isTab);
    const btnCard = document.getElementById("btnViewCard");
    const btnTab = document.getElementById("btnViewTabulation");
    if (btnCard) btnCard.classList.toggle("active", !isTab);
    if (btnTab) btnTab.classList.toggle("active", isTab);
    const nav = document.getElementById("studentNav");
    if (nav) nav.hidden = isTab;
    const btnPrint = document.getElementById("btnPrint");
    const btnPrintAll = document.getElementById("btnPrintAll");
    const btnPrintTab = document.getElementById("btnPrintTabulation");
    if (btnPrint) btnPrint.hidden = isTab;
    if (btnPrintAll) btnPrintAll.hidden = isTab;
    if (btnPrintTab) btnPrintTab.hidden = !isTab;
  }

  function setViewMode(mode) {
    state.viewMode = mode === "tabulation" ? "tabulation" : "card";
    localStorage.setItem(VIEW_KEY, state.viewMode);
    syncViewChrome();
    renderAll();
  }

  function tabulationHTML() {
    const school = state.school || {};
    const subjects = state.subjects || [];
    const students = rankedStudentsList().map(mergeStudent);
    const cls = splitClass(school.className || state.selectedClass || "Class");
    const classLabel = cls.section ? `${cls.name}-${cls.section}` : cls.name || school.className || "Class";
    const passCount = students.filter((s) => String(s.result || "").toUpperCase() === "PASS").length;
    const failCount = students.filter((s) => String(s.result || "").toUpperCase() === "FAIL").length;
    const subjectHeads = subjects
      .map((s) => `<th class="sub-col">${escapeHtml(s.name)}${s.total ? `<small>/${s.total}</small>` : ""}</th>`)
      .join("");

    const rows = students
      .map((s) => {
        const markCells = subjects
          .map((sub) => {
            const hit = (s.marks || []).find((m) => subjectKey(m.subject) === subjectKey(sub.name));
            const val = hit ? hit.obtained : "—";
            return `<td>${val}</td>`;
          })
          .join("");
        const status = String(s.result || "").toUpperCase();
        return `
          <tr class="${status === "FAIL" ? "row-fail" : ""}">
            <td class="pos">${ordinal(s.position)}</td>
            <td class="roll">${s.roll}</td>
            <td class="name">${escapeHtml(s.name)}</td>
            <td class="father">${escapeHtml(s.fatherName || "—")}</td>
            ${markCells}
            <td class="num">${s.obtained}</td>
            <td class="num">${s.total}</td>
            <td class="num">${formatPct(s.percentage)}</td>
            <td class="grade">${escapeHtml(s.grade || "—")}</td>
            <td class="result ${status === "PASS" ? "pass" : "fail"}">${escapeHtml(s.result || "—")}</td>
          </tr>`;
      })
      .join("");

    return `
      <section class="tabulation-sheet" id="tabulationSheet">
        <header class="tab-head">
          <img class="tab-logo" src="${(window.CARD_IMAGES && window.CARD_IMAGES.logo) || "assets/school-logo.png"}" alt="" />
          <div class="tab-titles">
            <h1>${escapeHtml(school.name || "GOVT. HIGH SCHOOL ARRIYAN")}</h1>
            <p class="tab-exam">${escapeHtml(school.examCurrent || "")}</p>
            <h2>Class Tabulation Sheet</h2>
            <p class="tab-meta">
              <span>Class: <b>${escapeHtml(classLabel)}</b></span>
              <span>Session: <b>${escapeHtml(sessionYear(school))}</b></span>
              <span>Students: <b>${students.length}</b></span>
              <span>Pass: <b>${passCount}</b></span>
              <span>Fail: <b>${failCount}</b></span>
              <span>Teacher: <b>${escapeHtml(school.teacher || "—")}</b></span>
            </p>
          </div>
        </header>
        <div class="tab-table-wrap">
          <table class="tabulation">
            <thead>
              <tr>
                <th>Pos</th>
                <th>Roll</th>
                <th class="name">Student Name</th>
                <th class="father">Father’s Name</th>
                ${subjectHeads}
                <th>Obt.</th>
                <th>Total</th>
                <th>%</th>
                <th>Grade</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              ${rows || `<tr><td colspan="${8 + subjects.length}" class="empty-row">No students in this class.</td></tr>`}
            </tbody>
          </table>
        </div>
        <p class="tab-note">Students are listed by position (highest marks first). Tied marks share the same position.</p>
      </section>`;
  }

  function renderTabulation() {
    syncNavButtons();
    if (!state.students.length) {
      el.cardHost.innerHTML = `
        <div class="empty-state">
          <img src="assets/school-logo.png" alt="" />
          <h2>No class data</h2>
          <p>Import <b>import-workbook.xlsx</b> to build the tabulation sheet.</p>
        </div>`;
      return;
    }
    el.cardHost.innerHTML = tabulationHTML();
    fitTabulationToWindow();
    el.cardHost.querySelectorAll("img").forEach((img) => {
      if (!img.complete) img.addEventListener("load", fitTabulationToWindow, { once: true });
    });
  }

  const DENSITY_STEPS = ["", "marks-dense-sm", "marks-dense-md", "marks-dense-lg", "marks-dense-xl"];

  function densityClassForCount(subjectCount) {
    if (subjectCount >= 15) return "marks-dense-xl";
    if (subjectCount >= 12) return "marks-dense-lg";
    if (subjectCount >= 9) return "marks-dense-md";
    if (subjectCount >= 7) return "marks-dense-sm";
    return "";
  }

  function equalizeCardLayout(root) {
    const card = root?.querySelector?.(".result-card") || root;
    if (!card || !card.classList?.contains("result-card")) return;
    const inner = card.querySelector(".card-inner");
    if (!inner) return;

    const fits = () => {
      const limit = inner.clientHeight || 0;
      if (!limit) return true;
      const overflow = inner.scrollHeight - limit > 1.5;
      const seal = card.querySelector(".seal");
      const borderPad = 5.5; // mm visual inset of decorative frame
      if (seal) {
        const cardRect = card.getBoundingClientRect();
        const sealRect = seal.getBoundingClientRect();
        const pxPerMm = cardRect.height / 297;
        const bottomLimit = cardRect.bottom - borderPad * pxPerMm;
        if (sealRect.bottom > bottomLimit + 1) return false;
      }
      return !overflow;
    };

    let step = DENSITY_STEPS.indexOf(
      DENSITY_STEPS.find((c) => c && card.classList.contains(c)) || ""
    );
    if (step < 0) step = 0;

    let guard = 0;
    while (!fits() && step < DENSITY_STEPS.length - 1 && guard < 6) {
      if (DENSITY_STEPS[step]) card.classList.remove(DENSITY_STEPS[step]);
      step += 1;
      card.classList.add(DENSITY_STEPS[step]);
      guard += 1;
    }
  }

  function renderCard() {
    const student = selectedStudent();
    syncNavButtons();
    if (!student) {
      el.cardHost.innerHTML = `
        <div class="empty-state">
          <img src="assets/school-logo.png" alt="" />
          <h2>No student data</h2>
          <p>Import <b>import-workbook.xlsx</b>. The Source sheet has class teachers, subjects and totals. Each other sheet is one class.</p>
        </div>`;
      fitPreviewCard();
      return;
    }
    const blockReason = printBlockReason(student);
    const blockBanner = blockReason
      ? `<div class="print-block-banner no-print">${escapeHtml(blockReason)} — result card will not print.</div>`
      : "";
    el.cardHost.innerHTML = `${blockBanner}<div class="card-stage"><div class="card-stage-inner">${cardHTML(student)}</div></div>`;
    equalizeCardLayout(el.cardHost);
    fitPreviewCard();
    el.cardHost.querySelectorAll("img").forEach((img) => {
      if (!img.complete) {
        img.addEventListener(
          "load",
          () => {
            equalizeCardLayout(el.cardHost);
            fitPreviewCard();
          },
          { once: true }
        );
      }
    });
  }

  function fitPreviewCard() {
    const host = el.cardHost;
    if (!host) return;
    const stage = host.querySelector(".card-stage");
    const inner = host.querySelector(".card-stage-inner");
    const card = host.querySelector(".result-card");
    if (!stage || !inner || !card) {
      host.style.removeProperty("--card-scale");
      return;
    }
    const pad = 16;
    const avail = Math.max(0, (host.clientWidth || host.parentElement?.clientWidth || window.innerWidth) - pad);
    const cardW = card.offsetWidth || inner.offsetWidth || Math.round((210 * 96) / 25.4);
    const scale = Math.min(1, avail / cardW);
    host.style.setProperty("--card-scale", String(Number.isFinite(scale) && scale > 0 ? scale : 1));
  }

  function fitTabulationToWindow() {
    const host = el.cardHost;
    if (!host || state.viewMode !== "tabulation") return;
    const sheet = host.querySelector(".tabulation-sheet");
    if (!sheet) return;

    sheet.style.transform = "none";
    sheet.style.width = "100%";
    sheet.style.maxWidth = "100%";

    const table = sheet.querySelector("table.tabulation");
    const cols = table ? table.querySelectorAll("thead th").length : 8;
    let size = 12;
    if (cols > 18) size = 7.5;
    else if (cols > 14) size = 8.5;
    else if (cols > 11) size = 9.5;
    else if (cols > 8) size = 10.5;
    if (table) {
      table.style.fontSize = `${size}px`;
      table.style.width = "100%";
      table.style.minWidth = "0";
      table.style.tableLayout = "auto";
      table.querySelectorAll("th.name, th.father, td.name, td.father").forEach((cell) => {
        cell.style.whiteSpace = "nowrap";
        cell.style.width = "1%";
        cell.style.minWidth = "max-content";
        cell.style.maxWidth = "none";
        cell.style.overflow = "visible";
        cell.style.textOverflow = "clip";
      });
    }

    const canvas = host.closest(".canvas") || host.parentElement;
    const availW = Math.max(240, (canvas?.clientWidth || host.clientWidth || window.innerWidth) - 20);
    const naturalW = Math.max(sheet.scrollWidth, sheet.offsetWidth);
    let scale = naturalW > 0 ? Math.min(1, availW / naturalW) : 1;
    if (!Number.isFinite(scale) || scale <= 0) scale = 1;

    if (scale < 0.999) {
      sheet.style.transformOrigin = "top left";
      sheet.style.transform = `scale(${scale})`;
      sheet.style.width = `${100 / scale}%`;
      host.style.minHeight = `${Math.ceil(sheet.offsetHeight * scale) + 8}px`;
    } else {
      sheet.style.transform = "none";
      sheet.style.width = "100%";
      host.style.minHeight = "";
    }
  }

  function fitWorkspace() {
    if (state.viewMode === "tabulation") fitTabulationToWindow();
    else fitPreviewCard();
  }

  function renderAll() {
    syncViewChrome();
    renderStats();
    renderList();
    if (state.viewMode === "tabulation") renderTabulation();
    else renderCard();
  }

  function selectRoll(roll) {
    state.selectedRoll = Number(roll);
    renderAll();
  }

  function openEditor() {
    const student = selectedStudent();
    if (!student) return;
    el.editName.value = student.name;
    el.editFather.value = student.fatherName || "";
    el.editDob.value = student.admissionNo || "";
    if (student.photo) {
      el.editPhotoPreview.src = student.photo;
      el.editPhotoPreview.hidden = false;
      el.editPhotoPh.hidden = true;
    } else {
      showEditorNoPhoto(student);
    }
    el.editModal.classList.add("open");
  }

  function closeEditor() {
    el.editModal.classList.remove("open");
  }

  function stopCameraStream() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    if (el.cameraVideo) el.cameraVideo.srcObject = null;
  }

  function resetCameraUi(live) {
    cameraBlob = null;
    if (el.cameraShot) {
      if (el.cameraShot.src && el.cameraShot.src.startsWith("blob:")) URL.revokeObjectURL(el.cameraShot.src);
      el.cameraShot.removeAttribute("src");
      el.cameraShot.hidden = true;
    }
    if (el.cameraVideo) el.cameraVideo.hidden = !live;
    if (el.btnSnapCamera) el.btnSnapCamera.hidden = !live;
    if (el.btnRetakeCamera) el.btnRetakeCamera.hidden = live;
    if (el.btnUseCamera) el.btnUseCamera.hidden = live;
  }

  function setCameraHint(text) {
    if (!el.cameraHint) return;
    if (!text) {
      el.cameraHint.hidden = true;
      el.cameraHint.textContent = "";
      return;
    }
    el.cameraHint.hidden = false;
    el.cameraHint.textContent = text;
  }

  async function openCamera() {
    if (!selectedStudent()) {
      alert("Select a student first.");
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (el.cameraFile) {
        el.cameraFile.click();
        return;
      }
      alert("This browser cannot open the camera. Use Chrome or Edge on localhost, or Upload photo instead.");
      return;
    }

    el.cameraModal.classList.add("open");
    resetCameraUi(true);
    setCameraHint("Starting camera…");
    stopCameraStream();

    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
      });
      el.cameraVideo.srcObject = cameraStream;
      await el.cameraVideo.play().catch(() => {});
      setCameraHint("");
    } catch (err) {
      stopCameraStream();
      el.cameraModal.classList.remove("open");
      const name = err && err.name;
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        alert("Camera permission was denied. Allow the camera for this site, or use Upload photo.");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        alert("No camera was found on this device. Use Upload photo instead.");
      } else if (el.cameraFile) {
        el.cameraFile.click();
      } else {
        alert(err?.message || "Could not open the camera.");
      }
    }
  }

  function closeCamera() {
    stopCameraStream();
    resetCameraUi(true);
    setCameraHint("Starting camera…");
    if (el.cameraModal) el.cameraModal.classList.remove("open");
  }

  function snapCamera() {
    if (!cameraStream || !el.cameraVideo || !el.cameraCanvas) return;
    const video = el.cameraVideo;
    const w = video.videoWidth || 720;
    const h = video.videoHeight || 960;
    if (!w || !h) {
      setCameraHint("Camera is not ready yet. Wait a moment, then try again.");
      return;
    }
    const canvas = el.cameraCanvas;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    // Mirror to match preview (selfie view).
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, w, h);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          alert("Could not capture the photo. Try again.");
          return;
        }
        cameraBlob = blob;
        const url = URL.createObjectURL(blob);
        if (el.cameraShot.src && el.cameraShot.src.startsWith("blob:")) URL.revokeObjectURL(el.cameraShot.src);
        el.cameraShot.src = url;
        el.cameraShot.hidden = false;
        el.cameraVideo.hidden = true;
        el.btnSnapCamera.hidden = true;
        el.btnRetakeCamera.hidden = false;
        el.btnUseCamera.hidden = false;
        setCameraHint("");
        stopCameraStream();
      },
      "image/jpeg",
      0.92
    );
  }

  async function retakeCamera() {
    resetCameraUi(true);
    setCameraHint("Starting camera…");
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
      });
      el.cameraVideo.srcObject = cameraStream;
      await el.cameraVideo.play().catch(() => {});
      setCameraHint("");
    } catch (err) {
      alert(err?.message || "Could not restart the camera.");
      closeCamera();
    }
  }

  async function useCameraPhoto() {
    if (!cameraBlob) return;
    const student = selectedStudent();
    const roll = student?.roll || "photo";
    const file = new File([cameraBlob], `${roll}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
    closeCamera();
    try {
      await applyPhoto(file);
    } catch (err) {
      if (!err || err.name !== "AbortError") alert(err?.message || "Could not save this photo.");
    }
  }

  function saveEditor() {
    const student = selectedStudent();
    if (!student) return;
    const extras = loadExtras();
    const current = extras[extrasKey(student)] || {};
    extras[extrasKey(student)] = {
      ...current,
      studentName: student.name,
      fatherName: el.editFather.value.trim(),
      admissionNo: el.editDob.value.trim(),
      photo: current.photo || student.photo || "",
    };
    saveExtras(extras);
    const idx = state.students.findIndex((s) => s.roll === student.roll);
    state.students[idx] = mergeStudent({
      ...state.students[idx],
      fatherName: extras[extrasKey(student)].fatherName,
      admissionNo: extras[extrasKey(student)].admissionNo,
    });
    closeEditor();
    renderAll();
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read photo"));
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
  }

  function resizeImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read photo"));
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const max = 520;
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.86));
        };
        img.onerror = () => reject(new Error("Invalid image"));
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function fileToDisplayUrl(file) {
    try {
      return await resizeImage(file);
    } catch {
      return fileToDataUrl(file);
    }
  }

  function imageExists(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });
  }

  async function findPhotoOnDisk(roll) {
    const extra = extrasFor(roll);
    if (extra.photoFile && (await imageExists(extra.photoFile))) return extra.photoFile;
    const probe = ["jpg", "jpeg", "png", "webp", "gif", "bmp"];
    const hits = await Promise.all(
      probe.map(async (ext) => {
        const url = photoRelPath(roll, ext);
        return (await imageExists(url)) ? url : "";
      })
    );
    return hits.find(Boolean) || "";
  }

  async function loadHandle(key) {
    try {
      const db = await openSaveDb();
      return await new Promise((resolve, reject) => {
        const q = db.transaction("handles").objectStore("handles").get(key);
        q.onsuccess = () => resolve(q.result || null);
        q.onerror = () => reject(q.error);
      });
    } catch {
      return null;
    }
  }

  async function storeHandle(key, handle) {
    const db = await openSaveDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("handles", "readwrite");
      tx.objectStore("handles").put(handle, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function ensureNamedChildFolder(root, names) {
    const current = String(root.name || "").toLowerCase();
    if (names.some((n) => n.toLowerCase() === current)) return root;
    for (const name of names) {
      try {
        return await root.getDirectoryHandle(name, { create: false });
      } catch {
        /* try next name */
      }
    }
    return root.getDirectoryHandle(names[0], { create: true });
  }

  function allClassFolderLabels() {
    return (state.classes || [])
      .map((c) => {
        const parts = splitClass(c.name || c.id || "");
        const label = parts.section ? `${parts.name}-${parts.section}` : parts.name || c.id || "";
        return safeFileName(String(label).replace(/\s+/g, "-"));
      })
      .filter(Boolean);
  }

  async function ensureClassPhotoFolder(photosRoot) {
    if (!photosRoot) return null;
    return photosRoot.getDirectoryHandle(classFolderName(), { create: true });
  }

  async function pickPhotosFolder() {
    // One project pick wires Photos + Result Card + Tabulation Sheets
    const folders = await pickSaveFolders();
    return folders?.photos || (await loadHandle("photosDir"));
  }

  async function folderIfUsable(handle, { withGesture = false } = {}) {
    if (!handle) return null;
    try {
      const perm = await handle.queryPermission({ mode: "readwrite" });
      if (perm === "granted") return handle;
      if (withGesture && perm !== "denied") {
        const next = await handle.requestPermission({ mode: "readwrite" });
        if (next === "granted") return handle;
      }
    } catch {
      return null;
    }
    return null;
  }

  async function getPhotosFolder({ prompt = false, withGesture = false } = {}) {
    if (!window.showDirectoryPicker) return null;
    let dir = await folderIfUsable(await loadHandle("photosDir"), { withGesture: withGesture || prompt });
    if (!dir) {
      const project = await folderIfUsable(state.projectDir || (await loadHandle("projectDir")), {
        withGesture: withGesture || prompt,
      });
      if (project) {
        try {
          dir = await ensureNamedChildFolder(project, ["Photos", "photos"]);
          await storeHandle("photosDir", dir);
        } catch {
          dir = null;
        }
      }
    }
    if (dir) {
      try {
        await ensureClassPhotoFolder(dir);
      } catch {
        /* ignore */
      }
      return dir;
    }
    if (prompt || withGesture) return pickPhotosFolder();
    return null;
  }

  /**
   * Create Photos / Result Card / Tabulation Sheets folders for every class
   * in the loaded workbook (not just the selected one).
   */
  async function ensureCurrentClassFoldersQuiet() {
    const names = allClassFolderLabels();
    if (!names.length) return;
    try {
      const [photos, resultCard, tabulation] = await Promise.all([
        folderIfUsable(state.photosDir || (await loadHandle("photosDir"))),
        folderIfUsable(state.resultCardDir || (await loadSaveDir())),
        folderIfUsable(state.tabulationDir || (await loadHandle("tabulationDir"))),
      ]);
      if (photos) {
        state.photosDir = photos;
        await ensureAllClassFoldersUnder(photos, names);
      }
      if (resultCard) {
        state.resultCardDir = resultCard;
        await ensureAllClassFoldersUnder(resultCard, names);
      }
      if (tabulation) {
        state.tabulationDir = tabulation;
        await ensureAllClassFoldersUnder(tabulation, names);
      }
    } catch {
      /* no permission yet */
    }
  }

  /**
   * Called from the Import Excel change handler while the click still counts
   * as a user gesture, so folder permission can be granted and the class
   * folders can then be created automatically after parsing.
   */
  async function prepareImportFolders() {
    if (!window.showDirectoryPicker) return null;
    try {
      let photos = await folderIfUsable(state.photosDir || (await loadHandle("photosDir")), {
        withGesture: true,
      });
      let resultCard = await folderIfUsable(state.resultCardDir || (await loadSaveDir()), {
        withGesture: true,
      });
      let tabulation = await folderIfUsable(state.tabulationDir || (await loadHandle("tabulationDir")), {
        withGesture: true,
      });
      const project = await folderIfUsable(state.projectDir || (await loadHandle("projectDir")), {
        withGesture: true,
      });

      if (project && (!photos || !resultCard || !tabulation)) {
        state.projectDir = project;
        if (!photos) photos = await ensureNamedChildFolder(project, ["Photos", "photos"]);
        if (!resultCard) resultCard = await ensureNamedChildFolder(project, ["Result Card", "ResultCard"]);
        if (!tabulation) {
          tabulation = await ensureNamedChildFolder(project, [
            "Tabulation Sheets",
            "TabulationSheets",
            "Tabulation",
          ]);
        }
      }

      // First run: ask once for the project folder; afterwards it is silent.
      if (!photos && !resultCard && !tabulation) {
        return await pickSaveFolders();
      }

      if (photos) {
        state.photosDir = photos;
        await storeHandle("photosDir", photos);
      }
      if (resultCard) {
        state.resultCardDir = resultCard;
        await storeSaveDir(resultCard);
      }
      if (tabulation) {
        state.tabulationDir = tabulation;
        await storeHandle("tabulationDir", tabulation);
      }
      return { photos, resultCard, tabulation };
    } catch (err) {
      if (err && (err.name === "AbortError" || isPickerGestureError(err))) return null;
      console.warn("Folder setup skipped:", err);
      return null;
    }
  }

  async function savePhotoToDisk(roll, file, photosRoot) {
    const dir = photosRoot || (await getPhotosFolder({ prompt: true, withGesture: true }));
    if (!dir) return "";
    const classDir = await ensureClassPhotoFolder(dir);
    const ext = photoExtFromFile(file);
    const fileName = `${roll}.${ext}`;
    for await (const [name, handle] of classDir.entries()) {
      if (handle.kind === "file" && new RegExp(`^${roll}\\.`, "i").test(name) && name !== fileName) {
        try {
          await classDir.removeEntry(name);
        } catch {
          /* keep going */
        }
      }
    }
    const fh = await classDir.getFileHandle(fileName, { create: true });
    const writable = await fh.createWritable();
    await writable.write(file);
    await writable.close();
    return photoRelPath(roll, ext);
  }

  async function removePhotoFromDisk(roll) {
    const dir = await getPhotosFolder({ prompt: false, withGesture: true });
    if (!dir) return false;
    let removed = false;
    try {
      const classDir = await dir.getDirectoryHandle(classFolderName(), { create: false });
      for await (const [name, handle] of classDir.entries()) {
        if (handle.kind === "file" && new RegExp(`^${roll}\\.`, "i").test(name)) {
          try {
            await classDir.removeEntry(name);
            removed = true;
          } catch {
            /* keep going */
          }
        }
      }
    } catch {
      /* folder may not exist yet */
    }
    return removed;
  }

  function clearPhotoExtras(student) {
    const extras = loadExtras();
    const cls = classFolderName();
    const roll = student.roll;
    const prefix = `${cls}::${roll}`;
    Object.keys(extras).forEach((key) => {
      if (key === prefix || key.startsWith(`${prefix}::`)) {
        extras[key] = {
          ...extras[key],
          photo: "",
          photoFile: "",
        };
      }
    });
    const key = extrasKey(student);
    extras[key] = {
      ...(extras[key] || {}),
      studentName: student.name,
      photo: "",
      photoFile: "",
      fatherName: extras[key]?.fatherName || student.fatherName || "",
      admissionNo: extras[key]?.admissionNo || student.admissionNo || "",
    };
    saveExtras(extras);
  }

  function showEditorNoPhoto(student) {
    if (el.editPhotoPreview) {
      revokeIfBlob(el.editPhotoPreview.src);
      el.editPhotoPreview.removeAttribute("src");
      el.editPhotoPreview.hidden = true;
    }
    if (el.editPhotoPh) {
      el.editPhotoPh.hidden = false;
      el.editPhotoPh.textContent = initials(student.name);
    }
  }

  async function clearPhoto() {
    const student = selectedStudent();
    if (!student) return;
    try {
      await removePhotoFromDisk(student.roll);
    } catch (err) {
      console.warn(err);
    }
    clearPhotoExtras(student);
    const idx = state.students.findIndex((s) => s.roll === student.roll);
    if (idx >= 0) {
      revokeIfBlob(state.students[idx].photo);
      const merged = mergeStudent({ ...state.students[idx], photo: "" });
      state.students[idx] = { ...merged, photo: "" };
    }
    showEditorNoPhoto(student);
    renderAll();
  }

  async function attachPhotosFromFolder() {
    if (!state.students.length) return;
    const byRoll = new Map();
    try {
      const root = await getPhotosFolder({ prompt: false });
      if (root) {
        const classDir = await ensureClassPhotoFolder(root);
        const found = {};
        for await (const [name, handle] of classDir.entries()) {
          if (handle.kind !== "file") continue;
          const m = /^(\d+)\.([^.]+)$/i.exec(name);
          if (!m) continue;
          const ext = m[2].toLowerCase();
          if (!PHOTO_EXTS.includes(ext)) continue;
          const roll = Number(m[1]);
          const rank = PHOTO_EXTS.indexOf(ext);
          if (!found[roll] || rank < found[roll].rank) {
            found[roll] = { handle, rank };
          }
        }
        for (const [roll, info] of Object.entries(found)) {
          try {
            const file = await info.handle.getFile();
            byRoll.set(Number(roll), URL.createObjectURL(file));
          } catch {
            /* skip unreadable file */
          }
        }
      }
    } catch {
      /* use relative photos/ paths instead */
    }

    await Promise.all(
      state.students.map(async (student) => {
        if (byRoll.has(student.roll)) {
          revokeIfBlob(student.photo);
          student.photo = byRoll.get(student.roll);
          return;
        }
        if (student.photo && (String(student.photo).startsWith("data:") || String(student.photo).startsWith("blob:"))) {
          return;
        }
        const extra = extrasFor(student);
        if (extra.photo && String(extra.photo).startsWith("data:")) {
          student.photo = extra.photo;
          return;
        }
        const probed = await findPhotoOnDisk(student.roll);
        if (probed) student.photo = probed;
      })
    );
  }

  async function applyPhoto(file) {
    const student = selectedStudent();
    if (!student || !file) return;
    if (!isImageFile(file)) {
      alert("Please choose a photo file. jpg, jpeg, png, webp, gif, bmp, tiff, heic, avif, svg and similar formats are accepted.");
      return;
    }
    let photosRoot = null;
    try {
      photosRoot = await getPhotosFolder({ prompt: true, withGesture: true });
    } catch (err) {
      if (err && err.name === "AbortError") return;
      photosRoot = null;
    }
    let displayUrl = "";
    let previewFailed = false;
    try {
      displayUrl = await fileToDisplayUrl(file);
    } catch {
      previewFailed = true;
      displayUrl = URL.createObjectURL(file);
    }

    let photoFile = "";
    try {
      photoFile = await savePhotoToDisk(student.roll, file, photosRoot);
    } catch (err) {
      if (err && err.name === "AbortError") return;
      console.warn(err);
    }

    const extras = loadExtras();
    extras[extrasKey(student)] = {
      ...(extras[extrasKey(student)] || {}),
      studentName: student.name,
      photo: photoFile ? "" : displayUrl.startsWith("blob:") ? "" : displayUrl,
      photoFile,
      fatherName: extras[extrasKey(student)]?.fatherName || student.fatherName || "",
      admissionNo: extras[extrasKey(student)]?.admissionNo || student.admissionNo || "",
    };
    saveExtras(extras);
    const idx = state.students.findIndex((s) => s.roll === student.roll);
    revokeIfBlob(state.students[idx].photo);
    state.students[idx] = mergeStudent({ ...state.students[idx], photo: displayUrl });
    if (el.editModal.classList.contains("open")) {
      el.editPhotoPreview.src = displayUrl;
      el.editPhotoPreview.hidden = false;
      el.editPhotoPh.hidden = true;
    }
    renderAll();
    if (previewFailed && photoFile) {
      alert("Photo saved as " + photoFile + ". This browser cannot preview that format, but it is stored by roll number.");
    } else if (!photoFile) {
      alert("Photo is on the card, but could not save into Photos / " + classFolderName() + " / " + student.roll + ". Use Chrome or Edge and allow the Photos folder when asked.");
    }
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Could not encode image"));
      reader.readAsDataURL(blob);
    });
  }

  async function srcToDataUrl(src) {
    if (!src) return "";
    if (src.startsWith("data:")) return src;
    try {
      const res = await fetch(src);
      if (res.ok) {
        const blob = await res.blob();
        if (blob && blob.size) return blobToDataUrl(blob);
      }
    } catch {
      /* try drawing the image instead */
    }
    return new Promise((resolve) => {
      const probe = new Image();
      probe.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = probe.naturalWidth || 1;
          canvas.height = probe.naturalHeight || 1;
          canvas.getContext("2d").drawImage(probe, 0, 0);
          resolve(canvas.toDataURL("image/jpeg", 0.92));
        } catch {
          resolve("");
        }
      };
      probe.onerror = () => resolve("");
      probe.src = src;
    });
  }

  async function embedCardImages(root) {
    const images = [...root.querySelectorAll("img")];
    await Promise.all(
      images.map(async (img) => {
        const src = img.getAttribute("src") || "";
        if (!src || src.startsWith("data:")) return;
        const dataUrl = await srcToDataUrl(src);
        if (dataUrl) img.setAttribute("src", dataUrl);
      })
    );
  }

  async function ensurePrincipalSignEmbedded() {
    window.CARD_IMAGES = window.CARD_IMAGES || {};
    const current = window.CARD_IMAGES.principalSign || "";
    if (current.startsWith("data:")) return current;
    const dataUrl = await srcToDataUrl("assets/principal-sign.png");
    if (dataUrl) {
      window.CARD_IMAGES.principalSign = dataUrl;
      return dataUrl;
    }
    return current || "assets/principal-sign.png";
  }

  function waitForImages(root, timeoutMs = 4000) {
    const images = [...root.querySelectorAll("img")];
    const loaded = Promise.all(
      images.map(
        (img) =>
          new Promise((resolve) => {
            if (img.complete) {
              resolve();
              return;
            }
            img.onload = () => resolve();
            img.onerror = () => resolve();
          })
      )
    );
    const timeout = new Promise((resolve) => setTimeout(resolve, timeoutMs));
    return Promise.race([loaded, timeout]);
  }

  function setPrintStatus(message) {
    const box = document.getElementById("printStatus");
    if (!box) return;
    if (message) {
      box.hidden = false;
      box.textContent = message;
    } else {
      box.hidden = true;
      box.textContent = "";
    }
  }

  function safeFileName(text) {
    return String(text || "")
      .replace(/[\\/:*?"<>|]+/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function classFolderName() {
    const cls = splitClass(state.school?.className || "Class");
    const label = cls.section ? `${cls.name}-${cls.section}` : cls.name || "Class";
    return safeFileName(label).replace(/\s+/g, "-") || "Class";
  }

  function pdfFileName(students, allClass) {
    if (allClass || students.length !== 1) return `${classFolderName()}.pdf`;
    const name = safeFileName(students[0].name) || `Roll ${students[0].roll}`;
    return `${name}.pdf`;
  }

  function openSaveDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("sips-resultcard-files", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("handles");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function loadSaveDir() {
    return loadHandle("resultCardDir");
  }

  async function storeSaveDir(handle) {
    return storeHandle("resultCardDir", handle);
  }

  async function ensureClassSaveFolders(folders) {
    if (!folders) return;
    // Nothing imported yet — don't create a placeholder "Class" folder.
    if (!state.school?.className) return;
    const name = classFolderName();
    if (!name) return;
    try {
      if (folders.resultCard) await folders.resultCard.getDirectoryHandle(name, { create: true });
    } catch {
      /* ignore */
    }
    try {
      if (folders.tabulation) await folders.tabulation.getDirectoryHandle(name, { create: true });
    } catch {
      /* ignore */
    }
    try {
      if (folders.photos) await folders.photos.getDirectoryHandle(name, { create: true });
    } catch {
      /* ignore */
    }
  }

  async function wireProjectFolders(picked) {
    const resultCard = await ensureNamedChildFolder(picked, ["Result Card", "ResultCard"]);
    const tabulation = await ensureNamedChildFolder(picked, [
      "Tabulation Sheets",
      "TabulationSheets",
      "Tabulation",
    ]);
    const photos = await ensureNamedChildFolder(picked, ["Photos", "photos"]);
    state.projectDir = picked;
    state.resultCardDir = resultCard;
    state.tabulationDir = tabulation;
    state.photosDir = photos;
    await storeHandle("projectDir", picked);
    await storeSaveDir(resultCard);
    await storeHandle("tabulationDir", tabulation);
    await storeHandle("photosDir", photos);
    const classNames = allClassFolderLabels();
    await ensureAllClassFoldersUnder(resultCard, classNames);
    await ensureAllClassFoldersUnder(tabulation, classNames);
    await ensureAllClassFoldersUnder(photos, classNames);
    await ensureClassSaveFolders({ resultCard, tabulation, photos });
    return { resultCard, tabulation, photos, project: picked };
  }

  async function pickSaveFolders() {
    if (!window.showDirectoryPicker) {
      alert("This browser cannot save into a folder. PDFs will download instead. Use Chrome or Edge.");
      return null;
    }
    alert(
      "Select the Examination Result Card project folder once.\n\nA folder is then created automatically for every class in your Excel file:\n• Photos / class /\n• Result Card / class /\n• Tabulation Sheets / class /\n\nPDFs and student photos are saved inside those class folders."
    );
    const picked = await window.showDirectoryPicker({
      id: "sips-project-folder",
      mode: "readwrite",
      startIn: "documents",
    });
    return wireProjectFolders(picked);
  }

  async function restoreSaveFolders() {
    try {
      const [resultCard, tabulation, project, photos] = await Promise.all([
        loadSaveDir(),
        loadHandle("tabulationDir"),
        loadHandle("projectDir"),
        loadHandle("photosDir"),
      ]);
      if (resultCard) state.resultCardDir = resultCard;
      if (tabulation) state.tabulationDir = tabulation;
      if (project) state.projectDir = project;
      if (photos) state.photosDir = photos;
      await ensureCurrentClassFoldersQuiet();
    } catch {
      /* ignore */
    }
  }

  async function resolveSaveFoldersFromProject(project) {
    if (!project) return null;
    return wireProjectFolders(project);
  }

  async function acquireSaveFoldersOnClick() {
    let resultCard = await folderIfUsable(state.resultCardDir || (await loadSaveDir()), {
      withGesture: true,
    });
    let tabulation = await folderIfUsable(state.tabulationDir || (await loadHandle("tabulationDir")), {
      withGesture: true,
    });
    let photos = await folderIfUsable(state.photosDir || (await loadHandle("photosDir")), {
      withGesture: true,
    });

    if (resultCard && tabulation) {
      state.resultCardDir = resultCard;
      state.tabulationDir = tabulation;
      if (photos) state.photosDir = photos;
      else {
        const project = await folderIfUsable(state.projectDir || (await loadHandle("projectDir")), {
          withGesture: true,
        });
        if (project) {
          photos = await ensureNamedChildFolder(project, ["Photos", "photos"]);
          state.photosDir = photos;
          await storeHandle("photosDir", photos);
        }
      }
      await ensureAllClassFoldersUnder(resultCard, allClassFolderLabels());
      await ensureAllClassFoldersUnder(tabulation, allClassFolderLabels());
      if (photos) await ensureAllClassFoldersUnder(photos, allClassFolderLabels());
      await ensureClassSaveFolders({ resultCard, tabulation, photos });
      return { resultCard, tabulation, photos };
    }

    const project = await folderIfUsable(state.projectDir || (await loadHandle("projectDir")), {
      withGesture: true,
    });
    if (project) {
      try {
        return await resolveSaveFoldersFromProject(project);
      } catch {
        /* fall through to picker */
      }
    }

    if (!window.showDirectoryPicker) return null;
    try {
      return await pickSaveFolders();
    } catch (err) {
      if (err && (err.name === "AbortError" || isPickerGestureError(err))) return null;
      throw err;
    }
  }

  function isPickerGestureError(err) {
    const msg = String(err && err.message ? err.message : err || "");
    return (
      (err && err.name === "SecurityError") ||
      /user gesture|showDirectoryPicker|must be handling/i.test(msg)
    );
  }

  async function ensureAllClassFoldersUnder(root, names) {
    if (!root || !names?.length) return;
    for (const raw of names) {
      const label = safeFileName(String(raw || "").replace(/\s+/g, "-")) || "";
      if (!label) continue;
      try {
        await root.getDirectoryHandle(label, { create: true });
      } catch {
        /* ignore */
      }
    }
  }

  async function writePdfFile(pdf, fileName, dir) {
    const blob = pdf.output("blob");
    try {
      if (!dir) {
        pdf.save(fileName);
        return "download";
      }
      // Save into class subfolder: Result Card / Class / or Tabulation Sheets / Class /
      const target = await dir.getDirectoryHandle(classFolderName(), { create: true });
      const fileHandle = await target.getFileHandle(fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      return "folder";
    } catch (err) {
      if ((err && err.name === "AbortError") || isPickerGestureError(err)) {
        pdf.save(fileName);
        return "download";
      }
      console.warn(err);
      pdf.save(fileName);
      return "download";
    }
  }

  function rotateCanvasToPortrait(canvas) {
    if (canvas.width <= canvas.height) return canvas;
    const out = document.createElement("canvas");
    out.width = canvas.height;
    out.height = canvas.width;
    const ctx = out.getContext("2d");
    ctx.translate(0, out.height);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(canvas, 0, 0);
    return out;
  }

  function createA4PortraitPdf() {
    const JsPDF = window.jspdf.jsPDF;
    const pdf = new JsPDF("p", "mm", [210, 297]);
    const width = pdf.internal.pageSize.getWidth();
    const height = pdf.internal.pageSize.getHeight();
    if (width > height) {
      return new JsPDF("p", "mm", [height, width]);
    }
    return pdf;
  }

  function captureCard(card) {
    const options = {
      scale: 1.5,
      useCORS: true,
      allowTaint: false,
      backgroundColor: "#fffdf8",
      logging: false,
      scrollX: 0,
      scrollY: 0,
      foreignObjectRendering: true,
      ignoreElements: (el) =>
        el.id === "printStatus" ||
        el.id === "editModal" ||
        (el.classList && el.classList.contains("app")),
      onclone: (doc) => {
        doc.querySelectorAll(".seal").forEach((el) => {
          el.style.mixBlendMode = "normal";
          el.style.filter = "grayscale(1)";
          el.style.opacity = "1";
        });
        doc.querySelectorAll(".sign-img").forEach((el) => {
          el.style.display = "block";
          el.style.visibility = "visible";
          el.style.opacity = "1";
          el.style.maxHeight = "18mm";
        });
        doc.querySelectorAll("img").forEach((img) => {
          if (img.closest(".photo-frame")) return;
          if (img.classList.contains("sign-img") || img.classList.contains("seal")) return;
          if (img.closest(".logo-wrap")) return;
          const src = img.getAttribute("src") || "";
          if (
            src &&
            !src.startsWith("data:") &&
            !/principal-sign|school-logo|school-seal/i.test(src)
          ) {
            img.remove();
          }
        });
      },
    };
    return window.html2canvas(card, options);
  }

  async function printStudents(students, allClass, saveDir) {
    if (!students.length) {
      alert("No students to print.");
      return;
    }
    if (!window.html2canvas || !window.jspdf || !window.jspdf.jsPDF) {
      alert("PDF tools failed to load. Refresh the page and try again.");
      return;
    }

    const fileName = pdfFileName(students, allClass);
    const className = classFolderName();

    const buttons = ["btnPrint", "btnPrintAll"]
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    buttons.forEach((b) => {
      b.disabled = true;
    });
    setPrintStatus("Creating A4 portrait PDF…");

    const stage = document.createElement("div");
    stage.id = "pdfCaptureStage";
    stage.style.cssText =
      "position:fixed;left:0;top:0;width:210mm;height:297mm;z-index:79;background:#fffdf8;overflow:hidden;";
    document.body.appendChild(stage);

    let pdf = null;
    try {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
      }

      pdf = createA4PortraitPdf();

      await ensurePrincipalSignEmbedded();

      for (let i = 0; i < students.length; i += 1) {
        setPrintStatus(`Creating A4 portrait PDF… ${i + 1} of ${students.length}`);
        stage.innerHTML = cardHTML(students[i]);
        const card = stage.querySelector(".result-card");
        card.style.cssText +=
          ";width:210mm;height:297mm;min-height:297mm;max-height:297mm;margin:0;box-shadow:none;transform:none;";
        const caption = card.querySelector(".photo-caption");
        if (caption) caption.remove();
        await embedCardImages(stage);
        await waitForImages(stage, 4000);
        // Force principal sign into the capture DOM as data URL
        const signImg = stage.querySelector(".sign-img");
        if (signImg && window.CARD_IMAGES?.principalSign) {
          signImg.setAttribute("src", window.CARD_IMAGES.principalSign);
        }
        equalizeCardLayout(card);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

        let rawCanvas;
        try {
          rawCanvas = await captureCard(card);
        } catch (firstErr) {
          rawCanvas = await window.html2canvas(card, {
            scale: 1.5,
            useCORS: true,
            backgroundColor: "#fffdf8",
            logging: false,
            scrollX: 0,
            scrollY: 0,
            foreignObjectRendering: false,
            ignoreElements: (el) =>
              el.id === "printStatus" ||
              el.id === "editModal" ||
              (el.classList && el.classList.contains("app")),
          });
        }
        if (!rawCanvas || rawCanvas.width < 20 || rawCanvas.height < 20) {
          throw new Error("Card image was empty.");
        }
        const canvas = rotateCanvasToPortrait(rawCanvas);
        const img = canvas.toDataURL("image/jpeg", 0.9);
        if (i > 0) pdf.addPage([210, 297], "p");
        pdf.addImage(img, "JPEG", 0, 0, 210, 297);
      }

      const saved = await writePdfFile(pdf, fileName, saveDir || null);
      if (saved === "folder") {
        setPrintStatus(`Saved in Result Card / ${className} / ${fileName}`);
        await new Promise((r) => setTimeout(r, 900));
      } else {
        setPrintStatus(`Downloaded ${fileName}`);
        await new Promise((r) => setTimeout(r, 700));
      }
    } catch (err) {
      console.error(err);
      if (pdf) {
        try {
          pdf.save(fileName);
          return;
        } catch {
          /* fall through */
        }
      }
      if (isPickerGestureError(err)) return;
      alert("Could not create the PDF. Please try again.");
    } finally {
      stage.remove();
      setPrintStatus("");
      buttons.forEach((b) => {
        b.disabled = false;
      });
    }
  }

  async function printOne() {
    const student = selectedStudent();
    if (!student) {
      alert("Select a student first.");
      return;
    }
    const reason = printBlockReason(student);
    if (reason) {
      alert(`Cannot print result card.\n\n${reason}\n\nThis roll is blocked until obtained marks are corrected (must be 0 to total).`);
      return;
    }
    let saveDir = null;
    try {
      const folders = await acquireSaveFoldersOnClick();
      saveDir = folders?.resultCard || null;
    } catch {
      saveDir = null;
    }
    await printStudents([student], false, saveDir);
  }

  async function printAll() {
    const blocked = state.students.filter(isPrintBlocked);
    const printable = printableStudents(state.students);
    if (!printable.length) {
      alert(
        blocked.length
          ? `No printable students.\n\n${blocked.length} roll(s) blocked because obtained marks are less than 0 or greater than total.`
          : "No students to print."
      );
      return;
    }
    if (blocked.length) {
      const rolls = blocked.map((s) => s.roll).join(", ");
      const ok = confirm(
        `${blocked.length} roll(s) blocked (marks < 0 or > total) and will be skipped:\n${rolls}\n\nPrint the remaining ${printable.length} student(s)?`
      );
      if (!ok) return;
    }
    let saveDir = null;
    try {
      const folders = await acquireSaveFoldersOnClick();
      saveDir = folders?.resultCard || null;
    } catch {
      saveDir = null;
    }
    await printStudents(printable, true, saveDir);
  }

  async function printTabulation() {
    if (!state.students.length) {
      alert("No students to print.");
      return;
    }
    if (!window.html2canvas || !window.jspdf || !window.jspdf.jsPDF) {
      alert("PDF tools failed to load. Refresh the page and try again.");
      return;
    }
    const btn = document.getElementById("btnPrintTabulation");
    if (btn) btn.disabled = true;
    setPrintStatus("Creating tabulation PDF…");
    let saveDir = null;
    try {
      const folders = await acquireSaveFoldersOnClick();
      saveDir = folders?.tabulation || null;
      if (folders) await ensureClassSaveFolders(folders);
    } catch {
      saveDir = null;
    }

    // Legal landscape: 14" × 8.5" → 355.6mm × 215.9mm
    const pageWmm = 355.6;
    const pageHmm = 215.9;
    const marginMm = 6;
    const footerMm = 8;
    const contentWmm = pageWmm - marginMm * 2;
    const contentHmm = pageHmm - marginMm * 2 - footerMm;

    const stage = document.createElement("div");
    stage.id = "pdfTabStage";
    stage.style.cssText = `position:fixed;left:-14000px;top:0;width:${contentWmm}mm;background:#fff;z-index:79;padding:0;`;
    document.body.appendChild(stage);

    try {
      stage.innerHTML = tabulationHTML();
      const measureSheet = stage.querySelector(".tabulation-sheet");
      if (!measureSheet) throw new Error("Tabulation sheet not ready");
      measureSheet.removeAttribute("id");
      measureSheet.classList.add("tabulation-print-page");
      await waitForImages(stage, 4000);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

      const head = measureSheet.querySelector(".tab-head");
      const table = measureSheet.querySelector("table.tabulation");
      const thead = table?.querySelector("thead");
      const tbody = table?.querySelector("tbody");
      const note = measureSheet.querySelector(".tab-note");
      if (!head || !table || !thead || !tbody) throw new Error("Tabulation structure incomplete");

      const colCount = thead.querySelectorAll("th").length || 8;
      // Narrower type for wide subject tables so they fit Legal width
      const printSize = colCount > 16 ? "xs" : colCount > 12 ? "sm" : "md";

      const rows = [...tbody.querySelectorAll("tr")];
      const pxPerMm = measureSheet.offsetWidth / contentWmm || 3.78;
      const maxContentPx = contentHmm * pxPerMm;
      const headH = head.offsetHeight;
      const theadH = thead.offsetHeight;
      const pageNoReserve = 28;
      const maxRowsPx = Math.max(48, maxContentPx - headH - theadH - pageNoReserve);

      const pages = [];
      let bucket = [];
      let bucketH = 0;
      rows.forEach((row) => {
        const rh = Math.max(row.offsetHeight, 18);
        if (bucket.length && bucketH + rh > maxRowsPx) {
          pages.push(bucket);
          bucket = [];
          bucketH = 0;
        }
        bucket.push(row.outerHTML);
        bucketH += rh;
      });
      if (bucket.length || !pages.length) pages.push(bucket);

      const totalPages = pages.length;
      const headHTML = head.outerHTML;
      const theadHTML = thead.outerHTML;
      const noteHTML = note ? note.outerHTML : "";
      const JsPDF = window.jspdf.jsPDF;
      const pdf = new JsPDF({ orientation: "landscape", unit: "mm", format: "legal" });

      for (let i = 0; i < totalPages; i += 1) {
        setPrintStatus(`Creating tabulation PDF… page ${i + 1} of ${totalPages}`);
        const isLast = i === totalPages - 1;
        stage.innerHTML = `
          <section class="tabulation-sheet tabulation-print-page print-size-${printSize}" style="width:${contentWmm}mm;max-width:${contentWmm}mm;box-sizing:border-box;">
            ${headHTML}
            <div class="tab-table-wrap">
              <table class="tabulation">
                ${theadHTML}
                <tbody>${pages[i].join("") || `<tr><td colspan="20" class="empty-row">No students.</td></tr>`}</tbody>
              </table>
            </div>
            ${isLast ? noteHTML : ""}
            <div class="tab-page-no">${i + 1}/${totalPages}</div>
          </section>`;
        await waitForImages(stage, 4000);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const pageEl = stage.querySelector(".tabulation-print-page");
        const canvas = await html2canvas(pageEl, {
          scale: 2,
          useCORS: true,
          allowTaint: false,
          backgroundColor: "#ffffff",
          logging: false,
          scrollX: 0,
          scrollY: 0,
          windowWidth: pageEl.scrollWidth,
          windowHeight: pageEl.scrollHeight,
        });
        if (i > 0) pdf.addPage("legal", "landscape");

        const maxW = contentWmm;
        const maxH = contentHmm;
        let drawW = maxW;
        let drawH = (canvas.height * drawW) / canvas.width;
        if (drawH > maxH) {
          drawH = maxH;
          drawW = (canvas.width * drawH) / canvas.height;
        }
        const x = marginMm + (maxW - drawW) / 2;
        const y = marginMm;
        pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", x, y, drawW, drawH);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(0, 0, 0);
        pdf.text(`${i + 1}/${totalPages}`, pageWmm - marginMm, pageHmm - 3.2, { align: "right" });
      }

      const className = classFolderName();
      const fileName = `${className}-Tabulation.pdf`;
      const saved = await writePdfFile(pdf, fileName, saveDir);
      if (saved === "folder") {
        setPrintStatus(`Saved in Tabulation Sheets / ${className} / ${fileName}`);
        await new Promise((r) => setTimeout(r, 1400));
      } else {
        setPrintStatus(`Downloaded ${fileName}`);
        await new Promise((r) => setTimeout(r, 900));
      }
    } catch (err) {
      console.warn(err);
      alert("Could not create the tabulation PDF. Please try again.");
    } finally {
      stage.remove();
      if (btn) btn.disabled = false;
      setPrintStatus("");
      if (state.viewMode === "tabulation") renderTabulation();
    }
  }

  function headerIndex(headers, tests) {
    return headers.findIndex((h) => tests.some((t) => t.test(h)));
  }

  function isMetaSheet(name) {
    const n = String(name || "").trim().toUpperCase();
    if (!n || n.startsWith("_XLNM") || n.startsWith("_")) return true;
    return (
      n === "S" ||
      n === "C" ||
      n === "SETTINGS" ||
      n === "META" ||
      n === "GRADING" ||
      n === "SOURCE" ||
      n === "SOURCE SHEET" ||
      n === "CLASSES" ||
      n === "SHEET1" ||
      n === "SHEET2"
    );
  }

  function classKey(name) {
    return String(name || "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function subjectKey(name) {
    return String(name || "")
      .replace(/[^a-z0-9]+/gi, "")
      .toLowerCase();
  }

  function isSkipColumn(label) {
    return /^(roll|#|c#|c no|computer no|computer#|adm|admission|name|father|date of birth|dob|obtained|total marks|total|%|percent|grade|result|position|rank|photo|status|sr\.?|s\.?no)/i.test(
      String(label || "").trim()
    );
  }

  function parseSourceSheet(sheets) {
    const sheet = sheets.find((s) => /^source/i.test(String(s.name || "").trim()));
    const meta = { school: {}, byClass: {} };
    if (!sheet) return meta;

    const rows = (sheet.rows || []).map((r) => (r || []).map(cellStr));
    const known = {
      "school name": "name",
      school: "name",
      exam: "examCurrent",
      examination: "examCurrent",
      principal: "principal",
      "principal title": "principalTitle",
      "teacher title": "teacherTitle",
      session: "session",
    };

    function ensureClass(name) {
      const key = classKey(name);
      if (!key) return null;
      if (!meta.byClass[key]) {
        meta.byClass[key] = { id: name, name, teacher: "", subjects: [] };
      }
      return meta.byClass[key];
    }

    rows.forEach((row) => {
      const k = String(row[0] || "")
        .toLowerCase()
        .replace(/:$/, "")
        .trim();
      const v = row[1];
      if (!k || v == null || v === "") return;
      if (k === "class" || k === "subject") return;
      const field = known[k];
      if (field) meta.school[field] = v;
    });

    rows.forEach((row, idx) => {
      const heads = row.map((h) => h.toLowerCase());
      const hasClass = heads[0] === "class";
      if (!hasClass) return;
      const teacherIdx = heads.findIndex((h) => /teacher|incharge/.test(h));
      const subjectIdx = heads.findIndex((h) => /^subject$/.test(h));
      const totalIdx = heads.findIndex((h) => /total/.test(h));
      const sheetIdx = heads.findIndex((h) => /sheet/.test(h));
      const isSubjectTable = subjectIdx >= 0 && totalIdx >= 0;
      const isTeacherTable = teacherIdx >= 0 && subjectIdx < 0;

      if (!isTeacherTable && !isSubjectTable) return;

      for (let r = idx + 1; r < rows.length; r += 1) {
        const next = rows[r];
        const className = next[0];
        if (!className) break;
        if (String(className).toLowerCase() === "class") break;
        if (/class subjects|school settings|^classes and/i.test(className)) break;
        const cls = ensureClass(className);
        if (!cls) continue;
        if (isTeacherTable) {
          const teacher = teacherIdx >= 0 ? next[teacherIdx] : "";
          if (teacher) cls.teacher = teacher;
          const sheetName = sheetIdx >= 0 ? next[sheetIdx] : "";
          if (sheetName) {
            cls.name = sheetName;
            cls.id = sheetName;
          }
        }
        if (isSubjectTable) {
          const subject = next[subjectIdx];
          const total = cellNum(next[totalIdx]);
          if (subject) {
            const existing = cls.subjects.find((s) => subjectKey(s.name) === subjectKey(subject));
            if (existing) existing.total = total || existing.total;
            else cls.subjects.push({ name: subject, total });
          }
        }
      }
    });

    // Class incharge names live in Source!B14:B66, matched to the class in A14:A66.
    for (let excelRow = 14; excelRow <= 66; excelRow += 1) {
      const row = rows[excelRow - 1] || [];
      const className = cellStr(row[0]);
      const teacher = cellStr(row[1]);
      const cls = ensureClass(className);
      // Keep the incharge parsed from the Source table; this block is only a
      // fallback for workbooks where the fixed rows carry no table header.
      if (cls && teacher && !cls.teacher) cls.teacher = teacher;
    }

    return meta;
  }

  function sourceForSheet(source, sheetName) {
    const key = classKey(sheetName);
    if (source?.byClass?.[key]) return source.byClass[key];
    const match = Object.values(source?.byClass || {}).find((cls) => classKey(cls.name) === key || classKey(cls.id) === key);
    return match || null;
  }

  function sheetHasStudents(sheet) {
    return (sheet.rows || []).some((r) => /roll/i.test(cellStr(r[0])) && /name/i.test(cellStr(r[1])));
  }

  function defaultGrading() {
    return window.RESULT_DATA?.grading || [
      { range: "91% - 100%", grade: "A+" },
      { range: "81% - 90%", grade: "A" },
      { range: "71% - 80%", grade: "B+" },
      { range: "61% - 70%", grade: "B" },
      { range: "51% - 60%", grade: "C" },
      { range: "41% - 50%", grade: "D" },
      { range: "33% - 40%", grade: "E" },
      { range: "Below 33%", grade: "F" },
    ];
  }

  function parseSchoolSettings(sheets) {
    const settings = { ...(window.RESULT_DATA?.school || {}) };
    delete settings.teacher;
    const settingsSheet = sheets.find((s) => String(s.name).toUpperCase() === "S");
    if (!settingsSheet) return settings;
    const values = settingsSheet.rows.map((r) => r.map(cellStr)).flat().filter(Boolean);
    const named = {};
    settingsSheet.rows.forEach((r) => {
      const k = cellStr(r[0]).toLowerCase();
      const v = r[1] != null && r[1] !== "" ? r[1] : r[2];
      if (k) named[k] = v;
    });
    const schoolName = values.find((v) => /school/i.test(v) && v.length > 8);
    const exam = values.find((v) => /examination/i.test(v));
    if (schoolName) settings.name = schoolName;
    if (exam) settings.examCurrent = exam;
    if (named["name of teacher:"]) settings.teacher = cellStr(named["name of teacher:"]);
    if (named["principal"]) settings.principal = cellStr(named["principal"]);
    if (named["total no of students:"]) settings.totalStudents = cellNum(named["total no of students:"]);
    return settings;
  }

  function alignSubjectsFromSource(srcSubjects, sheetSubjects) {
    if (!srcSubjects.length) return sheetSubjects;
    const used = new Set();
    const aligned = srcSubjects.map((src) => {
      const hitIdx = sheetSubjects.findIndex(
        (h, idx) => !used.has(idx) && subjectKey(h.name) === subjectKey(src.name)
      );
      if (hitIdx >= 0) {
        used.add(hitIdx);
        const hit = sheetSubjects[hitIdx];
        return { name: src.name, total: src.total || 0, col: hit.col };
      }
      return { name: src.name, total: src.total || 0, col: -1 };
    });
    const leftover = sheetSubjects.filter((_, idx) => !used.has(idx));
    let next = 0;
    aligned.forEach((item) => {
      if (item.col < 0 && leftover[next]) {
        item.col = leftover[next].col;
        next += 1;
      }
    });
    return aligned;
  }

  function parseClassSheet(sheet, settings, source) {
    const headerRow = sheet.rows.findIndex(
      (r) => /roll/i.test(cellStr(r[0])) && /name/i.test(cellStr(r[1]))
    );
    if (headerRow < 0) return null;

    const srcClass = sourceForSheet(source, sheet.name);
    const headers = sheet.rows[headerRow].map((h) => cellStr(h).toLowerCase());
    const nameIdx = headerIndex(headers, [/^name$/]);
    const fatherIdx = headerIndex(headers, [/father/]);
    const admissionIdx = headerIndex(headers, [/admission/, /^c#$/, /^c no$/, /^adm/]);
    const obtainedIdx = headerIndex(headers, [/obtained/]);
    const totalIdx = headerIndex(headers, [/^total marks$/, /total mark/]);
    const pctIdx = headerIndex(headers, [/^%$/, /percent/]);
    const gradeIdx = headerIndex(headers, [/^grade$/]);
    const posIdx = headerIndex(headers, [/position/, /rank/]);
    const srcSubjects = srcClass?.subjects || [];
    let subjects = [];
    for (let c = 0; c < sheet.rows[headerRow].length; c += 1) {
      const label = cellStr(sheet.rows[headerRow][c]);
      if (!label || isSkipColumn(label)) continue;
      const fromSource = srcSubjects.find((s) => subjectKey(s.name) === subjectKey(label));
      subjects.push({
        name: fromSource?.name || label,
        // Totals come from Source sheet only (not from a totals row on the class sheet)
        total: fromSource?.total || 0,
        col: c,
      });
    }
    if (srcSubjects.length) {
      subjects = alignSubjectsFromSource(srcSubjects, subjects);
    }

    if (!subjects.length && srcSubjects.length) {
      srcSubjects.forEach((sub, i) => {
        subjects.push({ name: sub.name, total: sub.total, col: 4 + i });
      });
    }

    if (!subjects.length) {
      (window.RESULT_DATA?.subjects || []).forEach((sub, i) => {
        subjects.push({ ...sub, col: 2 + i });
      });
    }

    const students = [];
    for (let r = headerRow + 1; r < sheet.rows.length; r += 1) {
      const row = sheet.rows[r];
      const name = cellStr(row[nameIdx < 0 ? 1 : nameIdx]);
      const roll = cellNum(row[0]);
      if (!name || !roll) continue;
      const marks = subjects.map((sub) => ({
        subject: sub.name,
        total: sub.total,
        obtained: sub.col >= 0 ? cellNum(row[sub.col]) : 0,
      }));
      let obtained = marks.reduce((sum, m) => sum + m.obtained, 0);
      let total = marks.reduce((sum, m) => sum + m.total, 0);
      if (obtainedIdx >= 0 && row[obtainedIdx] !== "") obtained = cellNum(row[obtainedIdx]);
      if (totalIdx >= 0 && row[totalIdx] !== "") total = cellNum(row[totalIdx]);
      let pctRaw = pctIdx >= 0 ? cellNum(row[pctIdx]) : total ? (obtained / total) * 100 : 0;
      if (pctRaw > 0 && pctRaw <= 1) pctRaw *= 100;
      const grade = gradeIdx >= 0 ? cellStr(row[gradeIdx]) : subjectGrade(pctRaw);
      const student = {
        roll,
        name,
        fatherName: fatherIdx >= 0 ? cellStr(row[fatherIdx]) : "",
        admissionNo: admissionIdx >= 0 ? cellStr(row[admissionIdx]) : "",
        photo: "",
        marks,
        obtained,
        total,
        percentage: Math.round(pctRaw * 100) / 100,
        grade,
        result: "",
        position: posIdx >= 0 ? cellNum(row[posIdx]) : null,
      };
      // The sheet's own Result column is ignored: a single failed subject means FAIL.
      student.result = computeResult(student);
      students.push(student);
    }

    if (!students.length && !subjects.length) return null;
    assignPositions(students);

    const className = String(sheet.name || "").replace(/\s+/g, " ").trim() || "Class";
    return {
      id: className,
      name: className,
      school: {
        name: settings.name || "GOVT. HIGH SCHOOL ARRIYAN",
        examCurrent: settings.examCurrent || "1ST TERM EXAMINATION 2025",
        examAnnual: settings.examAnnual || "",
        session: settings.session || "",
        className,
        teacher: srcClass?.teacher || "",
        teacherTitle: settings.teacherTitle || "Class Incharge",
        principal: settings.principal || "",
        principalTitle: settings.principalTitle || "Principal",
        totalStudents: students.length,
      },
      subjects: subjects.map(({ name, total }) => ({ name, total })),
      students,
    };
  }

  function parseWorkbook(wb) {
    const sheets = wb.SheetNames.map((name) => ({
      name,
      rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "" }),
    }));

    const source = parseSourceSheet(sheets);
    const settings = { ...parseSchoolSettings(sheets), ...source.school };
    const classSheets = sheets.filter(
      (s) => !isMetaSheet(s.name) && (sheetHasStudents(s) || sourceForSheet(source, s.name))
    );
    const classes = classSheets.map((sheet) => parseClassSheet(sheet, settings, source)).filter(Boolean);

    if (!classes.length) {
      throw new Error("No class sheets with a student table (Roll / Name) were found in this Excel file.");
    }

    return {
      classes,
      grading: defaultGrading(),
    };
  }

  function excelDate(value) {
    if (value == null || value === "") return "";
    if (typeof value === "number" && typeof XLSX !== "undefined" && XLSX.SSF) {
      const parsed = XLSX.SSF.parse_date_code(value);
      if (parsed) {
        const mm = String(parsed.m).padStart(2, "0");
        const dd = String(parsed.d).padStart(2, "0");
        return `${parsed.y}-${mm}-${dd}`;
      }
    }
    const text = cellStr(value);
    const d = new Date(text);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    return text;
  }

  async function importExcel(file) {
    if (typeof XLSX === "undefined") {
      alert("Excel reader could not load. Check your internet connection and try again.");
      return;
    }
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: "array", cellDates: true });
    const data = parseWorkbook(wb);
    applyData(data);
    // Create Photos / Result Card / Tabulation Sheets folders for every imported class.
    await ensureCurrentClassFoldersQuiet();
  }

  function normalizeClasses(data) {
    if (data.classes && data.classes.length) return data.classes;
    if (data.students && data.school) {
      const name = data.school.className || "Class";
      return [{
        id: name,
        name,
        school: data.school,
        subjects: data.subjects || [],
        students: data.students,
      }];
    }
    return [];
  }

  function renderClassButtons() {
    const bar = document.getElementById("classBar");
    const pick = document.getElementById("classPick");
    if (!bar || !pick) return;
    if (!state.classes.length) {
      bar.hidden = true;
      pick.innerHTML = "";
      return;
    }
    bar.hidden = false;
    pick.innerHTML = state.classes
      .map((cls) => {
        const count = (cls.students || []).length;
        const selected = cls.id === state.selectedClass ? " selected" : "";
        return `<option value="${escapeHtml(cls.id)}"${selected}>${escapeHtml(cls.name)} (${count})</option>`;
      })
      .join("");
  }

  function selectClass(id, { withPhotos = true } = {}) {
    const cls = state.classes.find((c) => c.id === id) || state.classes[0];
    if (!cls) return;
    state.selectedClass = cls.id;
    localStorage.setItem(CLASS_KEY, cls.id);
    state.school = { ...cls.school };
    state.subjects = cls.subjects || [];
    state.students = assignPositions((cls.students || []).map(mergeStudent));
    state.selectedRoll = state.students[0]?.roll || null;
    renderClassButtons();
    renderAll();
    // Auto-select / create this class folder under Photos, Result Card, Tabulation Sheets
    ensureCurrentClassFoldersQuiet();
    if (withPhotos) attachPhotosFromFolder().then(() => renderAll());
  }

  function applyData(data) {
    state.grading = data.grading || defaultGrading();
    state.classes = normalizeClasses(data);
    const preferred = state.selectedClass && state.classes.find((c) => c.id === state.selectedClass);
    selectClass((preferred || state.classes[0])?.id, { withPhotos: true });
  }

  function exportExcel() {
    if (typeof XLSX === "undefined") {
      alert("Excel exporter could not load.");
      return;
    }
    const school = state.school || {};
    const sourceRows = [
      ["GOVT. HIGH SCHOOL ARRIYAN - RESULT CARD SOURCE"],
      ["Master list for HTML import. Class teacher, subjects and total marks on this sheet are used on every result card."],
      [],
      ["School Name", school.name || "GOVT. HIGH SCHOOL ARRIYAN"],
      ["Exam", school.examCurrent || ""],
      ["Principal", school.principal || ""],
      ["Principal Title", school.principalTitle || "Principal"],
      ["Teacher Title", school.teacherTitle || "Class Incharge"],
      ["Session", school.session || sessionYear(school)],
      [],
      ["Class", "Class Teacher Incharge", "Sheet Name"],
    ];
    state.classes.forEach((cls) => {
      sourceRows.push([cls.name, cls.school?.teacher || "", cls.name]);
    });
    sourceRows.push([]);
    sourceRows.push(["Class", "Subject", "Total Marks"]);
    state.classes.forEach((cls) => {
      (cls.subjects || []).forEach((sub) => {
        sourceRows.push([cls.name, sub.name, sub.total]);
      });
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sourceRows), "Source");

    state.classes.forEach((cls) => {
      const subjectNames = (cls.subjects || []).map((s) => s.name);
      const top = [cls.name, "", "", "", ...(cls.subjects || []).map((s) => s.total)];
      const header = ["Roll No", "Name", "Father's Name", "Admission No", ...subjectNames];
      const rows = [top, header];
      (cls.students || []).forEach((s) => {
        const markMap = Object.fromEntries((s.marks || []).map((m) => [m.subject, m.obtained]));
        rows.push([
          s.roll,
          s.name,
          s.fatherName || "",
          s.admissionNo || "",
          ...subjectNames.map((name) => markMap[name] ?? ""),
        ]);
      });
      const ws = XLSX.utils.aoa_to_sheet(rows);
      const sheetName = String(cls.name || "Class")
        .replace(/[\\/?*[\]]/g, " ")
        .slice(0, 31);
      XLSX.utils.book_append_sheet(wb, ws, sheetName || "Class");
    });
    XLSX.writeFile(wb, "import-workbook.xlsx");
  }

  function bind() {
    if (el.list) {
      el.list.addEventListener("click", (e) => {
        const printBtn = e.target.closest("[data-print-roll]");
        if (printBtn) {
          e.stopPropagation();
          const roll = Number(printBtn.dataset.printRoll);
          const student = state.students.find((s) => s.roll === roll);
          if (student) {
            selectRoll(roll);
            printOne();
          }
          return;
        }
        const row = e.target.closest("[data-roll]");
        if (row) selectRoll(row.dataset.roll);
      });
    }
    if (el.mobilePick) el.mobilePick.addEventListener("change", (e) => selectRoll(e.target.value));
    if (el.btnPrevStudent) el.btnPrevStudent.addEventListener("click", () => stepStudent(-1));
    if (el.btnNextStudent) el.btnNextStudent.addEventListener("click", () => stepStudent(1));
    document.getElementById("btnImport").addEventListener("click", () => el.excelFile.click());
    el.excelFile.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (file) {
        try {
          // Secure folder access first (still inside the user gesture), then import.
          await prepareImportFolders();
          await importExcel(file);
        } catch (err) {
          alert(err.message || "Could not read this Excel file.");
        }
      }
      e.target.value = "";
    });
    document.getElementById("btnPrint").addEventListener("click", printOne);
    document.getElementById("btnPrintAll").addEventListener("click", printAll);
    const btnPrintTab = document.getElementById("btnPrintTabulation");
    if (btnPrintTab) btnPrintTab.addEventListener("click", printTabulation);
    document.getElementById("btnViewCard")?.addEventListener("click", () => setViewMode("card"));
    document.getElementById("btnViewTabulation")?.addEventListener("click", () => setViewMode("tabulation"));
    document.getElementById("btnCancelEdit").addEventListener("click", closeEditor);
    document.getElementById("btnSaveEdit").addEventListener("click", saveEditor);
    document.getElementById("btnTakePhoto").addEventListener("click", openCamera);
    document.getElementById("btnPickPhoto").addEventListener("click", () => el.photoFile.click());
    document.getElementById("btnClearPhoto").addEventListener("click", clearPhoto);
    document.getElementById("btnCancelCamera").addEventListener("click", closeCamera);
    document.getElementById("btnSnapCamera").addEventListener("click", snapCamera);
    document.getElementById("btnRetakeCamera").addEventListener("click", retakeCamera);
    document.getElementById("btnUseCamera").addEventListener("click", useCameraPhoto);
    el.photoFile.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (file) {
        try {
          await applyPhoto(file);
        } catch (err) {
          if (!err || err.name !== "AbortError") alert(err?.message || "Could not save this photo.");
        }
      }
      e.target.value = "";
    });
    if (el.cameraFile) {
      el.cameraFile.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (file) {
          try {
            await applyPhoto(file);
          } catch (err) {
            if (!err || err.name !== "AbortError") alert(err?.message || "Could not save this photo.");
          }
        }
        e.target.value = "";
      });
    }
    el.editModal.addEventListener("click", (e) => {
      if (e.target === el.editModal) closeEditor();
    });
    if (el.cameraModal) {
      el.cameraModal.addEventListener("click", (e) => {
        if (e.target === el.cameraModal) closeCamera();
      });
    }
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (el.cameraModal && el.cameraModal.classList.contains("open")) {
          closeCamera();
          return;
        }
        closeEditor();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === "p" || e.key === "P")) {
        e.preventDefault();
        if (state.viewMode === "tabulation") printTabulation();
        else printOne();
      }
    });
    el.cardHost.addEventListener("click", (e) => {
      if (e.target.closest(".photo-frame")) {
        openEditor();
      }
    });
    const classPick = document.getElementById("classPick");
    if (classPick) {
      classPick.addEventListener("change", (e) => selectClass(e.target.value));
    }
  }

  async function tryLoadDefaultWorkbook() {
    if (typeof XLSX === "undefined") return false;
    try {
      const res = await fetch("import-workbook.xlsx", { cache: "no-store" });
      if (!res.ok) return false;
      const buffer = await res.arrayBuffer();
      if (!buffer.byteLength) return false;
      const wb = XLSX.read(buffer, { type: "array", cellDates: true });
      applyData(parseWorkbook(wb));
      return true;
    } catch {
      return false;
    }
  }

  function boot() {
    bind();
    syncViewChrome();
    restoreSaveFolders();
    renderAll();
    ensurePrincipalSignEmbedded().then((src) => {
      if (!src) return;
      document.querySelectorAll(".sign-img").forEach((img) => {
        if ((img.getAttribute("src") || "").startsWith("data:")) return;
        img.setAttribute("src", src);
      });
    });
    tryLoadDefaultWorkbook();
    window.addEventListener("resize", () => {
      window.clearTimeout(fitWorkspace._t);
      fitWorkspace._t = window.setTimeout(fitWorkspace, 80);
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", () => fitWorkspace());
    }
  }

  boot();
})();
