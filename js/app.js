(() => {
  const STORAGE_KEY = "sips-resultcard-extras-v1";
  const DESIGN_KEY = "sips-resultcard-design-v1";
  const CLASS_KEY = "sips-resultcard-class-v1";
  const DESIGNS = ["classic", "emerald", "maroon", "ocean", "midnight", "minimal", "purple", "crimson"];
  const PHOTO_EXTS = ["jpg", "jpeg", "png", "webp", "gif", "bmp", "jfif", "tif", "tiff", "avif", "heic", "heif", "svg", "ico", "dib"];

  const state = {
    school: null,
    subjects: [],
    students: [],
    grading: [],
    selectedRoll: null,
    resultCardDir: null,
    design: localStorage.getItem(DESIGN_KEY) || "classic",
    classes: [],
    selectedClass: localStorage.getItem(CLASS_KEY) || "",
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
    ranked.forEach((student, index) => {
      student.position = index + 1;
    });
    return students;
  }

  function topStudent() {
    return state.students.find((s) => Number(s.position) === 1) || null;
  }

  function shortFirstName(name) {
    const parts = String(name || "")
      .trim()
      .split(/\s+/)
      .filter((p) => p.length > 1 && !/^(M|MD|MUHAMMAD|MOHAMMAD)$/i.test(p));
    return parts[0] || String(name || "").trim() || "—";
  }

  function renderStats() {
    assignPositions(state.students);
    const pass = state.students.filter((s) => String(s.result).toUpperCase() === "PASS").length;
    const fail = state.students.length - pass;
    const first = topStudent();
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
    const topEl = document.getElementById("statTop");
    const labelEl = document.getElementById("statTopLabel");
    const box = document.getElementById("statTopBox");
    if (first) {
      topEl.textContent = shortFirstName(first.name);
      labelEl.textContent = "1st Position";
      box.title = `${first.name} · ${formatPct(first.percentage)} · ${ordinal(first.position)}`;
      box.dataset.roll = String(first.roll);
    } else {
      topEl.textContent = "—";
      labelEl.textContent = "1st Position";
      box.title = "";
      delete box.dataset.roll;
    }
  }

  function renderList() {
    const rows = filteredStudents();
    document.getElementById("listCount").textContent = `${rows.length}`;
    el.list.innerHTML = rows
      .map((s) => {
        const active = s.roll === state.selectedRoll ? "active" : "";
        const status = String(s.result).toUpperCase() === "PASS" ? "pass" : "fail";
        return `
          <div class="student-item ${active}" data-roll="${s.roll}">
            <span class="roll-badge">${s.roll}</span>
            <span>
              <span class="name">${escapeHtml(s.name)}</span>
              <span class="meta">${ordinal(s.position)} · ${formatPct(s.percentage)}</span>
            </span>
            <span class="chips">
              <span class="chip grade">${escapeHtml(s.grade || "—")}</span>
              <span class="chip ${status}">${escapeHtml(s.result || "")}</span>
              <button class="chip print-mini" type="button" data-print-roll="${s.roll}">Print</button>
            </span>
          </div>`;
      })
      .join("");

    el.mobilePick.innerHTML = state.students
      .map(
        (s) =>
          `<option value="${s.roll}" ${s.roll === state.selectedRoll ? "selected" : ""}>${s.roll}. ${escapeHtml(s.name)}</option>`
      )
      .join("");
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
        return `<tr>
          <td>${i + 1}</td>
          <td class="sub">${escapeHtml(m.subject)}</td>
          <td>${m.total}</td>
          <td>${m.obtained}</td>
          <td>${formatPct(pct)}</td>
          <td class="${gradeClass(g)}">${g}</td>
        </tr>`;
      })
      .join("");

    const gradeLine = (state.grading || [])
      .map(
        (g) =>
          `<span class="grade-item"><small>${escapeHtml(g.range)}</small><b>${escapeHtml(g.grade)}</b></span>`
      )
      .join("");

    return `
      <article class="result-card design-${state.design || "classic"}" data-roll="${student.roll}">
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
              <p class="kicker">Knowledge · Character · Excellence</p>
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
          <div class="summary">
            <div class="box"><span>Obtained</span><b>${student.obtained} / ${student.total}</b></div>
            <div class="box"><span>Percentage</span><b>${formatPct(student.percentage)}</b></div>
            <div class="box"><span>Grade</span><b>${escapeHtml(student.grade)}</b></div>
            <div class="box"><span>Position</span><b>${ordinal(student.position)}</b></div>
            <div class="box ${statusClass}"><span>Status</span><b>${escapeHtml(student.result)}</b></div>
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
              <div class="line"></div>
              <div class="who">${escapeHtml(school.teacher)}</div>
              <div class="role">${escapeHtml(school.teacherTitle)}</div>
            </div>
            <div class="sign">
              <div class="line"></div>
              <div class="who">${escapeHtml(school.principal)}</div>
              <div class="role">${escapeHtml(school.principalTitle)}</div>
            </div>
            <img class="seal" src="${(window.CARD_IMAGES && window.CARD_IMAGES.seal) || "assets/school-seal.png"}" alt="Principal office seal" />
          </div>
        </div>
        <p class="footnote">This computer-generated result card is issued by ${escapeHtml(school.name)}.</p>
      </article>`;
  }


  function syncDesignButtons() {
    const buttons = document.querySelectorAll("#designBtns .design-btn");
    buttons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.design === state.design);
    });
  }

  function setDesign(design) {
    if (!DESIGNS.includes(design)) return;
    state.design = design;
    localStorage.setItem(DESIGN_KEY, design);
    syncDesignButtons();
    renderCard();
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
      return;
    }
    el.cardHost.innerHTML = cardHTML(student);
  }

  function renderAll() {
    renderStats();
    renderList();
    renderCard();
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

  async function ensureClassPhotoFolder(photosRoot) {
    return photosRoot.getDirectoryHandle(classFolderName(), { create: true });
  }

  async function pickPhotosFolder() {
    if (!window.showDirectoryPicker) {
      alert("Use Chrome or Edge to link the photos folder. You can also copy files yourself into photos / class / roll.ext");
      return null;
    }
    const dir = await window.showDirectoryPicker({
      id: "sips-photos-folder",
      mode: "readwrite",
      startIn: "documents",
    });
    await storeHandle("photosDir", dir);
    await ensureClassPhotoFolder(dir);
    return dir;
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
    const dir = await folderIfUsable(await loadHandle("photosDir"), { withGesture: withGesture || prompt });
    if (dir) return dir;
    if (prompt) return pickPhotosFolder();
    return null;
  }

  async function savePhotoToDisk(roll, file, photosRoot) {
    const dir = photosRoot || (await getPhotosFolder({ prompt: false }));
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
      photosRoot = await getPhotosFolder({ prompt: false, withGesture: true });
    } catch {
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
      alert("Photo is on the card. Click Set Photos Folder and choose the photos folder so it is also saved as photos / " + classFolderName() + " / " + student.roll + ".");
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

  async function pickResultCardFolder() {
    if (!window.showDirectoryPicker) {
      alert("This browser cannot save into a folder. PDFs will download instead. Use Chrome or Edge.");
      return null;
    }
    const dir = await window.showDirectoryPicker({
      id: "sips-result-card-folder",
      mode: "readwrite",
      startIn: "documents",
    });
    state.resultCardDir = dir;
    await storeSaveDir(dir);
    return dir;
  }

  async function restoreResultCardFolder() {
    try {
      const stored = await loadSaveDir();
      if (stored) state.resultCardDir = stored;
    } catch {
      /* ignore */
    }
  }

  async function acquireResultCardFolderOnClick() {
    if (state.resultCardDir) {
      const ok = await folderIfUsable(state.resultCardDir, { withGesture: true });
      if (ok) {
        state.resultCardDir = ok;
        return ok;
      }
      state.resultCardDir = null;
    }
    if (!window.showDirectoryPicker) return null;
    try {
      return await pickResultCardFolder();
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

  async function getClassPdfDirectory(root) {
    let base = root;
    if (String(root.name || "").toLowerCase() !== "result card") {
      base = await root.getDirectoryHandle("Result Card", { create: true });
    }
    return base.getDirectoryHandle(classFolderName(), { create: true });
  }

  async function writePdfFile(pdf, fileName, dir) {
    const blob = pdf.output("blob");
    try {
      if (!dir) {
        pdf.save(fileName);
        return "download";
      }
      const classDir = await getClassPdfDirectory(dir);
      const fileHandle = await classDir.getFileHandle(fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      return "folder";
    } catch (err) {
      if ((err && err.name === "AbortError") || isPickerGestureError(err)) {
        pdf.save(fileName);
        return "download";
      }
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
        });
        doc.querySelectorAll("img").forEach((img) => {
          const src = img.getAttribute("src") || "";
          if (img.closest(".photo-frame")) return;
          if (src && !src.startsWith("data:")) img.remove();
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
    let saveDir = null;
    try {
      saveDir = await acquireResultCardFolderOnClick();
    } catch {
      saveDir = null;
    }
    await printStudents([student], false, saveDir);
  }

  async function printAll() {
    let saveDir = null;
    try {
      saveDir = await acquireResultCardFolderOnClick();
    } catch {
      saveDir = null;
    }
    await printStudents(state.students, true, saveDir);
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
      if (cls && teacher) cls.teacher = teacher;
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
        return { name: src.name, total: src.total || hit.total, col: hit.col };
      }
      return { name: src.name, total: src.total || 0, col: -1 };
    });
    const leftover = sheetSubjects.filter((_, idx) => !used.has(idx));
    let next = 0;
    aligned.forEach((item) => {
      if (item.col < 0 && leftover[next]) {
        item.col = leftover[next].col;
        if (!item.total) item.total = leftover[next].total;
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
    const resultIdx = headerIndex(headers, [/^result$/, /status/]);
    const posIdx = headerIndex(headers, [/position/, /rank/]);
    const totalsRow = headerRow > 0 ? sheet.rows[headerRow - 1] || [] : [];
    const srcSubjects = srcClass?.subjects || [];
    let subjects = [];
    for (let c = 0; c < sheet.rows[headerRow].length; c += 1) {
      const label = cellStr(sheet.rows[headerRow][c]);
      if (!label || isSkipColumn(label)) continue;
      const fromSource = srcSubjects.find((s) => subjectKey(s.name) === subjectKey(label));
      const fromRow = cellNum(totalsRow[c]);
      subjects.push({
        name: fromSource?.name || label,
        total: fromSource?.total || fromRow || 0,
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
      const result = resultIdx >= 0 ? cellStr(row[resultIdx]) : pctRaw >= 33 ? "PASS" : "FAIL";
      students.push({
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
        result,
        position: posIdx >= 0 ? cellNum(row[posIdx]) : null,
      });
    }

    if (!students.length && !subjects.length) return null;
    assignPositions(students);

    const className = String(sheet.name || "").replace(/\s+/g, " ").trim() || "Class";
    return {
      id: className,
      name: className,
      school: {
        name: settings.name || "THE SHOUKAT IDEAL PUBLIC SCHOOL",
        examCurrent: settings.examCurrent || "1ST TERM EXAMINATION 2025",
        examAnnual: settings.examAnnual || "",
        session: settings.session || "",
        className,
        teacher: srcClass?.teacher || "",
        teacherTitle: settings.teacherTitle || "Class Incharge",
        principal: settings.principal || "Haji Shoukat Ali",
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
      ["THE SHOUKAT IDEAL PUBLIC SCHOOL - RESULT CARD SOURCE"],
      ["Master list for HTML import. Class teacher, subjects and total marks on this sheet are used on every result card."],
      [],
      ["School Name", school.name || "THE SHOUKAT IDEAL PUBLIC SCHOOL"],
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
    const topBox = document.getElementById("statTopBox");
    if (topBox) {
      topBox.addEventListener("click", () => {
        const roll = Number(topBox.dataset.roll);
        if (roll) selectRoll(roll);
      });
    }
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
    el.mobilePick.addEventListener("change", (e) => selectRoll(e.target.value));
    if (el.btnPrevStudent) el.btnPrevStudent.addEventListener("click", () => stepStudent(-1));
    if (el.btnNextStudent) el.btnNextStudent.addEventListener("click", () => stepStudent(1));
    document.getElementById("btnImport").addEventListener("click", () => el.excelFile.click());
    document.getElementById("btnExport").addEventListener("click", exportExcel);
    el.excelFile.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (file) {
        try {
          await importExcel(file);
        } catch (err) {
          alert(err.message || "Could not read this Excel file.");
        }
      }
      e.target.value = "";
    });
    document.getElementById("btnPrint").addEventListener("click", printOne);
    document.getElementById("btnPrintAll").addEventListener("click", printAll);
    document.getElementById("btnSaveFolder").addEventListener("click", async () => {
      try {
        const dir = await pickResultCardFolder();
        if (dir) alert("Folder set. PDFs save in Result Card / class / — Print All uses the class name, Print This Student uses the student name.");
      } catch (err) {
        if (err && err.name !== "AbortError") alert("Could not set the folder.");
      }
    });
    document.getElementById("btnPhotosFolder").addEventListener("click", async () => {
      try {
        const dir = await pickPhotosFolder();
        if (dir) {
          await attachPhotosFromFolder();
          renderAll();
          alert("Photos folder set. Files are saved as photos / " + classFolderName() + " / roll number (any image format).");
        }
      } catch (err) {
        if (err && err.name !== "AbortError") alert("Could not set the photos folder.");
      }
    });
    document.getElementById("btnEdit").addEventListener("click", openEditor);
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
        printOne();
      }
    });
    el.cardHost.addEventListener("click", (e) => {
      if (e.target.closest(".photo-frame")) {
        openEditor();
      }
    });
    const designBtns = document.getElementById("designBtns");
    if (designBtns) {
      designBtns.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-design]");
        if (btn) setDesign(btn.dataset.design);
      });
      syncDesignButtons();
    }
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
    restoreResultCardFolder();
    renderAll();
    tryLoadDefaultWorkbook();
  }

  boot();
})();
