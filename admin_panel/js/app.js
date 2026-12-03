// ============================================================
// ÖZEL APP YÖNETİM & ÖĞRETMEN PORTALI - KULLANICI ARAYÜZÜ MOTORU
// ============================================================
// Temiz Başlangıç: Sahte öğrenci ve öğretmenler kaldırıldı.
// Kullanıcı kendi gerçek öğrencisini ve öğretmenini ekler.
// Mutfak bölümünde mobildeki Lezzet +1 Yemek Kitabının 21 tarifi listelenir.

document.addEventListener('DOMContentLoaded', () => {
  initApp();
});

let currentView = 'overview';
let activeFormForReview = null;
let currentIngredientsList = [];
let currentStepsList = [];
let currentVerificationCode = '';

const AUTH_STORAGE_KEY = 'ozel_panel_auth_creds_v1';
const AUTH_SESSION_KEY = 'ozel_panel_session_v2';

function getPanelAuthCredentials() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.adminUser && parsed.adminPass) {
        return {
          adminUser: parsed.adminUser,
          adminPass: parsed.adminPass,
        };
      }
    }
  } catch (_) {}
  return {
    adminUser: 'admin',
    adminPass: '123456',
  };
}

function savePanelAuthCredentials(creds) {
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(creds));
  } catch (_) {}
  if (dataService && dataService.db) {
    dataService.db.collection('settings').doc('panel_auth').set(creds, { merge: true }).catch(() => {});
  }
}

window.generateNewVerificationCode = function() {
  const randomCode = String(Math.floor(100000 + Math.random() * 900000));
  currentVerificationCode = randomCode;
  const displayEl = document.getElementById('generatedVerifyCodeDisplay');
  if (displayEl) {
    displayEl.textContent = randomCode;
  }
  const inputEl = document.getElementById('loginVerifyCodeInput');
  if (inputEl) {
    inputEl.value = '';
  }
};

window.toggleLoginPasswordVisibility = function() {
  const passInput = document.getElementById('loginPassword');
  if (!passInput) return;
  passInput.type = passInput.type === 'password' ? 'text' : 'password';
};

function initPanelAuth() {
  generateNewVerificationCode();
  dataService.setCurrentRole('admin');

  // Firebase'de kayıtlı güncel şifre varsa senkronize et
  if (dataService && dataService.db) {
    dataService.db.collection('settings').doc('panel_auth').get().then((doc) => {
      if (doc && doc.exists) {
        const data = doc.data();
        if (data && data.adminUser && data.adminPass) {
          localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({
            adminUser: data.adminUser,
            adminPass: data.adminPass,
          }));
        }
      }
    }).catch(() => {});
  }

  const overlay = document.getElementById('authLoginOverlay');
  if (!overlay) return;

  const savedSession = sessionStorage.getItem(AUTH_SESSION_KEY) || localStorage.getItem(AUTH_SESSION_KEY);
  if (savedSession) {
    try {
      const sessionData = JSON.parse(savedSession);
      if (sessionData && sessionData.authenticated) {
        overlay.style.display = 'none';
        dataService.setCurrentRole('admin');
        renderCurrentView();
        updateHeaderAndStats();
        return;
      }
    } catch (_) {}
  }

  overlay.style.display = 'flex';
}

window.handlePanelLogin = function(e) {
  if (e) e.preventDefault();
  const userEl = document.getElementById('loginUsername');
  const passEl = document.getElementById('loginPassword');
  const codeEl = document.getElementById('loginVerifyCodeInput');
  const rememberEl = document.getElementById('loginRememberMe');
  const errorBox = document.getElementById('loginErrorBox');

  const enteredUser = (userEl ? userEl.value : '').trim().toLowerCase();
  const enteredPass = (passEl ? passEl.value : '').trim();
  const enteredCode = (codeEl ? codeEl.value : '').trim();

  if (errorBox) errorBox.style.display = 'none';

  // 1. Doğrulama Kodu Kontrolü
  if (!enteredCode || enteredCode !== currentVerificationCode) {
    if (errorBox) {
      errorBox.textContent = 'Doğrulama kodu hatalı. Lütfen güvenlik kodunu tekrar girin.';
      errorBox.style.display = 'block';
    }
    generateNewVerificationCode();
    return;
  }

  // 2. Yönetici Kullanıcı Adı ve Şifre Kontrolü
  const creds = getPanelAuthCredentials();
  const isAdminValid =
    enteredUser === (creds.adminUser || 'admin').toLowerCase() &&
    enteredPass === creds.adminPass;

  if (!isAdminValid) {
    if (errorBox) {
      errorBox.textContent = 'Kullanıcı adı veya şifre hatalı.';
      errorBox.style.display = 'block';
    }
    generateNewVerificationCode();
    return;
  }

  // Başarılı Giriş
  const sessionPayload = JSON.stringify({
    authenticated: true,
    role: 'admin',
    username: enteredUser,
    loginAt: Date.now(),
  });

  sessionStorage.setItem(AUTH_SESSION_KEY, sessionPayload);
  if (rememberEl && rememberEl.checked) {
    localStorage.setItem(AUTH_SESSION_KEY, sessionPayload);
  } else {
    localStorage.removeItem(AUTH_SESSION_KEY);
  }

  const overlay = document.getElementById('authLoginOverlay');
  if (overlay) overlay.style.display = 'none';

  dataService.setCurrentRole('admin');
  renderCurrentView();
  updateHeaderAndStats();
  showToast('🔓 Giriş Başarılı', 'Yönetim paneline hoş geldiniz.');
};

window.logoutPanel = function() {
  sessionStorage.removeItem(AUTH_SESSION_KEY);
  localStorage.removeItem(AUTH_SESSION_KEY);
  const passEl = document.getElementById('loginPassword');
  if (passEl) passEl.value = '';
  const errorBox = document.getElementById('loginErrorBox');
  if (errorBox) errorBox.style.display = 'none';
  generateNewVerificationCode();
  const overlay = document.getElementById('authLoginOverlay');
  if (overlay) overlay.style.display = 'flex';
  showToast('🔒 Güvenli Çıkış Yapıldı', 'Oturumunuz sonlandırıldı.');
};

window.openAuthSettingsModal = function() {
  const creds = getPanelAuthCredentials();
  document.getElementById('settingAdminUser').value = creds.adminUser || 'admin';
  document.getElementById('settingAdminPass').value = creds.adminPass || '123456';
  document.getElementById('authSettingsModal').classList.add('active');
};

window.closeAuthSettingsModal = function() {
  document.getElementById('authSettingsModal').classList.remove('active');
};

window.saveAuthSettings = function() {
  const adminUser = document.getElementById('settingAdminUser').value.trim() || 'admin';
  const adminPass = document.getElementById('settingAdminPass').value.trim() || '123456';

  savePanelAuthCredentials({
    adminUser,
    adminPass,
  });

  closeAuthSettingsModal();
  showToast('🔑 Giriş Bilgileri Güncellendi', `Yönetici kullanıcı adı "${adminUser}" olarak kaydedildi.`);
};

function initApp() {
  dataService.setCurrentRole('admin');
  initPanelAuth();
  setupNavigation();
  setupEventListeners();
  renderCurrentView();
  updateHeaderAndStats();
}

// ------------------------------------------------------------
// ROL & ÖĞRETMEN SEÇİCİ (Yalnızca Admin Modu)
// ------------------------------------------------------------
function setupRoleSwitcher() {
  dataService.setCurrentRole('admin');
}

function setupTeacherSelector() {
  const select = document.getElementById('teacherSelect');
  if (!select) return;
}

// ------------------------------------------------------------
// MENÜ VE NAVİGASYON
// ------------------------------------------------------------
function setupNavigation() {
  const navBtns = document.querySelectorAll('.nav-item[data-view]');
  navBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = btn.getAttribute('data-view');
      navigateTo(view);
    });
  });

  const mobileBtn = document.getElementById('mobileMenuBtn');
  const sidebar = document.getElementById('sidebar');
  if (mobileBtn && sidebar) {
    mobileBtn.addEventListener('click', () => {
      sidebar.classList.toggle('mobile-open');
    });
  }
}

function navigateTo(viewName) {
  currentView = viewName;
  document.querySelectorAll('.nav-item').forEach((item) => {
    const itemView = item.getAttribute('data-view');
    const isActive = itemView === viewName || (viewName === 'recipe-editor' && itemView === 'recipes');
    item.classList.toggle('active', isActive);
  });
  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `view-${viewName}`);
  });

  const sidebar = document.getElementById('sidebar');
  if (sidebar) sidebar.classList.remove('mobile-open');

  renderCurrentView();
}

function renderCurrentView() {
  updateBadgeCounts();
  switch (currentView) {
    case 'overview':
      renderOverviewView();
      break;
    case 'research-analytics':
      renderResearchAnalyticsView();
      break;
    case 'recipes':
      renderRecipesView();
      break;
    case 'games-stories':
      renderGamesStoriesView();
      break;
    case 'disaster':
      renderDisasterView();
      break;
    case 'calendar':
      renderCalendarView();
      break;
    case 'schedule':
      renderScheduleView();
      break;
    case 'budget':
      renderBudgetView();
      break;
    case 'sos-contacts':
      renderSosContactsView();
      break;
    case 'survey-questions':
      renderSurveyQuestionsView();
      break;
    case 'page-voices':
      renderPageVoicesView();
      break;
    case 'students':
      renderStudentsView();
      break;
    case 'teachers':
      renderTeachersView();
      break;
    case 'cloud':
      renderCloudView();
      break;
  }
}

function updateBadgeCounts() {
  const isTeacher = dataService.getCurrentRole() === 'teacher';
  const teacherId = dataService.getActiveTeacherId();
  const forms = isTeacher ? dataService.getFormsForTeacher(teacherId) : dataService.getForms();
  const pendingCount = forms.filter((f) => f.status === 'pending').length;

  const evalBadge = document.getElementById('evalBadge');
  if (evalBadge) {
    evalBadge.textContent = pendingCount;
    evalBadge.style.display = pendingCount > 0 ? 'inline-block' : 'none';
  }
}

function updateHeaderAndStats() {
  const roleBadge = document.getElementById('userRoleBadge');
  if (roleBadge) {
    roleBadge.textContent = '🛡️ Sistem Yöneticisi (Admin)';
    roleBadge.className = 'status-badge published';
  }
}

// ------------------------------------------------------------
// AVATAR YARDIMCI FONKSİYONLARI (Resim yolu veya Emoji desteği)
// ------------------------------------------------------------
function isImageAvatar(av) {
  return typeof av === 'string' && (
    av.startsWith('assets/') ||
    av.startsWith('./assets/') ||
    av.startsWith('/assets/') ||
    av.startsWith('http') ||
    /\.(jpg|jpeg|png|webp|svg)$/i.test(av)
  );
}

function renderAvatarCircle(av, size = 52, bg = '#eff6ff', fallback = '🧒') {
  const fontSize = Math.round(size * 0.54);
  if (isImageAvatar(av)) {
    const cleanPath = av.replace(/^\.?\//, '');
    const src = av.startsWith('http') ? av : `./${cleanPath}`;
    return `
      <div style="width:${size}px; height:${size}px; min-width:${size}px; border-radius:50%; background:${bg}; display:flex; align-items:center; justify-content:center; overflow:hidden; border:2px solid #dbeafe; flex-shrink:0;">
        <img src="${src}" alt="Avatar" style="width:100%; height:100%; object-fit:cover; object-position:top center; display:block;" onerror="this.parentElement.innerHTML='${fallback}'">
      </div>
    `;
  }
  return `
    <div style="width:${size}px; height:${size}px; min-width:${size}px; border-radius:50%; background:${bg}; display:flex; align-items:center; justify-content:center; font-size:${fontSize}px; overflow:hidden; flex-shrink:0;">
      ${av || fallback}
    </div>
  `;
}

function renderAvatarText(av, fallback = '🧒') {
  if (!av || isImageAvatar(av)) return fallback;
  return av;
}

// ------------------------------------------------------------
// 1. GENEL BAKIŞ (OVERVIEW) GÖRÜNÜMÜ (KVKK UYUMLU)
// ------------------------------------------------------------
function renderOverviewView() {
  const recipes = dataService.getRecipes();
  const mods = dataService.getAppModules();
  const surveyCount =
    ((mods.surveyQuestions && mods.surveyQuestions.isyeri && mods.surveyQuestions.isyeri.length) || 0) +
    ((mods.surveyQuestions && mods.surveyQuestions.okul && mods.surveyQuestions.okul.length) || 0) +
    ((mods.surveyQuestions && mods.surveyQuestions.tumGun && mods.surveyQuestions.tumGun.length) || 0);
  const calActCount = (mods.scheduleAndTimer && mods.scheduleAndTimer.routines && mods.scheduleAndTimer.routines.length) || 0;

  const publishedRecipes = recipes.filter((r) => r.isPublishedToApp);

  const container = document.getElementById('overviewStatsGrid');
  if (!container) return;
  container.innerHTML = `
    <div class="stat-card">
      <div class="stat-icon-box" style="background: rgba(124, 58, 237, 0.1); color: #7c3aed;">🍳</div>
      <div class="stat-info">
        <p>Mutfak Kitaplığı (Lezzet +1)</p>
        <h3>${publishedRecipes.length} Aktif Tarif</h3>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-icon-box" style="background: rgba(37, 99, 235, 0.1); color: #2563eb;">📅</div>
      <div class="stat-info">
        <p>Takvimim Etkinlik Havuzu</p>
        <h3>${calActCount} Etkinlik</h3>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-icon-box" style="background: rgba(217, 119, 6, 0.1); color: #d97706;">📝</div>
      <div class="stat-info">
        <p>Öz Değerlendirme Soru Havuzu</p>
        <h3>${surveyCount} Soru</h3>
      </div>
    </div>
  `;
}

// ------------------------------------------------------------
// 2. GELEN ANKETLER (EVALUATIONS) GÖRÜNÜMÜ (KVKK UYUMLU)
// ------------------------------------------------------------
function renderEvaluationsView() {
  let forms = dataService.getForms();

  const filterType = document.getElementById('evalFilterType').value;
  const filterStatus = document.getElementById('evalFilterStatus').value;
  const searchTerm = (document.getElementById('evalSearchInput').value || '').toLowerCase();

  if (filterType !== 'all') {
    forms = forms.filter((f) => f.formType === filterType);
  }
  if (filterStatus !== 'all') {
    forms = forms.filter((f) => f.status === filterStatus);
  }
  if (searchTerm) {
    forms = forms.filter((f) => (f.formTitle || '').toLowerCase().includes(searchTerm) || (f.date || '').toLowerCase().includes(searchTerm));
  }

  const tableBody = document.getElementById('evaluationsTableBody');
  if (forms.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align:center; padding:60px 20px; color:#64748b;">
          <div style="font-size:40px; margin-bottom:12px;">📭</div>
          <strong style="font-size:16px; display:block; color:#334155;">Gelen Değerlendirme Formu Yok</strong>
          <span style="font-size:13px; max-width:480px; display:inline-block; margin-top:4px;">
            Mobil uygulamadan günlük anketler tamamlanıp gönderildiğinde otomatik olarak burada listelenecektir.
          </span>
        </td>
      </tr>
    `;
    return;
  }

  tableBody.innerHTML = forms.map((f) => `
    <tr>
      <td>
        <strong>📋 ${f.formTitle || 'Değerlendirme Formu'}</strong>
        <div style="font-size:12px; color:#64748b;">${f.answers ? f.answers.length : 0} Soru Yanıtlandı</div>
      </td>
      <td>
        <span class="status-badge published">${f.mood || 'Belirtilmedi'}</span>
      </td>
      <td>${f.date || ''} <br><span style="font-size:12px; color:#64748b;">${f.time || ''}</span></td>
      <td>
        <span class="status-badge ${f.status}">
          ${f.status === 'pending' ? '⏳ Bekliyor' : '✅ İncelendi'}
        </span>
      </td>
      <td>
        <div style="max-width:240px; font-size:12px; color:#475569; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
          ${f.teacherNote ? `💬 "${f.teacherNote}"` : '<em style="color:#94a3b8;">Not düşülmedi</em>'}
        </div>
      </td>
      <td>
        <div style="display:flex; gap:8px; align-items:center;">
          <button class="btn btn-primary" onclick="openReviewModal('${f.id}')">
            🔍 İncele & Değerlendir
          </button>
          <button class="btn btn-danger-outline" style="padding:7px 11px;" title="Anketi Sil (Firebase + Yerel)" onclick="deleteEvaluationForm('${f.id}')">
            🗑️ Sil
          </button>
        </div>
      </td>
    </tr>
  `).join('');
}

window.deleteEvaluationForm = async function(formId) {
  const form = dataService.getFormById(formId);
  const label = form ? `"${form.formTitle} (${form.date})"` : 'Bu anketi';
  if (!confirm(`${label} kaydını hem panelden hem de Firebase bulut veritabanından kalıcı olarak silmek istediğinize emin misiniz?`)) {
    return;
  }
  await dataService.deleteForm(formId);
  showToast('🗑️ Anket Silindi', 'Anket hem panelden hem de Firebase bulut veritabanından kalıcı olarak silindi.');
  renderCurrentView();
};

window.deleteActiveReviewForm = async function() {
  if (!activeFormForReview) return;
  const id = activeFormForReview.id;
  if (!confirm('Bu anketi hem panelden hem de Firebase buluttan silmek istediğinize emin misiniz?')) {
    return;
  }
  closeReviewModal();
  await dataService.deleteForm(id);
  showToast('🗑️ Anket Silindi', 'Anket Firebase ve yerel veritabanından kaldırıldı.');
  renderCurrentView();
};

window.deleteAllEvaluations = async function() {
  const forms = dataService.getForms();
  if (!forms || forms.length === 0) {
    showToast('📭 Anket Yok', 'Silinecek anket kaydı bulunmuyor.');
    return;
  }
  if (!confirm(`Listedeki tüm ${forms.length} anketi hem panelden hem de Firebase bulut veritabanından kalıcı olarak silmek istediğinize emin misiniz?`)) {
    return;
  }
  await dataService.deleteAllForms();
  showToast('🗑️ Tüm Anketler Temizlendi', 'Eski anketlerin tamamı Firebase ve panelden silindi.');
  renderCurrentView();
};

// ------------------------------------------------------------
// ANKET İNCELEME MODALI (KVKK UYUMLU)
// ------------------------------------------------------------
window.openReviewModal = function(formId) {
  const form = dataService.getFormById(formId);
  if (!form) return;
  activeFormForReview = form;

  document.getElementById('modalStudentName').textContent = form.formTitle || 'Değerlendirme Formu';
  document.getElementById('modalFormTitle').textContent = 'Anonim Öz Değerlendirme Yanıtları (KVKK Uyumlu)';
  document.getElementById('modalFormDate').textContent = `${form.date || ''} Saat: ${form.time || ''}`;
  document.getElementById('modalFormMood').textContent = `Duygu Durumu: ${form.mood || 'Belirtilmedi'}`;

  const listContainer = document.getElementById('modalQaList');
  listContainer.innerHTML = (form.answers || []).map((qa, idx) => `
    <div class="eval-qa-item">
      <div class="eval-question">${idx + 1}. ${qa.q}</div>
      <div class="eval-answer">${qa.a}</div>
    </div>
  `).join('');

  document.getElementById('modalTeacherNote').value = form.teacherNote || '';

  const modal = document.getElementById('reviewModal');
  modal.classList.add('active');
};

window.closeReviewModal = function() {
  document.getElementById('reviewModal').classList.remove('active');
  activeFormForReview = null;
};

window.saveFormReview = function() {
  if (!activeFormForReview) return;
  const note = document.getElementById('modalTeacherNote').value.trim();
  dataService.reviewForm(activeFormForReview.id, note);
  showToast('✅ Değerlendirme Kaydedildi', 'Değerlendirme notu sisteme işlendi.');
  closeReviewModal();
  renderCurrentView();
};

window.quickInsertNote = function(text) {
  const area = document.getElementById('modalTeacherNote');
  if (area.value) {
    area.value += ' ' + text;
  } else {
    area.value = text;
  }
};

window.copyReportForParent = function() {
  if (!activeFormForReview) return;
  const note = document.getElementById('modalTeacherNote').value.trim();
  const answersText = (activeFormForReview.answers || []).map((qa) => `• ${qa.q}\n  ↳ ${qa.a}`).join('\n\n');

  const textToCopy = `📋 *ÖZEL ADIMLAR AKADEMİ - GÜNLÜK DEĞERLENDİRME RAPORU*\n` +
    `👤 *Öğrenci:* ${activeFormForReview.studentName}\n` +
    `📅 *Tarih:* ${activeFormForReview.date} (${activeFormForReview.time})\n` +
    `📝 *Form:* ${activeFormForReview.formTitle}\n` +
    `😊 *Duygu Durumu:* ${activeFormForReview.mood || 'İyi'}\n\n` +
    `*ÖĞRENCİ YANITLARI:*\n${answersText}\n\n` +
    `🎓 *ÖĞRETMEN GERİ BİLDİRİMİ:* ${note || 'Öğrencimiz bugün yönergeleri çok güzel takip etti.'}\n\n` +
    `_ÖzelApp Eğitmen Paneli Aracılığıyla İletilmiştir._`;

  navigator.clipboard.writeText(textToCopy).then(() => {
    showToast('📋 Rapor Kopyalandı', 'Veliye WhatsApp veya SMS üzerinden yapıştırıp gönderebilirsiniz!');
  }).catch(() => {
    alert('Metin kopyalanamadı.');
  });
};

// ------------------------------------------------------------
// 3. MUTFAK & TARİF SİHİRBAZI (RECIPES - LEZZET +1 KİTABI)
// ------------------------------------------------------------
const OLD_SALAD_PLACEHOLDER = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600';

function getRecipeCoverSrc(r) {
  if (!r) return OLD_SALAD_PLACEHOLDER;
  if (r.imageUrl && r.imageUrl !== OLD_SALAD_PLACEHOLDER) {
    return r.imageUrl;
  }
  if (r.coverImagePath) {
    return r.coverImagePath;
  }
  if (r.id && !r.id.startsWith('rec_')) {
    return `assets/images/lezzet/cover_${r.id}.jpg`;
  }
  return r.imageUrl || OLD_SALAD_PLACEHOLDER;
}

window.handleRecipeImgError = function(img) {
  const rawPath = img.getAttribute('data-asset-path') || '';
  if (!img.dataset.triedParent && rawPath.startsWith('assets/')) {
    img.dataset.triedParent = '1';
    img.src = '../' + rawPath;
    return;
  }
  if (!img.dataset.triedGithub && rawPath.startsWith('assets/')) {
    img.dataset.triedGithub = '1';
    img.src = 'https://raw.githubusercontent.com/yusufurkan0/ozel_app/main/' + rawPath;
    return;
  }
};

function renderRecipesView() {
  const recipes = dataService.getRecipes();
  const grid = document.getElementById('recipesGrid');

  if (recipes.length === 0) {
    grid.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding:40px; color:#64748b;">Henüz tarif yok. 'Yeni Tarif Ekle' butonuyla ekleyin.</div>`;
    return;
  }

  grid.innerHTML = recipes.map((r) => {
    const coverSrc = getRecipeCoverSrc(r);
    return `
    <div class="recipe-card">
      <div class="recipe-image-wrap">
        <img src="${escapeHtmlAttr(coverSrc)}" data-asset-path="${escapeHtmlAttr(coverSrc)}" onerror="handleRecipeImgError(this)" alt="${escapeHtmlAttr(r.title)}">
        <div class="recipe-badge-top">${r.category}</div>
      </div>
      <div class="recipe-body">
        <div class="recipe-header-title">
          <span style="font-size:24px;">${r.icon || '🍳'}</span>
          <h4>${r.title}</h4>
        </div>
        <p class="recipe-desc">${r.description || r.subtitle || 'Lezzet +1 Kitabından resimli tarif.'}</p>
        
        <div class="recipe-meta-row">
          <span>⏱️ ${r.prepTime || '20 dk'}</span>
          <span>🔥 ${r.difficulty || 'Kolay'}</span>
          <span>🍽️ ${r.servings || r.portions || '4 Kişilik'}</span>
          <span>🪜 ${r.steps ? r.steps.length : 0} Adım</span>
        </div>

        <div class="recipe-actions">
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:13px; font-weight:600; color:${r.isPublishedToApp ? '#059669' : '#64748b'};">
            <input type="checkbox" ${r.isPublishedToApp ? 'checked' : ''} onchange="toggleRecipePublish('${r.id}')">
            ${r.isPublishedToApp ? '📱 Çocuk Ekranında Yayında' : '⏸️ Taslak'}
          </label>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-outline" style="padding:4px 8px;" onclick="editRecipe('${r.id}')">✏️ Düzenle</button>
            <button class="btn btn-outline" style="padding:4px 8px;" onclick="viewRecipeDetails('${r.id}')">📖 İncele</button>
            <button class="btn btn-danger-outline" style="padding:4px 8px;" onclick="deleteRecipe('${r.id}')">🗑️</button>
          </div>
        </div>
      </div>
    </div>
  `;
  }).join('');
}

window.toggleRecipePublish = function(id) {
  const r = dataService.togglePublishRecipe(id);
  if (r) {
    showToast(
      r.isPublishedToApp ? '🚀 Çocuk Ekranında Yayında!' : 'Tarif Gizlendi',
      `"${r.title}" ${r.isPublishedToApp ? 'mobil uygulamadaki Mutfak ekranında görünür.' : 'çocuk ekranından gizlendi.'}`
    );
    renderRecipesView();
  }
};

window.deleteRecipe = function(id) {
  if (confirm('Bu tarifi listeden kaldırmak istediğinize emin misiniz?')) {
    dataService.deleteRecipe(id);
    showToast('Tarif Silindi', 'Mutfak listesinden kaldırıldı.');
    renderRecipesView();
  }
};

window.viewRecipeDetails = function(id) {
  const r = dataService.getRecipeById(id);
  if (!r) return;
  alert(`🍳 ${r.title}\nKategori: ${r.category}\nSüre: ${r.prepTime}\nZorluk: ${r.difficulty}\n\nMalzemeler (${(r.ingredients || []).length}):\n${(r.ingredients || []).join('\n')}\n\nAdım Sayısı: ${(r.steps || []).length} adım`);
};

// Görsel Sıkıştırma Yardımcısı (Bilgisayardan seçilen fotoğrafları hafif Base64 JPEG'e çevirir)
function compressImageFile(file, maxW = 800, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width;
        let h = img.height;
        if (w > maxW) {
          h = Math.round((h * maxW) / w);
          w = maxW;
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Tarif Stüdyosu (Tam Ekran Yeni Tarif Ekleme / Düzenleme)
window.openNewRecipeModal = function() {
  currentIngredientsList = [];
  currentStepsList = [
    {
      order: 1,
      title: '',
      instruction: '',
      voicePrompt: '',
      timerMinutes: 3,
      imageUrl: '',
    },
  ];

  const titleEl = document.getElementById('recipeEditorMainTitle');
  if (titleEl) titleEl.textContent = '🍳 Yeni Mutfak Tarifi Oluştur';

  document.getElementById('recipeFormId').value = '';
  document.getElementById('recipeTitle').value = '';
  document.getElementById('recipeCategory').value = 'Çorbalar';
  document.getElementById('recipeDifficulty').value = 'Kolay';
  document.getElementById('recipePrepTime').value = '20 Dakika';
  document.getElementById('recipeCookTime').value = '20 Dakika';
  document.getElementById('recipeServings').value = '4 Kişilik';
  document.getElementById('recipeImageUrl').value = '';
  document.getElementById('recipeDescription').value = '';

  clearRecipeCoverImage();
  renderIngredientsChips();
  renderStepsInModal();

  navigateTo('recipe-editor');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.editRecipe = function(id) {
  const r = dataService.getRecipeById(id);
  if (!r) return;

  const titleEl = document.getElementById('recipeEditorMainTitle');
  if (titleEl) titleEl.textContent = `✏️ Tarifi Düzenle: ${r.title}`;

  document.getElementById('recipeFormId').value = r.id;
  document.getElementById('recipeTitle').value = r.title || '';
  document.getElementById('recipeCategory').value = r.category || 'Çorbalar';
  document.getElementById('recipeDifficulty').value = r.difficulty || 'Kolay';
  document.getElementById('recipePrepTime').value = r.prepTime || '20 Dakika';
  document.getElementById('recipeCookTime').value = r.cookTime || '20 Dakika';
  document.getElementById('recipeServings').value = r.servings || r.portions || '4 Kişilik';
  document.getElementById('recipeDescription').value = r.description || r.subtitle || '';

  const coverUrl = getRecipeCoverSrc(r);
  document.getElementById('recipeImageUrl').value = coverUrl;
  updateRecipeCoverPreviewFromUrl(coverUrl);

  const isBuiltInBookRecipe = Boolean(r.id && !r.id.startsWith('rec_'));
  currentIngredientsList = Array.isArray(r.ingredients) ? [...r.ingredients] : [];
  currentStepsList = Array.isArray(r.steps) && r.steps.length > 0
    ? r.steps.map((s, idx) => {
        const defaultStepImg = isBuiltInBookRecipe
          ? `assets/images/lezzet/step_${r.id}_${idx + 1}.jpg`
          : '';
        return {
          order: idx + 1,
          title: s.title || `${idx + 1}. Aşama`,
          instruction: s.instruction || '',
          voicePrompt: s.voicePrompt || s.instruction || '',
          timerMinutes: typeof s.timerMinutes === 'number' ? s.timerMinutes : 0,
          imageUrl: s.imageUrl || s.imagePath || defaultStepImg,
        };
      })
    : [
        {
          order: 1,
          title: '',
          instruction: '',
          voicePrompt: '',
          timerMinutes: 3,
          imageUrl: '',
        },
      ];

  renderIngredientsChips();
  renderStepsInModal();

  navigateTo('recipe-editor');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.closeRecipeModal = function() {
  navigateTo('recipes');
};

// Kapak Görseli İşlemleri
window.handleRecipeCoverUpload = async function(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    const dataUrl = await compressImageFile(file, 900, 0.80);
    document.getElementById('recipeImageUrl').value = dataUrl;
    updateRecipeCoverPreviewFromUrl(dataUrl);
    showToast('📸 Kapak Görseli Yüklendi', 'Tarif kapak fotoğrafı hazır.');
  } catch (e) {
    alert('Görsel yüklenirken bir hata oluştu.');
  }
  input.value = '';
};

window.updateRecipeCoverPreviewFromUrl = function(url) {
  const imgEl = document.getElementById('recipeCoverPreviewImg');
  const placeholderEl = document.getElementById('recipeCoverPlaceholder');
  const clearBtn = document.getElementById('recipeCoverClearBtn');
  const trimmed = (url || '').trim();

  if (trimmed) {
    delete imgEl.dataset.triedParent;
    delete imgEl.dataset.triedGithub;
    imgEl.setAttribute('data-asset-path', trimmed);
    imgEl.onerror = function() {
      handleRecipeImgError(this);
    };
    imgEl.src = trimmed;
    imgEl.style.display = 'block';
    if (placeholderEl) placeholderEl.style.display = 'none';
    if (clearBtn) clearBtn.style.display = 'inline-flex';
  } else {
    imgEl.src = '';
    imgEl.style.display = 'none';
    if (placeholderEl) placeholderEl.style.display = 'block';
    if (clearBtn) clearBtn.style.display = 'none';
  }
};

window.clearRecipeCoverImage = function() {
  const urlInput = document.getElementById('recipeImageUrl');
  if (urlInput) urlInput.value = '';
  updateRecipeCoverPreviewFromUrl('');
};

// Malzemeler İşlemleri
window.addIngredient = function() {
  const input = document.getElementById('ingredientInput');
  const val = input.value.trim();
  if (val) {
    currentIngredientsList.push(val);
    input.value = '';
    renderIngredientsChips();
    input.focus();
  }
};

window.quickAddIngredient = function(text) {
  if (!text) return;
  if (!currentIngredientsList.includes(text)) {
    currentIngredientsList.push(text);
    renderIngredientsChips();
  }
};

function renderIngredientsChips() {
  const container = document.getElementById('ingredientsChipsContainer');
  if (!container) return;
  if (currentIngredientsList.length === 0) {
    container.innerHTML = `<span style="font-size:13px; color:#94a3b8; font-style:italic;">Henüz malzeme eklenmedi. Yukarıdan yazıp "+ Listeye Ekle" butonuna basın.</span>`;
    return;
  }
  container.innerHTML = currentIngredientsList.map((ing, i) => `
    <span class="status-badge published" style="display:inline-flex; align-items:center; gap:8px; padding:6px 12px; font-size:13px;">
      🥗 ${escapeHtmlAttr(ing)}
      <span style="cursor:pointer; font-weight:bold; font-size:15px;" onclick="removeIngredient(${i})" title="Kaldır">&times;</span>
    </span>
  `).join('');
}

window.removeIngredient = function(index) {
  currentIngredientsList.splice(index, 1);
  renderIngredientsChips();
};

// Aşamalar (Adım Adım Görselli Kartlar) İşlemleri
window.addStepToRecipe = function() {
  currentStepsList.push({
    order: currentStepsList.length + 1,
    title: '',
    instruction: '',
    voicePrompt: '',
    timerMinutes: 3,
    imageUrl: '',
  });
  renderStepsInModal();
};

window.updateStepField = function(idx, field, value) {
  if (!currentStepsList[idx]) return;
  if (field === 'timerMinutes') {
    currentStepsList[idx].timerMinutes = Math.max(0, parseInt(value || '0', 10) || 0);
  } else {
    currentStepsList[idx][field] = value;
  }
};

window.handleStepImageUpload = async function(idx, input) {
  const file = input.files && input.files[0];
  if (!file || !currentStepsList[idx]) return;
  try {
    const dataUrl = await compressImageFile(file, 800, 0.78);
    currentStepsList[idx].imageUrl = dataUrl;
    renderStepsInModal();
    showToast(`📷 ${idx + 1}. Aşama Görseli Eklendi`, 'Aşama fotoğrafı başarıyla yüklendi.');
  } catch (e) {
    alert('Aşama görseli yüklenirken hata oluştu.');
  }
  input.value = '';
};

window.updateStepImageUrl = function(idx, url) {
  if (!currentStepsList[idx]) return;
  currentStepsList[idx].imageUrl = (url || '').trim();
  renderStepsInModal();
};

window.clearStepImage = function(idx) {
  if (!currentStepsList[idx]) return;
  currentStepsList[idx].imageUrl = '';
  renderStepsInModal();
};

window.moveStep = function(idx, direction) {
  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= currentStepsList.length) return;
  const temp = currentStepsList[idx];
  currentStepsList[idx] = currentStepsList[targetIdx];
  currentStepsList[targetIdx] = temp;
  currentStepsList.forEach((s, i) => {
    s.order = i + 1;
  });
  renderStepsInModal();
};

window.removeStep = function(idx) {
  currentStepsList.splice(idx, 1);
  currentStepsList.forEach((s, i) => {
    s.order = i + 1;
  });
  renderStepsInModal();
};

function renderStepsInModal() {
  const container = document.getElementById('stepsContainerInModal');
  if (!container) return;

  if (currentStepsList.length === 0) {
    container.innerHTML = `
      <div style="text-align:center; padding:32px; background:#f8fafc; border:2px dashed #cbd5e1; border-radius:14px; color:#64748b;">
        <div style="font-size:36px; margin-bottom:8px;">👩‍🍳</div>
        <div style="font-weight:700; color:#334155; margin-bottom:4px;">Henüz Hazırlanış Aşaması Eklenmedi</div>
        <div style="font-size:13px; margin-bottom:14px;">Aşağıdaki veya sağ üstteki <strong>"+ Yeni Aşama Kartı Ekle"</strong> butonuna tıklayarak görselli aşamaları oluşturun.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = currentStepsList.map((s, idx) => {
    const hasImg = Boolean(s.imageUrl && s.imageUrl.trim());
    const isDataUrl = hasImg && s.imageUrl.startsWith('data:image');
    const urlInputValue = isDataUrl ? '' : escapeHtmlAttr(s.imageUrl || '');

    return `
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:16px; padding:20px; box-shadow:0 2px 6px rgba(0,0,0,0.04);">
        <!-- Aşama Üst Başlık Çubuğu -->
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; padding-bottom:10px; border-bottom:1px solid #e2e8f0; flex-wrap:wrap; gap:8px;">
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <span style="background:#2563eb; color:#fff; font-weight:800; font-size:14px; padding:6px 14px; border-radius:999px;">
              ${idx + 1}. AŞAMA
            </span>
            <span style="font-size:14px; color:#334155; font-weight:700;">
              ${s.title ? escapeHtmlAttr(s.title) : 'Aşama detaylarını ve görselini aşağıdan girin'}
            </span>
          </div>
          <div style="display:flex; align-items:center; gap:6px;">
            <button type="button" class="btn btn-outline" style="padding:4px 10px; font-size:12px;" onclick="moveStep(${idx}, -1)" ${idx === 0 ? 'disabled' : ''} title="Yukarı Taşı">⬆️ Yukarı</button>
            <button type="button" class="btn btn-outline" style="padding:4px 10px; font-size:12px;" onclick="moveStep(${idx}, 1)" ${idx === currentStepsList.length - 1 ? 'disabled' : ''} title="Aşağı Taşı">⬇️ Aşağı</button>
            <button type="button" class="btn btn-danger-outline" style="padding:4px 10px; font-size:12px;" onclick="removeStep(${idx})">🗑️ Aşamayı Sil</button>
          </div>
        </div>

        <!-- Aşama İçerik Grid: Sol Geniş Görsel Kutusu | Sağ Büyük Form Alanları -->
        <div style="display:grid; grid-template-columns: 320px 1fr; gap:20px; align-items:start;">
          <!-- Sol: Aşama Görseli -->
          <div style="background:#ffffff; border:2px dashed #cbd5e1; border-radius:14px; padding:12px; text-align:center;">
            <div style="width:100%; min-height:180px; border-radius:10px; overflow:hidden; background:#ffffff; border:1px solid #e2e8f0; display:flex; align-items:center; justify-content:center; margin-bottom:10px;">
              ${
                hasImg
                  ? `<img src="${escapeHtmlAttr(s.imageUrl)}" data-asset-path="${escapeHtmlAttr(s.imageUrl)}" onerror="handleRecipeImgError(this)" alt="${idx + 1}. Aşama" style="width:100%; height:auto; max-height:240px; object-fit:contain; display:block;">`
                  : `<div style="color:#94a3b8; font-size:13px; padding:12px;">
                      <div style="font-size:32px; margin-bottom:4px;">📷</div>
                      <div>${idx + 1}. Aşama Görseli Yok</div>
                    </div>`
              }
            </div>
            <input type="file" id="stepFileInput_${idx}" accept="image/*" style="display:none;" onchange="handleStepImageUpload(${idx}, this)">
            <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap; margin-bottom:8px;">
              <button type="button" class="btn btn-outline" style="font-size:12px; padding:6px 10px; width:100%;" onclick="document.getElementById('stepFileInput_${idx}').click()">
                📁 Bilgisayardan Görsel Seç
              </button>
              ${
                hasImg
                  ? `<button type="button" class="btn btn-danger-outline" style="font-size:11px; padding:4px 8px; width:100%;" onclick="clearStepImage(${idx})">🗑️ Görseli Kaldır</button>`
                  : ''
              }
            </div>
            <input type="text" class="form-input" style="font-size:11px; padding:6px 8px;" placeholder="veya Görsel URL yapıştırın..." value="${urlInputValue}" onchange="updateStepImageUrl(${idx}, this.value)">
          </div>

          <!-- Sağ: Aşama Başlığı, Açıklama, Sesli Okuma ve Süre -->
          <div>
            <div class="form-row" style="margin-bottom:12px;">
              <div class="form-group" style="margin-bottom:0; flex:2;">
                <label style="font-size:13px; font-weight:700;">Aşama Başlığı (Örn: Sebzeleri Yıkayalım):</label>
                <input type="text" class="form-input" style="font-size:15px; font-weight:700;" placeholder="Örn: ${idx + 1}. Adım: Malzemeleri Kaseye Koyalım" value="${escapeHtmlAttr(s.title)}" oninput="updateStepField(${idx}, 'title', this.value)">
              </div>
              <div class="form-group" style="margin-bottom:0; flex:1; max-width:160px;">
                <label style="font-size:13px; font-weight:700;">⏱️ Süre Sayacı (Dk):</label>
                <input type="number" min="0" max="180" class="form-input" style="font-size:15px; font-weight:700;" value="${s.timerMinutes || 0}" oninput="updateStepField(${idx}, 'timerMinutes', this.value)">
              </div>
            </div>

            <div class="form-group" style="margin-bottom:12px;">
              <label style="font-size:13px; font-weight:700;">👩‍🍳 Çocuğun Ekranda Göreceği Açıklama Metni (Büyük Punto):</label>
              <textarea class="form-textarea" rows="2" style="font-size:17px; font-weight:700; line-height:1.4; color:#0f172a;" placeholder="Bu aşamada ne yapılacağını açık ve anlaşılır bir dille yazın..." oninput="updateStepField(${idx}, 'instruction', this.value)">${escapeHtmlAttr(s.instruction)}</textarea>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label style="font-size:13px; font-weight:700;">🔊 Sesli Asistan Okuma Metni (Boş bırakılırsa üstteki açıklama seslendirilir):</label>
              <input type="text" class="form-input" style="font-size:14px;" placeholder="Robotun çocuğa sesli okuyacağı yönerge..." value="${escapeHtmlAttr(s.voicePrompt)}" oninput="updateStepField(${idx}, 'voicePrompt', this.value)">
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

window.saveRecipeForm = function() {
  const title = document.getElementById('recipeTitle').value.trim();
  if (!title) {
    alert('Lütfen tarif başlığını girin.');
    document.getElementById('recipeTitle').focus();
    return;
  }

  // Geçerli aşamaları filtrele ve düzenle
  const cleanedSteps = currentStepsList
    .filter((s) => (s.title && s.title.trim()) || (s.instruction && s.instruction.trim()) || (s.imageUrl && s.imageUrl.trim()))
    .map((s, idx) => {
      const stepTitle = (s.title || '').trim() || `${idx + 1}. Aşama`;
      const stepInstruction = (s.instruction || '').trim() || stepTitle;
      return {
        order: idx + 1,
        title: stepTitle,
        instruction: stepInstruction,
        voicePrompt: (s.voicePrompt || '').trim() || stepInstruction,
        timerMinutes: typeof s.timerMinutes === 'number' ? s.timerMinutes : 0,
        imageUrl: (s.imageUrl || '').trim(),
        imagePath: (s.imageUrl || '').trim(),
      };
    });

  if (cleanedSteps.length === 0) {
    alert('Lütfen en az 1 hazırlanış aşaması (başlık veya açıklama) girin.');
    return;
  }

  const coverImg = document.getElementById('recipeImageUrl').value.trim() ||
    cleanedSteps.find((s) => s.imageUrl)?.imageUrl ||
    'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600';

  const recipe = {
    id: document.getElementById('recipeFormId').value || 'rec_' + Date.now(),
    title: title,
    category: document.getElementById('recipeCategory').value,
    difficulty: document.getElementById('recipeDifficulty').value,
    prepTime: document.getElementById('recipePrepTime').value,
    cookTime: document.getElementById('recipeCookTime').value,
    servings: document.getElementById('recipeServings').value,
    portions: document.getElementById('recipeServings').value,
    imageUrl: coverImg,
    coverImagePath: coverImg,
    description: document.getElementById('recipeDescription').value.trim() || 'Resimli ve sesli adım adım mutfak tarifi.',
    ingredients: currentIngredientsList.length > 0 ? currentIngredientsList : ['Temel Malzemeler'],
    steps: cleanedSteps,
    isPublishedToApp: true,
  };

  dataService.saveRecipe(recipe);
  showToast('🎉 Tarif Kaydedildi!', `"${recipe.title}" (${cleanedSteps.length} aşamalı) mutfak kütüphanesine eklendi ve çocuk ekranına gönderildi.`);
  navigateTo('recipes');
};

// ------------------------------------------------------------
// 5. ÖĞRENCİLER (STUDENTS) GÖRÜNÜMÜ & EKLEME
// ------------------------------------------------------------
function renderStudentsView() {
  const isTeacher = dataService.getCurrentRole() === 'teacher';
  const teacherId = dataService.getActiveTeacherId();
  const students = isTeacher ? dataService.getStudentsForTeacher(teacherId) : dataService.getStudents();

  const grid = document.getElementById('studentsGrid');

  if (students.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1/-1; text-align:center; padding:60px 20px; color:#64748b;">
        <div style="font-size:40px; margin-bottom:12px;">👥</div>
        <strong style="font-size:16px; display:block; color:#334155;">Henüz Kayıtlı Öğrenci Yok</strong>
        <span style="font-size:13px; max-width:480px; display:inline-block; margin-top:4px;">
          Sisteme gerçek öğrencilerinizi eklemek için yukarıdaki '➕ Yeni Öğrenci Ekle' butonuna tıklayın.
        </span>
      </div>
    `;
    return;
  }

  grid.innerHTML = students.map((s) => `
    <div class="card-panel" style="padding:20px; display:flex; flex-direction:column; justify-content:space-between;">
      <div>
        <div style="display:flex; align-items:center; gap:14px; margin-bottom:12px;">
          ${renderAvatarCircle(s.avatar, 52, '#eff6ff', '🧒')}
          <div style="min-width:0; flex:1;">
            <h4 style="font-family:var(--font-heading); font-size:17px; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${s.name}</h4>
            <div style="font-size:12px; color:#64748b;">${s.age ? s.age + ' Yaşında | ' : ''}${s.diagnosis || 'Özel Gereksinim'}</div>
          </div>
        </div>

        <div style="background:#f8fafc; border-radius:8px; padding:10px 12px; font-size:13px; margin-bottom:14px; display:flex; flex-direction:column; gap:4px;">
          <div>😊 Duygu Durumu: <strong>${s.mood || 'Mutlu 😊'}</strong></div>
          <div>👨‍👩‍👧 Veli: <strong>${s.parentName || 'Belirtilmedi'}</strong></div>
          <div>📞 Telefon: <strong>${s.parentPhone || 'Kayıtlı Değil'}</strong></div>
          <div>⏰ Son Etkinlik: <strong>${s.lastActive || 'Yeni Katıldı'}</strong></div>
        </div>
      </div>

      <div style="display:flex; gap:8px;">
        <button class="btn btn-primary" style="flex:1; font-size:12px;" data-student-id="${encodeURIComponent(s.id)}" onclick="openNewTaskForStudent(decodeURIComponent(this.getAttribute('data-student-id')))">
          🎯 Görev Ata
        </button>
        <button class="btn btn-danger-outline" style="font-size:12px;" data-student-id="${encodeURIComponent(s.id)}" onclick="deleteStudent(decodeURIComponent(this.getAttribute('data-student-id')))">
          🗑️ Sil
        </button>
      </div>
    </div>
  `).join('');
}

window.openNewStudentModal = function() {
  document.getElementById('studentName').value = '';
  document.getElementById('studentAge').value = '';
  document.getElementById('studentDiagnosis').value = '';
  document.getElementById('studentParentName').value = '';
  document.getElementById('studentParentPhone').value = '';
    
  // Öğretmen dropdownunu doldur
  const sel = document.getElementById('studentTeacherSelect');
  const teachers = dataService.getTeachers();
  sel.innerHTML = '<option value="">Atanmadı</option>' + teachers.map((t) => `<option value="${t.id}">${t.name}</option>`).join('');

  document.getElementById('studentModal').classList.add('active');
};

window.closeStudentModal = function() {
  document.getElementById('studentModal').classList.remove('active');
};

window.saveStudentForm = function() {
  const name = document.getElementById('studentName').value.trim();
  if (!name) {
    alert('Lütfen öğrenci adını soyadını girin.');
    return;
  }

  const student = {
    name: name,
    age: document.getElementById('studentAge').value.trim(),
    diagnosis: document.getElementById('studentDiagnosis').value.trim() || 'Özel Eğitim',
    parentName: document.getElementById('studentParentName').value.trim(),
    parentPhone: document.getElementById('studentParentPhone').value.trim(),
            teacherId: document.getElementById('studentTeacherSelect').value,
    avatar: '🧒',
  };

  dataService.addStudent(student);
  showToast('✅ Öğrenci Kaydedildi', `${student.name} başarıyla sisteme eklendi.`);
  closeStudentModal();
  renderCurrentView();
};

window.deleteStudent = async function(id) {
  if (confirm('Bu öğrenciyi silmek istediğinize emin misiniz?')) {
    await dataService.deleteStudent(id);
    showToast('🗑️ Öğrenci Silindi', 'Öğrenci kaydı buluttan ve panelden kaldırıldı.');
    renderCurrentView();
  }
};

window.openNewTaskForStudent = function(studentId) {
  openNewTaskModal();
  document.getElementById('taskStudentSelect').value = studentId;
};

// ------------------------------------------------------------
// 6. ÖĞRETMENLER (TEACHERS) GÖRÜNÜMÜ & EKLEME
// ------------------------------------------------------------
function renderTeachersView() {
  const teachers = dataService.getTeachers();
  const allStudents = dataService.getStudents();
  const grid = document.getElementById('teachersGrid');

  if (teachers.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1/-1; text-align:center; padding:60px 20px; color:#64748b;">
        <div style="font-size:40px; margin-bottom:12px;">👨‍🏫</div>
        <strong style="font-size:16px; display:block; color:#334155;">Henüz Kayıtlı Öğretmen Yok</strong>
        <span style="font-size:13px; max-width:480px; display:inline-block; margin-top:4px;">
          Sisteme kurumdaki öğretmenlerinizi ve uzmanlarınızı eklemek için yukarıdaki '➕ Yeni Öğretmen Ekle' butonuna tıklayın.
        </span>
      </div>
    `;
    return;
  }

  grid.innerHTML = teachers.map((t) => {
    const assigned = allStudents.filter((s) => s.teacherId === t.id || (t.assignedStudentIds || []).includes(s.id));
    return `
      <div class="card-panel" style="padding:20px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start;">
          <div style="display:flex; align-items:center; gap:14px; margin-bottom:12px;">
            <div style="width:52px; height:52px; border-radius:50%; background:#f5f3ff; display:flex; align-items:center; justify-content:center; font-size:28px;">
              ${t.avatar || '👨‍🏫'}
            </div>
            <div>
              <h4 style="font-family:var(--font-heading); font-size:17px; font-weight:700;">${t.name}</h4>
              <div style="font-size:12px; color:#7c3aed; font-weight:600;">${t.title || 'Özel Eğitim Öğretmeni'}</div>
              <div style="font-size:12px; color:#64748b;">${t.email || ''} ${t.phone ? ' | ' + t.phone : ''}</div>
            </div>
          </div>
          <button class="btn btn-danger-outline" style="font-size:11px; padding:4px 8px;" onclick="deleteTeacher('${t.id}')">🗑️</button>
        </div>

        <div style="border-top:1px solid #f1f5f9; padding-top:12px; margin-top:12px;">
          <strong style="font-size:13px; color:#334155;">Sorumlu Olduğu Öğrenciler (${assigned.length}):</strong>
          <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:8px;">
            ${assigned.length > 0 ? assigned.map((s) => `<span class="status-badge published" style="display:inline-flex; align-items:center; gap:6px;">${renderAvatarText(s.avatar, '🧒')} ${s.name}</span>`).join('') : '<em style="font-size:12px; color:#94a3b8;">Henüz öğrenci atanmadı</em>'}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

window.openNewTeacherModal = function() {
  document.getElementById('teacherName').value = '';
  document.getElementById('teacherTitle').value = 'Özel Eğitim Uzmanı';
  document.getElementById('teacherPhone').value = '';
  document.getElementById('teacherEmail').value = '';
  document.getElementById('teacherModal').classList.add('active');
};

window.closeTeacherModal = function() {
  document.getElementById('teacherModal').classList.remove('active');
};

window.saveTeacherForm = function() {
  const name = document.getElementById('teacherName').value.trim();
  if (!name) {
    alert('Lütfen öğretmen adını girin.');
    return;
  }

  const teacher = {
    name: name,
    title: document.getElementById('teacherTitle').value.trim(),
    phone: document.getElementById('teacherPhone').value.trim(),
    email: document.getElementById('teacherEmail').value.trim(),
    avatar: '👨‍🏫',
  };

  dataService.addTeacher(teacher);
  showToast('✅ Öğretmen Eklendi', `${teacher.name} sisteme dahil edildi.`);
  closeTeacherModal();
  setupTeacherSelector();
  renderCurrentView();
};

window.deleteTeacher = function(id) {
  if (confirm('Bu öğretmeni silmek istediğinize emin misiniz?')) {
    dataService.deleteTeacher(id);
    showToast('Öğretmen Silindi', 'Kayıt kaldırıldı.');
    setupTeacherSelector();
    renderCurrentView();
  }
};

// ------------------------------------------------------------
// 7. BULUT & FIREBASE KILAVUZU
// ------------------------------------------------------------
function renderCloudView() {}

window.resetToEmptyState = function() {
  if (confirm('Tüm öğrenci, öğretmen, anket ve görevler temizlensin mi? (Mutfak Lezzet +1 tarifleri kalacaktır)')) {
    dataService.clearAllToEmpty();
    showToast('Sıfırlandı', 'Tüm sahte veriler temizlendi, tertemiz sıfır ekran açıldı.');
    setupTeacherSelector();
    renderCurrentView();
  }
};

// ------------------------------------------------------------
// EVENT LISTENERS & TOAST
// ------------------------------------------------------------
function setupEventListeners() {
  const evalSearch = document.getElementById('evalSearchInput');
  const evalFilterType = document.getElementById('evalFilterType');
  const evalFilterStatus = document.getElementById('evalFilterStatus');

  if (evalSearch) evalSearch.addEventListener('input', renderEvaluationsView);
  if (evalFilterType) evalFilterType.addEventListener('change', renderEvaluationsView);
  if (evalFilterStatus) evalFilterStatus.addEventListener('change', renderEvaluationsView);
}

function showToast(title, message) {
  const toast = document.getElementById('toastNotification');
  if (!toast) return;

  document.getElementById('toastTitle').textContent = title;
  document.getElementById('toastMessage').textContent = message;

  toast.classList.add('show');
  setTimeout(() => {
    toast.classList.remove('show');
  }, 4000);
}

// ============================================================
// DİNAMİK MODÜL MODALI YARDIMCILARI (TÜM 12 MODÜL İÇİN)
// ============================================================
window.openDynamicModuleModal = function(title, bodyHtml, onSaveCallback) {
  document.getElementById('dynamicModalTitle').textContent = title;
  document.getElementById('dynamicModalBody').innerHTML = bodyHtml;
  const saveBtn = document.getElementById('dynamicModalSaveBtn');
  saveBtn.onclick = onSaveCallback;
  document.getElementById('dynamicModuleModal').classList.add('active');
};

window.closeDynamicModuleModal = function() {
  document.getElementById('dynamicModuleModal').classList.remove('active');
};

// ============================================================
// 8. OYUN & SOSYAL ÖYKÜLER YÖNETİMİ
// ============================================================
function renderGamesStoriesView() {
  const mods = dataService.getAppModules();
  const games = mods.games || [];
  const stories = mods.socialStories || [];

  const gamesGrid = document.getElementById('adminGamesGrid');
  if (gamesGrid) {
    gamesGrid.innerHTML = games.map((g) => `
      <div class="card-panel" style="padding:18px; border-left:5px solid ${g.color || '#4f46e5'}; display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:10px;">
            <div style="display:flex; align-items:center; gap:12px;">
              <div style="width:46px; height:46px; border-radius:14px; background:${g.color || '#4f46e5'}18; display:flex; align-items:center; justify-content:center; font-size:24px;">
                ${g.icon || '🎮'}
              </div>
              <div>
                <h4 style="margin:0; font-size:16px; font-weight:700;">${escapeHtmlAttr(g.title)}</h4>
                <span style="font-size:11.5px; font-weight:700; color:${g.color || '#4f46e5'}; background:${g.color || '#4f46e5'}15; padding:2px 8px; border-radius:6px;">
                  ${escapeHtmlAttr(g.tag || 'Eğitici Oyun')} • ${escapeHtmlAttr(g.difficulty || 'Kolay')}
                </span>
              </div>
            </div>
            <span class="status-badge ${g.isActive !== false ? 'published' : 'pending'}">
              ${g.isActive !== false ? '🟢 Aktif' : '⏸️ Pasif'}
            </span>
          </div>
          <p style="font-size:13px; color:#475569; margin:8px 0 14px;">${escapeHtmlAttr(g.desc || '')}</p>
        </div>
        <div style="display:flex; gap:8px;">
          <button class="btn btn-outline" style="flex:1; font-size:12px;" onclick="openGameModal('${g.id}')">✏️ Oyunu Düzenle</button>
          <button class="btn btn-danger-outline" style="font-size:12px;" onclick="deleteGameItem('${g.id}')">🗑️ Sil</button>
        </div>
      </div>
    `).join('');
  }

  const storiesGrid = document.getElementById('adminStoriesGrid');
  if (storiesGrid) {
    if (stories.length === 0) {
      storiesGrid.innerHTML = `
        <div style="grid-column:1/-1; text-align:center; padding:36px 20px; background:#f8fafc; border:2px dashed #cbd5e1; border-radius:16px; color:#64748b;">
          <div style="font-size:34px; margin-bottom:8px;">📖</div>
          <strong style="display:block; color:#334155; font-size:15px;">Henüz Sosyal Öykü Kitabı Eklenmedi</strong>
          <span style="font-size:13px;">Uygulamadaki Sosyal Öyküler kütüphanesiyle birebir senkronizedir. Yukarıdaki <strong>"➕ Yeni Sosyal Öykü Kitabı Ekle"</strong> butonuna tıklayarak resimli ve sesli kitap oluşturup çocuk ekranına gönderebilirsiniz.</span>
        </div>
      `;
    } else {
      storiesGrid.innerHTML = stories.map((st) => `
        <div class="card-panel" style="padding:18px; border-top:4px solid ${st.coverColor || '#7c3aed'}; display:flex; flex-direction:column; justify-content:space-between;">
          <div>
            <div style="display:flex; align-items:center; gap:12px; margin-bottom:12px;">
              <div style="width:54px; height:64px; border-radius:12px; background:${st.coverColor || '#7c3aed'}; color:#fff; display:flex; align-items:center; justify-content:center; font-size:26px; overflow:hidden; flex-shrink:0;">
                ${st.coverImageUrl ? `<img src="${escapeHtmlAttr(st.coverImageUrl)}" style="width:100%; height:100%; object-fit:cover;">` : '📖'}
              </div>
              <div>
                <h4 style="margin:0 0 4px 0; font-size:16px; font-weight:700;">${escapeHtmlAttr(st.title)}</h4>
                <span style="font-size:12px; font-weight:700; color:${st.coverColor || '#7c3aed'}; background:#f3e8ff; padding:3px 9px; border-radius:8px;">
                  📄 ${(st.pages || []).length} Resimli & Sesli Sayfa
                </span>
              </div>
            </div>
            <div style="background:#f8fafc; border-radius:10px; padding:10px 12px; font-size:12.5px; color:#475569; margin-bottom:14px;">
              ${(st.pages || []).slice(0, 2).map((p, i) => `<div style="margin-bottom:4px;"><strong>Sayfa ${i + 1}:</strong> ${escapeHtmlAttr(p.text || '')}</div>`).join('')}
              ${(st.pages || []).length > 2 ? `<div style="color:#64748b; font-style:italic;">+ ${(st.pages || []).length - 2} sayfa daha...</div>` : ''}
            </div>
          </div>
          <div style="display:flex; gap:8px;">
            <button class="btn btn-primary" style="flex:1; font-size:12px;" onclick="openSocialStoryModal('${st.id}')">✏️ Kitabı & Sayfaları Düzenle</button>
            <button class="btn btn-danger-outline" style="font-size:12px;" onclick="deleteSocialStoryItem('${st.id}')">🗑️ Sil</button>
          </div>
        </div>
      `).join('');
    }
  }
}

window.openGameModal = function(gameId) {
  const mods = dataService.getAppModules();
  const games = mods.games || [];
  const existing = games.find((g) => g.id === gameId) || {
    id: 'game_' + Date.now(),
    title: '',
    desc: '',
    tag: 'Hafıza & Dikkat',
    icon: '🎮',
    color: '#4f46e5',
    difficulty: 'Kolay',
    targetUrl: '',
    isActive: true
  };

  const html = `
    <div style="display:grid; grid-template-columns:1.4fr 1fr; gap:12px; margin-bottom:12px;">
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Oyun Başlığı *</label>
        <input type="text" id="mdlGameTitle" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.title)}" placeholder="Örn: Kart Eşleştirme">
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Gelişim Alanı / Etiket</label>
        <input type="text" id="mdlGameTag" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.tag)}" placeholder="Örn: Hafıza & Dikkat">
      </div>
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr 1fr 1fr; gap:12px; margin-bottom:12px;">
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Simge (Emoji)</label>
        <input type="text" id="mdlGameIcon" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.icon || '🎮')}">
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Kart Rengi</label>
        <input type="color" id="mdlGameColor" class="search-input" style="width:100%; height:40px; padding:4px;" value="${existing.color || '#4f46e5'}">
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Zorluk Seviyesi</label>
        <select id="mdlGameDiff" class="filter-select" style="width:100%;">
          <option value="Kolay" ${existing.difficulty === 'Kolay' ? 'selected' : ''}>Kolay</option>
          <option value="Orta" ${existing.difficulty === 'Orta' ? 'selected' : ''}>Orta</option>
          <option value="İleri" ${existing.difficulty === 'İleri' ? 'selected' : ''}>İleri</option>
        </select>
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Durum</label>
        <select id="mdlGameActive" class="filter-select" style="width:100%;">
          <option value="true" ${existing.isActive !== false ? 'selected' : ''}>🟢 Aktif</option>
          <option value="false" ${existing.isActive === false ? 'selected' : ''}>⏸️ Pasif</option>
        </select>
      </div>
    </div>
    <div style="margin-bottom:12px;">
      <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Oyun Açıklaması / Yönerge</label>
      <textarea id="mdlGameDesc" rows="3" class="search-input" style="width:100%;">${escapeHtmlAttr(existing.desc)}</textarea>
    </div>
    <div>
      <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Harici Oyun / Etkinlik Bağlantısı (İsteğe Bağlı)</label>
      <input type="text" id="mdlGameUrl" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.targetUrl || '')}" placeholder="Uygulama içi oyun veya web etkinlik linki...">
    </div>
  `;

  openDynamicModuleModal(gameId ? '✏️ Eğitici Oyunu Düzenle' : '➕ Yeni Eğitici Oyun Ekle', html, async () => {
    const title = document.getElementById('mdlGameTitle').value.trim();
    if (!title) return alert('Lütfen oyun başlığını girin.');
    const item = {
      id: existing.id,
      title,
      tag: document.getElementById('mdlGameTag').value.trim() || 'Eğitici Oyun',
      icon: document.getElementById('mdlGameIcon').value.trim() || '🎮',
      color: document.getElementById('mdlGameColor').value || '#4f46e5',
      difficulty: document.getElementById('mdlGameDiff').value,
      isActive: document.getElementById('mdlGameActive').value === 'true',
      desc: document.getElementById('mdlGameDesc').value.trim(),
      targetUrl: document.getElementById('mdlGameUrl').value.trim()
    };
    const idx = games.findIndex((g) => g.id === existing.id);
    if (idx >= 0) games[idx] = item;
    else games.push(item);

    await dataService.saveAppModuleSection('games', games);
    closeDynamicModuleModal();
    renderGamesStoriesView();
    showToast('🎮 Oyun Kaydedildi', `"${title}" oyunu güncellendi ve buluta senkronize edildi.`);
  });
};

window.deleteGameItem = async function(gameId) {
  if (!confirm('Bu oyunu silmek istediğinize emin misiniz?')) return;
  const games = (dataService.getAppModules().games || []).filter((g) => g.id !== gameId);
  await dataService.saveAppModuleSection('games', games);
  renderGamesStoriesView();
  showToast('🗑️ Oyun Silindi', 'Oyun listeden kaldırıldı.');
};

let tempStoryPages = [];
window.openSocialStoryModal = function(storyId) {
  const stories = dataService.getAppModules().socialStories || [];
  const existing = stories.find((s) => s.id === storyId) || {
    id: 'story_' + Date.now(),
    title: '',
    coverColor: '#7c3aed',
    coverImageUrl: '',
    pages: [{ pageNumber: 1, text: '', imageUrl: '', voiceText: '' }]
  };
  tempStoryPages = JSON.parse(JSON.stringify(existing.pages || []));

  const html = `
    <div style="display:grid; grid-template-columns:1.5fr 1fr; gap:12px; margin-bottom:14px;">
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Sosyal Öykü Kitabı Adı *</label>
        <input type="text" id="mdlStoryTitle" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.title)}" placeholder="Örn: Dişlerimi Fırçalıyorum">
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Kapak Rengi</label>
        <input type="color" id="mdlStoryColor" class="search-input" style="width:100%; height:40px; padding:4px;" value="${existing.coverColor || '#7c3aed'}">
      </div>
    </div>
    <div style="margin-bottom:16px; background:#f8fafc; padding:12px; border-radius:12px; border:1px solid #e2e8f0;">
      <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:6px;">📸 Kapak Görseli (Bilgisayardan Seç veya Link Gir)</label>
      <div style="display:flex; gap:10px; align-items:center;">
        <input type="text" id="mdlStoryCoverUrl" class="search-input" style="flex:1;" value="${escapeHtmlAttr(existing.coverImageUrl || '')}" placeholder="Görsel URL veya sağdan dosya seçin...">
        <label class="btn btn-outline" style="cursor:pointer; font-size:12px;">
          📁 Dosya Seç
          <input type="file" accept="image/*" style="display:none;" onchange="handleGenericFileToInput(this, 'mdlStoryCoverUrl')">
        </label>
      </div>
    </div>
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <strong style="font-size:14px;">📄 Kitap Sayfaları (Fotoğraf + Metin + Sesli Okuma)</strong>
      <button type="button" class="btn btn-primary" style="font-size:12px; padding:6px 12px;" onclick="addTempStoryPage()">➕ Yeni Sayfa Ekle</button>
    </div>
    <div id="mdlStoryPagesContainer" style="display:flex; flex-direction:column; gap:10px;"></div>
  `;

  openDynamicModuleModal(storyId ? '✏️ Sosyal Öykü Kitabını Düzenle' : '📖 Yeni Sosyal Öykü Kitabı Ekle', html, async () => {
    const title = document.getElementById('mdlStoryTitle').value.trim();
    if (!title) return alert('Lütfen kitap adını girin.');
    const item = {
      id: existing.id,
      title,
      type: 'social_story',
      coverColor: document.getElementById('mdlStoryColor').value || '#7c3aed',
      coverImageUrl: document.getElementById('mdlStoryCoverUrl').value.trim(),
      pages: tempStoryPages.map((p, idx) => ({
        pageNumber: idx + 1,
        text: p.text || '',
        imageUrl: p.imageUrl || '',
        voiceText: p.voiceText || p.text || ''
      }))
    };
    const idx = stories.findIndex((s) => s.id === existing.id);
    if (idx >= 0) stories[idx] = item;
    else stories.push(item);

    await dataService.saveAppModuleSection('socialStories', stories);
    closeDynamicModuleModal();
    renderGamesStoriesView();
    showToast('📖 Sosyal Öykü Kaydedildi', `"${title}" kitabı ve ${item.pages.length} sayfası kaydedildi.`);
  });

  renderTempStoryPages();
};

window.renderTempStoryPages = function() {
  const container = document.getElementById('mdlStoryPagesContainer');
  if (!container) return;
  container.innerHTML = tempStoryPages.map((p, idx) => `
    <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:12px; padding:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <span style="font-weight:700; font-size:13px; color:#4f46e5;">Sayfa ${idx + 1}</span>
        <button type="button" class="btn btn-danger-outline" style="font-size:11px; padding:3px 8px;" onclick="removeTempStoryPage(${idx})">🗑️ Sayfayı Sil</button>
      </div>
      <textarea class="search-input" rows="2" style="width:100%; margin-bottom:8px;" placeholder="Sayfada görünecek ve sesli okunacak hikaye metni..." oninput="tempStoryPages[${idx}].text = this.value">${escapeHtmlAttr(p.text || '')}</textarea>
      <div style="display:flex; gap:8px; align-items:center;">
        <input type="text" id="storyPageImg_${idx}" class="search-input" style="flex:1; font-size:12px;" value="${escapeHtmlAttr(p.imageUrl || '')}" placeholder="Sayfa fotoğrafı URL veya bilgisayardan yükle..." oninput="tempStoryPages[${idx}].imageUrl = this.value">
        <label class="btn btn-outline" style="cursor:pointer; font-size:11.5px; padding:6px 10px;">
          📁 Fotoğraf Yükle
          <input type="file" accept="image/*" style="display:none;" onchange="handleStoryPageFile(this, ${idx})">
        </label>
      </div>
    </div>
  `).join('');
};

window.addTempStoryPage = function() {
  tempStoryPages.push({ pageNumber: tempStoryPages.length + 1, text: '', imageUrl: '', voiceText: '' });
  renderTempStoryPages();
};

window.removeTempStoryPage = function(idx) {
  tempStoryPages.splice(idx, 1);
  renderTempStoryPages();
};

window.handleStoryPageFile = function(input, idx) {
  const file = input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    tempStoryPages[idx].imageUrl = e.target.result;
    const el = document.getElementById(`storyPageImg_${idx}`);
    if (el) el.value = e.target.result;
  };
  reader.readAsDataURL(file);
};

window.deleteSocialStoryItem = async function(storyId) {
  if (!confirm('Bu sosyal öykü kitabını silmek istediğinize emin misiniz?')) return;
  const list = (dataService.getAppModules().socialStories || []).filter((s) => s.id !== storyId);
  await dataService.saveAppModuleSection('socialStories', list);
  renderGamesStoriesView();
  showToast('🗑️ Kitap Silindi', 'Sosyal öykü kitabı kaldırıldı.');
};

window.handleGenericFileToInput = function(input, targetInputId, nameInputId) {
  const file = input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const target = document.getElementById(targetInputId);
    if (target) target.value = e.target.result;
    if (nameInputId) {
      const nameEl = document.getElementById(nameInputId);
      if (nameEl) nameEl.textContent = `✅ Yüklendi: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`;
    }
    showToast('📁 Dosya Yüklendi', `${file.name} başarıyla eklendi.`);
  };
  reader.readAsDataURL(file);
};

// ============================================================
// 9. AFET VE ACİL DURUM (VİDEO YÜKLEME, EĞİTİM & SÖZLÜK) YÖNETİMİ
// ============================================================
function renderDisasterView() {
  const mods = dataService.getAppModules();
  const courses = mods.disasterCourses || [];
  const dict = mods.disasterDictionary || [];

  const coursesGrid = document.getElementById('adminDisasterCoursesGrid');
  if (coursesGrid) {
    coursesGrid.innerHTML = courses.map((c) => {
      const hasUploadedVid = Boolean(c.uploadedVideoUrl && c.uploadedVideoUrl.trim());
      return `
        <div class="card-panel" style="padding:18px; border-left:5px solid ${c.color || '#ea580c'}; display:flex; flex-direction:column; justify-content:space-between;">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:10px;">
              <div style="display:flex; align-items:center; gap:10px;">
                <div style="width:44px; height:44px; border-radius:12px; background:${c.color || '#ea580c'}18; display:flex; align-items:center; justify-content:center; font-size:22px;">
                  ${c.icon || '🚨'}
                </div>
                <div>
                  <h4 style="margin:0; font-size:16px; font-weight:700;">${escapeHtmlAttr(c.title)}</h4>
                  <span style="font-size:11.5px; color:#64748b;">📖 ${(c.bookPages || []).length} Kitap Sayfası</span>
                </div>
              </div>
              <span class="status-badge ${hasUploadedVid ? 'published' : 'reviewed'}">
                ${hasUploadedVid ? '🎬 Özel Video Yüklü' : '▶️ YouTube & Moodle'}
              </span>
            </div>

            <p style="font-size:13px; color:#475569; margin:0 0 12px;">${escapeHtmlAttr(c.description || '')}</p>

            <div style="background:#f8fafc; border-radius:10px; padding:10px 12px; font-size:12px; margin-bottom:14px; border:1px solid #e2e8f0;">
              <div style="margin-bottom:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                <strong>🎬 Video:</strong> ${hasUploadedVid ? `<span style="color:#16a34a; font-weight:700;">${escapeHtmlAttr(c.uploadedVideoName || 'Bilgisayardan Yüklenen Video')}</span>` : `<a href="${escapeHtmlAttr(c.youtubeUrl || '#')}" target="_blank" style="color:#2563eb;">${escapeHtmlAttr(c.youtubeUrl || 'Tanımlanmadı')}</a>`}
              </div>
              <div style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                <strong>🎓 AFAD Moodle:</strong> <a href="${escapeHtmlAttr(c.moodleUrl || '#')}" target="_blank" style="color:#2563eb;">${escapeHtmlAttr(c.moodleUrl || 'Tanımlanmadı')}</a>
              </div>
            </div>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button class="btn btn-primary" style="flex:1; font-size:12px;" onclick="openDisasterCourseModal('${c.id}')">🎬 Video Yükle & Düzenle</button>
            <button class="btn btn-outline" style="font-size:12px;" onclick="previewDisasterVideo('${c.id}')">▶️ İzle</button>
            <button class="btn btn-danger-outline" style="font-size:12px;" onclick="deleteDisasterCourse('${c.id}')">🗑️</button>
          </div>
        </div>
      `;
    }).join('');
  }

  const dictGrid = document.getElementById('adminDisasterDictGrid');
  if (dictGrid) {
    dictGrid.innerHTML = dict.map((d) => `
      <div class="card-panel" style="padding:16px; display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <div style="display:flex; align-items:center; gap:12px; margin-bottom:10px;">
            <div style="width:52px; height:52px; border-radius:12px; background:#f8fafc; border:1px solid #e2e8f0; display:flex; align-items:center; justify-content:center; overflow:hidden; flex-shrink:0;">
              ${d.imageAsset ? `<img src="${escapeHtmlAttr(d.imageAsset)}" onerror="this.style.display='none'" style="width:100%; height:100%; object-fit:contain;">` : '📕'}
            </div>
            <div>
              <span style="font-size:10.5px; font-weight:700; color:#4f46e5; background:#eef2ff; padding:2px 7px; border-radius:6px;">${escapeHtmlAttr(d.category || 'AFETLER')}</span>
              <h4 style="margin:4px 0 0; font-size:15.5px; font-weight:700;">${escapeHtmlAttr(d.title)}</h4>
            </div>
          </div>
          <p style="font-size:12.5px; color:#475569; margin:0 0 12px;">${escapeHtmlAttr(d.definition || '')}</p>
        </div>
        <div style="display:flex; gap:8px;">
          <button class="btn btn-outline" style="flex:1; font-size:12px;" onclick="openDisasterDictModal('${d.id}')">✏️ Düzenle</button>
          <button class="btn btn-danger-outline" style="font-size:12px;" onclick="deleteDisasterDictTerm('${d.id}')">🗑️ Sil</button>
        </div>
      </div>
    `).join('');
  }
}

let tempDisasterPages = [];
window.openDisasterCourseModal = function(courseId) {
  const courses = dataService.getAppModules().disasterCourses || [];
  const existing = courses.find((c) => c.id === courseId) || {
    id: 'course_' + Date.now(),
    title: '',
    shortTitle: '',
    description: '',
    icon: '🚨',
    color: '#ea580c',
    youtubeUrl: '',
    moodleUrl: '',
    uploadedVideoUrl: '',
    uploadedVideoName: '',
    bookPages: [{ pageNumber: 1, title: '', text: '', tip: '', imageAsset: '' }]
  };
  tempDisasterPages = JSON.parse(JSON.stringify(existing.bookPages || []));

  const html = `
    <div style="display:grid; grid-template-columns:1.5fr 0.7fr 0.6fr; gap:12px; margin-bottom:12px;">
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Afet Eğitim Başlığı *</label>
        <input type="text" id="mdlDisTitle" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.title)}" placeholder="Örn: Deprem Eğitimi">
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Simge</label>
        <input type="text" id="mdlDisIcon" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.icon || '🚨')}">
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Renk</label>
        <input type="color" id="mdlDisColor" class="search-input" style="width:100%; height:40px; padding:4px;" value="${existing.color || '#ea580c'}">
      </div>
    </div>

    <div style="margin-bottom:12px;">
      <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Kısa Açıklama</label>
      <input type="text" id="mdlDisDesc" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.description)}">
    </div>

    <!-- VİDEO YÜKLEME VE YOUTUBE LİNK ALANI -->
    <div style="background:#eff6ff; border:1.5px solid #93c5fd; border-radius:14px; padding:14px; margin-bottom:14px;">
      <h4 style="margin:0 0 8px 0; font-size:14px; color:#1e3a8a;">🎬 Acil Durum Eğitim Videosu Yükle veya Link Gir</h4>
      <div style="margin-bottom:10px;">
        <label style="font-size:12px; font-weight:700; display:block; margin-bottom:4px;">1. Bilgisayardan Video Dosyası Seç (.mp4, .webm) veya Direkt Video URL:</label>
        <div style="display:flex; gap:8px; align-items:center;">
          <input type="text" id="mdlDisUploadedVideo" class="search-input" style="flex:1; background:#fff;" value="${escapeHtmlAttr(existing.uploadedVideoUrl || '')}" placeholder="Bilgisayardan video yükleyin veya .mp4 linki yapıştırın...">
          <label class="btn btn-primary" style="cursor:pointer; font-size:12px; white-space:nowrap;">
            📁 Bilgisayardan Video Yükle
            <input type="file" accept="video/*" style="display:none;" onchange="handleDisasterVideoFile(this)">
          </label>
        </div>
        <div id="mdlDisVideoStatus" style="font-size:12px; color:#16a34a; font-weight:700; margin-top:4px;">
          ${existing.uploadedVideoName ? `✅ Yüklü Video: ${escapeHtmlAttr(existing.uploadedVideoName)}` : ''}
        </div>
        <input type="hidden" id="mdlDisVideoName" value="${escapeHtmlAttr(existing.uploadedVideoName || '')}">
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <div>
          <label style="font-size:12px; font-weight:700; display:block; margin-bottom:4px;">2. YouTube Eğitim Videosu Linki:</label>
          <input type="text" id="mdlDisYoutube" class="search-input" style="width:100%; background:#fff;" value="${escapeHtmlAttr(existing.youtubeUrl || '')}" placeholder="https://www.youtube.com/...">
        </div>
        <div>
          <label style="font-size:12px; font-weight:700; display:block; margin-bottom:4px;">3. AFAD Moodle Eğitim Sayfası Linki:</label>
          <input type="text" id="mdlDisMoodle" class="search-input" style="width:100%; background:#fff;" value="${escapeHtmlAttr(existing.moodleUrl || '')}" placeholder="https://afadotizmdown.ogu.edu.tr/...">
        </div>
      </div>
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
      <strong style="font-size:13.5px;">📖 Dijital Kitap Sayfaları (${tempDisasterPages.length} Sayfa)</strong>
      <button type="button" class="btn btn-outline" style="font-size:12px; padding:5px 10px;" onclick="addTempDisasterPage()">➕ Kitap Sayfası Ekle</button>
    </div>
    <div id="mdlDisPagesContainer" style="display:flex; flex-direction:column; gap:10px;"></div>
  `;

  openDynamicModuleModal(courseId ? `🎬 ${existing.title} — Video & İçerik Düzenle` : '🎬 Yeni Afet Eğitimi & Video Ekle', html, async () => {
    const title = document.getElementById('mdlDisTitle').value.trim();
    if (!title) return alert('Lütfen afet eğitimi başlığını girin.');
    const item = {
      id: existing.id,
      title,
      shortTitle: title.toUpperCase(),
      icon: document.getElementById('mdlDisIcon').value.trim() || '🚨',
      color: document.getElementById('mdlDisColor').value || '#ea580c',
      description: document.getElementById('mdlDisDesc').value.trim(),
      uploadedVideoUrl: document.getElementById('mdlDisUploadedVideo').value.trim(),
      uploadedVideoName: document.getElementById('mdlDisVideoName').value.trim(),
      youtubeUrl: document.getElementById('mdlDisYoutube').value.trim(),
      moodleUrl: document.getElementById('mdlDisMoodle').value.trim(),
      bookPages: tempDisasterPages
    };
    const idx = courses.findIndex((c) => c.id === existing.id);
    if (idx >= 0) courses[idx] = item;
    else courses.push(item);

    await dataService.saveAppModuleSection('disasterCourses', courses);
    closeDynamicModuleModal();
    renderDisasterView();
    showToast('🚨 Afet Eğitimi & Video Kaydedildi', `"${title}" eğitimi ve video bağlantıları güncellendi.`);
  });

  renderTempDisasterPages();
};

window.handleDisasterVideoFile = function(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    document.getElementById('mdlDisUploadedVideo').value = e.target.result;
    document.getElementById('mdlDisVideoName').value = file.name;
    document.getElementById('mdlDisVideoStatus').textContent = `✅ Video Yüklendi: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`;
    showToast('🎬 Video Yüklendi', `${file.name} başarıyla eklendi.`);
  };
  reader.readAsDataURL(file);
};

window.renderTempDisasterPages = function() {
  const container = document.getElementById('mdlDisPagesContainer');
  if (!container) return;
  container.innerHTML = tempDisasterPages.map((p, idx) => `
    <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; padding:10px;">
      <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
        <strong style="font-size:12.5px;">Sayfa ${idx + 1}</strong>
        <button type="button" class="btn btn-danger-outline" style="font-size:11px; padding:2px 8px;" onclick="tempDisasterPages.splice(${idx},1); renderTempDisasterPages();">🗑️ Sil</button>
      </div>
      <input type="text" class="search-input" style="width:100%; margin-bottom:6px; font-weight:700;" value="${escapeHtmlAttr(p.title || '')}" placeholder="Sayfa Başlığı..." oninput="tempDisasterPages[${idx}].title = this.value">
      <textarea class="search-input" rows="2" style="width:100%; margin-bottom:6px;" placeholder="Sayfa açıklaması..." oninput="tempDisasterPages[${idx}].text = this.value">${escapeHtmlAttr(p.text || '')}</textarea>
      <input type="text" class="search-input" style="width:100%; font-size:12px;" value="${escapeHtmlAttr(p.tip || '')}" placeholder="Önemli İpucu..." oninput="tempDisasterPages[${idx}].tip = this.value">
    </div>
  `).join('');
};

window.addTempDisasterPage = function() {
  tempDisasterPages.push({ pageNumber: tempDisasterPages.length + 1, title: '', text: '', tip: '', imageAsset: '' });
  renderTempDisasterPages();
};

window.previewDisasterVideo = function(courseId) {
  const c = (dataService.getAppModules().disasterCourses || []).find((x) => x.id === courseId);
  if (!c) return;
  if (c.uploadedVideoUrl && c.uploadedVideoUrl.trim()) {
    const html = `
      <div style="text-align:center;">
        <video controls autoplay style="width:100%; max-height:420px; border-radius:12px; background:#000;" src="${escapeHtmlAttr(c.uploadedVideoUrl)}"></video>
        <p style="margin-top:10px; font-size:13px; color:#475569;">${escapeHtmlAttr(c.uploadedVideoName || c.title)}</p>
      </div>
    `;
    openDynamicModuleModal(`▶️ ${c.title} — Video Önizleme`, html, () => closeDynamicModuleModal());
  } else if (c.youtubeUrl) {
    window.open(c.youtubeUrl, '_blank');
  }
};

window.deleteDisasterCourse = async function(courseId) {
  if (!confirm('Bu afet eğitimini silmek istediğinize emin misiniz?')) return;
  const list = (dataService.getAppModules().disasterCourses || []).filter((c) => c.id !== courseId);
  await dataService.saveAppModuleSection('disasterCourses', list);
  renderDisasterView();
  showToast('🗑️ Silindi', 'Afet eğitimi kaldırıldı.');
};

window.openDisasterDictModal = function(termId) {
  const dict = dataService.getAppModules().disasterDictionary || [];
  const existing = dict.find((d) => d.id === termId) || {
    id: 'dict_' + Date.now(),
    title: '',
    category: 'AFETLER',
    definition: '',
    imageAsset: ''
  };

  const categories = ['AFETLER', 'ACİL DURUMLAR', 'GENEL TERİMLER', 'UYGUN EYLEMLER', 'GÜVENİLİR BİNALAR', 'GÜVENİLİR PERSONEL', 'GÜVENİLİR ARAÇLAR', 'UYARI İŞARETLERİ'];
  const html = `
    <div style="display:grid; grid-template-columns:1.3fr 1fr; gap:12px; margin-bottom:12px;">
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Terim Başlığı *</label>
        <input type="text" id="mdlDictTitle" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.title)}" placeholder="Örn: Toplanma Alanı">
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Kategori</label>
        <select id="mdlDictCat" class="filter-select" style="width:100%;">
          ${categories.map((cat) => `<option value="${cat}" ${existing.category === cat ? 'selected' : ''}>${cat}</option>`).join('')}
        </select>
      </div>
    </div>
    <div style="margin-bottom:12px;">
      <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Terim Açıklaması (Sesli Okunacak Metin)</label>
      <textarea id="mdlDictDef" rows="3" class="search-input" style="width:100%;">${escapeHtmlAttr(existing.definition)}</textarea>
    </div>
    <div>
      <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Piktogram / Görsel (Bilgisayardan Seç veya Yol Gir)</label>
      <div style="display:flex; gap:8px;">
        <input type="text" id="mdlDictImg" class="search-input" style="flex:1;" value="${escapeHtmlAttr(existing.imageAsset || '')}">
        <label class="btn btn-outline" style="cursor:pointer; font-size:12px;">
          📁 Görsel Seç
          <input type="file" accept="image/*" style="display:none;" onchange="handleGenericFileToInput(this, 'mdlDictImg')">
        </label>
      </div>
    </div>
  `;

  openDynamicModuleModal(termId ? '✏️ Afet Sözlüğü Terimini Düzenle' : '➕ Yeni Afet Sözlüğü Terimi Ekle', html, async () => {
    const title = document.getElementById('mdlDictTitle').value.trim();
    if (!title) return alert('Lütfen terim başlığını girin.');
    const item = {
      id: existing.id,
      title,
      category: document.getElementById('mdlDictCat').value,
      definition: document.getElementById('mdlDictDef').value.trim(),
      imageAsset: document.getElementById('mdlDictImg').value.trim()
    };
    const idx = dict.findIndex((d) => d.id === existing.id);
    if (idx >= 0) dict[idx] = item;
    else dict.push(item);

    await dataService.saveAppModuleSection('disasterDictionary', dict);
    closeDynamicModuleModal();
    renderDisasterView();
    showToast('📕 Sözlük Güncellendi', `"${title}" terimi afet sözlüğüne kaydedildi.`);
  });
};

window.deleteDisasterDictTerm = async function(termId) {
  if (!confirm('Bu sözlük terimini silmek istediğinize emin misiniz?')) return;
  const list = (dataService.getAppModules().disasterDictionary || []).filter((d) => d.id !== termId);
  await dataService.saveAppModuleSection('disasterDictionary', list);
  renderDisasterView();
  showToast('🗑️ Terim Silindi', 'Sözlük terimi kaldırıldı.');
};

// ============================================================
// 10A. TAKVİMİM (HAFTALIK PLAN TABLOSU, EKRAN YAZILARI & 29 ETKİNLİK)
// ============================================================
const CALENDAR_CATEGORY_MAP = {
  'EĞ': { tag: 'EĞ', name: 'Eğitim', emoji: '🎒', color: '#2563EB', bg: '#DBEAFE' },
  'İŞ': { tag: 'İŞ', name: 'İş', emoji: '💼', color: '#0F766E', bg: '#CCFBF1' },
  'KG': { tag: 'KG', name: 'Kişisel Gelişim', emoji: '🏃', color: '#D97706', bg: '#FEF3C7' },
  'SĞ': { tag: 'SĞ', name: 'Sağlık', emoji: '🩺', color: '#DC2626', bg: '#FEE2E2' },
  'EV': { tag: 'EV', name: 'Ev Zamanı', emoji: '🏠', color: '#475569', bg: '#F1F5F9' },
  'SZ': { tag: 'SZ', name: 'Serbest Zaman', emoji: '🎭', color: '#7C3AED', bg: '#F3E8FF' }
};

const CALENDAR_DAY_NAMES = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const CALENDAR_MONTH_NAMES = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

function getEnsureCalendarModule() {
  const mods = dataService.getAppModules();
  if (!mods.calendarModule) {
    mods.calendarModule = {
      texts: {},
      weeklySchedule: {}
    };
  }
  const defTexts = {
    screenTitle: 'Takvimim',
    tableSubtitle: 'HAFTALIK PLAN TABLOSU',
    dailySubtitle: 'GÜNLÜK DETAY PLANI',
    helperText: 'Haftalık Tablo: Kutuya dokunarak görevleri görebilir veya ekleyebilirsin (Maks. 3)',
    col0Header: 'HAFTANIN GÜNLERİ',
    col1Header: '1. ÖĞLE ÖNCESİ',
    col2Header: '2. ÖĞLE YEMEĞİ',
    col3Header: '3. ÖĞLE SONRASI',
    col4Header: '4. AKŞAM YEMEĞİ',
    col5Header: '5. AKŞAM SONRASI',
    slot0Title: 'Öğle yemeğinden önce',
    slot1Title: 'Öğle Yemeği 🍲',
    slot2Title: 'Öğle yemeğinden sonra',
    slot3Title: 'Akşam Yemeği 🥗',
    slot4Title: 'Akşam yemeğinden sonra',
    lockedBadgeText: 'KİLİTLİ',
    fixedCellText: 'SABİT'
  };
  mods.calendarModule.texts = Object.assign({}, defTexts, mods.calendarModule.texts || {});
  if (!mods.calendarModule.weeklySchedule || typeof mods.calendarModule.weeklySchedule !== 'object') {
    mods.calendarModule.weeklySchedule = {};
  }
  for (let d = 0; d < 7; d++) {
    const dk = String(d);
    if (!mods.calendarModule.weeklySchedule[dk]) {
      mods.calendarModule.weeklySchedule[dk] = { '0': [], '2': [], '4': [] };
    } else {
      for (const sk of ['0', '2', '4']) {
        if (!Array.isArray(mods.calendarModule.weeklySchedule[dk][sk])) {
          mods.calendarModule.weeklySchedule[dk][sk] = [];
        }
      }
    }
  }
  return mods.calendarModule;
}

function getCurrentMondayDate() {
  const now = new Date();
  const day = now.getDay(); // 0=Pazar, 1=Pazartesi..6=Cumartesi
  const diff = (day === 0 ? -6 : 1) - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  return monday;
}

function formatCalendarDayHeader(mondayDate, dayIdx) {
  const dt = new Date(mondayDate);
  dt.setDate(mondayDate.getDate() + dayIdx);
  return `${CALENDAR_DAY_NAMES[dayIdx]}: ${dt.getDate()} ${CALENDAR_MONTH_NAMES[dt.getMonth()]}`;
}

function renderCalendarView() {
  const calMod = getEnsureCalendarModule();
  const t = calMod.texts;
  const sched = calMod.weeklySchedule;
  const st = dataService.getAppModules().scheduleAndTimer || { routines: [] };
  const activities = st.routines || [];

  const monday = getCurrentMondayDate();
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const rangeLabel = `${monday.getDate()} ${CALENDAR_MONTH_NAMES[monday.getMonth()]} - ${sunday.getDate()} ${CALENDAR_MONTH_NAMES[sunday.getMonth()]}`;

  // 1. HAFTALIK PLAN TABLOSU (Uygulamadaki Takvimim Ekranının Birebir Görsel Tablosu)
  const screenEl = document.getElementById('adminCalendarScreenContainer');
  if (screenEl) {
    const legendsHtml = Object.values(CALENDAR_CATEGORY_MAP).map((c) => `
      <span style="display:inline-flex; align-items:center; gap:5px; padding:5px 12px; border-radius:12px; background:${c.bg}; border:1px solid ${c.color}44; color:${c.color}; font-weight:700; font-size:12px;">
        <span>${c.emoji}</span>
        <span>${c.tag}: ${c.name}</span>
      </span>
    `).join('');

    const todayJs = new Date().getDay();
    const todayIdx = todayJs === 0 ? 6 : todayJs - 1;

    const renderEditableSlotCell = (dIdx, sIdx) => {
      const tasks = (sched[String(dIdx)] && sched[String(dIdx)][String(sIdx)]) || [];
      if (tasks.length === 0) {
        return `
          <td onclick="openCalendarSlotModal(${dIdx}, ${sIdx})" style="padding:10px; text-align:center; cursor:pointer; vertical-align:middle; transition:background 0.15s;" onmouseover="this.style.background='#eef2ff'" onmouseout="this.style.background='transparent'" title="Bu zamana görev eklemek için tıklayın">
            <div style="display:inline-flex; align-items:center; justify-content:center; gap:4px; padding:6px 12px; border-radius:10px; background:#f1f5f9; color:#64748b; font-size:12px; font-weight:700; border:1px dashed #cbd5e1;">
              <span>➕</span> <span>Görev Ekle</span>
            </div>
          </td>
        `;
      }
      const itemsHtml = tasks.map((task, i) => {
        const cat = CALENDAR_CATEGORY_MAP[task.group || task.time] || CALENDAR_CATEGORY_MAP['EV'];
        return `
          <div style="display:flex; align-items:center; gap:5px; padding:4px 8px; margin-bottom:4px; border-radius:8px; background:${cat.bg}; border:1px solid ${cat.color}44; color:${cat.color}; font-weight:700; font-size:11.5px; text-align:left;">
            <span>${i + 1}.</span>
            <span>${escapeHtmlAttr(task.emoji || cat.emoji)}</span>
            <span style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtmlAttr(task.title)}</span>
            <span style="font-size:10px; background:${cat.color}; color:#fff; padding:1px 5px; border-radius:5px;">${escapeHtmlAttr(task.group || cat.tag)}</span>
          </div>
        `;
      }).join('');
      return `
        <td onclick="openCalendarSlotModal(${dIdx}, ${sIdx})" style="padding:8px; cursor:pointer; vertical-align:middle;" title="Görevleri düzenlemek veya yeni eklemek için tıklayın">
          ${itemsHtml}
          ${tasks.length < 3 ? `<div style="font-size:10.5px; color:#6366f1; font-weight:700; text-align:center; margin-top:2px;">+ ${tasks.length + 1}. Görevi Ekle</div>` : ''}
        </td>
      `;
    };

    const renderMealCell = (title, emoji, colorHex) => `
      <td onclick="openCalendarTextsModal()" style="padding:8px; background:${colorHex}18; text-align:center; vertical-align:middle; cursor:pointer;" title="Sabit öğün yazısını değiştirmek için tıklayın">
        <div style="font-size:22px; line-height:1;">${emoji}</div>
        <div style="font-size:11px; font-weight:800; color:${colorHex}; margin-top:3px;">${escapeHtmlAttr(title)}</div>
        <div style="display:inline-flex; align-items:center; gap:3px; font-size:9.5px; font-weight:800; color:${colorHex}; margin-top:2px;">
          <span>🔒</span> <span>${escapeHtmlAttr(t.fixedCellText || 'SABİT')}</span>
        </div>
      </td>
    `;

    const rowsHtml = Array.from({ length: 7 }, (_, dIdx) => {
      const isToday = dIdx === todayIdx;
      const dayHeader = formatCalendarDayHeader(monday, dIdx);
      const rowBg = isToday ? '#EFF6FF' : (dIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC');
      return `
        <tr style="background:${rowBg}; border-bottom:1px solid #e2e8f0;">
          <td style="padding:12px 14px; font-weight:800; font-size:13px; color:${isToday ? '#1D4ED8' : '#1E293B'}; border-right:1px solid #e2e8f0;">
            <div>${escapeHtmlAttr(dayHeader)}</div>
            ${isToday ? `<span style="display:inline-block; margin-top:4px; background:#1D4ED8; color:#fff; font-size:9.5px; font-weight:800; padding:2px 7px; border-radius:6px;">BUGÜN</span>` : ''}
          </td>
          ${renderEditableSlotCell(dIdx, 0)}
          ${renderMealCell(t.slot1Title, '🍲', '#F97316')}
          ${renderEditableSlotCell(dIdx, 2)}
          ${renderMealCell(t.slot3Title, '🥗', '#10B981')}
          ${renderEditableSlotCell(dIdx, 4)}
        </tr>
      `;
    }).join('');

    screenEl.innerHTML = `
      <!-- Uygulama Üst Başlık Simülasyonu -->
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; padding-bottom:14px; border-bottom:1px solid #e2e8f0; margin-bottom:14px;">
        <div style="display:flex; align-items:center; gap:10px;">
          <div style="width:42px; height:42px; border-radius:12px; background:#eef2ff; color:#4f46e5; display:flex; align-items:center; justify-content:center; font-size:22px;">📅</div>
          <div>
            <div style="display:flex; align-items:center; gap:8px;">
              <h3 style="margin:0; font-size:19px; font-weight:800; color:#0f172a;">${escapeHtmlAttr(t.screenTitle)}</h3>
              <span class="status-badge published" style="font-size:11px;">${escapeHtmlAttr(t.tableSubtitle)}</span>
            </div>
            <span style="font-size:13px; font-weight:700; color:#475569;">${escapeHtmlAttr(rangeLabel)}</span>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${legendsHtml}
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
        <div style="font-size:12.5px; color:#64748b; font-weight:600;">
          👆 ${escapeHtmlAttr(t.helperText)}
        </div>
        <button class="btn btn-danger-outline" style="font-size:11.5px; padding:5px 10px;" onclick="clearAllCalendarSlots()">🧹 Haftalık Tabloyu Temizle</button>
      </div>

      <div style="overflow-x:auto; border:1.5px solid #cbd5e1; border-radius:16px; box-shadow:0 4px 12px rgba(15,23,42,0.04);">
        <table style="width:100%; border-collapse:collapse; min-width:860px;">
          <thead>
            <tr style="background:#f1f5f9; border-bottom:1.5px solid #cbd5e1;">
              <th style="padding:12px 10px; width:160px; font-size:11.5px; font-weight:800; color:#334155; text-align:left; border-right:1px solid #e2e8f0;">
                📅 ${escapeHtmlAttr(t.col0Header)}
              </th>
              <th style="padding:12px 10px; font-size:11.5px; font-weight:800; color:#D97706; text-align:center; border-right:1px solid #e2e8f0;">
                ☀️ ${escapeHtmlAttr(t.col1Header)}
                <div style="font-size:10px; font-weight:600; color:#64748b; margin-top:2px;">${escapeHtmlAttr(t.slot0Title)}</div>
              </th>
              <th style="padding:12px 8px; width:125px; font-size:11.5px; font-weight:800; color:#F97316; text-align:center; border-right:1px solid #e2e8f0;">
                🍲 ${escapeHtmlAttr(t.col2Header)}
                <div><span style="background:#F97316; color:#fff; font-size:9px; padding:1px 6px; border-radius:4px;">${escapeHtmlAttr(t.lockedBadgeText)}</span></div>
              </th>
              <th style="padding:12px 10px; font-size:11.5px; font-weight:800; color:#2563EB; text-align:center; border-right:1px solid #e2e8f0;">
                🌤️ ${escapeHtmlAttr(t.col3Header)}
                <div style="font-size:10px; font-weight:600; color:#64748b; margin-top:2px;">${escapeHtmlAttr(t.slot2Title)}</div>
              </th>
              <th style="padding:12px 8px; width:125px; font-size:11.5px; font-weight:800; color:#10B981; text-align:center; border-right:1px solid #e2e8f0;">
                🥗 ${escapeHtmlAttr(t.col4Header)}
                <div><span style="background:#10B981; color:#fff; font-size:9px; padding:1px 6px; border-radius:4px;">${escapeHtmlAttr(t.lockedBadgeText)}</span></div>
              </th>
              <th style="padding:12px 10px; font-size:11.5px; font-weight:800; color:#6366F1; text-align:center;">
                🌙 ${escapeHtmlAttr(t.col5Header)}
                <div style="font-size:10px; font-weight:600; color:#64748b; margin-top:2px;">${escapeHtmlAttr(t.slot4Title)}</div>
              </th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    `;
  }

  // 2. TAKVİM EKRANI YAZILARI FORMU
  const textsFormEl = document.getElementById('adminCalendarTextsForm');
  if (textsFormEl) {
    textsFormEl.innerHTML = `
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:14px;">
        <div>
          <label style="font-size:12px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Takvim Ekranı Ana Başlığı</label>
          <input type="text" id="calTxt_screenTitle" class="search-input" style="width:100%;" value="${escapeHtmlAttr(t.screenTitle)}">
        </div>
        <div>
          <label style="font-size:12px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Tablo Görünümü Alt Başlığı</label>
          <input type="text" id="calTxt_tableSubtitle" class="search-input" style="width:100%;" value="${escapeHtmlAttr(t.tableSubtitle)}">
        </div>
        <div>
          <label style="font-size:12px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Günlük Görünüm Alt Başlığı</label>
          <input type="text" id="calTxt_dailySubtitle" class="search-input" style="width:100%;" value="${escapeHtmlAttr(t.dailySubtitle)}">
        </div>
        <div>
          <label style="font-size:12px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Kilitli Rozet / Sabit Hücre Yazısı</label>
          <div style="display:flex; gap:8px;">
            <input type="text" id="calTxt_lockedBadgeText" class="search-input" style="width:50%;" value="${escapeHtmlAttr(t.lockedBadgeText)}" placeholder="KİLİTLİ">
            <input type="text" id="calTxt_fixedCellText" class="search-input" style="width:50%;" value="${escapeHtmlAttr(t.fixedCellText)}" placeholder="SABİT">
          </div>
        </div>
      </div>

      <div style="margin-top:12px;">
        <label style="font-size:12px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Tablo Üstü Açıklama / Yönerge Yazısı</label>
        <input type="text" id="calTxt_helperText" class="search-input" style="width:100%;" value="${escapeHtmlAttr(t.helperText)}">
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:12px; margin-top:14px; padding-top:14px; border-top:1px solid #e2e8f0;">
        <div>
          <label style="font-size:11.5px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">Sütun 0 (Günler Başlığı)</label>
          <input type="text" id="calTxt_col0Header" class="search-input" style="width:100%;" value="${escapeHtmlAttr(t.col0Header)}">
        </div>
        <div>
          <label style="font-size:11.5px; font-weight:700; color:#D97706; display:block; margin-bottom:4px;">1. Zaman Sütun & Kart Yazısı</label>
          <input type="text" id="calTxt_col1Header" class="search-input" style="width:100%; margin-bottom:6px;" value="${escapeHtmlAttr(t.col1Header)}">
          <input type="text" id="calTxt_slot0Title" class="search-input" style="width:100%; font-size:12px;" value="${escapeHtmlAttr(t.slot0Title)}">
        </div>
        <div>
          <label style="font-size:11.5px; font-weight:700; color:#F97316; display:block; margin-bottom:4px;">2. Öğle Yemeği Sütun & Kutusu</label>
          <input type="text" id="calTxt_col2Header" class="search-input" style="width:100%; margin-bottom:6px;" value="${escapeHtmlAttr(t.col2Header)}">
          <input type="text" id="calTxt_slot1Title" class="search-input" style="width:100%; font-size:12px;" value="${escapeHtmlAttr(t.slot1Title)}">
        </div>
        <div>
          <label style="font-size:11.5px; font-weight:700; color:#2563EB; display:block; margin-bottom:4px;">3. Zaman Sütun & Kart Yazısı</label>
          <input type="text" id="calTxt_col3Header" class="search-input" style="width:100%; margin-bottom:6px;" value="${escapeHtmlAttr(t.col3Header)}">
          <input type="text" id="calTxt_slot2Title" class="search-input" style="width:100%; font-size:12px;" value="${escapeHtmlAttr(t.slot2Title)}">
        </div>
        <div>
          <label style="font-size:11.5px; font-weight:700; color:#10B981; display:block; margin-bottom:4px;">4. Akşam Yemeği Sütun & Kutusu</label>
          <input type="text" id="calTxt_col4Header" class="search-input" style="width:100%; margin-bottom:6px;" value="${escapeHtmlAttr(t.col4Header)}">
          <input type="text" id="calTxt_slot3Title" class="search-input" style="width:100%; font-size:12px;" value="${escapeHtmlAttr(t.slot3Title)}">
        </div>
        <div>
          <label style="font-size:11.5px; font-weight:700; color:#6366F1; display:block; margin-bottom:4px;">5. Zaman Sütun & Kart Yazısı</label>
          <input type="text" id="calTxt_col5Header" class="search-input" style="width:100%; margin-bottom:6px;" value="${escapeHtmlAttr(t.col5Header)}">
          <input type="text" id="calTxt_slot4Title" class="search-input" style="width:100%; font-size:12px;" value="${escapeHtmlAttr(t.slot4Title)}">
        </div>
      </div>
    `;
  }

  // 3. TAKVİMDE SEÇİLEBİLEN 29 ETKİNLİK HAVUZU
  const actGrid = document.getElementById('adminCalendarActivitiesGrid');
  if (actGrid) {
    actGrid.innerHTML = `
      <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:12px;">
        ${activities.map((r) => {
          const grp = r.group || r.time || 'EV';
          const cat = CALENDAR_CATEGORY_MAP[grp] || CALENDAR_CATEGORY_MAP['EV'];
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:12px 14px; background:#fff; border-radius:14px; border:1.5px solid ${cat.color}33; box-shadow:0 2px 6px rgba(15,23,42,0.03);">
              <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                <div style="width:40px; height:40px; border-radius:10px; background:${cat.bg}; display:flex; align-items:center; justify-content:center; font-size:20px; flex-shrink:0;">
                  ${escapeHtmlAttr(r.emoji || cat.emoji)}
                </div>
                <div style="min-width:0;">
                  <strong style="font-size:13.5px; color:#0f172a; display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtmlAttr(r.title)}</strong>
                  <span style="display:inline-block; margin-top:2px; font-size:11px; font-weight:700; color:${cat.color}; background:${cat.bg}; padding:1px 7px; border-radius:6px;">
                    ${escapeHtmlAttr(grp)} • ${escapeHtmlAttr(r.groupName || r.period || cat.name)}
                  </span>
                </div>
              </div>
              <div style="display:flex; gap:6px; flex-shrink:0; margin-left:8px;">
                <button class="btn btn-outline" style="padding:5px 8px; font-size:11px;" onclick="openCalendarActivityModal('${r.id}')" title="Etkinliği Düzenle">✏️</button>
                <button class="btn btn-danger-outline" style="padding:5px 8px; font-size:11px;" onclick="deleteCalendarActivity('${r.id}')" title="Etkinliği Sil">🗑️</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }
}

window.saveCalendarTextsFromInline = async function() {
  const calMod = getEnsureCalendarModule();
  const fields = [
    'screenTitle', 'tableSubtitle', 'dailySubtitle', 'helperText',
    'col0Header', 'col1Header', 'col2Header', 'col3Header', 'col4Header', 'col5Header',
    'slot0Title', 'slot1Title', 'slot2Title', 'slot3Title', 'slot4Title',
    'lockedBadgeText', 'fixedCellText'
  ];
  fields.forEach((f) => {
    const el = document.getElementById(`calTxt_${f}`);
    if (el && el.value.trim()) {
      calMod.texts[f] = el.value.trim();
    }
  });
  await dataService.saveAppModuleSection('calendarModule', calMod);
  renderCalendarView();
  showToast('📅 Takvim Yazıları Güncellendi', 'Takvim ekranındaki tüm başlık ve sütun yazıları mobil uygulamayla senkronize edildi.');
};

window.openCalendarTextsModal = function() {
  const el = document.getElementById('adminCalendarTextsForm');
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const firstInput = document.getElementById('calTxt_screenTitle');
    if (firstInput) firstInput.focus();
  }
};

window.openCalendarSlotModal = function(dayIdx, slotIdx) {
  const calMod = getEnsureCalendarModule();
  const t = calMod.texts;
  const monday = getCurrentMondayDate();
  const dayHeader = formatCalendarDayHeader(monday, dayIdx);
  const slotTitleMap = { 0: t.slot0Title, 2: t.slot2Title, 4: t.slot4Title };
  const slotTitle = slotTitleMap[slotIdx] || '';

  const st = dataService.getAppModules().scheduleAndTimer || { routines: [] };
  const activities = st.routines || [];
  const orderNames = ['1. Önce', '2. Sonra', '3. Daha Sonra'];

  const renderModalContent = () => {
    const currentTasks = calMod.weeklySchedule[String(dayIdx)][String(slotIdx)] || [];
    const tasksHtml = currentTasks.length === 0
      ? `<div style="padding:14px; background:#f8fafc; border-radius:12px; text-align:center; color:#64748b; font-size:13px; margin-bottom:14px;">Bu zaman kutusunda henüz görev yok. Aşağıdaki listeden en fazla 3 görev seçebilirsiniz.</div>`
      : currentTasks.map((task, idx) => {
          const cat = CALENDAR_CATEGORY_MAP[task.group || task.time] || CALENDAR_CATEGORY_MAP['EV'];
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; background:${cat.bg}; border:1px solid ${cat.color}44; border-radius:12px; margin-bottom:8px;">
              <div style="display:flex; align-items:center; gap:10px;">
                <span style="background:${cat.color}; color:#fff; font-size:11px; font-weight:800; padding:3px 8px; border-radius:6px;">${orderNames[idx] || `${idx + 1}. Görev`}</span>
                <span style="font-size:20px;">${escapeHtmlAttr(task.emoji || cat.emoji)}</span>
                <strong style="font-size:14px; color:#0f172a;">${escapeHtmlAttr(task.title)}</strong>
              </div>
              <button type="button" class="btn btn-danger-outline" style="padding:4px 10px; font-size:11.5px;" onclick="removeTaskFromCalendarSlot(${dayIdx}, ${slotIdx}, ${idx})">🗑️ Kaldır</button>
            </div>
          `;
        }).join('');

    const pickerHtml = currentTasks.length >= 3
      ? `<div style="padding:12px; background:#fef2f2; color:#dc2626; border-radius:10px; font-weight:700; font-size:12.5px; text-align:center;">Bu kutu dolu! En fazla 3 görev (1. Önce, 2. Sonra, 3. Daha Sonra) eklenebilir.</div>`
      : `
        <div style="margin-top:12px;">
          <label style="font-size:12.5px; font-weight:800; color:#334155; display:block; margin-bottom:8px;">➕ ${orderNames[currentTasks.length]} İçin Etkinlik Seçin (Dokununca Eklenir):</label>
          <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(210px, 1fr)); gap:8px; max-height:320px; overflow-y:auto; padding:4px;">
            ${activities.map((act) => {
              const grp = act.group || act.time || 'EV';
              const cat = CALENDAR_CATEGORY_MAP[grp] || CALENDAR_CATEGORY_MAP['EV'];
              return `
                <button type="button" onclick="addTaskToCalendarSlot(${dayIdx}, ${slotIdx}, '${act.id}')" style="display:flex; align-items:center; gap:8px; padding:8px 10px; background:#fff; border:1.5px solid ${cat.color}44; border-radius:10px; cursor:pointer; text-align:left; transition:all 0.15s;" onmouseover="this.style.background='${cat.bg}'" onmouseout="this.style.background='#fff'">
                  <span style="font-size:18px;">${escapeHtmlAttr(act.emoji || cat.emoji)}</span>
                  <span style="flex:1; font-size:12.5px; font-weight:700; color:#0f172a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtmlAttr(act.title)}</span>
                  <span style="font-size:10px; font-weight:800; background:${cat.color}; color:#fff; padding:2px 6px; border-radius:5px;">${escapeHtmlAttr(grp)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `;

    const bodyEl = document.getElementById('dynamicModalBody');
    if (bodyEl) {
      bodyEl.innerHTML = `
        <div style="margin-bottom:10px; font-size:13px; font-weight:700; color:#4f46e5;">📅 ${escapeHtmlAttr(dayHeader)} • ${escapeHtmlAttr(slotTitle)}</div>
        ${tasksHtml}
        ${pickerHtml}
      `;
    }
  };

  openDynamicModuleModal(`📅 Takvim Görev Kutusu: ${slotTitle}`, '<div>Yükleniyor...</div>', async () => {
    await dataService.saveAppModuleSection('calendarModule', calMod);
    closeDynamicModuleModal();
    renderCalendarView();
    showToast('📅 Takvim Güncellendi', `${dayHeader} (${slotTitle}) görevleri kaydedildi.`);
  });

  renderModalContent();

  window.addTaskToCalendarSlot = async function(d, s, actId) {
    const list = calMod.weeklySchedule[String(d)][String(s)];
    if (list.length >= 3) return;
    const act = activities.find((x) => x.id === actId);
    if (!act) return;
    list.push({
      id: act.id,
      title: act.title,
      group: act.group || act.time || 'EV',
      groupName: act.groupName || act.period || 'Ev',
      emoji: act.emoji || '📌'
    });
    await dataService.saveAppModuleSection('calendarModule', calMod);
    renderModalContent();
    renderCalendarView();
  };

  window.removeTaskFromCalendarSlot = async function(d, s, idx) {
    calMod.weeklySchedule[String(d)][String(s)].splice(idx, 1);
    await dataService.saveAppModuleSection('calendarModule', calMod);
    renderModalContent();
    renderCalendarView();
  };
};

window.clearAllCalendarSlots = async function() {
  if (!confirm('Bu haftanın tablosundaki tüm görevleri temizlemek istediğinize emin misiniz?')) return;
  const calMod = getEnsureCalendarModule();
  for (let d = 0; d < 7; d++) {
    calMod.weeklySchedule[String(d)] = { '0': [], '2': [], '4': [] };
  }
  await dataService.saveAppModuleSection('calendarModule', calMod);
  renderCalendarView();
  showToast('🧹 Tablo Temizlendi', 'Haftalık takvim tablosu sıfırlandı.');
};

window.openCalendarActivityModal = function(actId) {
  const st = dataService.getAppModules().scheduleAndTimer || { routines: [], freeTimeActivities: [], timerPresets: [] };
  st.routines = st.routines || [];
  const existing = st.routines.find((x) => x.id === actId) || {
    id: 'cal_act_' + Date.now(),
    title: '',
    group: 'EĞ',
    groupName: 'Eğitim',
    emoji: '🎒',
    period: 'Eğitim',
    time: 'EĞ'
  };

  const currentGroup = existing.group || existing.time || 'EĞ';
  const html = `
    <div style="margin-bottom:12px;">
      <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Takvim Etkinliği Yazısı *</label>
      <input type="text" id="mdlCalActTitle" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.title)}" placeholder="Örn: Okula gideceğim">
    </div>
    <div style="display:grid; grid-template-columns:1.3fr 0.7fr; gap:12px;">
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Kategori Grubu</label>
        <select id="mdlCalActGroup" class="filter-select" style="width:100%;">
          ${Object.values(CALENDAR_CATEGORY_MAP).map((c) => `<option value="${c.tag}" ${currentGroup === c.tag ? 'selected' : ''}>${c.emoji} ${c.tag} - ${c.name}</option>`).join('')}
        </select>
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Simge / Emoji</label>
        <input type="text" id="mdlCalActEmoji" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.emoji || '📌')}">
      </div>
    </div>
  `;

  openDynamicModuleModal(actId ? '✏️ Takvim Etkinliğini Düzenle' : '➕ Takvime Yeni Etkinlik Ekle', html, async () => {
    const title = document.getElementById('mdlCalActTitle').value.trim();
    if (!title) return alert('Lütfen etkinlik yazısını girin.');
    const grp = document.getElementById('mdlCalActGroup').value;
    const cat = CALENDAR_CATEGORY_MAP[grp] || CALENDAR_CATEGORY_MAP['EV'];
    const emoji = document.getElementById('mdlCalActEmoji').value.trim() || cat.emoji;

    const item = {
      id: existing.id,
      title,
      group: grp,
      groupName: cat.name,
      emoji,
      period: cat.name,
      time: grp
    };
    const idx = st.routines.findIndex((x) => x.id === existing.id);
    if (idx >= 0) st.routines[idx] = item;
    else st.routines.push(item);

    await dataService.saveAppModuleSection('scheduleAndTimer', st);
    closeDynamicModuleModal();
    renderCalendarView();
    showToast('📅 Takvim Etkinliği Kaydedildi', `"${title}" takvim etkinlik havuzuna kaydedildi.`);
  });
};

window.deleteCalendarActivity = async function(actId) {
  if (!confirm('Bu etkinliği takvim havuzundan silmek istediğinize emin misiniz?')) return;
  const st = dataService.getAppModules().scheduleAndTimer || { routines: [] };
  st.routines = (st.routines || []).filter((x) => x.id !== actId);
  await dataService.saveAppModuleSection('scheduleAndTimer', st);
  renderCalendarView();
  showToast('🗑️ Etkinlik Silindi', 'Etkinlik takvim havuzundan kaldırıldı.');
};

// ============================================================
// 10B. SERBEST ZAMAN PLANI (13 ADIM) & GÖRSEL KRONOMETRE YÖNETİMİ
// ============================================================
function renderScheduleView() {
  const st = dataService.getAppModules().scheduleAndTimer || { routines: [], freeTimeActivities: [], timerPresets: [] };

  const rEl = document.getElementById('adminRoutinesList');
  if (rEl) {
    rEl.innerHTML = (st.routines || []).map((r) => `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; background:#f8fafc; border-radius:10px; margin-bottom:8px; border:1px solid #e2e8f0;">
        <div>
          <strong style="font-size:13.5px; display:block;">${escapeHtmlAttr(r.title)}</strong>
          <span style="font-size:11.5px; color:#64748b;">⏰ ${escapeHtmlAttr(r.time)} • ${escapeHtmlAttr(r.period)}</span>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-outline" style="padding:4px 8px; font-size:11px;" onclick="openScheduleItemModal('routine', '${r.id}')">✏️</button>
          <button class="btn btn-danger-outline" style="padding:4px 8px; font-size:11px;" onclick="deleteScheduleItem('routine', '${r.id}')">🗑️</button>
        </div>
      </div>
    `).join('');
  }

  const fEl = document.getElementById('adminFreeTimeList');
  if (fEl) {
    fEl.innerHTML = (st.freeTimeActivities || []).map((f) => `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; background:#f8fafc; border-radius:10px; margin-bottom:8px; border:1px solid #e2e8f0;">
        <div>
          <strong style="font-size:13.5px; display:block;">${escapeHtmlAttr(f.icon || '🎨')} ${escapeHtmlAttr(f.title)}</strong>
          <span style="font-size:11.5px; color:#64748b;">⏳ ${escapeHtmlAttr(f.duration)} • ${escapeHtmlAttr(f.category || 'Etkinlik')}</span>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-outline" style="padding:4px 8px; font-size:11px;" onclick="openScheduleItemModal('freetime', '${f.id}')">✏️</button>
          <button class="btn btn-danger-outline" style="padding:4px 8px; font-size:11px;" onclick="deleteScheduleItem('freetime', '${f.id}')">🗑️</button>
        </div>
      </div>
    `).join('');
  }

  const tEl = document.getElementById('adminTimersList');
  if (tEl) {
    tEl.innerHTML = (st.timerPresets || []).map((tm) => `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; background:#f8fafc; border-radius:10px; margin-bottom:8px; border:1px solid #e2e8f0;">
        <div>
          <strong style="font-size:13.5px; display:block;">${escapeHtmlAttr(tm.icon || '⏱️')} ${escapeHtmlAttr(tm.label)}</strong>
          <span style="font-size:11.5px; color:#2563eb; font-weight:700;">${tm.minutes} Dakika</span>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-outline" style="padding:4px 8px; font-size:11px;" onclick="openScheduleItemModal('timer', '${tm.id}')">✏️</button>
          <button class="btn btn-danger-outline" style="padding:4px 8px; font-size:11px;" onclick="deleteScheduleItem('timer', '${tm.id}')">🗑️</button>
        </div>
      </div>
    `).join('');
  }
}

window.openScheduleItemModal = function(type, itemId) {
  const st = dataService.getAppModules().scheduleAndTimer || { routines: [], freeTimeActivities: [], timerPresets: [] };
  if (type === 'routine') {
    const existing = (st.routines || []).find((x) => x.id === itemId) || { id: 'rt_' + Date.now(), title: '', period: 'Sabah', time: '08:00' };
    const html = `
      <div style="margin-bottom:12px;">
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Rutin / Takvim Etkinliği Başlığı *</label>
        <input type="text" id="mdlRtTitle" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.title)}" placeholder="Örn: Dişlerimi fırçaladım 🪥">
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
        <div>
          <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Zaman Dilimi</label>
          <select id="mdlRtPeriod" class="filter-select" style="width:100%;">
            ${['Sabah', 'Öğle', 'Akşam', 'Gece'].map((p) => `<option value="${p}" ${existing.period === p ? 'selected' : ''}>${p}</option>`).join('')}
          </select>
        </div>
        <div>
          <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Saat</label>
          <input type="text" id="mdlRtTime" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.time)}">
        </div>
      </div>
    `;
    openDynamicModuleModal('📅 Günlük Rutin / Takvim Etkinliği', html, async () => {
      const title = document.getElementById('mdlRtTitle').value.trim();
      if (!title) return;
      const item = { id: existing.id, title, period: document.getElementById('mdlRtPeriod').value, time: document.getElementById('mdlRtTime').value.trim() };
      const idx = st.routines.findIndex((x) => x.id === existing.id);
      if (idx >= 0) st.routines[idx] = item; else st.routines.push(item);
      await dataService.saveAppModuleSection('scheduleAndTimer', st);
      closeDynamicModuleModal();
      renderScheduleView();
      showToast('📅 Rutin Kaydedildi', title);
    });
  } else if (type === 'freetime') {
    const existing = (st.freeTimeActivities || []).find((x) => x.id === itemId) || { id: 'ft_' + Date.now(), title: '', duration: '20 Dakika', icon: '🎨', category: 'Dinlenme' };
    const html = `
      <div style="margin-bottom:12px;">
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Serbest Zaman Aktivitesi *</label>
        <input type="text" id="mdlFtTitle" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.title)}" placeholder="Örn: Müzik Dinleme">
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:12px;">
        <div>
          <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Süre</label>
          <input type="text" id="mdlFtDur" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.duration)}">
        </div>
        <div>
          <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Kategori</label>
          <input type="text" id="mdlFtCat" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.category)}">
        </div>
        <div>
          <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Simge</label>
          <input type="text" id="mdlFtIcon" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.icon)}">
        </div>
      </div>
    `;
    openDynamicModuleModal('🎨 Serbest Zaman Aktivitesi', html, async () => {
      const title = document.getElementById('mdlFtTitle').value.trim();
      if (!title) return;
      const item = { id: existing.id, title, duration: document.getElementById('mdlFtDur').value.trim(), category: document.getElementById('mdlFtCat').value.trim(), icon: document.getElementById('mdlFtIcon').value.trim() };
      const idx = st.freeTimeActivities.findIndex((x) => x.id === existing.id);
      if (idx >= 0) st.freeTimeActivities[idx] = item; else st.freeTimeActivities.push(item);
      await dataService.saveAppModuleSection('scheduleAndTimer', st);
      closeDynamicModuleModal();
      renderScheduleView();
      showToast('🎨 Aktivite Kaydedildi', title);
    });
  } else {
    const existing = (st.timerPresets || []).find((x) => x.id === itemId) || { id: 'tm_' + Date.now(), label: '', minutes: 10, icon: '⏱️' };
    const html = `
      <div style="display:grid; grid-template-columns:2fr 1fr 0.7fr; gap:12px;">
        <div>
          <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Kronometre Başlığı *</label>
          <input type="text" id="mdlTmLabel" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.label)}" placeholder="Örn: Mola Süresi">
        </div>
        <div>
          <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Süre (Dakika)</label>
          <input type="number" id="mdlTmMin" class="search-input" style="width:100%;" value="${existing.minutes}">
        </div>
        <div>
          <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Simge</label>
          <input type="text" id="mdlTmIcon" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.icon)}">
        </div>
      </div>
    `;
    openDynamicModuleModal('⏱️ Görsel Kronometre Süresi', html, async () => {
      const label = document.getElementById('mdlTmLabel').value.trim();
      if (!label) return;
      const item = { id: existing.id, label, minutes: parseInt(document.getElementById('mdlTmMin').value || '10', 10), icon: document.getElementById('mdlTmIcon').value.trim() };
      const idx = st.timerPresets.findIndex((x) => x.id === existing.id);
      if (idx >= 0) st.timerPresets[idx] = item; else st.timerPresets.push(item);
      await dataService.saveAppModuleSection('scheduleAndTimer', st);
      closeDynamicModuleModal();
      renderScheduleView();
      showToast('⏱️ Kronometre Kaydedildi', label);
    });
  }
};

window.deleteScheduleItem = async function(type, itemId) {
  const st = dataService.getAppModules().scheduleAndTimer;
  if (type === 'routine') st.routines = (st.routines || []).filter((x) => x.id !== itemId);
  else if (type === 'freetime') st.freeTimeActivities = (st.freeTimeActivities || []).filter((x) => x.id !== itemId);
  else st.timerPresets = (st.timerPresets || []).filter((x) => x.id !== itemId);
  await dataService.saveAppModuleSection('scheduleAndTimer', st);
  renderScheduleView();
  showToast('🗑️ Silindi', 'Kayıt kaldırıldı.');
};

// ============================================================
// 11. PARA SAYMA & BANKNOT / MADENİ PARA GÖRSELLERİ YÖNETİMİ
// ============================================================
const DEFAULT_DENOMINATIONS = [
  { id: 'money_200', val: 200, name: '200 TL', sub: 'Kağıt Banknot', isCoin: false, image: 'assets/images/tl_200_note.jpg', color: '#9333EA' },
  { id: 'money_100', val: 100, name: '100 TL', sub: 'Kağıt Banknot', isCoin: false, image: 'assets/images/tl_100_note.jpg', color: '#0284C7' },
  { id: 'money_50', val: 50, name: '50 TL', sub: 'Kağıt Banknot', isCoin: false, image: 'assets/images/tl_50_note.jpg', color: '#EA580C' },
  { id: 'money_20', val: 20, name: '20 TL', sub: 'Kağıt Banknot', isCoin: false, image: 'assets/images/tl_20_note.jpg', color: '#16A34A' },
  { id: 'money_10', val: 10, name: '10 TL', sub: 'Kağıt Banknot', isCoin: false, image: 'assets/images/tl_10_note.jpg', color: '#DC2626' },
  { id: 'money_5', val: 5, name: '5 TL', sub: 'Kağıt Banknot', isCoin: false, image: 'assets/images/tl_5_note.jpg', color: '#854D0E' },
  { id: 'money_1', val: 1, name: '1 TL', sub: 'Madeni Para', isCoin: true, image: 'assets/images/tl_1_coin.jpg', color: '#D97706' }
];

function getEnsureDenominationsList() {
  const mods = dataService.getAppModules();
  if (!mods.budgetSettings || typeof mods.budgetSettings !== 'object') {
    mods.budgetSettings = {};
  }
  if (!Array.isArray(mods.budgetSettings.denominations) || mods.budgetSettings.denominations.length === 0) {
    mods.budgetSettings.denominations = JSON.parse(JSON.stringify(DEFAULT_DENOMINATIONS));
  }
  return mods.budgetSettings.denominations;
}

function renderBudgetView() {
  const list = getEnsureDenominationsList();
  const container = document.getElementById('adminBudgetContent');
  if (!container) return;

  const cardsHtml = list.map((item) => {
    const isCoin = Boolean(item.isCoin);
    const color = item.color || '#16A34A';
    const imgSrc = item.image || '';
    return `
      <div class="card-panel" style="padding:18px; display:flex; align-items:center; justify-content:space-between; gap:16px; border-left:5px solid ${color};">
        <div style="display:flex; align-items:center; gap:16px; min-width:0; flex:1;">
          <div onclick="openDenominationModal('${item.id}')" style="cursor:pointer; width:${isCoin ? '74px' : '132px'}; height:74px; border-radius:${isCoin ? '50%' : '12px'}; border:2px solid ${color}55; overflow:hidden; background:#f8fafc; display:flex; align-items:center; justify-content:center; flex-shrink:0; box-shadow:0 4px 10px rgba(15,23,42,0.08);" title="Para görselini değiştirmek için tıklayın">
            ${imgSrc ? `<img src="${escapeHtmlAttr(imgSrc)}" data-asset-path="${escapeHtmlAttr(imgSrc)}" onerror="handleRecipeImgError(this)" style="width:100%; height:100%; object-fit:cover; display:block;">` : '<span style="font-size:28px;">💴</span>'}
          </div>
          <div style="min-width:0;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <strong style="font-size:19px; font-weight:800; color:${color};">${escapeHtmlAttr(item.name)}</strong>
              <span style="font-size:11.5px; font-weight:700; background:${color}18; color:${color}; padding:3px 9px; border-radius:8px;">
                ${isCoin ? '🪙 Madeni Para' : '💴 Kağıt Banknot'}
              </span>
            </div>
            <div style="font-size:13px; color:#475569; margin-top:4px;">
              Sayısal Değer: <strong>${item.val} ₺</strong> • ${escapeHtmlAttr(item.sub || (isCoin ? 'Madeni Para' : 'Kağıt Banknot'))}
            </div>
          </div>
        </div>

        <div style="display:flex; gap:8px; flex-shrink:0;">
          <button class="btn btn-primary" style="font-size:12.5px; padding:8px 14px;" onclick="openDenominationModal('${item.id}')">📸 Görseli & Bilgileri Düzenle</button>
          <button class="btn btn-danger-outline" style="font-size:12.5px; padding:8px 12px;" onclick="deleteDenominationItem('${item.id}')" title="Parayı Sil">🗑️</button>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div class="card-panel" style="padding:22px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:18px; flex-wrap:wrap; gap:10px;">
        <div>
          <h3 style="margin:0; font-size:17px; font-weight:800;">💴 Uygulamadaki Kağıt Banknotlar ve Madeni Paralar (${list.length} Adet)</h3>
          <p style="margin:4px 0 0; font-size:12.5px; color:#64748b;">Paranın resmine veya <strong>"📸 Görseli & Bilgileri Düzenle"</strong> butonuna tıklayarak para fotoğrafını değiştirebilir ya da yeni para ekleyebilirsiniz.</p>
        </div>
        <div style="display:flex; gap:8px;">
          <button class="btn btn-outline" style="font-size:12px;" onclick="resetDenominationsToDefault()">↩️ Varsayılan 7 Parayı Yükle</button>
          <button class="btn btn-primary" style="font-size:12.5px;" onclick="openDenominationModal()">➕ Yeni Para / Banknot Görseli Ekle</button>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(430px, 1fr)); gap:14px;">
        ${cardsHtml}
      </div>
    </div>
  `;
}

window.openDenominationModal = function(denomId) {
  const list = getEnsureDenominationsList();
  const existing = list.find((x) => x.id === denomId) || {
    id: 'money_' + Date.now(),
    val: 500,
    name: '',
    sub: 'Kağıt Banknot',
    isCoin: false,
    image: '',
    color: '#16A34A'
  };

  const html = `
    <div style="display:grid; grid-template-columns:1.2fr 0.8fr 0.7fr; gap:12px; margin-bottom:14px;">
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Para Adı / Görünecek Başlık *</label>
        <input type="text" id="mdlDenomName" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.name)}" placeholder="Örn: 200 TL veya 500 TL">
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Hesaplama Değeri (₺) *</label>
        <input type="number" id="mdlDenomVal" class="search-input" style="width:100%; font-weight:700;" value="${existing.val}">
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Kart Rengi</label>
        <input type="color" id="mdlDenomColor" class="search-input" style="width:100%; height:40px; padding:4px;" value="${existing.color || '#16A34A'}">
      </div>
    </div>

    <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:14px;">
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Para Türü</label>
        <select id="mdlDenomType" class="filter-select" style="width:100%;">
          <option value="banknote" ${!existing.isCoin ? 'selected' : ''}>💴 Kağıt Banknot</option>
          <option value="coin" ${existing.isCoin ? 'selected' : ''}>🪙 Madeni Para</option>
        </select>
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Alt Açıklama</label>
        <input type="text" id="mdlDenomSub" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.sub || (existing.isCoin ? 'Madeni Para' : 'Kağıt Banknot'))}">
      </div>
    </div>

    <div style="background:#f8fafc; border:1.5px solid #cbd5e1; border-radius:14px; padding:14px;">
      <label style="font-size:12.5px; font-weight:800; color:#0f172a; display:block; margin-bottom:8px;">📸 Para / Banknot Görseli (Bilgisayardan Fotoğraf Yükle veya Yol Gir)</label>
      <div style="display:flex; gap:10px; align-items:center; margin-bottom:12px;">
        <input type="text" id="mdlDenomImg" class="search-input" style="flex:1; background:#fff;" value="${escapeHtmlAttr(existing.image || '')}" placeholder="assets/images/tl_200_note.jpg veya bilgisayardan fotoğraf seçin..." oninput="previewDenomModalImg(this.value)">
        <label class="btn btn-primary" style="cursor:pointer; font-size:12px; white-space:nowrap;">
          📁 Bilgisayardan Görsel Seç
          <input type="file" accept="image/*" style="display:none;" onchange="handleDenomImageUpload(this)">
        </label>
      </div>
      <div style="display:flex; align-items:center; justify-content:center; background:#fff; border:1px dashed #94a3b8; border-radius:12px; padding:12px; min-height:96px;">
        <img id="mdlDenomPreview" src="${escapeHtmlAttr(existing.image || '')}" data-asset-path="${escapeHtmlAttr(existing.image || '')}" onerror="handleRecipeImgError(this)" style="max-height:90px; max-width:220px; border-radius:8px; object-fit:contain; ${existing.image ? '' : 'display:none;'}">
      </div>
    </div>
  `;

  openDynamicModuleModal(denomId ? `💴 ${existing.name} Görselini & Bilgilerini Düzenle` : '➕ Yeni Para / Banknot Görseli Ekle', html, async () => {
    const val = parseInt(document.getElementById('mdlDenomVal').value || '0', 10);
    if (!val || val <= 0) return alert('Lütfen geçerli bir para değeri (₺) girin.');
    const name = document.getElementById('mdlDenomName').value.trim() || `${val} TL`;
    const isCoin = document.getElementById('mdlDenomType').value === 'coin';
    const sub = document.getElementById('mdlDenomSub').value.trim() || (isCoin ? 'Madeni Para' : 'Kağıt Banknot');
    const image = document.getElementById('mdlDenomImg').value.trim();
    const color = document.getElementById('mdlDenomColor').value || '#16A34A';

    const item = {
      id: existing.id,
      val,
      name,
      sub,
      isCoin,
      image,
      color
    };

    const idx = list.findIndex((x) => x.id === existing.id);
    if (idx >= 0) list[idx] = item;
    else list.push(item);

    list.sort((a, b) => (b.val || 0) - (a.val || 0));

    const b = dataService.getAppModules().budgetSettings || {};
    b.denominations = list;
    await dataService.saveAppModuleSection('budgetSettings', b);
    closeDynamicModuleModal();
    renderBudgetView();
    showToast('💴 Para Görseli Kaydedildi', `${name} (${val} ₺) mobil uygulamayla senkronize edildi.`);
  });
};

window.previewDenomModalImg = function(url) {
  const img = document.getElementById('mdlDenomPreview');
  if (!img) return;
  if (url && url.trim()) {
    img.src = url.trim();
    img.style.display = 'block';
  } else {
    img.style.display = 'none';
  }
};

window.handleDenomImageUpload = async function(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    const dataUrl = await compressImageFile(file, 700, 0.82);
    const target = document.getElementById('mdlDenomImg');
    if (target) target.value = dataUrl;
    previewDenomModalImg(dataUrl);
    showToast('📸 Para Görseli Yüklendi', file.name);
  } catch (_) {}
};

window.deleteDenominationItem = async function(denomId) {
  if (!confirm('Bu parayı para sayma listesinden kaldırmak istediğinize emin misiniz?')) return;
  const b = dataService.getAppModules().budgetSettings || {};
  b.denominations = getEnsureDenominationsList().filter((x) => x.id !== denomId);
  await dataService.saveAppModuleSection('budgetSettings', b);
  renderBudgetView();
  showToast('🗑️ Para Silindi', 'Seçilen para listeden kaldırıldı.');
};

window.resetDenominationsToDefault = async function() {
  if (!confirm('Varsayılan 7 Türk Lirası (200 TL - 1 TL) görselleri geri yüklensin mi?')) return;
  const b = dataService.getAppModules().budgetSettings || {};
  b.denominations = JSON.parse(JSON.stringify(DEFAULT_DENOMINATIONS));
  await dataService.saveAppModuleSection('budgetSettings', b);
  renderBudgetView();
  showToast('↩️ Varsayılan Paralar Yüklendi', '200 TL - 1 TL para görselleri sıfırlandı.');
};

// ============================================================
// 12. KAYBOLMA (SOS) & DESTEK KİŞİLERİM YÖNETİMİ (KİŞİSEL VERİ TUTULMAZ)
// ============================================================
function renderSosContactsView() {
  const sc = dataService.getAppModules().sosAndContacts || {};
  const container = document.getElementById('adminSosContactsContent');
  if (!container) return;

  container.innerHTML = `
    <div class="card-panel" style="padding:24px; max-width:760px;">
      <h3 style="margin:0 0 8px 0; font-size:17px;">🆘 Kaybolma (SOS) Genel WhatsApp Mesaj Şablonu</h3>
      <p style="font-size:13px; color:#64748b; margin:0 0 16px;">
        KVKK ve çoklu kullanıcı güvenliği gereği kullanıcıların kişisel aile/veli telefon numaraları, ev adresleri ve sağlık notları yalnızca kendi telefonlarında tutulur; buluta veya başka kullanıcılara kesinlikle gönderilmez.
      </p>
      <div style="margin-bottom:16px;">
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:6px;">WhatsApp Canlı GPS Konum Mesaj Şablonu</label>
        <textarea id="inpSosWaTpl" rows="3" class="search-input" style="width:100%;">${escapeHtmlAttr(sc.sosWhatsappTemplate || '🆘 ACİL DURUM: Şu an kayboldum! Canlı Harita Konumum aşağıdadır. Olduğum yerde bekliyorum, lütfen beni buradan alın!')}</textarea>
      </div>
      <button class="btn btn-primary" style="width:100%; justify-content:center;" onclick="saveSosSettings()">💾 SOS Mesaj Şablonunu Kaydet</button>
    </div>
  `;
}

window.saveSosSettings = async function() {
  const sc = {
    childName: '',
    emergencyPhone: '',
    defaultHomeAddress: '',
    defaultMedicalNotes: '',
    sosWhatsappTemplate: document.getElementById('inpSosWaTpl').value.trim(),
    contacts: []
  };
  await dataService.saveAppModuleSection('sosAndContacts', sc);
  showToast('🆘 SOS Şablonu Kaydedildi', 'Genel WhatsApp acil durum mesaj şablonu güncellendi.');
};

// ============================================================
// 13. ÖZ DEĞERLENDİRME SORU HAVUZU YÖNETİMİ (65 GERÇEK SORU)
// ============================================================
let activeSurveyFormTab = 'isyeri';
function renderSurveyQuestionsView() {
  const sq = dataService.getAppModules().surveyQuestions || { isyeri: [], okul: [], tumGun: [] };
  const container = document.getElementById('adminSurveyQuestionsContent');
  if (!container) return;

  const list = sq[activeSurveyFormTab] || [];
  const titles = {
    isyeri: '🏢 İşyeri Gözlem Formu Soruları (Uygulamadaki Birebir Sorular)',
    okul: '🏫 Okul Gözlem Formu Soruları (Uygulamadaki Birebir Sorular)',
    tumGun: '☀️ Tüm Gün Gözlem Formu Soruları (Uygulamadaki Birebir Sorular)'
  };

  container.innerHTML = `
    <div class="card-panel" style="padding:22px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:18px; flex-wrap:wrap; gap:10px;">
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn ${activeSurveyFormTab === 'isyeri' ? 'btn-primary' : 'btn-outline'}" onclick="activeSurveyFormTab='isyeri'; renderSurveyQuestionsView();">🏢 İşyeri Formu (${(sq.isyeri || []).length} Soru)</button>
          <button class="btn ${activeSurveyFormTab === 'okul' ? 'btn-primary' : 'btn-outline'}" onclick="activeSurveyFormTab='okul'; renderSurveyQuestionsView();">🏫 Okul Formu (${(sq.okul || []).length} Soru)</button>
          <button class="btn ${activeSurveyFormTab === 'tumGun' ? 'btn-primary' : 'btn-outline'}" onclick="activeSurveyFormTab='tumGun'; renderSurveyQuestionsView();">☀️ Tüm Gün Formu (${(sq.tumGun || []).length} Soru)</button>
        </div>
        <button class="btn btn-primary" onclick="openSurveyQuestionModal('${activeSurveyFormTab}')">➕ Bu Forma Yeni Soru Ekle</button>
      </div>

      <h3 style="margin:0 0 14px 0; font-size:17px;">${titles[activeSurveyFormTab]}</h3>

      <div>
        ${list.map((q, idx) => {
          const opts = Array.isArray(q.options) && q.options.length > 0 ? `<div style="font-size:12px; color:#475569; margin-top:4px;"><strong>Seçenekler:</strong> ${q.options.map(escapeHtmlAttr).join(' • ')}</div>` : '';
          const sugg = Array.isArray(q.quickSuggestions) && q.quickSuggestions.length > 0 ? `<div style="font-size:12px; color:#64748b; margin-top:3px;"><strong>Hızlı Öneriler:</strong> ${q.quickSuggestions.map(escapeHtmlAttr).join(' • ')}</div>` : '';
          const follow = q.followUpIfYes ? `<div style="font-size:12px; color:#d97706; margin-top:3px;"><strong>↳ Evet denirse ek soru:</strong> ${escapeHtmlAttr(q.followUpIfYes)}</div>` : '';
          return `
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; padding:13px 16px; background:#f8fafc; border-radius:12px; margin-bottom:10px; border:1px solid #e2e8f0;">
              <div style="flex:1;">
                <div>
                  <span style="font-size:11.5px; font-weight:800; color:#2563eb; margin-right:8px;">SORU ${idx + 1}</span>
                  <strong style="font-size:14.5px; color:#0f172a;">${escapeHtmlAttr(q.text)}</strong>
                  <span style="margin-left:10px; font-size:11.5px; background:#e2e8f0; color:#334155; padding:2px 8px; border-radius:6px; font-weight:700;">${escapeHtmlAttr(q.type || 'Metin / Sesli Yanıt')}</span>
                </div>
                ${opts}
                ${sugg}
                ${follow}
              </div>
              <div style="display:flex; gap:6px; flex-shrink:0;">
                <button class="btn btn-outline" style="padding:5px 10px; font-size:12px;" onclick="openSurveyQuestionModal('${activeSurveyFormTab}', '${q.id}')">✏️ Düzenle</button>
                <button class="btn btn-danger-outline" style="padding:5px 10px; font-size:12px;" onclick="deleteSurveyQuestion('${activeSurveyFormTab}', '${q.id}')">🗑️</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

window.openSurveyQuestionModal = function(formKey, qId) {
  const fk = formKey || activeSurveyFormTab;
  const sq = dataService.getAppModules().surveyQuestions || { isyeri: [], okul: [], tumGun: [] };
  const list = sq[fk] || [];
  const existing = list.find((x) => x.id === qId) || {
    id: `${fk}_q_` + Date.now(),
    text: '',
    inputType: 'yesNo',
    type: 'Evet / Hayır',
    options: [],
    quickSuggestions: [],
    followUpIfYes: '',
    hint: ''
  };

  const typeMap = [
    { code: 'yesNo', label: 'Evet / Hayır' },
    { code: 'textVoice', label: 'Metin / Sesli Yanıt' },
    { code: 'multiChoice', label: 'Çoklu Seçim' },
    { code: 'singleChoice', label: 'Tekli Seçim' },
    { code: 'time', label: 'Saat Seçimi' },
    { code: 'date', label: 'Tarih Seçimi' }
  ];

  const html = `
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:12px;">
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Form Türü</label>
        <select id="mdlSqForm" class="filter-select" style="width:100%;">
          <option value="isyeri" ${fk === 'isyeri' ? 'selected' : ''}>🏢 İşyeri Gözlem Formu</option>
          <option value="okul" ${fk === 'okul' ? 'selected' : ''}>🏫 Okul Gözlem Formu</option>
          <option value="tumGun" ${fk === 'tumGun' ? 'selected' : ''}>☀️ Tüm Gün Gözlem Formu</option>
        </select>
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Yanıt Tipi</label>
        <select id="mdlSqInputType" class="filter-select" style="width:100%;">
          ${typeMap.map((t) => `<option value="${t.code}" ${(existing.inputType === t.code || existing.type === t.label) ? 'selected' : ''}>${t.label}</option>`).join('')}
        </select>
      </div>
    </div>
    <div style="margin-bottom:12px;">
      <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Soru Metni (Asistanın Öğrenciye Soracağı Soru) *</label>
      <input type="text" id="mdlSqText" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.text)}" placeholder="Örn: Bugün iş yerinde görevlerimi tamamladım mı?">
    </div>
    <div style="margin-bottom:12px;">
      <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Seçenekler (Çoklu/Tekli seçim ise virgülle ayırarak yazın)</label>
      <input type="text" id="mdlSqOpts" class="search-input" style="width:100%;" value="${escapeHtmlAttr((existing.options || []).join(', '))}" placeholder="Örn: Kolaydı, Zordu, Eğlenceliydi, Yorucuydu">
    </div>
    <div style="margin-bottom:12px;">
      <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">Hızlı Öneri Çipleri (Virgülle ayırarak yazın)</label>
      <input type="text" id="mdlSqSugg" class="search-input" style="width:100%;" value="${escapeHtmlAttr((existing.quickSuggestions || []).join(', '))}" placeholder="Örn: Türkçe, Matematik, Resim, Müzik">
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">"Evet" Denirse Sorulacak Alt Soru (İsteğe Bağlı)</label>
        <input type="text" id="mdlSqFollow" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.followUpIfYes || '')}" placeholder="Örn: Zorlandığın işleri yazınız:">
      </div>
      <div>
        <label style="font-size:12.5px; font-weight:700; display:block; margin-bottom:4px;">İpucu / Alt Metin (Hint)</label>
        <input type="text" id="mdlSqHint" class="search-input" style="width:100%;" value="${escapeHtmlAttr(existing.hint || '')}">
      </div>
    </div>
  `;

  openDynamicModuleModal('📝 Öz Değerlendirme Sorusu Ekle / Düzenle', html, async () => {
    const targetForm = document.getElementById('mdlSqForm').value;
    const text = document.getElementById('mdlSqText').value.trim();
    if (!text) return;
    const inpCode = document.getElementById('mdlSqInputType').value;
    const labelObj = typeMap.find((x) => x.code === inpCode) || typeMap[0];
    const optsRaw = document.getElementById('mdlSqOpts').value.trim();
    const suggRaw = document.getElementById('mdlSqSugg').value.trim();

    const item = Object.assign({}, existing, {
      id: existing.id,
      text,
      inputType: inpCode,
      type: labelObj.label,
      options: optsRaw ? optsRaw.split(',').map((s) => s.trim()).filter(Boolean) : [],
      quickSuggestions: suggRaw ? suggRaw.split(',').map((s) => s.trim()).filter(Boolean) : [],
      followUpIfYes: document.getElementById('mdlSqFollow').value.trim(),
      hint: document.getElementById('mdlSqHint').value.trim()
    });

    sq[targetForm] = sq[targetForm] || [];
    const idx = sq[targetForm].findIndex((x) => x.id === existing.id);
    if (idx >= 0) sq[targetForm][idx] = item; else sq[targetForm].push(item);
    activeSurveyFormTab = targetForm;
    await dataService.saveAppModuleSection('surveyQuestions', sq);
    closeDynamicModuleModal();
    renderSurveyQuestionsView();
    showToast('📝 Soru Kaydedildi & Uygulamaya Gönderildi', text);
  });
};

window.deleteSurveyQuestion = async function(formKey, qId) {
  const sq = dataService.getAppModules().surveyQuestions;
  sq[formKey] = (sq[formKey] || []).filter((x) => x.id !== qId);
  await dataService.saveAppModuleSection('surveyQuestions', sq);
  renderSurveyQuestionsView();
  showToast('🗑️ Soru Silindi', 'Anket sorusu listeden kaldırıldı.');
};

// ============================================================
// 14. ANKET & ANONİM KULLANIM ANALİZİ (MAKALE VERİLERİ - KVKK UYUMLU)
// ============================================================
const RESEARCH_MODULES_META = [
  { key: 'calendar', title: 'Takvim', icon: '📅', color: '#dc2626' },
  { key: 'timer', title: 'Kronometre', icon: '⏱️', color: '#ea580c' },
  { key: 'tasks', title: 'Görev Listesi', icon: '🎯', color: '#ca8a04' },
  { key: 'self_eval', title: 'Kendini Değerlendirme', icon: '📝', color: '#0d9488' },
  { key: 'cash_ledger', title: 'Nakit Para Defteri', icon: '💰', color: '#16a34a' },
  { key: 'card_budget', title: 'Kredi Kartı Defteri', icon: '💳', color: '#2563eb' },
  { key: 'lost_sos', title: 'Kaybolma (SOS)', icon: '🆘', color: '#e11d48' },
  { key: 'disaster', title: 'Afet ve Acil Durum', icon: '🚨', color: '#be123c' },
  { key: 'free_time', title: 'Serbest Zaman Planı', icon: '🎭', color: '#d97706' },
  { key: 'kitchen', title: 'Mutfak (Lezzet +1)', icon: '🍳', color: '#b45309' },
  { key: 'games_stories', title: 'Oyun ve Sosyal Öyküler', icon: '🎮', color: '#7c3aed' },
  { key: 'support_contacts', title: 'Destek Kişilerim', icon: '📞', color: '#db2777' }
];

function formatDurationTr(totalSec) {
  const sec = Math.max(0, Math.round(totalSec || 0));
  if (sec < 60) return `${sec} sn`;
  const mins = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (mins < 60) return remSec > 0 ? `${mins} dk ${remSec} sn` : `${mins} dk`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs} sa ${remMins} dk`;
}

function getAggregatedResearchData() {
  const mods = dataService.getAppModules();
  const raw = mods.usageAnalytics || { participants: {} };
  const pMap = (raw.participants && typeof raw.participants === 'object') ? raw.participants : {};
  const participantKeys = Object.keys(pMap);

  // Modül bazlı toplamlar
  const moduleTotals = {};
  RESEARCH_MODULES_META.forEach((m) => {
    moduleTotals[m.key] = {
      key: m.key,
      title: m.title,
      icon: m.icon,
      color: m.color,
      entries: 0,
      totalSeconds: 0,
      uniqueUsers: 0
    };
  });

  let grandTotalSeconds = 0;
  let grandTotalEntries = 0;

  const participantsList = participantKeys.map((pKey, index) => {
    const p = pMap[pKey] || {};
    const pModules = (p.modules && typeof p.modules === 'object') ? p.modules : {};
    let pTotalSec = 0;
    let pTotalEntries = 0;
    let topKey = '';
    let topSec = -1;

    Object.keys(pModules).forEach((mKey) => {
      const mVal = pModules[mKey] || {};
      const s = Number(mVal.totalSeconds) || 0;
      const e = Number(mVal.entries) || 0;
      pTotalSec += s;
      pTotalEntries += e;
      if (s > topSec && s > 0) {
        topSec = s;
        topKey = mKey;
      }
      if (moduleTotals[mKey]) {
        moduleTotals[mKey].entries += e;
        moduleTotals[mKey].totalSeconds += s;
        if (e > 0 || s > 0) moduleTotals[mKey].uniqueUsers += 1;
      }
    });

    grandTotalSeconds += pTotalSec;
    grandTotalEntries += pTotalEntries;

    const topMeta = RESEARCH_MODULES_META.find((x) => x.key === topKey);
    return {
      numberLabel: `Katılımcı #${index + 1}`,
      anonCode: pKey,
      totalSeconds: pTotalSec,
      totalEntries: pTotalEntries,
      topModuleTitle: topMeta ? `${topMeta.icon} ${topMeta.title}` : '-',
      lastActive: p.lastActive || p.firstSeen || '',
      modules: pModules
    };
  });

  const modulesArray = Object.values(moduleTotals).map((m) => {
    const sharePct = grandTotalSeconds > 0 ? ((m.totalSeconds / grandTotalSeconds) * 100) : 0;
    const avgSecPerEntry = m.entries > 0 ? (m.totalSeconds / m.entries) : 0;
    return Object.assign(m, {
      sharePct,
      avgSecPerEntry
    });
  }).sort((a, b) => b.totalSeconds - a.totalSeconds || b.entries - a.entries);

  return {
    participantCount: participantsList.length,
    grandTotalSeconds,
    grandTotalEntries,
    topModule: modulesArray[0] && modulesArray[0].totalSeconds > 0 ? modulesArray[0] : null,
    modulesArray,
    participantsList
  };
}

function renderResearchAnalyticsView() {
  const container = document.getElementById('adminResearchAnalyticsContent');
  if (!container) return;

  const data = getAggregatedResearchData();

  const modRowsHtml = data.modulesArray.map((m, idx) => `
    <tr>
      <td style="font-weight:700; color:#0f172a;">
        <span style="display:inline-flex; align-items:center; gap:8px;">
          <span style="font-size:18px;">${m.icon}</span>
          <span>${idx + 1}. ${escapeHtmlAttr(m.title)}</span>
        </span>
      </td>
      <td><strong>${m.uniqueUsers}</strong> Katılımcı</td>
      <td><strong>${m.entries}</strong> Giriş</td>
      <td><strong>${formatDurationTr(m.totalSeconds)}</strong> <span style="font-size:11.5px; color:#64748b;">(${(m.totalSeconds / 60).toFixed(1)} dk)</span></td>
      <td>${formatDurationTr(m.avgSecPerEntry)}</td>
      <td style="min-width:170px;">
        <div style="display:flex; align-items:center; gap:8px;">
          <div style="flex:1; height:9px; background:#e2e8f0; border-radius:99px; overflow:hidden;">
            <div style="width:${Math.min(100, m.sharePct).toFixed(1)}%; height:100%; background:${m.color}; border-radius:99px;"></div>
          </div>
          <strong style="font-size:12.5px; color:${m.color}; min-width:44px;">%${m.sharePct.toFixed(1)}</strong>
        </div>
      </td>
    </tr>
  `).join('');

  const participantRowsHtml = data.participantsList.length === 0
    ? `
      <tr>
        <td colspan="6" style="text-align:center; padding:42px 20px; color:#64748b;">
          <div style="font-size:34px; margin-bottom:8px;">📊</div>
          <strong style="font-size:15px; color:#334155; display:block;">Henüz Anonim Kullanım Verisi Toplanmadı</strong>
          <span style="font-size:13px;">Öğrenciler mobil uygulamada herhangi bir bölüme (Takvim, Mutfak, Oyun vb.) girip çıktığında otomatik olarak <strong>Katılımcı #1, Katılımcı #2</strong> şeklinde isimsiz olarak buraya kaydedilecektir.</span>
        </td>
      </tr>
    `
    : data.participantsList.map((p) => {
        const breakdownChips = RESEARCH_MODULES_META
          .filter((m) => p.modules[m.key] && (p.modules[m.key].totalSeconds > 0 || p.modules[m.key].entries > 0))
          .map((m) => {
            const mv = p.modules[m.key];
            return `<span style="display:inline-flex; align-items:center; gap:4px; background:#f8fafc; border:1px solid #cbd5e1; padding:3px 8px; border-radius:8px; font-size:11.5px; font-weight:600;">${m.icon} ${escapeHtmlAttr(m.title)}: <strong>${formatDurationTr(mv.totalSeconds)}</strong> (${mv.entries} kez)</span>`;
          }).join(' ');

        return `
          <tr>
            <td>
              <span class="status-badge published" style="font-size:12.5px; font-weight:800;">🔢 ${escapeHtmlAttr(p.numberLabel)}</span>
              <div style="font-size:11px; color:#94a3b8; margin-top:2px;">Kod: ${escapeHtmlAttr(p.anonCode)}</div>
            </td>
            <td><strong>${p.totalEntries}</strong> Kez</td>
            <td><strong>${formatDurationTr(p.totalSeconds)}</strong> <span style="font-size:11.5px; color:#64748b;">(${(p.totalSeconds / 60).toFixed(1)} dk)</span></td>
            <td><span class="status-badge reviewed">${escapeHtmlAttr(p.topModuleTitle)}</span></td>
            <td style="max-width:420px;">
              <div style="display:flex; flex-wrap:wrap; gap:6px;">${breakdownChips || '-'}</div>
            </td>
          </tr>
        `;
      }).join('');

  container.innerHTML = `
    <!-- Üst Özet İstatistik Kartları -->
    <div class="stats-grid" style="margin-bottom:22px;">
      <div class="stat-card">
        <div class="stat-icon-box" style="background:rgba(37,99,235,0.1); color:#2563eb;">🔢</div>
        <div class="stat-info">
          <p>Anonim Katılımcı Sayısı (N)</p>
          <h3>${data.participantCount} Katılımcı</h3>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon-box" style="background:rgba(16,185,129,0.1); color:#10b981;">⏱️</div>
        <div class="stat-info">
          <p>Toplam Kullanım Süresi</p>
          <h3>${formatDurationTr(data.grandTotalSeconds)}</h3>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon-box" style="background:rgba(217,119,6,0.1); color:#d97706;">👆</div>
        <div class="stat-info">
          <p>Toplam Modül Giriş Sayısı (f)</p>
          <h3>${data.grandTotalEntries} Giriş</h3>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon-box" style="background:rgba(124,58,237,0.1); color:#7c3aed;">🏆</div>
        <div class="stat-info">
          <p>En Çok Vakit Geçirilen Bölüm</p>
          <h3>${data.topModule ? `${data.topModule.icon} ${escapeHtmlAttr(data.topModule.title)}` : 'Henüz Veri Yok'}</h3>
        </div>
      </div>
    </div>

    <!-- Tablo 1: Makale İçin Modül Bazlı Kullanım Dağılımı -->
    <div class="card-panel" style="padding:22px; margin-bottom:24px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px;">
        <div>
          <h3 style="margin:0; font-size:17px; font-weight:800;">📊 Tablo 1: Uygulama Bölümlerine Göre Kullanım Süresi ve Giriş Frekansı (Makale Tablosu)</h3>
          <p style="margin:4px 0 0; font-size:12.5px; color:#64748b;">Uygulamadaki 12 bölümün toplam kullanım süresi, ortalama oturum süresi ve yüzdelik tercih oranı (%).</p>
        </div>
      </div>
      <div style="overflow-x:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th>Uygulama Bölümü (Modül)</th>
              <th>Kullanan Katılımcı (n)</th>
              <th>Giriş Sayısı (f)</th>
              <th>Toplam Süre</th>
              <th>Ort. Kalma Süresi</th>
              <th>Kullanım Oranı (%)</th>
            </tr>
          </thead>
          <tbody>
            ${modRowsHtml}
          </tbody>
        </table>
      </div>
    </div>

    <!-- Tablo 2: İsimsiz (Anonim) Katılımcı Bazlı Dağılım -->
    <div class="card-panel" style="padding:22px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <div>
          <h3 style="margin:0; font-size:17px; font-weight:800;">🔢 Tablo 2: Anonim Katılımcı Bazlı Kullanım Verileri (KVKK Uyumlu - İsimsiz)</h3>
          <p style="margin:4px 0 0; font-size:12.5px; color:#64748b;">Her öğrenci yalnızca sayı ile (Katılımcı #1, Katılımcı #2...) numaralandırılır, kişisel kimlik bilgisi tutulmaz.</p>
        </div>
      </div>
      <div style="overflow-x:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th>Katılımcı No</th>
              <th>Toplam Giriş</th>
              <th>Toplam Süre</th>
              <th>En Çok Durduğu Bölüm</th>
              <th>Bölüm Bazlı Süre Dağılımı</th>
            </tr>
          </thead>
          <tbody>
            ${participantRowsHtml}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.exportResearchAnalyticsCsv = function() {
  const data = getAggregatedResearchData();
  const lines = [];
  lines.push('TABLO 1 - UYGULAMA BOLUMLERINE GORE KULLANIM ANALIZI');
  lines.push('Bolum Adi;Kullanan Katilimci Sayisi (n);Giris Sayisi (f);Toplam Sure (Saniye);Toplam Sure (Dakika);Ortalama Sure (Saniye);Kullanim Orani (%)');
  data.modulesArray.forEach((m) => {
    lines.push(`${m.title};${m.uniqueUsers};${m.entries};${m.totalSeconds};${(m.totalSeconds / 60).toFixed(2)};${m.avgSecPerEntry.toFixed(1)};${m.sharePct.toFixed(2)}`);
  });
  lines.push('');
  lines.push('TABLO 2 - ANONIM KATILIMCI BAZLI VERILER (KVKK UYUMLU)');
  const modHeaders = RESEARCH_MODULES_META.map((m) => `${m.title} (sn)`).join(';');
  lines.push(`Katilimci No;Anonim Kod;Toplam Giris;Toplam Sure (sn);En Cok Durdugu Bolum;${modHeaders}`);
  data.participantsList.forEach((p) => {
    const modCols = RESEARCH_MODULES_META.map((m) => (p.modules[m.key] && p.modules[m.key].totalSeconds) ? p.modules[m.key].totalSeconds : 0).join(';');
    lines.push(`${p.numberLabel};${p.anonCode};${p.totalEntries};${p.totalSeconds};${p.topModuleTitle};${modCols}`);
  });

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `makale_kullanim_analizi_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('📥 Makale Verileri İndirildi', 'Tablo 1 ve Tablo 2 verileri Excel uyumlu CSV olarak indirildi.');
};

window.clearResearchAnalyticsData = async function() {
  if (!confirm('Toplanan tüm anonim kullanım istatistiklerini sıfırlamak istediğinize emin misiniz?')) return;
  await dataService.saveAppModuleSection('usageAnalytics', { participants: {}, updatedAt: new Date().toISOString() });
  renderResearchAnalyticsView();
  showToast('🧹 Veriler Sıfırlandı', 'Anonim kullanım istatistikleri temizlendi.');
};

// ============================================================
// 15. SAYFA SESLERİ YÖNETİMİ (İSTEĞE BAĞLI SESLİ ANLATIM)
// ============================================================
const PAGE_VOICES_META = [
  { key: 'home', title: 'Ana Ekran (+1 Yaşam Planım)', emoji: '🌟', color: '#2563eb' },
  { key: 'calendar', title: 'Takvim', emoji: '📅', color: '#4f46e5' },
  { key: 'timer', title: 'Kronometre', emoji: '⏱️', color: '#16a34a' },
  { key: 'tasks', title: 'Görev Listesi', emoji: '✅', color: '#d97706' },
  { key: 'self_eval', title: 'Kendini Değerlendirme', emoji: '😊', color: '#0d9488' },
  { key: 'cash_ledger', title: 'Nakit Para Defteri', emoji: '💵', color: '#16a34a' },
  { key: 'card_budget', title: 'Kredi Kartı Defteri', emoji: '💳', color: '#2563eb' },
  { key: 'lost_sos', title: 'Kaybolma (SOS)', emoji: '🆘', color: '#dc2626' },
  { key: 'disaster', title: 'Afet ve Acil Durum', emoji: '🚨', color: '#e11d48' },
  { key: 'free_time', title: 'Serbest Zaman Planı', emoji: '🎨', color: '#ea580c' },
  { key: 'kitchen', title: 'Mutfak & Tarifler', emoji: '🍳', color: '#d97706' },
  { key: 'games_stories', title: 'Oyun ve Sosyal Öyküler', emoji: '🎮', color: '#7c3aed' },
  { key: 'support_contacts', title: 'Destek Kişilerim', emoji: '👥', color: '#db2777' },
];

let _previewVoiceAudio = null;
let _previewVoiceKey = null;
let _voiceMediaRecorder = null;
let _voiceRecordChunks = [];
let _voiceRecordingKey = null;

function getPageVoicesMap() {
  const mods = dataService.getAppModules();
  return (mods && mods.pageVoices && typeof mods.pageVoices === 'object') ? { ...mods.pageVoices } : {};
}

function renderPageVoicesView() {
  const container = document.getElementById('adminPageVoicesContent');
  if (!container) return;

  const voicesMap = getPageVoicesMap();
  const customCount = PAGE_VOICES_META.filter((m) => {
    const c = voicesMap[m.key];
    return c && (c.audioDataUrl || c.audioUrl);
  }).length;

  const cardsHtml = PAGE_VOICES_META.map((m) => {
    const cfg = voicesMap[m.key] || { enabled: true };
    const isEnabled = cfg.enabled !== false;
    const hasAudio = Boolean(cfg.audioDataUrl || cfg.audioUrl);
    const isPlaying = _previewVoiceKey === m.key;
    const isRecording = _voiceRecordingKey === m.key;
    const fileName = cfg.fileName || (hasAudio ? 'Özel Ses Kaydı' : 'Ses eklenmedi (isteğe bağlı)');
    const customText = cfg.customText || '';

    return `
      <div class="card-panel" style="padding:18px; border:1px solid ${hasAudio ? '#86efac' : '#e2e8f0'}; background:${hasAudio ? '#f0fdf4' : '#ffffff'}; display:flex; flex-direction:column; gap:12px;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
          <div style="display:flex; align-items:center; gap:10px;">
            <div style="width:42px; height:42px; border-radius:12px; background:${m.color}18; display:flex; align-items:center; justify-content:center; font-size:22px;">
              ${m.emoji}
            </div>
            <div>
              <strong style="font-size:15px; color:#0f172a; display:block;">${m.title}</strong>
              <span style="font-size:12px; color:${hasAudio ? '#15803d' : '#64748b'}; font-weight:600;">
                ${hasAudio ? '✅ ' + fileName : '⚪ ' + fileName}
              </span>
            </div>
          </div>

          <label style="display:flex; align-items:center; gap:6px; font-size:12px; font-weight:700; color:#334155; cursor:pointer;">
            <input type="checkbox" ${isEnabled ? 'checked' : ''} onchange="togglePageVoiceEnabled('${m.key}', this.checked)">
            İkon Aktif
          </label>
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:8px;">
          <label class="btn btn-primary" style="font-size:12.5px; padding:8px 12px; cursor:pointer; margin:0;">
            📂 Ses Yükle (MP3/WAV)
            <input type="file" accept="audio/*" style="display:none;" onchange="uploadPageVoiceFile('${m.key}', this)">
          </label>

          <button class="btn ${isRecording ? 'btn-danger-outline' : 'btn-outline'}" style="font-size:12.5px; padding:8px 12px;" onclick="toggleRecordPageVoice('${m.key}')">
            ${isRecording ? '⏹️ Kaydı Bitir & Kaydet' : '🎙️ Mikrofonla Kaydet'}
          </button>

          ${hasAudio ? `
            <button class="btn btn-outline" style="font-size:12.5px; padding:8px 12px;" onclick="previewPageVoice('${m.key}')">
              ${isPlaying ? '⏹️ Durdur' : '▶️ Dinle'}
            </button>
            <button class="btn btn-danger-outline" style="font-size:12.5px; padding:8px 12px;" onclick="removePageVoiceAudio('${m.key}')">
              🗑️ Sesi Kaldır
            </button>
          ` : ''}
        </div>

        <div style="display:flex; gap:8px; align-items:center;">
          <input
            type="text"
            id="pvText_${m.key}"
            class="search-input"
            style="flex:1; font-size:12.5px; padding:8px 10px; background:#fff;"
            placeholder="İsteğe bağlı özel metin (ses dosyası yoksa okunur)..."
            value="${customText.replace(/"/g, '&quot;')}"
          >
          <button class="btn btn-outline" style="font-size:12px; padding:8px 10px; white-space:nowrap;" onclick="savePageVoiceCustomText('${m.key}')">
            💾 Metni Kaydet
          </button>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div style="background:#eff6ff; border:1px solid #bfdbfe; color:#1e3a8a; padding:14px 18px; border-radius:14px; margin-bottom:18px; font-size:13px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
      <div>
        <strong>ℹ️ Nasıl Çalışır?</strong> Sayfalar açıldığında artık otomatik bot konuşmaz. Her sayfanın üstündeki <strong>🔊</strong> ikonuna kullanıcı isterse dokunur; o sayfa için buradan ses eklediyseniz <strong>doğrudan sizin sesiniz</strong> çalar.
      </div>
      <span style="background:#2563eb; color:#fff; padding:4px 12px; border-radius:999px; font-weight:700; font-size:12px;">
        ${customCount} / ${PAGE_VOICES_META.length} Sayfada Özel Ses
      </span>
    </div>
    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(420px, 1fr)); gap:16px;">
      ${cardsHtml}
    </div>
  `;
}

async function persistPageVoiceEntry(moduleKey, patch) {
  const voicesMap = getPageVoicesMap();
  const prev = voicesMap[moduleKey] || { enabled: true };
  voicesMap[moduleKey] = { ...prev, ...patch, updatedAt: new Date().toISOString() };
  await dataService.saveAppModuleSection('pageVoices', voicesMap);
  renderPageVoicesView();
}

window.togglePageVoiceEnabled = async function(moduleKey, enabled) {
  await persistPageVoiceEntry(moduleKey, { enabled: Boolean(enabled) });
  showToast(enabled ? '🔊 Ses İkonu Aktif' : '🔇 Ses İkonu Gizlendi', `${moduleKey} sayfası güncellendi.`);
};

window.savePageVoiceCustomText = async function(moduleKey) {
  const inp = document.getElementById(`pvText_${moduleKey}`);
  const txt = inp ? inp.value.trim() : '';
  await persistPageVoiceEntry(moduleKey, { customText: txt });
  showToast('💾 Metin Kaydedildi', 'Sayfanın isteğe bağlı anlatım metni güncellendi.');
};

window.uploadPageVoiceFile = async function(moduleKey, inputEl) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async () => {
    const dataUrl = String(reader.result || '');
    const ext = (file.name.includes('.') ? '.' + file.name.split('.').pop() : '.mp3').toLowerCase();
    let audioUrl = '';

    // Yerel sunucuya da dosya olarak yükle (büyük sesler için)
    try {
      const resp = await fetch('/api/upload-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleKey, ext, base64: dataUrl }),
      });
      const resJson = await resp.json();
      if (resJson && resJson.success && resJson.audioUrl) {
        audioUrl = resJson.audioUrl;
      }
    } catch (_) {}

    // 700 KB altındaysa Firestore & offline uyumu için dataUrl'yi de sakla
    const saveDataUrl = dataUrl.length <= 950000 ? dataUrl : '';
    await persistPageVoiceEntry(moduleKey, {
      audioDataUrl: saveDataUrl,
      audioUrl: audioUrl,
      fileName: file.name,
      enabled: true,
    });
    showToast('🔊 Sayfa Sesi Yüklendi', `"${file.name}" uygulamayla senkronize edildi.`);
  };
  reader.readAsDataURL(file);
};

window.toggleRecordPageVoice = async function(moduleKey) {
  if (_voiceRecordingKey === moduleKey && _voiceMediaRecorder) {
    _voiceMediaRecorder.stop();
    return;
  }
  if (_voiceMediaRecorder) {
    try { _voiceMediaRecorder.stop(); } catch (_) {}
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    _voiceRecordChunks = [];
    _voiceRecordingKey = moduleKey;
    const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
    _voiceMediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

    _voiceMediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) _voiceRecordChunks.push(ev.data);
    };

    _voiceMediaRecorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(_voiceRecordChunks, { type: _voiceMediaRecorder.mimeType || 'audio/webm' });
      const reader = new FileReader();
      reader.onloadend = async () => {
        const dataUrl = String(reader.result || '');
        let audioUrl = '';
        try {
          const resp = await fetch('/api/upload-voice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ moduleKey, ext: '.webm', base64: dataUrl }),
          });
          const resJson = await resp.json();
          if (resJson && resJson.success && resJson.audioUrl) {
            audioUrl = resJson.audioUrl;
          }
        } catch (_) {}

        _voiceRecordingKey = null;
        _voiceMediaRecorder = null;
        await persistPageVoiceEntry(moduleKey, {
          audioDataUrl: dataUrl.length <= 950000 ? dataUrl : '',
          audioUrl: audioUrl,
          fileName: `Mikrofon Kaydı (${new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })})`,
          enabled: true,
        });
        showToast('🎙️ Ses Kaydı Eklendi', 'Kaydedilen ses uygulamayla senkronize edildi.');
      };
      reader.readAsDataURL(blob);
    };

    _voiceMediaRecorder.start();
    renderPageVoicesView();
    showToast('🎙️ Kayıt Başladı', 'Konuşun, bitince "Kaydı Bitir & Kaydet" butonuna basın.');
  } catch (e) {
    _voiceRecordingKey = null;
    _voiceMediaRecorder = null;
    showToast('⚠️ Mikrofon Hatası', 'Tarayıcı mikrofon izni verilmedi veya mikrofon bulunamadı.');
  }
};

window.previewPageVoice = function(moduleKey) {
  if (_previewVoiceAudio) {
    _previewVoiceAudio.pause();
    _previewVoiceAudio = null;
    if (_previewVoiceKey === moduleKey) {
      _previewVoiceKey = null;
      renderPageVoicesView();
      return;
    }
  }
  const cfg = getPageVoicesMap()[moduleKey];
  const src = (cfg && (cfg.audioDataUrl || cfg.audioUrl)) || '';
  if (!src) return;
  _previewVoiceKey = moduleKey;
  _previewVoiceAudio = new Audio(src);
  _previewVoiceAudio.onended = () => {
    _previewVoiceKey = null;
    _previewVoiceAudio = null;
    renderPageVoicesView();
  };
  _previewVoiceAudio.play().catch(() => {
    _previewVoiceKey = null;
    renderPageVoicesView();
  });
  renderPageVoicesView();
};

window.removePageVoiceAudio = async function(moduleKey) {
  if (_previewVoiceKey === moduleKey && _previewVoiceAudio) {
    _previewVoiceAudio.pause();
    _previewVoiceAudio = null;
    _previewVoiceKey = null;
  }
  await persistPageVoiceEntry(moduleKey, {
    audioDataUrl: '',
    audioUrl: '',
    fileName: '',
  });
  showToast('🗑️ Ses Kaldırıldı', 'Sayfanın özel ses kaydı kaldırıldı.');
};


