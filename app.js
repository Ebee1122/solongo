/**
 * Solongo (Rainbow) Child Development App - Main Javascript Logic
 * Хүүхдийн Хөгжлийн Оношилгоо & Дэмжих Системийн үндсэн логик
 */

// Safe localStorage wrapper for strict browsers/file:// sandbox configurations - NEW
const db = {
  getItem(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return this._mem[key] || null;
    }
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      this._mem[key] = String(value);
    }
  },
  removeItem(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      delete this._mem[key];
    }
  },
  _mem: {}
};

// Апп-ын ерөнхий төлөв (State)
const state = {
  childProfile: {
    nickname: "",
    age: "4-5", // default
    domains: ["language", "social", "motor", "cognitive"] // default all
  },
  isProfileSet: false,
  testAnswers: {}, // questionId: score
  currentQuestionIndex: 0,
  completedTasks: [], // taskIds
  taskEmotions: {}, // taskId: 'love' | 'neutral' | 'sad'
  chatHistory: [],
  streakCount: 0,
  streakLastDate: "",
  activeTab: "profile",
  activeTheme: "light",
  isSpeaking: false,
  synth: window.speechSynthesis,
  activeUtterance: null
};

// Апп ачаалагдах үед ажиллах
document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  loadPersistentData();
  setupEventListeners();
  renderProfileIllustration();
  initSpeechRecognition();
  
  // Хэрэв профайл өмнө нь хадгалагдсан байвал шууд Өдрийн Даалгавар руу орно
  if (state.isProfileSet) {
    updateProfileNames();
    switchTab("dashboard");
  } else {
    switchTab("profile");
  }
});

// 1. Theme (Light/Dark) удирдах
function initTheme() {
  const savedTheme = db.getItem("solongo-theme") || "light";
  state.activeTheme = savedTheme;
  document.documentElement.setAttribute("data-theme", savedTheme);
  updateThemeIcon();
}

function toggleTheme() {
  state.activeTheme = state.activeTheme === "light" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", state.activeTheme);
  db.setItem("solongo-theme", state.activeTheme);
  updateThemeIcon();
}

function updateThemeIcon() {
  const icon = document.querySelector("#theme-toggle-btn i");
  if (!icon) return;
  if (state.activeTheme === "dark") {
    icon.className = "fas fa-sun";
    icon.style.color = "var(--accent-yellow)";
  } else {
    icon.className = "fas fa-moon";
    icon.style.color = "var(--text-main)";
  }
}

// 2. Event Listeners Setup
function setupEventListeners() {
  // Theme Toggle
  const themeBtn = document.getElementById("theme-toggle-btn");
  if (themeBtn) themeBtn.addEventListener("click", toggleTheme);

  // Navigation Tabs
  const tabButtons = document.querySelectorAll(".nav-tab");
  tabButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      const tabName = btn.getAttribute("data-tab");
      switchTab(tabName);
    });
  });

  // Profile Form - Age chip click
  const ageChips = document.querySelectorAll(".age-chip");
  ageChips.forEach(chip => {
    chip.addEventListener("click", () => {
      ageChips.forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      state.childProfile.age = chip.getAttribute("data-age");
      renderProfileIllustration();
    });
  });

  // Profile Form - Submit
  const profileForm = document.getElementById("profile-setup-form");
  if (profileForm) {
    profileForm.addEventListener("submit", (e) => {
      e.preventDefault();
      saveProfile();
    });
  }

  // Growth Calculator Form - Submit
  const growthForm = document.getElementById("growth-calc-form");
  if (growthForm) {
    growthForm.addEventListener("submit", (e) => {
      e.preventDefault();
      calculateGrowth();
    });
  }

  // AI Chat Send Button & Input
  const chatInput = document.getElementById("chat-message-input");
  const chatSendBtn = document.getElementById("chat-send-btn");
  if (chatSendBtn && chatInput) {
    // Event listener давхардахаас сэргийлж цэвэрлэнэ
    chatSendBtn.replaceWith(chatSendBtn.cloneNode(true));
    chatInput.replaceWith(chatInput.cloneNode(true));
    
    const newSendBtn = document.getElementById("chat-send-btn");
    const newInput = document.getElementById("chat-message-input");
    
    newSendBtn.addEventListener("click", handleUserMessage);
    newInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter") handleUserMessage();
    });
  }

  // Predefined AI Topics Click
  const topicChips = document.querySelectorAll(".topic-chip");
  topicChips.forEach(chip => {
    chip.addEventListener("click", () => {
      topicChips.forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      const topic = chip.getAttribute("data-topic");
      triggerSimulatedAITopic(topic);
    });
  });

  // Video Modal Close
  const modalClose = document.getElementById("video-modal-close-btn");
  const videoModal = document.getElementById("video-modal-overlay");
  if (modalClose && videoModal) {
    modalClose.addEventListener("click", closeVideoModal);
    videoModal.addEventListener("click", (e) => {
      if (e.target === videoModal) closeVideoModal();
    });
  }

  // Test Answer options (Delegated)
  const optionsContainer = document.getElementById("question-options-list");
  if (optionsContainer) {
    optionsContainer.addEventListener("click", (e) => {
      const optionBtn = e.target.closest(".option-btn");
      if (!optionBtn) return;
      
      const score = parseInt(optionBtn.getAttribute("data-score"), 10);
      selectTestOption(score);
    });
  }

  // Test Next/Back Navigation
  const prevBtn = document.getElementById("test-prev-btn");
  const nextBtn = document.getElementById("test-next-btn");
  if (prevBtn) prevBtn.addEventListener("click", testGoBack);
  if (nextBtn) nextBtn.addEventListener("click", testGoNext);

  // Retake test button
  const retakeBtn = document.getElementById("retake-test-btn");
  if (retakeBtn) retakeBtn.addEventListener("click", resetTest);

  // OpenAI Settings Modal Event Listeners
  const settingsToggle = document.getElementById("settings-toggle-btn");
  const settingsModal = document.getElementById("settings-modal-overlay");
  const settingsClose = document.getElementById("settings-modal-close-btn");
  const settingsSave = document.getElementById("settings-save-btn");
  const settingsClear = document.getElementById("settings-clear-btn");
  const apiKeyInput = document.getElementById("openai-api-key");

  if (settingsToggle && settingsModal) {
    settingsToggle.addEventListener("click", () => {
      const key = db.getItem("solongo_openai_key") || "";
      if (apiKeyInput) apiKeyInput.value = key;
      settingsModal.classList.add("active");
      document.body.style.overflow = "hidden";
    });
  }
  if (settingsClose && settingsModal) {
    settingsClose.addEventListener("click", () => {
      settingsModal.classList.remove("active");
      document.body.style.overflow = "auto";
    });
    settingsModal.addEventListener("click", (e) => {
      if (e.target === settingsModal) {
        settingsModal.classList.remove("active");
        document.body.style.overflow = "auto";
      }
    });
  }
  if (settingsSave && apiKeyInput && settingsModal) {
    settingsSave.addEventListener("click", () => {
      const key = apiKeyInput.value.trim();
      if (key && !key.startsWith("sk-")) {
        alert("Хүчингүй OpenAI API Key байна. Түлхүүр нь 'sk-' гэж эхлэх ёстой.");
        return;
      }
      db.setItem("solongo_openai_key", key);
      showNotification("API Key амжилттай хадгалагдлаа! Ухаалаг AI бэлэн боллоо.");
      settingsModal.classList.remove("active");
      document.body.style.overflow = "auto";
    });
  }
  if (settingsClear && apiKeyInput && settingsModal) {
    settingsClear.addEventListener("click", () => {
      db.removeItem("solongo_openai_key");
      apiKeyInput.value = "";
      showNotification("API Key устгагдлаа. AI зөвлөх систем арын өгөгдлийн сангаас ажиллана.");
      settingsModal.classList.remove("active");
      document.body.style.overflow = "auto";
    });
  }
}

// 3. Tab Switching Navigation
function switchTab(tabName) {
  // Хэрэв профайл үүсгээгүй бол бусад хэсэг рүү орохыг хязгаарлана (Зөвхөн анхааруулга өгөх эсвэл профайл руу буцаах)
  if (tabName !== "profile" && !state.isProfileSet) {
    alert("Эхлээд хүүхдийнхээ профайлыг үүсгэж хадгална уу!");
    switchTab("profile");
    return;
  }

  // Идэвхтэй табыг шинэчлэх
  state.activeTab = tabName;
  
  // Header-ийн товчлууруудыг шинэчлэх
  const tabButtons = document.querySelectorAll(".nav-tab");
  tabButtons.forEach(btn => {
    if (btn.getAttribute("data-tab") === tabName) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });

  // Бүх цонхнуудыг нууж, зөвхөн идэвхтэйг харуулах
  const appViews = document.querySelectorAll(".app-view");
  appViews.forEach(view => {
    if (view.id === `${tabName}-view`) {
      view.classList.add("active");
    } else {
      view.classList.remove("active");
    }
  });

  // Дууг зогсоох (цонх шилжих үед)
  stopSpeaking();

  // Хэсэг бүрийн өөрийнх нь зуралт (rendering) хийх
  if (tabName === "diagnosis") {
    renderDiagnosticTest();
  } else if (tabName === "dashboard") {
    renderDashboard();
  } else if (tabName === "ai-advisor") {
    initChatAdvisor();
  } else if (tabName === "resources") {
    renderResources();
  }

  // Дээшээ гүйлгэх
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 4. Profile Management Logic
function renderProfileIllustration() {
  const avatarInner = document.getElementById("avatar-illustration");
  if (!avatarInner) return;

  const emojiMap = {
    "2-3": "👶", // Baby
    "4-5": "👧", // Kid
    "6-7": "🧒"  // Older Kid
  };

  avatarInner.textContent = emojiMap[state.childProfile.age] || "👶";
  avatarInner.style.animation = "float 3s ease-in-out infinite";
}

function saveProfile() {
  const nicknameInput = document.getElementById("child-nickname");
  const nickname = nicknameInput.value.trim() || "Миний Хүүхэд";
  
  // Сонгогдсон хөгжлийн чиглэлүүдийг авах
  const selectedDomains = [];
  const checkboxes = document.querySelectorAll(".domain-checkbox input:checked");
  checkboxes.forEach(cb => {
    selectedDomains.push(cb.value);
  });

  if (selectedDomains.length === 0) {
    alert("Дор хаяж нэг хөгжлийн чиглэл сонгоно уу!");
    return;
  }

  // Төлөвийг хадгалах
  state.childProfile.nickname = nickname;
  state.childProfile.domains = selectedDomains;
  state.isProfileSet = true;

  // Өдөр тутмын даалгавруудыг шинээр үүсгэх
  initializeDailyTasks();
  
  // Бажууд анхны байдалд
  savePersistentData();

  // Хэрэглэгчид баяр хүргэх болон дараагийн цонх руу шилжүүлэх
  showWelcomeAnimation(nickname);
}

function showWelcomeAnimation(nickname) {
  const card = document.querySelector("#profile-view .glass-card");
  if (!card) return;

  // Идэвхтэй дайралтыг өөрчлөх
  const originalHTML = card.innerHTML;
  card.innerHTML = `
    <div style="text-align: center; padding: 3rem 0; animation: fade-in 0.5s ease forwards;">
      <div style="font-size: 5rem; margin-bottom: 1.5rem;">🌈</div>
      <h3 style="font-family: var(--font-title); font-size: 2rem; font-weight: 800; margin-bottom: 1rem;">
        Амжилттай хадгалагдлаа!
      </h3>
      <p style="color: var(--text-muted); font-size: 1.1rem; max-width: 500px; margin: 0 auto 2rem auto;">
        Бид <strong>${nickname}</strong>-ийн <strong>${state.childProfile.age} насны</strong> онцлогт тохирсон хөгжлийн тестүүд болон өдөр тутмын хөгжүүлэх даалгавруудыг бэлдлээ.
      </p>
      <div style="display: flex; justify-content: center; gap: 1rem;">
        <button class="btn btn-primary" id="start-test-btn-anim">Оношилгоо эхлэх 🚀</button>
      </div>
    </div>
  `;

  // Даалгавар хэсгийн нэрийг шинэчлэх
  updateProfileNames();

  document.getElementById("start-test-btn-anim").addEventListener("click", () => {
    // Картыг буцааж хэвэнд нь оруулах (буцаж ирэхэд хэрэглэгдэх тул)
    card.innerHTML = originalHTML;
    
    // Элементийн утгуудыг сэргээх
    document.getElementById("child-nickname").value = state.childProfile.nickname;
    const ageChips = document.querySelectorAll(".age-chip");
    ageChips.forEach(c => {
      if (c.getAttribute("data-age") === state.childProfile.age) {
        c.classList.add("active");
      } else {
        c.classList.remove("active");
      }
    });
    const cbs = document.querySelectorAll(".domain-checkbox input");
    cbs.forEach(cb => {
      cb.checked = state.childProfile.domains.includes(cb.value);
    });

    setupEventListeners(); // холболтуудыг дахин хийнэ
    switchTab("diagnosis");
  });
}

function updateProfileNames() {
  const names = document.querySelectorAll(".child-name-placeholder");
  names.forEach(n => {
    n.textContent = state.childProfile.nickname;
  });
  const ages = document.querySelectorAll(".child-age-placeholder");
  ages.forEach(a => {
    a.textContent = state.childProfile.age;
  });
}

// 5. Diagnostic Assessment (Test) Logic
function renderDiagnosticTest() {
  const age = state.childProfile.age;
  const questions = mockData.diagnosticTests[age];

  if (!questions || questions.length === 0) {
    alert("Энэ насанд тохирох тест хараахан бэлэн болоогүй байна.");
    return;
  }

  // Тестийн хуудсыг харуулах, үр дүнгийн хуудсыг нуух
  document.getElementById("test-active-container").style.display = "block";
  document.getElementById("test-results-container").style.display = "none";

  const question = questions[state.currentQuestionIndex];
  
  // Домейн нэр орчуулга & Ангилал
  const domainBadge = document.getElementById("q-domain-badge");
  domainBadge.className = `question-domain domain-badge-${question.domain}`;
  domainBadge.textContent = question.domainName;

  // Асуултын дугаар болон текст
  document.getElementById("q-text").textContent = question.text;

  // Ахицын хувь
  const progressPercent = Math.round((state.currentQuestionIndex / questions.length) * 100);
  document.getElementById("test-progress-bar").style.width = `${progressPercent}%`;
  document.getElementById("test-progress-text").textContent = `Асуулт ${state.currentQuestionIndex + 1} / ${questions.length}`;

  // Хариултын сонголтууд зурах
  const optionsList = document.getElementById("question-options-list");
  optionsList.innerHTML = "";

  const savedAnswer = state.testAnswers[question.id];

  question.options.forEach((opt) => {
    const isSelected = savedAnswer !== undefined && savedAnswer === opt.score;
    const btn = document.createElement("button");
    btn.className = `option-btn ${isSelected ? "selected" : ""}`;
    btn.setAttribute("data-score", opt.score);
    btn.innerHTML = `
      <span>${opt.text}</span>
      <div class="option-btn-dot"></div>
    `;
    optionsList.appendChild(btn);
  });

  // Өмнөх товчлуурыг удирдах
  const prevBtn = document.getElementById("test-prev-btn");
  if (state.currentQuestionIndex === 0) {
    prevBtn.style.visibility = "hidden";
  } else {
    prevBtn.style.visibility = "visible";
  }

  // Дараах/Дуусгах товчлуурыг удирдах
  const nextBtn = document.getElementById("test-next-btn");
  if (state.currentQuestionIndex === questions.length - 1) {
    nextBtn.innerHTML = `Үр дүн үзэх <i class="fas fa-chart-pie" style="margin-left: 0.5rem;"></i>`;
  } else {
    nextBtn.innerHTML = `Дараах <i class="fas fa-arrow-right" style="margin-left: 0.5rem;"></i>`;
  }
}

function selectTestOption(score) {
  const age = state.childProfile.age;
  const questions = mockData.diagnosticTests[age];
  const question = questions[state.currentQuestionIndex];
  
  // Төлөвт хадгалах
  state.testAnswers[question.id] = score;
  savePersistentData();

  // Сонгосон харагдацыг идэвхжүүлэх
  const optionButtons = document.querySelectorAll("#question-options-list .option-btn");
  optionButtons.forEach(btn => {
    if (parseInt(btn.getAttribute("data-score"), 10) === score) {
      btn.classList.add("selected");
    } else {
      btn.classList.remove("selected");
    }
  });

  // Бага зэрэг хүлээлт үүсгээд дараагийн асуулт руу шилжих (хэрэглэгчийн туршлагыг сайжруулах)
  setTimeout(() => {
    testGoNext();
  }, 350);
}

function testGoBack() {
  if (state.currentQuestionIndex > 0) {
    state.currentQuestionIndex--;
    savePersistentData();
    renderDiagnosticTest();
  }
}

function testGoNext() {
  const age = state.childProfile.age;
  const questions = mockData.diagnosticTests[age];
  const question = questions[state.currentQuestionIndex];

  // Сонголт хийсэн эсэхийг шалгах
  if (state.testAnswers[question.id] === undefined) {
    alert("Хариултаа сонгоно үү!");
    return;
  }

  if (state.currentQuestionIndex < questions.length - 1) {
    state.currentQuestionIndex++;
    savePersistentData();
    renderDiagnosticTest();
  } else {
    // Тест дууссан, үр дүнг тооцоолох
    calculateAndShowResults();
  }
}

function resetTest() {
  state.testAnswers = {};
  state.currentQuestionIndex = 0;
  savePersistentData();
  renderDiagnosticTest();
}

// 6. Test Results & SVG Chart Visualization
function calculateAndShowResults() {
  const age = state.childProfile.age;
  const questions = mockData.diagnosticTests[age];
  
  // Домейн бүрээр оноо ангилах
  const domainScores = {
    language: { earned: 0, max: 0, name: "Хэл яриа" },
    social: { earned: 0, max: 0, name: "Нийгэмшихүй" },
    motor: { earned: 0, max: 0, name: "Бие бялдар" },
    cognitive: { earned: 0, max: 0, name: "Танин мэдэхүй" }
  };

  questions.forEach(q => {
    const score = state.testAnswers[q.id] || 0;
    domainScores[q.domain].earned += score;
    domainScores[q.domain].max += 2; // асуулт бүр макс 2 оноотой
  });

  // Хувийг тооцоолох
  const domainPercentages = {};
  Object.keys(domainScores).forEach(key => {
    const earned = domainScores[key].earned;
    const max = domainScores[key].max;
    domainPercentages[key] = max > 0 ? Math.round((earned / max) * 100) : 100;
  });

  // Дэлгэц шилжүүлэх
  document.getElementById("test-active-container").style.display = "none";
  document.getElementById("test-results-container").style.display = "block";

  // SVG Радар диаграмм зурах
  drawRadarChart(domainPercentages);

  // Онооны карт зурах
  renderDomainScoreCards(domainScores, domainPercentages);

  // Оношилгоо хийсний тул Баж нээх
  unlockBadge("badge-diagnosed");
  savePersistentData();
}

function drawRadarChart(percentages) {
  const svg = document.getElementById("results-radar-chart");
  if (!svg) return;

  const age = state.childProfile.age;
  const center = 150;
  const maxRadius = 90;
  const domains = [
    { key: "language", label: "Хэл яриа (Up)", angle: -Math.PI / 2 },
    { key: "motor", label: "Бие бялдар (Right)", angle: 0 },
    { key: "social", label: "Нийгэмшихүй (Down)", angle: Math.PI / 2 },
    { key: "cognitive", label: "Танин мэдэхүй (Left)", angle: Math.PI }
  ];

  // Гүнзгий цэвэрлэх
  svg.innerHTML = "";

  // 1. Арын тор зурах (Concentric grids - 25%, 50%, 75%, 100%)
  const gridLevels = [0.25, 0.50, 0.75, 1.0];
  gridLevels.forEach((level) => {
    const r = maxRadius * level;
    // Алмаз хэлбэртэй тор зурах
    let pathData = "";
    domains.forEach((d, i) => {
      const x = center + r * Math.cos(d.angle);
      const y = center + r * Math.sin(d.angle);
      pathData += (i === 0 ? "M" : "L") + ` ${x},${y}`;
    });
    pathData += " Z";

    const gridPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    gridPath.setAttribute("d", pathData);
    gridPath.setAttribute("fill", "none");
    gridPath.setAttribute("stroke", "var(--card-border)");
    gridPath.setAttribute("stroke-width", "1");
    gridPath.setAttribute("stroke-dasharray", level === 1.0 ? "none" : "3,3");
    svg.appendChild(gridPath);
  });

  // 2. Тэнхлэгийн шугамуудыг татах
  domains.forEach((d) => {
    const x = center + maxRadius * Math.cos(d.angle);
    const y = center + maxRadius * Math.sin(d.angle);

    const axisLine = document.createElementNS("http://www.w3.org/2000/svg", "line");
    axisLine.setAttribute("x1", center);
    axisLine.setAttribute("y1", center);
    axisLine.setAttribute("x2", x);
    axisLine.setAttribute("y2", y);
    axisLine.setAttribute("stroke", "var(--card-border)");
    axisLine.setAttribute("stroke-width", "1");
    svg.appendChild(axisLine);
  });

  // 3. Дундаж насны харьцуулах тор зурах (Reference world average milestone polygon - NEW)
  const averages = mockData.milestoneAverages[age] || { language: 75, social: 75, motor: 75, cognitive: 75 };
  let refPolyPoints = "";
  domains.forEach((d) => {
    const percent = averages[d.key] / 100;
    const r = maxRadius * percent;
    const x = center + r * Math.cos(d.angle);
    const y = center + r * Math.sin(d.angle);
    refPolyPoints += `${x},${y} `;
  });

  const refPoly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  refPoly.setAttribute("points", refPolyPoints.trim());
  refPoly.setAttribute("class", "radar-grid-reference");
  svg.appendChild(refPoly);

  // 4. Үр дүнгийн олон өнцөгт зурах (Data polygon)
  let polyPoints = "";
  const dataPoints = [];
  domains.forEach((d) => {
    const percent = percentages[d.key] / 100;
    const r = maxRadius * percent;
    const x = center + r * Math.cos(d.angle);
    const y = center + r * Math.sin(d.angle);
    polyPoints += `${x},${y} `;
    dataPoints.push({ x, y, key: d.key, value: percentages[d.key] });
  });

  // Полигон зураас
  const dataPoly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  dataPoly.setAttribute("points", polyPoints.trim());
  dataPoly.setAttribute("fill", "rgba(26, 188, 156, 0.35)");
  dataPoly.setAttribute("stroke", "var(--accent-secondary)");
  dataPoly.setAttribute("stroke-width", "3");
  svg.appendChild(dataPoly);

  // Өгөгдлийн цэгүүд дээр жижиг дугуйнууд тавих
  dataPoints.forEach((pt) => {
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", pt.x);
    circle.setAttribute("cy", pt.y);
    circle.setAttribute("r", "5");
    circle.setAttribute("fill", "white");
    circle.setAttribute("stroke", "var(--accent-secondary)");
    circle.setAttribute("stroke-width", "3");
    
    // Хүрэх үед анимаци орох
    circle.innerHTML = `<title>${pt.value}%</title>`;
    svg.appendChild(circle);
  });

  // 5. Текстийн шошго тавих
  const labelPositions = [
    { text: "Хэл яриа", x: center, y: center - maxRadius - 15, anchor: "middle" },
    { text: "Бие бялдар", x: center + maxRadius + 10, y: center + 5, anchor: "start" },
    { text: "Нийгэмшихүй", x: center, y: center + maxRadius + 22, anchor: "middle" },
    { text: "Танин мэдэхүй", x: center - maxRadius - 10, y: center + 5, anchor: "end" }
  ];

  labelPositions.forEach((lbl, i) => {
    const textNode = document.createElementNS("http://www.w3.org/2000/svg", "text");
    textNode.setAttribute("x", lbl.x);
    textNode.setAttribute("y", lbl.y);
    textNode.setAttribute("text-anchor", lbl.anchor);
    textNode.setAttribute("fill", "var(--text-main)");
    textNode.setAttribute("font-family", "var(--font-title)");
    textNode.setAttribute("font-size", "11px");
    textNode.setAttribute("font-weight", "700");
    textNode.textContent = `${lbl.text} (${percentages[domains[i].key]}%)`;
    svg.appendChild(textNode);
  });

  // 6. Legend зурах (World average vs Child)
  let legend = svg.nextElementSibling;
  if (legend && legend.className === "chart-legend") {
    legend.remove();
  }
  legend = document.createElement("div");
  legend.className = "chart-legend";
  legend.style.display = "flex";
  legend.style.justifyContent = "center";
  legend.style.gap = "1.2rem";
  legend.style.fontSize = "0.82rem";
  legend.style.marginTop = "0.75rem";
  legend.style.fontWeight = "700";
  legend.innerHTML = `
    <span style="display: flex; align-items: center; gap: 0.3rem;"><span style="width: 12px; height: 12px; background: rgba(26,188,156,0.35); border: 2px solid var(--accent-secondary); display: inline-block; border-radius: 3px;"></span> Таны хүүхэд</span>
    <span style="display: flex; align-items: center; gap: 0.3rem;"><span style="width: 12px; height: 12px; border: 1.5px dashed var(--accent-tertiary); background: rgba(108,92,231,0.05); display: inline-block; border-radius: 3px;"></span> Насны дундаж</span>
  `;
  svg.parentNode.insertBefore(legend, svg.nextSibling);
}

function renderDomainScoreCards(scores, percentages) {
  const container = document.getElementById("results-domain-cards");
  const adviceListContainer = document.getElementById("results-advice-list");
  if (!container || !adviceListContainer) return;

  container.innerHTML = "";
  adviceListContainer.innerHTML = "";

  const domainData = [
    { key: "language", name: "Хэл ярианы хөгжил", icon: "💬", color: "var(--accent-primary)" },
    { key: "social", name: "Нийгэмшихүй & Сэтгэл хөдлөл", icon: "🤝", color: "var(--accent-pink)" },
    { key: "motor", name: "Бие бялдар & Хөдөлгөөн", icon: "🏃‍♂️", color: "var(--accent-secondary)" },
    { key: "cognitive", name: "Танин мэдэхүй & Анхаарал", icon: "💡", color: "var(--accent-tertiary)" }
  ];

  domainData.forEach((d) => {
    const percent = percentages[d.key];
    const earned = scores[d.key].earned;
    const max = scores[d.key].max;

    // Хөгжлийн түвшин тодорхойлох
    let statusLabel = "";
    let statusColor = "";
    let adviceText = "";

    if (percent >= 80) {
      statusLabel = "Насны хөгжил хэвийн / Маш сайн";
      statusColor = "var(--accent-secondary)";
      adviceText = `Хүүхдийн тань ${d.name} маш сайн түвшинд байна. Хөгжлийг нь улам бататгаж, өдөр тутмын сонирхолтой тоглоомоор дэмжээрэй.`;
    } else if (percent >= 50) {
      statusLabel = "Дунд зэрэг / Анхаарах хэрэгтэй";
      statusColor = "var(--accent-yellow)";
      adviceText = `Хүүхдийн тань ${d.name} зарим зүйлс дээр сайжруулах шаардлагатай. Манай өдөр тутмын даалгавар хэсгийн тоглоомуудыг байнга хийхийг зөвлөж байна.`;
    } else {
      statusLabel = "Дэмжлэг & Оношилгоо шаардлагатай";
      statusColor = "var(--accent-primary)";
      adviceText = `Хүүхдийн тань ${d.name} бусад үеийнхнээсээ жаахан хоцрох хандлагатай байна. Санаа зовох хэрэггүй, өдөр бүр зориулалтын даалгавар тоглуулахаас гадна мэргэжилтнээс зөвлөгөө авч болно.`;
    }

    // Карт үүсгэх
    const scoreCard = document.createElement("div");
    scoreCard.className = "domain-score-card";
    scoreCard.innerHTML = `
      <div class="domain-icon-circle" style="background-color: ${d.color}">${d.icon}</div>
      <div class="domain-score-info">
        <div class="domain-score-title-row">
          <h4>${d.name}</h4>
          <span class="domain-score-value">${percent}% (${earned}/${max})</span>
        </div>
        <div class="domain-score-bar-bg">
          <div class="domain-score-bar-fill" style="width: ${percent}%; background-color: ${d.color}"></div>
        </div>
      </div>
    `;
    container.appendChild(scoreCard);

    // Зөвлөмжийн хуудас үүсгэх
    const adviceItem = document.createElement("div");
    adviceItem.className = "recommendation-item";
    adviceItem.style.borderLeftColor = d.color;
    adviceItem.innerHTML = `
      <h4 style="display: flex; align-items: center; gap: 0.5rem;">
        <span>${d.icon}</span> ${d.name}
      </h4>
      <div style="font-size: 0.78rem; font-weight: 800; text-transform: uppercase; color: ${statusColor}; margin-bottom: 0.4rem;">
        ${statusLabel}
      </div>
      <p>${adviceText}</p>
    `;
    adviceListContainer.appendChild(adviceItem);
  });
}

// 7. Dashboard View (Daily Tasks & Badges Logic)
function initializeDailyTasks() {
  const age = state.childProfile.age;
  const allTasks = mockData.dailyTasks[age] || [];
  
  // Профайлын сонгосон чиглэлээр шүүх эсвэл бүгдийг нь оруулах
  const profileDomains = state.childProfile.domains;
  const filtered = allTasks.filter(task => profileDomains.includes(task.domain));
  
  // Хэрэв шүүгдсэн нь хэт цөөн бол (3-аас цөөн) бүх даалгавруудыг оруулна
  const finalTasks = filtered.length >= 3 ? filtered : allTasks;

  // Апп-ын төлөвт даалгаврыг хадгалах
  state.dailyTasks = finalTasks.map(task => ({
    ...task,
    completed: false
  }));

  state.completedTasks = [];
}

function renderDashboard() {
  updateProfileNames();

  const container = document.getElementById("daily-tasks-list");
  if (!container) return;

  container.innerHTML = "";

  if (!state.dailyTasks || state.dailyTasks.length === 0) {
    container.innerHTML = `<p style="color: var(--text-muted); text-align: center;">Даалгавар олдсонгүй.</p>`;
    return;
  }

  // Даалгавар бүрийг зурах
  state.dailyTasks.forEach((task) => {
    const card = document.createElement("div");
    card.className = `task-card ${task.completed ? "completed" : ""}`;
    card.id = `task-card-${task.id}`;
    
    // Ангиллын өнгөний код
    const badgeColors = {
      language: "var(--accent-primary)",
      social: "var(--accent-pink)",
      motor: "var(--accent-secondary)",
      cognitive: "var(--accent-tertiary)"
    };
    
    const savedEmotion = state.taskEmotions && state.taskEmotions[task.id];

    card.innerHTML = `
      <div class="task-checkbox-container">
        <div class="task-checkbox" onclick="toggleTaskCompletion(${task.id})">
          <svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"></path></svg>
        </div>
      </div>
      <div class="task-details">
        <div class="task-meta">
          <span class="task-badge" style="background-color: ${badgeColors[task.domain] || "var(--accent-secondary)"}">${task.domainName}</span>
          <span class="task-duration"><i class="far fa-clock"></i> ${task.duration}</span>
        </div>
        <h4>${task.title}</h4>
        <p>${task.description}</p>
        
        <!-- Child emotion selector - NEW -->
        <div class="emotion-selector" id="emotion-selector-${task.id}">
          <span class="emotion-label">Сэтгэл хөдлөл:</span>
          <button type="button" class="emotion-btn-item ${savedEmotion === 'love' ? 'selected' : ''}" onclick="logTaskEmotion(${task.id}, 'love', this)" title="Маш их таалагдсан">😍</button>
          <button type="button" class="emotion-btn-item ${savedEmotion === 'neutral' ? 'selected' : ''}" onclick="logTaskEmotion(${task.id}, 'neutral', this)" title="Дундаж">🙂</button>
          <button type="button" class="emotion-btn-item ${savedEmotion === 'sad' ? 'selected' : ''}" onclick="logTaskEmotion(${task.id}, 'sad', this)" title="Дургүй байсан">😢</button>
        </div>
      </div>
    `;
    container.appendChild(card);
  });

  // Progress update
  updateTasksProgressVisuals();
  
  // Badges update
  updateBadgesVisuals();
  
  // Streak display
  updateStreakDisplay();
}

function toggleTaskCompletion(taskId) {
  const task = state.dailyTasks.find(t => t.id === taskId);
  if (!task) return;

  task.completed = !task.completed;

  // Идэвхтэй картны хэв маягийг солих
  const card = document.getElementById(`task-card-${taskId}`);
  if (card) {
    if (task.completed) {
      card.classList.add("completed");
      playConfettiEffect();
      updateStreakOnTaskCompletion(); // Streak update!
    } else {
      card.classList.remove("completed");
    }
  }

  // Төлөвийг шинэчлэх
  const completedIds = state.dailyTasks.filter(t => t.completed).map(t => t.id);
  state.completedTasks = completedIds;

  // Дэлгэцийн үзүүлэлт болон Бажуудыг шинэчлэх
  updateTasksProgressVisuals();
  checkAndUnlockBadges();
  savePersistentData();
}

function updateTasksProgressVisuals() {
  const total = state.dailyTasks.length;
  const completed = state.dailyTasks.filter(t => t.completed).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  // Текстийг шинэчлэх
  document.getElementById("dashboard-progress-ratio").textContent = `${completed}/${total}`;
  document.getElementById("dashboard-progress-percentage").textContent = `${percent}%`;

  // SVG дугуй график (хийвэл маш гоё харагдана, эсвэл дашбоардын ахицын хувь)
  const dashboardProgressFill = document.getElementById("dashboard-progress-fill");
  if (dashboardProgressFill) {
    dashboardProgressFill.style.width = `${percent}%`;
  }
}

// Confetti Effect (Хөгжилтэй микро анимаци)
function playConfettiEffect() {
  // Апп-д нэмэлт өнгөлөг цэгүүд харуулах
  const canvas = document.createElement("div");
  canvas.style.position = "fixed";
  canvas.style.top = "0";
  canvas.style.left = "0";
  canvas.style.width = "100vw";
  canvas.style.height = "100vh";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "999";
  document.body.appendChild(canvas);

  const colors = ["#FF5E36", "#1ABC9C", "#6C5CE7", "#FF6B8B", "#FFA502"];
  
  for (let i = 0; i < 40; i++) {
    const dot = document.createElement("div");
    const color = colors[Math.floor(Math.random() * colors.length)];
    const size = Math.random() * 8 + 6;
    
    dot.style.position = "absolute";
    dot.style.left = `${Math.random() * 100}vw`;
    dot.style.top = `-20px`;
    dot.style.width = `${size}px`;
    dot.style.height = `${size}px`;
    dot.style.borderRadius = "50%";
    dot.style.backgroundColor = color;
    dot.style.opacity = Math.random() * 0.7 + 0.3;
    dot.style.transform = `rotate(${Math.random() * 360}deg)`;
    
    // Анимаци оруулах
    const animDuration = Math.random() * 1.5 + 1.2;
    dot.style.transition = `all ${animDuration}s cubic-bezier(0.1, 0.8, 0.3, 1)`;
    canvas.appendChild(dot);

    // Дараагийн фрэйм дээр доош унах
    setTimeout(() => {
      dot.style.top = `100vh`;
      dot.style.left = `${parseFloat(dot.style.left) + (Math.random() * 20 - 10)}vw`;
    }, 10);
  }

  // Цэвэрлэх
  setTimeout(() => {
    canvas.remove();
  }, 3000);
}

// 8. Gamification Badges
const badges = {
  "badge-first-task": { title: "Эхний Алхам", unlocked: false, desc: "Анхны даалгавраа амжилттай биелүүллээ!" },
  "badge-diagnosed": { title: "Оношилгоо хийсэн", unlocked: false, desc: "Хүүхдийнхээ оношилгоог дуусгалаа!" },
  "badge-perfect-day": { title: "Хөгжүүлэгч Ээж/Аав", unlocked: false, desc: "Өдрийн бүх даалгаврыг дуусгалаа!" },
  "badge-active-parent": { title: "Идэвхтэй Эцэг Эх", unlocked: false, desc: "Дуу хоолойгоор AI-аас тусламж авлаа!" }
};

function checkAndUnlockBadges() {
  const completedCount = state.dailyTasks.filter(t => t.completed).length;
  const totalCount = state.dailyTasks.length;

  // 1. Анхны даалгавар
  if (completedCount >= 1) {
    unlockBadge("badge-first-task");
  }

  // 2. Өдрийн бүх даалгавар
  if (completedCount === totalCount && totalCount > 0) {
    unlockBadge("badge-perfect-day");
  }

  updateBadgesVisuals();
}

function unlockBadge(badgeKey) {
  if (badges[badgeKey] && !badges[badgeKey].unlocked) {
    badges[badgeKey].unlocked = true;
    
    // Баж нээгдсэн тухай жижиг мэдэгдэл дэлгэц дээр харуулах
    showNotification(`🏆 Шинэ ололт: "${badges[badgeKey].title}" баж нээгдлээ!`);
    db.setItem(`badge_unlocked_${badgeKey}`, "true"); // NEW
    savePersistentData();
  }
}

function updateBadgesVisuals() {
  Object.keys(badges).forEach((key) => {
    const badge = badges[key];
    const badgeEl = document.getElementById(key);
    if (badgeEl) {
      if (badge.unlocked) {
        badgeEl.classList.add("unlocked");
      } else {
        badgeEl.classList.remove("unlocked");
      }
    }
  });
}

function showNotification(text) {
  const notif = document.createElement("div");
  notif.style.position = "fixed";
  notif.style.bottom = "20px";
  notif.style.right = "20px";
  notif.style.background = "linear-gradient(135deg, var(--accent-tertiary), var(--accent-pink))";
  notif.style.color = "white";
  notif.style.padding = "1rem 1.5rem";
  notif.style.borderRadius = "14px";
  notif.style.boxShadow = "var(--shadow-lg)";
  notif.style.fontWeight = "700";
  notif.style.zIndex = "10000";
  notif.style.animation = "fade-in 0.3s ease-out forwards";
  
  document.body.appendChild(notif);
  notif.textContent = text;

  setTimeout(() => {
    notif.style.animation = "fade-in 0.3s ease-out reverse forwards";
    setTimeout(() => notif.remove(), 300);
  }, 4000);
}

// 9. AI Parenting Consultant Chat Logic
function initChatAdvisor() {
  const messagesArea = document.getElementById("chat-messages");
  if (!messagesArea) return;

  // Хэрэв чат хоосон бол эхний урилгыг хэвлэх
  if (state.chatHistory.length === 0) {
    messagesArea.innerHTML = "";
    
    const introText = `Сайн байна уу, ээж/аав аа! Ухаалаг зөвлөх **Солонго** бэлэн боллоо. Таны хүүхэд <strong>${state.childProfile.nickname}</strong>-д зан төлөвийн эсвэл хүмүүжлийн ямар нэгэн асуудал тулгарч байна уу?
    
Доорх **бэлэн асуудлуудаас** сонгож зөвлөгөө авах эсвэл гараас өөрийнхөөрөө бичиж асуугаарай! 👇`;

    addChatMessage("bot", introText, true);
  } else {
    // Түүхийг дахин зурах
    messagesArea.innerHTML = "";
    state.chatHistory.forEach((msg) => {
      addChatMessage(msg.sender, msg.text, msg.formatted);
    });
  }
}

function handleUserMessage() {
  const chatInput = document.getElementById("chat-message-input");
  if (!chatInput) return;

  const text = chatInput.value.trim();
  if (!text) return;

  // Оруулах талбарыг цэвэрлэх
  chatInput.value = "";

  // Хэрэглэгчийн мессежийг чатад нэмэх
  addChatMessage("user", text);
  state.chatHistory.push({ sender: "user", text: text });
  savePersistentData();

  // Бичиж байгаа анимаци харуулах
  showChatTypingIndicator(true);

  // Бодит OpenAI API Key байгаа эсэхийг шалгах
  const apiKey = db.getItem("solongo_openai_key");
  if (apiKey) {
    callOpenAI(apiKey, text);
  } else {
    // NLP keywords ашиглан локал хариулах
    setTimeout(() => {
      showChatTypingIndicator(false);
      runLocalNLPResponse(text);
    }, 1200);
  }
}

function runLocalNLPResponse(text) {
  // Өгөгдлийн сангаас тохирох түлхүүр үг олох
  let matchedItem = null;
  for (const item of mockData.aiDatabase) {
    if (item.keywords.some(keyword => text.toLowerCase().includes(keyword))) {
      matchedItem = item;
      break;
    }
  }

  if (matchedItem) {
    // Олдсон бэлэн хариултыг хэвлэх
    const botResponse = renderFormattedAIAdvice(matchedItem);
    addChatMessage("bot", botResponse, true);
    state.chatHistory.push({ sender: "bot", text: botResponse, formatted: true });
  } else {
    // Ижил төстэй ерөнхий ухаалаг хариу өгөх
    const genericResponse = `Сайн байна уу! Таны асуусан **"${text}"** сэдвээр дараах зөвлөмжийг хүргэж байна.
    
    <div class="ai-formatted-response">
      <div class="ai-section">
        <div class="ai-sec-title">📊 Нөхцөл байдал</div>
        <p>Энэхүү зан төлөв нь 2-7 насны хүүхдүүдийн хувьд байгалийн сэтгэл хөдлөл, хэрэгцээгээ илэрхийлэх нэг хэлбэр юм.</p>
      </div>
      <div class="ai-section">
        <div class="ai-sec-title ai-sec-title-green">💡 Ухаалаг Зөвлөмж</div>
        <p>1. <strong>Тэвчээртэй хандах:</strong> Хүүхдээ уурлаж эсвэл зөрүүдэлж байгаа үед өөрөө тайван дуугаар харилцах нь тархины хөгжлийг нь тайвшруулна.<br>
        2. <strong>Дүрмийг тайлбарлах:</strong> Гэртээ хамтран тогтоосон энгийн дүрмүүдтэй болох.<br>
        3. <strong>Үлгэрлэх:</strong> Та өөрөө бусдыг ойлгож байгаагаа хүүхдэдээ үйл хөдлөлөөрөө харуулж үлгэрлэх.</p>
      </div>
      <div class="ai-section">
        <div class="ai-sec-title ai-sec-title-purple">🎯 Өнөөдрийн Даалгавар</div>
        <p>Хүүхэдтэйгээ хамт 10 минут өөрийнх нь хүссэн тоглоомоор тоглож, түүнийг маш сайн сонсож, яриулаарай.</p>
      </div>
      <div class="ai-section">
        <div class="ai-sec-title" style="color: var(--accent-pink);">🚨 Санамж</div>
        <p>Зан төлөвийн байдал 6-аас дээш сар үргэлжилж, илүү хурц хэлбэртэй болбол хүүхдийн сэтгэл зүйн эмчид хандах хэрэгтэй.</p>
      </div>
    </div>
    
    <button class="speech-btn" onclick="speakText(this)" title="Дуу хоолойгоор сонсох"><i class="fas fa-volume-up"></i></button>`;
    
    addChatMessage("bot", genericResponse, true);
    state.chatHistory.push({ sender: "bot", text: genericResponse, formatted: true });
  }
  savePersistentData();
}

// Бодит OpenAI API руу хандаж асуух - NEW
async function callOpenAI(apiKey, userText) {
  const promptContext = `Та бол Монгол хэлээр зөвлөгөө өгдөг хүүхдийн сэтгэл зүйч, зан төлөв, эерэг хүмүүжлийн мэргэжилтэн зөвлөх юм.
Хэрэглэгч эцэг эхийн хүүхдийн хоч нэр: "${state.childProfile.nickname}", насны ангилал: "${state.childProfile.age}".
Дараах сэдвийн дагуу эцэг эхэд маш ойлгомжтой, найрсаг, мэргэжлийн хэмжээнд монгол хэлээр зөвлөгөө өгч, тодорхой хөгжүүлэх 1 даалгаврыг санал болгоно уу.

Хариуг дараах HTML бүтэцтэйгээр буцаана уу (Зөвхөн HTML кодыг буцаах бөгөөд markdown эсвэл өөр нэмэлт текстгүй, шууд <div class="ai-formatted-response"> тагаар эхэлж дуусах):
<div class="ai-formatted-response">
  <div class="ai-section">
    <div class="ai-sec-title">📊 Нөхцөл байдал</div>
    <p>Энд асуудлын талаарх сэтгэл зүйчийн тайлбар...</p>
  </div>
  <div class="ai-section">
    <div class="ai-sec-title ai-sec-title-green">💡 Ухаалаг Зөвлөмж</div>
    <p>Энд эцэг эх яг юу хийх хэрэгтэй 2-3 алхамт зөвлөгөө...</p>
  </div>
  <div class="ai-section">
    <div class="ai-sec-title ai-sec-title-purple">🎯 Өнөөдрийн Даалгавар</div>
    <p>Энд өнөөдөр хүүхэдтэйгээ хийх 5-15 минутын тоглоомт даалгавар...</p>
  </div>
  <div class="ai-section">
    <div class="ai-sec-title" style="color: var(--accent-pink);">🚨 Санамж</div>
    <p>Мэргэжилтний анхааруулга, хэзээ эмчид хандах хэрэгтэй санамж...</p>
  </div>
</div>

Асуулт: ${userText}`;

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: "gpt-4o-mini", // dynamic responsive model
        messages: [
          { role: "system", content: "You are an expert child psychologist and positive parenting advisor." },
          { role: "user", content: promptContext }
        ],
        temperature: 0.7
      })
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    const data = await response.json();
    let botResponseContent = data.choices[0].message.content;
    
    // Markdown code block wrapper байвал цэвэрлэх
    botResponseContent = botResponseContent.replace(/```html/g, "").replace(/```/g, "").trim();
    
    showChatTypingIndicator(false);
    
    const finalHTML = `
      ${botResponseContent}
      <button class="speech-btn" onclick="speakText(this)" title="Дуу хоолойгоор сонсох"><i class="fas fa-volume-up"></i></button>
    `;
    addChatMessage("bot", finalHTML, true);
    state.chatHistory.push({ sender: "bot", text: finalHTML, formatted: true });
    savePersistentData();
  } catch (err) {
    console.error("OpenAI call failed, falling back", err);
    showChatTypingIndicator(false);
    showNotification("ChatGPT-тэй холбогдоход алдаа гарлаа. Офлайн горимоор хариулж байна.");
    runLocalNLPResponse(userText);
  }
}

function triggerSimulatedAITopic(topicKey) {
  const item = mockData.aiDatabase.find(x => x.category === topicKey);
  if (!item) return;

  // Хэрэглэгчийн асуусан болгож оруулах
  const userText = `Миний хүүхэд ${item.title.toLowerCase()} болоод байна. Зөвлөгөө өгнө үү?`;
  addChatMessage("user", userText);
  state.chatHistory.push({ sender: "user", text: userText });
  savePersistentData();

  showChatTypingIndicator(true);

  const apiKey = db.getItem("solongo_openai_key");
  if (apiKey) {
    callOpenAI(apiKey, userText);
  } else {
    setTimeout(() => {
      showChatTypingIndicator(false);
      const botResponse = renderFormattedAIAdvice(item);
      addChatMessage("bot", botResponse, true);
      state.chatHistory.push({ sender: "bot", text: botResponse, formatted: true });
      savePersistentData();
    }, 1000);
  }
}

function renderFormattedAIAdvice(item) {
  return `
    <div class="ai-formatted-response">
      <div class="ai-section">
        <div class="ai-sec-title">📊 Нөхцөл байдал (${item.title})</div>
        <p>${item.status}</p>
      </div>
      <div class="ai-section">
        <div class="ai-sec-title ai-sec-title-green">💡 Ухаалаг Зөвлөмж</div>
        <p>${item.aiAdvice}</p>
      </div>
      <div class="ai-section">
        <div class="ai-sec-title ai-sec-title-purple">🎯 Өнөөдрийн Даалгавар</div>
        <p>${item.dailyTask}</p>
      </div>
      <div class="ai-section">
        <div class="ai-sec-title" style="color: var(--accent-pink);">🚨 Санамж</div>
        <p>${item.specialistNote}</p>
      </div>
    </div>
    <button class="speech-btn" onclick="speakText(this)" title="Дуу хоолойгоор сонсох"><i class="fas fa-volume-up"></i></button>
  `;
}

function addChatMessage(sender, text, isHTML = false) {
  const messagesArea = document.getElementById("chat-messages");
  if (!messagesArea) return;

  const msgDiv = document.createElement("div");
  msgDiv.className = `message ${sender}`;
  
  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  
  if (isHTML) {
    bubble.innerHTML = text;
  } else {
    // Markdown-ыг маш энгийнээр хөрвүүлэх (зөвхөн bold болон strong)
    let formattedText = text
      .replace(/\*\*(.*?)\*\"/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>');
    bubble.innerHTML = formattedText;
  }

  const timeDiv = document.createElement("div");
  timeDiv.className = "message-time";
  const now = new Date();
  timeDiv.textContent = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

  msgDiv.appendChild(bubble);
  msgDiv.appendChild(timeDiv);
  messagesArea.appendChild(msgDiv);

  // Доош нь гүйлгэх
  messagesArea.scrollTop = messagesArea.scrollHeight;
}

function showChatTypingIndicator(show) {
  const indicator = document.getElementById("chat-typing-indicator");
  if (!indicator) return;
  
  if (show) {
    indicator.style.display = "flex";
    const messagesArea = document.getElementById("chat-messages");
    if (messagesArea) messagesArea.scrollTop = messagesArea.scrollHeight;
  } else {
    indicator.style.display = "none";
  }
}

// 10. Voice Synthesis (Дуут уншигч)
function speakText(btn) {
  if (!state.synth) {
    alert("Энэ веб хөтөч дуу хоолой дэмжихгүй байна.");
    return;
  }

  // Хэрэв аль хэдийн уншиж байвал зогсооно
  if (state.isSpeaking) {
    stopSpeaking();
    return;
  }

  // Чат доторх бичвэрийг цэвэрлэж авах
  const bubble = btn.previousElementSibling;
  if (!bubble) return;

  // HTML тагуудыг цэвэрлэж зөвхөн цэвэр бичвэр авах
  const text = bubble.innerText;

  state.activeUtterance = new SpeechSynthesisUtterance(text);
  
  // Монгол хэлтэй ойролцоо аялга хайх эсвэл системийн default дууг ашиглах
  // Монгол хэлний код: 'mn-MN'
  state.activeUtterance.lang = 'mn-MN';
  state.activeUtterance.rate = 1.0;
  state.activeUtterance.pitch = 1.0;

  state.activeUtterance.onstart = () => {
    state.isSpeaking = true;
    btn.classList.add("speaking");
    btn.innerHTML = `<i class="fas fa-stop"></i>`;
    unlockBadge("badge-active-parent");
  };

  state.activeUtterance.onend = () => {
    state.isSpeaking = false;
    btn.classList.remove("speaking");
    btn.innerHTML = `<i class="fas fa-volume-up"></i>`;
    state.activeUtterance = null;
  };

  state.activeUtterance.onerror = (e) => {
    console.error("Speech Synthesis Error:", e);
    state.isSpeaking = false;
    btn.classList.remove("speaking");
    btn.innerHTML = `<i class="fas fa-volume-up"></i>`;
    state.activeUtterance = null;
  };

  state.synth.speak(state.activeUtterance);
}

function stopSpeaking() {
  if (state.synth && state.isSpeaking) {
    state.synth.cancel();
    state.isSpeaking = false;
    
    // Дууны товчлууруудыг хэвэнд нь оруулах
    const speakBtns = document.querySelectorAll(".speech-btn");
    speakBtns.forEach(btn => {
      btn.classList.remove("speaking");
      btn.innerHTML = `<i class="fas fa-volume-up"></i>`;
    });
  }
}

// 11. Voice Speech Recognition (Speech-to-Text) - NEW
function initSpeechRecognition() {
  const voiceBtn = document.getElementById("chat-voice-btn");
  const chatInput = document.getElementById("chat-message-input");
  if (!voiceBtn) return;

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRecognition) {
    const recognition = new SpeechRecognition();
    recognition.lang = "mn-MN"; // Mongolian language recognition
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    
    let isListening = false;

    recognition.onstart = () => {
      isListening = true;
      voiceBtn.classList.add("listening");
      voiceBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i>`;
      showNotification("🎤 Дуу хоолойг сонсож байна... Та асуудалтай сэдвээ ярина уу.");
    };

    recognition.onend = () => {
      isListening = false;
      voiceBtn.classList.remove("listening");
      voiceBtn.innerHTML = `<i class="fas fa-microphone"></i>`;
    };

    recognition.onresult = (event) => {
      const speechToText = event.results[0][0].transcript;
      if (chatInput) {
        chatInput.value = speechToText;
        // Автоматаар асуух
        handleUserMessage();
      }
    };

    recognition.onerror = (event) => {
      console.error("Speech Recognition Error:", event.error);
      showNotification("Дуу хоолой танихад алдаа гарлаа: " + event.error);
    };

    voiceBtn.addEventListener("click", () => {
      if (isListening) {
        recognition.stop();
      } else {
        recognition.start();
      }
    });
  } else {
    // Хэрэв хөтөч дэмжихгүй бол
    voiceBtn.style.opacity = "0.5";
    voiceBtn.title = "Таны хөтөч дуу танихыг дэмжихгүй байна.";
    voiceBtn.addEventListener("click", () => {
      showNotification("⚠️ Таны хөтөч дуу хоолой танихыг дэмжихгүй байна. Chrome эсвэл Safari ашиглана уу.");
    });
  }
}

// 12. Resources Sandbox & YouTube Integration
const resourceVideos = {
  "2-3": [
    {
      id: "vid_1",
      title: "Хүүхдийн 2 насны хөгжлийн гол үе шатууд (CDC)",
      source: "UNICEF Mongolia & CDC",
      domain: "cognitive",
      domainName: "Танин мэдэхүй",
      youtubeId: "3_Z0X8y9K0k",
      image: "https://images.unsplash.com/photo-1502086223501-7ea6ecd79368?auto=format&fit=crop&q=80&w=400"
    },
    {
      id: "vid_2",
      title: "2 настны хэл ярианы хөгжлийг гэртээ дэмжих тоглоомууд",
      source: "Хэл засалчдын зөвлөгөө",
      domain: "language",
      domainName: "Хэл яриа",
      youtubeId: "Y8Ea_B6VbK4",
      image: "https://images.unsplash.com/photo-1516627145497-ae6968895b74?auto=format&fit=crop&q=80&w=400"
    }
  ],
  "4-5": [
    {
      id: "vid_3",
      title: "Хүүхдийн уур бухимдал (Tantrums)-тай ажиллах 5 ухаалаг арга",
      source: "Эерэг Хүмүүжлийн Зөвлөгөө",
      domain: "social",
      domainName: "Нийгэмшихүй",
      youtubeId: "2b9q8_mZf-k",
      image: "https://images.unsplash.com/photo-1544717277-994b98c76342?auto=format&fit=crop&q=80&w=400"
    },
    {
      id: "vid_4",
      title: "4-5 насныхны анхаарал төвлөрүүлэлтийг сайжруулах 3 минутын тоглоом",
      source: "Мэргэжлийн Тоглоом Засал",
      domain: "cognitive",
      domainName: "Танин мэдэхүй",
      youtubeId: "L_A6K_xX30E",
      image: "https://images.unsplash.com/photo-1596464716127-f2a82984de30?auto=format&fit=crop&q=80&w=400"
    }
  ],
  "6-7": [
    {
      id: "vid_5",
      title: "6 настнуудыг сургуульд бэлтгэх зан төлөвийн дасгалууд",
      source: "Сургуулийн Сэтгэл Зүйн Алба",
      domain: "social",
      domainName: "Нийгэмшихүй",
      youtubeId: "c_JgT5FjO_E",
      image: "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&q=80&w=400"
    },
    {
      id: "vid_6",
      title: "Гэртээ хийж болох бүтээлч туршилтууд болон шинжлэх ухаан",
      source: "STEM Kids Mongolia",
      domain: "cognitive",
      domainName: "Танин мэдэхүй",
      youtubeId: "h2vM1Wlh2N0",
      image: "https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&q=80&w=400"
    }
  ]
};

function renderResources() {
  const container = document.getElementById("resources-videos-grid");
  if (!container) return;

  container.innerHTML = "";

  const age = state.childProfile.age;
  const videos = resourceVideos[age] || [];

  if (videos.length === 0) {
    container.innerHTML = `<p style="color: var(--text-muted); text-align: center; grid-column: 1 / -1;">Энэ насанд тохирох контент олдсонгүй.</p>`;
    return;
  }

  const badgeColors = {
    language: "var(--accent-primary)",
    social: "var(--accent-pink)",
    motor: "var(--accent-secondary)",
    cognitive: "var(--accent-tertiary)"
  };

  videos.forEach((vid) => {
    const card = document.createElement("div");
    card.className = "video-card";
    card.innerHTML = `
      <div class="video-thumbnail-container" onclick="openVideoModal('${vid.youtubeId}')">
        <img class="video-thumbnail" src="${vid.image}" alt="${vid.title}">
        <div class="video-play-btn"><i class="fas fa-play"></i></div>
      </div>
      <div class="video-info">
        <span class="video-domain-badge" style="background-color: ${badgeColors[vid.domain] || "var(--accent-secondary)"}">${vid.domainName}</span>
        <h4>${vid.title}</h4>
        <div class="video-source"><i class="fas fa-user-md"></i> ${vid.source}</div>
      </div>
    `;
    container.appendChild(card);
  });
}

function openVideoModal(youtubeId) {
  const overlay = document.getElementById("video-modal-overlay");
  const container = document.getElementById("video-modal-iframe-container");
  if (!overlay || !container) return;

  container.innerHTML = `
    <iframe class="video-modal-iframe" 
            src="https://www.youtube.com/embed/${youtubeId}?autoplay=1&enablejsapi=1" 
            title="YouTube video player" 
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
            allowfullscreen>
    </iframe>
  `;

  overlay.classList.add("active");
  document.body.style.overflow = "hidden";
}

function closeVideoModal() {
  const overlay = document.getElementById("video-modal-overlay");
  const container = document.getElementById("video-modal-iframe-container");
  if (!overlay || !container) return;

  container.innerHTML = "";
  overlay.classList.remove("active");
  document.body.style.overflow = "auto";
}

// 13. Persistent Saving, Loading & Streak Track Algorithms - NEW
function savePersistentData() {
  db.setItem("solongo_child_profile", JSON.stringify(state.childProfile));
  db.setItem("solongo_is_profile_set", JSON.stringify(state.isProfileSet));
  db.setItem("solongo_test_answers", JSON.stringify(state.testAnswers));
  db.setItem("solongo_current_q_index", JSON.stringify(state.currentQuestionIndex));
  db.setItem("solongo_completed_tasks", JSON.stringify(state.completedTasks));
  db.setItem("solongo_chat_history", JSON.stringify(state.chatHistory));
  db.setItem("solongo_streak_count", state.streakCount.toString());
  db.setItem("solongo_streak_last_date", state.streakLastDate || "");
  db.setItem("solongo_task_emotions", JSON.stringify(state.taskEmotions || {}));
}

function loadPersistentData() {
  try {
    state.childProfile = JSON.parse(db.getItem("solongo_child_profile")) || {
      nickname: "",
      age: "4-5",
      domains: ["language", "social", "motor", "cognitive"]
    };
    state.isProfileSet = JSON.parse(db.getItem("solongo_is_profile_set")) || false;
    state.testAnswers = JSON.parse(db.getItem("solongo_test_answers")) || {};
    state.currentQuestionIndex = JSON.parse(db.getItem("solongo_current_q_index")) || 0;
    state.completedTasks = JSON.parse(db.getItem("solongo_completed_tasks")) || [];
    state.chatHistory = JSON.parse(db.getItem("solongo_chat_history")) || [];
    state.taskEmotions = JSON.parse(db.getItem("solongo_task_emotions")) || {};
    
    // Сонгогдсон хүүхдийн профайл даалгавар үүсгэх
    if (state.isProfileSet) {
      initializeDailyTasks();
      state.dailyTasks.forEach(task => {
        if (state.completedTasks.includes(task.id)) {
          task.completed = true;
        }
      });
      
      // Badges recovery
      Object.keys(badges).forEach((key) => {
        if (db.getItem(`badge_unlocked_${key}`) === "true") {
          badges[key].unlocked = true;
        }
      });
    }
    
    initStreak();
  } catch (err) {
    console.error("Failed to load local storage", err);
  }
}

// 14. Streak Tracker Logic
function initStreak() {
  const savedStreak = parseInt(db.getItem("solongo_streak_count") || "0", 10);
  const lastDateStr = db.getItem("solongo_streak_last_date") || "";
  const todayStr = getTodayString();
  
  if (savedStreak > 0 && lastDateStr) {
    const daysDiff = getDaysDifference(lastDateStr, todayStr);
    if (daysDiff > 1) {
      // Streak broken
      state.streakCount = 0;
      db.setItem("solongo_streak_count", "0");
    } else {
      state.streakCount = savedStreak;
    }
  } else {
    state.streakCount = 0;
  }
  state.streakLastDate = lastDateStr;
}

function updateStreakOnTaskCompletion() {
  const todayStr = getTodayString();
  const lastDateStr = state.streakLastDate || "";
  
  if (lastDateStr === todayStr) {
    // Аль хэдийн өнөөдөр даалгавар биелүүлж стрийкээ авсан байна
    return;
  }
  
  if (!lastDateStr) {
    state.streakCount = 1;
  } else {
    const daysDiff = getDaysDifference(lastDateStr, todayStr);
    if (daysDiff === 1) {
      // Дараалсан өдөр амжилттай хийлээ!
      state.streakCount++;
    } else if (daysDiff > 1) {
      // Тасарсан тул дахин шинээр эхэлнэ
      state.streakCount = 1;
    }
  }
  
  state.streakLastDate = todayStr;
  db.setItem("solongo_streak_count", state.streakCount.toString());
  db.setItem("solongo_streak_last_date", todayStr);
  updateStreakDisplay();
}

function updateStreakDisplay() {
  const streakEl = document.getElementById("streak-days");
  if (streakEl) {
    streakEl.textContent = state.streakCount;
  }
}

// 15. Helper functions for date algorithms
function getTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = (d.getMonth() + 1).toString().padStart(2, '0');
  const day = d.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDaysDifference(dateStr1, dateStr2) {
  if (!dateStr1 || !dateStr2) return 0;
  const d1 = new Date(dateStr1);
  const d2 = new Date(dateStr2);
  const diffTime = Math.abs(d2 - d1);
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

// 16. Child Emotion Logging - NEW
function logTaskEmotion(taskId, emotionKey, element) {
  if (!state.taskEmotions) state.taskEmotions = {};
  state.taskEmotions[taskId] = emotionKey;
  
  // Update UI selection
  const btnGroup = document.querySelectorAll(`#emotion-selector-${taskId} .emotion-btn-item`);
  btnGroup.forEach(btn => {
    btn.classList.remove("selected");
  });
  
  // Highlight active
  if (element) {
    element.classList.add("selected");
  } else if (window.event && window.event.target) {
    window.event.target.classList.add("selected");
  }
  
  savePersistentData();
  showNotification("Хүүхдийн сэтгэл хөдлөлийг амжилттай тэмдэглэлээ!");
}

// 17. WHO Growth and BMI Calculator - NEW
function calculateGrowth() {
  const heightInput = document.getElementById("calc-height");
  const weightInput = document.getElementById("calc-weight");
  const genderSelect = document.getElementById("calc-gender");
  const resultContainer = document.getElementById("growth-result-container");
  
  if (!heightInput || !weightInput || !resultContainer) return;
  
  const height = parseFloat(heightInput.value);
  const weight = parseFloat(weightInput.value);
  const gender = genderSelect ? genderSelect.value : "boy";
  const ageGroup = state.childProfile.age || "4-5"; // e.g. "2-3", "4-5", "6-7"
  
  if (isNaN(height) || isNaN(weight) || height <= 0 || weight <= 0) {
    showNotification("Өндөр болон жингийн утгыг зөв оруулна уу.");
    return;
  }
  
  // BMI calculation: weight (kg) / (height(m)^2)
  const heightM = height / 100;
  const bmi = (weight / (heightM * heightM)).toFixed(1);
  
  // Determine WHO Weight Category for ages 2-7
  let category = "";
  let badgeColor = "";
  let tip = "";
  let icon = "";
  
  const bmiNum = parseFloat(bmi);
  if (bmiNum < 13.5) {
    category = "Жингийн дутагдалтай (Тураалтай)";
    badgeColor = "var(--accent-pink)";
    icon = "⚠️";
    tip = "Хүүхдийн хооллолтод илүү тэжээллэг болон уураг, эрүүл өөх тос агуулсан бүтээгдэхүүнийг түлхүү хэрэглэж, хоолны дуршлыг нэмэгдүүлэх хөгжилтэй даалгавруудыг хийхийг зөвлөж байна. Хэрэв үргэлж оройтож ядрах эсвэл хоолноос татгалзвал хүүхдийн эмчид хандаарай.";
  } else if (bmiNum >= 13.5 && bmiNum <= 17.5) {
    category = "Хэвийн эрүүл жинтэй";
    badgeColor = "var(--accent-secondary)";
    icon = "🎉";
    tip = "Маш сайн! Таны хүүхдийн өсөлт Дэлхийн Эрүүл Мэндийн Байгууллагын (WHO) стандартад бүрэн нийцэж байна. Эрүүл хооллолт, идэвхтэй хөдөлгөөн, өдрийн хөгжүүлэх даалгавруудаа үргэлжлүүлэн тогтмол хамтдаа хийгээрэй.";
  } else if (bmiNum > 17.5 && bmiNum <= 19.0) {
    category = "Жингийн илүүдэлтэй";
    badgeColor = "var(--accent-yellow)";
    icon = "⚠️";
    tip = "Хүүхдийн идэвхтэй хөдөлгөөн болон гүйж харайх тоглоомуудыг дэмжих хэрэгтэй. Дэлгэцийн хугацааг багасгаж, амттан болон хийжүүлсэн ундааны хэрэглээг хязгаарлан, хүнсний ногоо, жимс жимсгэнийг түлхүү хэрэглэхийг зөвлөж байна.";
  } else {
    category = "Таргалалттай";
    badgeColor = "#ef4444";
    icon = "🚨";
    tip = "Анхаар! Хүүхдийн таргалалт нь ирээдүйн эрүүл мэндэд нөлөөлөх эрсдэлтэй тул хүүхдийн эмч, зөвлөх тэжээлийн мэргэжилтэнтэй уулзаж, тусгай зөвлөгөө авахыг зөвлөж байна. Өдөр бүр гадаа 1 цагаас багагүй хугацаанд идэвхтэй тоглоом, дугуй унах зэрэг даалгавруудыг тогтмол хийгээрэй.";
  }
  
  // WHO Standards range averages
  let standardHeight = "";
  let standardWeight = "";
  
  if (ageGroup === "2-3") {
    if (gender === "boy") {
      standardHeight = "90 - 96 см (Дундаж: 93 см)";
      standardWeight = "12.5 - 14.5 кг (Дундаж: 13.6 кг)";
    } else {
      standardHeight = "88 - 95 см (Дундаж: 92 см)";
      standardWeight = "12.0 - 14.0 кг (Дундаж: 13.1 кг)";
    }
  } else if (ageGroup === "4-5") {
    if (gender === "boy") {
      standardHeight = "100 - 110 см (Дундаж: 105 см)";
      standardWeight = "15.5 - 18.5 кг (Дундаж: 17.0 кг)";
    } else {
      standardHeight = "99 - 109 см (Дундаж: 104 см)";
      standardWeight = "15.0 - 18.0 кг (Дундаж: 16.5 кг)";
    }
  } else { // "6-7" нас
    if (gender === "boy") {
      standardHeight = "115 - 125 см (Дундаж: 120 см)";
      standardWeight = "20.0 - 25.0 кг (Дундаж: 22.5 кг)";
    } else {
      standardHeight = "114 - 124 см (Дундаж: 119 см)";
      standardWeight = "19.5 - 24.5 кг (Дундаж: 22.0 кг)";
    }
  }
  
  const childName = state.childProfile.nickname || "Хүүхдийн";
  
  resultContainer.innerHTML = `
    <h4 style="font-family: var(--font-title); font-weight: 800; font-size: 1.2rem; color: var(--text-main); margin-bottom: 1rem; display: flex; align-items: center; gap: 0.5rem;">
      ${icon} ${childName}-ийн Өсөлтийн Дүн
    </h4>
    
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 1rem; margin-bottom: 1.5rem;">
      <div style="background: var(--bg-secondary); padding: 1rem; border-radius: 12px; border: 1px solid var(--card-border); text-align: center;">
        <div style="font-size: 0.8rem; color: var(--text-muted); font-weight: 700; text-transform: uppercase;">Биеийн Жингийн Индекс (БЖИ)</div>
        <div style="font-size: 2rem; font-weight: 800; color: var(--accent-primary); margin: 0.3rem 0;">${bmi}</div>
        <div style="font-size: 0.85rem; display: inline-block; padding: 0.2rem 0.6rem; border-radius: 6px; color: white; background: ${badgeColor}; font-weight: 700;">
          ${category}
        </div>
      </div>
      
      <div style="background: var(--bg-secondary); padding: 1rem; border-radius: 12px; border: 1px solid var(--card-border);">
        <div style="font-size: 0.8rem; color: var(--text-muted); font-weight: 700; text-transform: uppercase; text-align: center;">Өндрийн Харьцуулалт (WHO)</div>
        <div style="font-size: 1.4rem; font-weight: 800; color: var(--text-main); margin: 0.3rem 0; text-align: center;">${height} см</div>
        <div style="font-size: 0.82rem; color: var(--text-muted); text-align: center; font-weight: 600;">
          Эрүүл дундаж: <br><strong>${standardHeight}</strong>
        </div>
      </div>

      <div style="background: var(--bg-secondary); padding: 1rem; border-radius: 12px; border: 1px solid var(--card-border);">
        <div style="font-size: 0.8rem; color: var(--text-muted); font-weight: 700; text-transform: uppercase; text-align: center;">Жингийн Харьцуулалт (WHO)</div>
        <div style="font-size: 1.4rem; font-weight: 800; color: var(--text-main); margin: 0.3rem 0; text-align: center;">${weight} кг</div>
        <div style="font-size: 0.82rem; color: var(--text-muted); text-align: center; font-weight: 600;">
          Эрүүл дундаж: <br><strong>${standardWeight}</strong>
        </div>
      </div>
    </div>
    
    <div style="background: var(--bg-secondary); border-left: 4px solid var(--accent-secondary); padding: 1rem; border-radius: 0 12px 12px 0;">
      <h5 style="font-family: var(--font-title); font-weight: 700; color: var(--accent-secondary); margin-bottom: 0.4rem; font-size: 0.95rem;">💡 Зөвлөмж:</h5>
      <p style="font-size: 0.9rem; line-height: 1.5; color: var(--text-main); margin-bottom: 0; font-weight: 500;">${tip}</p>
    </div>
  `;
  
  resultContainer.style.display = "block";
  showNotification("Өсөлт болон БЖИ-г амжилттай тооцоолно уу!");
}
