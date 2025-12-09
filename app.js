const page = document.body.dataset.page || 'landing';
const authed = localStorage.getItem('authed') === 'true';
const protectedPages = ['script', 'schedule', 'call-sheet', 'locations'];
const authPages = ['login', 'signup'];

// Elements by feature (nullable)
const scriptEditor = document.getElementById('script-editor');
const importBtn = document.getElementById('import-script');
const exportTxt = document.getElementById('export-txt');
const exportDoc = document.getElementById('export-doc');
const exportPdf = document.getElementById('export-pdf');
const fileInput = document.getElementById('script-file');
const toolbar = document.querySelector('.script-toolbar');
const pageShell = document.getElementById('script-page-shell');
const pageNumberEls = document.querySelectorAll('[data-page-number]');
const fullPageToggle = document.getElementById('fullpage-toggle');
const createProjectBtn = document.getElementById('create-project-btn');
const createProjectModal = document.getElementById('create-project-modal');
const createProjectForm = document.getElementById('create-project-form');
const closeModal = document.getElementById('close-modal');
const projectsList = document.getElementById('projects-list');
const projectsSection = document.getElementById('projects-section');
const scriptSection = document.getElementById('script');
const backToProjectsBtn = document.getElementById('back-to-projects');
const projectTitle = document.getElementById('project-title');
const addSchedule = document.getElementById('add-schedule');
const scheduleBody = document.querySelector('#schedule-table tbody');
const scheduleTemplate = document.getElementById('schedule-row');
const addCall = document.getElementById('add-call');
const callList = document.getElementById('call-list');
const callTemplate = document.getElementById('call-card');
const addPlan = document.getElementById('add-plan');
const planList = document.getElementById('day-plan');
const planTemplate = document.getElementById('plan-item');
const addLocation = document.getElementById('add-location');
const locationGrid = document.getElementById('location-grid');
const locationTemplate = document.getElementById('location-card');
const bdForm = document.getElementById('breakdown-form');
const bdName = document.getElementById('bd-name');
const bdCategory = document.getElementById('bd-category');
const bdCost = document.getElementById('bd-cost');
const bdDays = document.getElementById('bd-days');
const bdList = document.getElementById('breakdown-list');
const bdTotal = document.getElementById('breakdown-total');

const logoutBtn = document.getElementById('logout');
const heroStart = document.getElementById('hero-start');
const heroImport = document.getElementById('hero-import');
const heroFile = document.getElementById('hero-file');
const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');
const themeToggle = document.getElementById('theme-toggle');

// Redirect helpers
if (protectedPages.includes(page) && !authed) {
  window.location.href = 'login.html';
}

if (authPages.includes(page) && authed) {
  window.location.href = 'script.html';
}

function logout() {
  localStorage.removeItem('authed');
  window.location.href = 'index.html';
}
if (logoutBtn) logoutBtn.addEventListener('click', logout);

// Helpers to download files
function triggerDownload(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadText(filename, text) {
  triggerDownload(filename, new Blob([text], { type: 'text/plain;charset=utf-8' }));
}

// Import script from file
if (importBtn && fileInput && scriptEditor) {
  importBtn.addEventListener('click', () => {
    if (!currentProjectId) {
      alert('Please select or create a project first.');
      return;
    }
    fileInput.click();
  });
  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      scriptEditor.value = reader.result;
      saveCurrentProject();
      updatePageNumber();
    };
    reader.readAsText(file);
    fileInput.value = '';
  });
}

// Export script to file (txt/doc/pdf)
function exportScript(ext, mime) {
  if (!currentProjectId) {
    alert('Please select or create a project first.');
    return;
  }
  
  const project = projects.find(p => p.id === currentProjectId);
  const projectName = project ? project.name.replace(/[^a-z0-9]/gi, '_').toLowerCase() : 'script';
  const text = scriptEditor?.value || 'INT. OFFICE - DAY\nYour scene here.';
  
  if (ext === 'pdf') {
    const blob = buildSimplePdf(text);
    triggerDownload(`${projectName}.pdf`, blob);
    return;
  }
  
  if (ext === 'doc') {
    const docHtml = `
      <html>
        <head><meta charset="utf-8"></head>
        <body><pre style="font-family: Courier New, monospace; white-space: pre-wrap;">${escapeHtml(text)}</pre></body>
      </html>
    `;
    const blob = new Blob([docHtml], { type: 'application/msword;charset=utf-8' });
    triggerDownload(`${projectName}.doc`, blob);
    return;
  }
  
  const safeMime = mime || 'text/plain;charset=utf-8';
  const blob = new Blob([text], { type: safeMime });
  triggerDownload(`${projectName}.${ext}`, blob);
}
if (exportTxt && scriptEditor) exportTxt.addEventListener('click', () => exportScript('txt', 'text/plain;charset=utf-8'));
if (exportDoc && scriptEditor) exportDoc.addEventListener('click', () => exportScript('doc', 'application/msword'));
if (exportPdf && scriptEditor) exportPdf.addEventListener('click', () => exportScript('pdf', 'application/pdf'));

// Build a very small single-page PDF from plain text (no deps)
function buildSimplePdf(text) {
  const sanitized = text.replace(/\r\n/g, '\n');
  const wrapped = wrapLinesPreserveIndent(sanitized, 78);
  const lines = wrapped.split('\n').map(l => escapePdfText(l));
  const leading = 16; // line height
  const startY = 720;
  const bottomMargin = 72;
  const linesPerPage = Math.max(1, Math.floor((startY - bottomMargin) / leading));

  const pages = [];
  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(lines.slice(i, i + linesPerPage));
  }

  const contentStreams = pages.map(pageLines => {
    const cmds = [
      'BT',
      '/F1 12 Tf',
      `${leading} TL`,
      `1 0 0 1 72 ${startY} Tm`
    ];
    pageLines.forEach((line, idx) => {
      if (idx === 0) {
        cmds.push(`(${line}) Tj`);
      } else {
        cmds.push('T*');
        cmds.push(`(${line}) Tj`);
      }
    });
    cmds.push('ET');
    return cmds.join('\n');
  });

  const pdf = assemblePdf(contentStreams);
  return new Blob([pdf], { type: 'application/pdf' });
}

function escapePdfText(str) {
  return str.replace(/([()\\])/g, '\\$1');
}

function wrapLinesPreserveIndent(text, maxWidth) {
  const lines = text.split('\n');
  const out = [];
  lines.forEach(line => {
    if (line.length <= maxWidth) {
      out.push(line);
      return;
    }
    const indentMatch = line.match(/^\s*/);
    const indent = indentMatch ? indentMatch[0] : '';
    let remaining = line.trimStart();
    while (remaining.length > maxWidth - indent.length) {
      let breakPos = remaining.lastIndexOf(' ', maxWidth - indent.length);
      if (breakPos <= 0) breakPos = maxWidth - indent.length;
      out.push(indent + remaining.slice(0, breakPos));
      remaining = remaining.slice(breakPos).trimStart();
    }
    out.push(indent + remaining);
  });
  return out.join('\n');
}

function assemblePdf(contentStreams) {
  // Multi-page minimal PDF
  const header = '%PDF-1.3\n';
  const objects = [];

  const catalogNum = 1;
  const pagesRootNum = 2;
  const fontNum = 3;

  const pageCount = contentStreams.length;
  const pageNumbers = [];
  const contentNumbers = [];

  // Pre-calculate object numbers
  for (let i = 0; i < pageCount; i++) {
    const contentNum = 4 + i * 2;
    const pageNum = 5 + i * 2;
    contentNumbers.push(contentNum);
    pageNumbers.push(pageNum);
  }

  const addObject = (num, body) => {
    objects[num] = `${num} 0 obj\n${body}\nendobj\n`;
  };

  // Font
  addObject(fontNum, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  // Page contents and page objects
  contentStreams.forEach((stream, idx) => {
    const contentNum = contentNumbers[idx];
    const pageNum = pageNumbers[idx];
    const contentLength = stream.length + 1; // newline
    addObject(contentNum, `<< /Length ${contentLength} >>\nstream\n${stream}\nendstream`);
    addObject(pageNum, `<< /Type /Page /Parent ${pagesRootNum} 0 R /MediaBox [0 0 612 792] /Contents ${contentNum} 0 R /Resources << /Font << /F1 ${fontNum} 0 R >> >> >>`);
  });

  // Pages root
  const kids = pageNumbers.map(n => `${n} 0 R`).join(' ');
  addObject(pagesRootNum, `<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`);

  // Catalog
  addObject(catalogNum, `<< /Type /Catalog /Pages ${pagesRootNum} 0 R >>`);

  // Build final PDF with offsets
  const orderedObjects = [];
  for (let i = 1; i <= objects.length - 1; i++) {
    if (objects[i]) orderedObjects.push(objects[i]);
  }

  const offsets = [];
  let position = header.length;
  orderedObjects.forEach(obj => {
    offsets.push(position);
    position += obj.length;
  });

  const xrefOffset = position;
  const xrefEntries = ['0000000000 65535 f '];
  offsets.forEach(off => {
    xrefEntries.push(off.toString().padStart(10, '0') + ' 00000 n ');
  });

  const xref = [
    'xref',
    `0 ${offsets.length + 1}`,
    ...xrefEntries,
    'trailer',
    `<< /Size ${offsets.length + 1} /Root ${catalogNum} 0 R >>`,
    'startxref',
    xrefOffset,
    '%%EOF'
  ].join('\n');

  return header + orderedObjects.join('') + xref;
}

// Script formatting helpers
function applyFormat(type) {
  if (!scriptEditor) return;
  const colWidth = 60;
  const selectionStart = scriptEditor.selectionStart;
  const selectionEnd = scriptEditor.selectionEnd;
  const current = scriptEditor.value;
  const selected = current.slice(selectionStart, selectionEnd) || '';
  const defaultText = {
    slugline: 'INT. LOCATION - DAY',
    action: 'Describe what we see/hear.',
    character: 'CHARACTER NAME',
    parenthetical: 'whispering',
    dialogue: 'A concise line of dialogue.',
    transition: 'CUT TO:',
    ending: 'FADE OUT.'
  };
  const raw = (selected || defaultText[type] || '').trim();

  const alignLeft = (text) => text;
  const alignCenter = (text) => {
    const spaces = Math.max(0, Math.floor((colWidth - text.length) / 2));
    return ' '.repeat(spaces) + text;
  };
  const alignRight = (text) => {
    const spaces = Math.max(0, colWidth - text.length);
    return ' '.repeat(spaces) + text;
  };

  let formatted = raw;
  switch (type) {
    case 'slugline':
      formatted = alignLeft(raw.toUpperCase());
      break;
    case 'action':
      formatted = alignLeft(raw);
      break;
    case 'character':
      formatted = alignCenter(raw.toUpperCase());
      break;
    case 'parenthetical':
      formatted = alignCenter(`(${raw})`);
      break;
    case 'dialogue':
      formatted = alignCenter(raw);
      break;
    case 'transition':
      formatted = alignRight(raw.toUpperCase());
      break;
    case 'ending':
      formatted = alignRight('FADE OUT.');
      break;
    default:
      formatted = raw;
  }

  const before = current.slice(0, selectionStart);
  const after = current.slice(selectionEnd);
  const insertion = formatted + '\n';
  scriptEditor.value = before + insertion + after;
  const pos = before.length + insertion.length;
  scriptEditor.focus();
  scriptEditor.selectionStart = scriptEditor.selectionEnd = pos;
}

// Toolbar quick inserts with formatting
if (toolbar && scriptEditor) {
  toolbar.addEventListener('click', (e) => {
    if (e.target.tagName !== 'BUTTON') return;
    const format = e.target.getAttribute('data-format');
    if (format) {
      applyFormat(format);
    }
  });
}

function getPageHeightPx() {
  if (pageShell) {
    const paper = pageShell.querySelector('.script-page-paper');
    if (paper) return paper.clientHeight || 1100;
  }
  return scriptEditor?.clientHeight || 1100;
}

function updatePageNumber() {
  if (!scriptEditor) return;
  const pageHeight = Math.max(200, getPageHeightPx());
  const currentPage = Math.floor(scriptEditor.scrollTop / pageHeight) + 1;
  pageNumberEls.forEach(el => el.textContent = currentPage);
}

if (scriptEditor) {
  scriptEditor.addEventListener('scroll', updatePageNumber);
  scriptEditor.addEventListener('input', updatePageNumber);
}

if (fullPageToggle && pageShell) {
  fullPageToggle.addEventListener('click', () => {
    const canFullscreen = !!pageShell.requestFullscreen;
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
      pageShell.classList.remove('full-screen');
    } else if (canFullscreen) {
      pageShell.requestFullscreen().catch(() => {
        pageShell.classList.toggle('full-screen');
      });
    } else {
      pageShell.classList.toggle('full-screen');
    }
  });
}

document.addEventListener('fullscreenchange', () => {
  if (!pageShell) return;
  const isFull = document.fullscreenElement === pageShell;
  pageShell.classList.toggle('full-screen', isFull);
  if (fullPageToggle) {
    fullPageToggle.textContent = isFull ? 'Exit Full Page' : 'Full Page';
  }
});

window.addEventListener('resize', updatePageNumber);

// Schedule rows
if (addSchedule && scheduleBody && scheduleTemplate) {
  addSchedule.addEventListener('click', () => {
    const clone = scheduleTemplate.content.cloneNode(true);
    scheduleBody.appendChild(clone);
  });
  scheduleBody.addEventListener('click', (e) => {
    if (e.target.classList.contains('remove-row')) {
      const row = e.target.closest('tr');
      row?.remove();
    }
  });
}

// Call sheet cards
if (addCall && callList && callTemplate) {
  addCall.addEventListener('click', () => {
    const card = callTemplate.content.cloneNode(true);
    callList.appendChild(card);
  });
}

// Day plan items
if (addPlan && planList && planTemplate) {
  addPlan.addEventListener('click', () => {
    const li = planTemplate.content.cloneNode(true);
    planList.appendChild(li);
  });
}

// Locations
if (addLocation && locationGrid && locationTemplate) {
  addLocation.addEventListener('click', () => {
    const loc = locationTemplate.content.cloneNode(true);
    locationGrid.appendChild(loc);
  });
}

// Breakdown items (budget rollup)
let breakdownTotal = 0;
function fmtCurrency(value) {
  return '$' + value.toFixed(2);
}

function addBreakdownCard(name, category, cost, days, total) {
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `
    <div class="card-row">
      <div>
        <p class="mini-title">${category}</p>
        <p>${name}</p>
      </div>
      <p class="tag">${days}d × ${fmtCurrency(cost)}</p>
    </div>
    <p class="muted">Line total: ${fmtCurrency(total)}</p>
  `;
  bdList?.appendChild(card);
}

if (bdForm && bdName && bdCategory && bdCost && bdDays && bdTotal) {
  bdForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = bdName.value.trim();
    const category = bdCategory.value;
    const cost = parseFloat(bdCost.value) || 0;
    const days = parseInt(bdDays.value, 10) || 1;
    const lineTotal = cost * days;
    breakdownTotal += lineTotal;
    addBreakdownCard(name, category, cost, days, lineTotal);
    bdTotal.textContent = fmtCurrency(breakdownTotal);
    bdForm.reset();
    bdDays.value = 1;
  });
}

// Auth completion
function completeAuth() {
  localStorage.setItem('authed', 'true');
  if (authPages.includes(page)) window.location.href = 'script.html';
}

// Theme handling
const savedTheme = localStorage.getItem('theme') || 'dark';
applyTheme(savedTheme);

function applyTheme(theme) {
  if (theme === 'light') {
    document.documentElement.classList.add('light-theme');
  } else {
    document.documentElement.classList.remove('light-theme');
  }
  localStorage.setItem('theme', theme);
}

if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const next = document.documentElement.classList.contains('light-theme') ? 'dark' : 'light';
    applyTheme(next);
  });
}

// Hero buttons (script page)
if (heroStart && page === 'script') {
  heroStart.addEventListener('click', () => {
    document.getElementById('script').scrollIntoView({ behavior: 'smooth' });
    scriptEditor?.focus();
  });
}
if (heroImport && heroFile && scriptEditor) {
  heroImport.addEventListener('click', () => heroFile.click());
  heroFile.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      scriptEditor.value = reader.result;
      document.getElementById('script').scrollIntoView({ behavior: 'smooth' });
      updatePageNumber();
    };
    reader.readAsText(file);
    heroFile.value = '';
  });
}

// Auth page forms
if (loginForm) {
  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    completeAuth();
  });
}
if (signupForm) {
  signupForm.addEventListener('submit', (e) => {
    e.preventDefault();
    completeAuth();
  });
}

// Project Management - Universal for all pages
let currentProjectId = null;
let projects = JSON.parse(localStorage.getItem('projects') || '[]');
let autoSaveTimeout = null;
const projectPages = ['script', 'schedule', 'call-sheet', 'locations', 'scriptbreakdown', 'casting', 'budgeting'];

// Get current project selector elements
const projectSelector = document.getElementById('project-selector');
const projectSelectorBtn = document.getElementById('project-selector-btn');
const projectDropdown = document.getElementById('project-dropdown');
const createProjectBtnGlobal = document.getElementById('create-project-btn-global');
const projectModalGlobal = document.getElementById('create-project-modal-global');
const createProjectFormGlobal = document.getElementById('create-project-form-global');
const closeModalGlobal = document.getElementById('close-modal-global');

// Initialize projects for all pages
function initProjects() {
  // Try to load last selected project
  const lastProjectId = localStorage.getItem('lastProjectId');
  if (lastProjectId && projects.find(p => p.id === lastProjectId)) {
    currentProjectId = lastProjectId;
  }
  
  // Render project selector
  renderProjectSelector();
  
  // Load project data for current page
  if (currentProjectId) {
    loadProjectData(currentProjectId);
  }
  
  // Script page specific UI
  if (page === 'script') {
    if (!currentProjectId && projects.length > 0) {
      projectsSection.style.display = 'block';
      scriptSection.style.display = 'none';
    } else if (!currentProjectId) {
      projectsSection.style.display = 'block';
      scriptSection.style.display = 'none';
    } else {
      projectsSection.style.display = 'none';
      scriptSection.style.display = 'grid';
    }
  }
}

// Render project selector dropdown
function renderProjectSelector() {
  if (!projectSelectorBtn) return;
  
  const currentProject = projects.find(p => p.id === currentProjectId);
  if (currentProject) {
    projectSelectorBtn.textContent = currentProject.name;
    projectSelectorBtn.classList.add('active');
  } else {
    projectSelectorBtn.textContent = 'Select Project';
    projectSelectorBtn.classList.remove('active');
  }
  
  if (projectDropdown) {
    if (projects.length === 0) {
      projectDropdown.innerHTML = '<div class="dropdown-item disabled">No projects yet</div>';
    } else {
      projectDropdown.innerHTML = projects.map(project => {
        const isActive = currentProjectId === project.id;
        return `
          <div class="dropdown-item ${isActive ? 'active' : ''}" data-project-id="${project.id}">
            <span>${escapeHtml(project.name)}</span>
            ${isActive ? '<span class="check">✓</span>' : ''}
          </div>
        `;
      }).join('');
      
      projectDropdown.querySelectorAll('.dropdown-item').forEach(item => {
        if (item.classList.contains('disabled')) return;
        item.addEventListener('click', () => {
          const projectId = item.dataset.projectId;
          switchProject(projectId);
        });
      });
    }
  }
}

// Render projects list (for script page)
function renderProjects() {
  if (!projectsList) return;
  
  if (projects.length === 0) {
    projectsList.innerHTML = `
      <div class="empty-projects">
        <div class="empty-projects-icon">📝</div>
        <p>No projects yet. Create your first project to start writing!</p>
      </div>
    `;
    return;
  }
  
  projectsList.innerHTML = projects.map(project => {
    const updatedDate = new Date(project.updatedAt).toLocaleDateString();
    const isActive = currentProjectId === project.id;
    return `
      <div class="project-card ${isActive ? 'active' : ''}" data-project-id="${project.id}">
        <div class="project-card-header">
          <h4 class="project-card-title">${escapeHtml(project.name)}</h4>
          <div class="project-card-actions">
            <button class="ghost danger" onclick="deleteProject('${project.id}', event)">Delete</button>
          </div>
        </div>
        <p class="project-card-desc">${escapeHtml(project.description || 'No description')}</p>
        <div class="project-card-meta">
          <span>Updated: ${updatedDate}</span>
          <span>${project.content ? project.content.length + ' chars' : 'Empty'}</span>
        </div>
      </div>
    `;
  }).join('');
  
  // Add click listeners
  projectsList.querySelectorAll('.project-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      const projectId = card.dataset.projectId;
      switchProject(projectId);
      if (page === 'script') {
        projectsSection.style.display = 'none';
        scriptSection.style.display = 'grid';
      }
    });
  });
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Create new project
function createProject(name, description = '') {
  const project = {
    id: Date.now().toString(),
    name: name.trim(),
    description: description.trim(),
    content: '', // Script content
    schedule: [], // Schedule table rows
    callSheet: { people: [], plan: [] }, // Call sheet data
    locations: [], // Location cards
    breakdown: [], // Breakdown items
    casting: [], // Cast members
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  
  projects.push(project);
  localStorage.setItem('projects', JSON.stringify(projects));
  switchProject(project.id);
  closeProjectModal();
  if (page === 'script') {
    renderProjects();
    projectsSection.style.display = 'none';
    scriptSection.style.display = 'grid';
  }
}

// Switch to a project
function switchProject(projectId) {
  if (!projectId) {
    currentProjectId = null;
    localStorage.removeItem('lastProjectId');
    renderProjectSelector();
    if (page === 'script') {
      renderProjects();
    }
    return;
  }
  
  saveCurrentProjectData(); // Save current project before switching
  currentProjectId = projectId;
  localStorage.setItem('lastProjectId', projectId);
  loadProjectData(projectId);
  renderProjectSelector();
  if (page === 'script') {
    renderProjects();
  }
}

// Check if project is selected before allowing edits
function requireProject() {
  if (!currentProjectId) {
    alert('Please select or create a project first.');
    if (createProjectBtnGlobal) {
      createProjectBtnGlobal.click();
    }
    return false;
  }
  return true;
}

// Load project data for current page
function loadProjectData(projectId) {
  const project = projects.find(p => p.id === projectId);
  if (!project) return;
  
  // Initialize project data structure if needed
  if (!project.schedule) project.schedule = [];
  if (!project.callSheet) project.callSheet = { people: [], plan: [] };
  if (!project.locations) project.locations = [];
  if (!project.breakdown) project.breakdown = [];
  if (!project.casting) project.casting = [];
  
  // Load script content
  if (scriptEditor && project.content !== undefined) {
    scriptEditor.value = project.content || '';
    updatePageNumber();
  }
  
  if (projectTitle) {
    projectTitle.textContent = project.name;
  }
  
  // Load schedule data
  if (page === 'schedule' && scheduleBody) {
    loadScheduleData(project.schedule);
  }
  
  // Load call sheet data
  if (page === 'call-sheet') {
    if (callList) loadCallSheetData(project.callSheet.people);
    if (planList) loadPlanData(project.callSheet.plan);
  }
  
  // Load locations data
  if (page === 'locations' && locationGrid) {
    loadLocationsData(project.locations);
  }
  
  // Load breakdown data
  if (page === 'scriptbreakdown' && bdList) {
    loadBreakdownData(project.breakdown);
  }
  
  // Load casting data
  if (page === 'casting' && document.getElementById('cast-list')) {
    loadCastingData(project.casting);
  }
}

// Delete project (global for inline handlers)
window.deleteProject = function(projectId, event) {
  event.stopPropagation();
  
  if (!confirm('Are you sure you want to delete this project? This action cannot be undone.')) {
    return;
  }
  
  projects = projects.filter(p => p.id !== projectId);
  localStorage.setItem('projects', JSON.stringify(projects));
  
  if (currentProjectId === projectId) {
    currentProjectId = null;
    localStorage.removeItem('lastProjectId');
    if (page === 'script') {
      projectsSection.style.display = 'block';
      scriptSection.style.display = 'none';
      if (scriptEditor) scriptEditor.value = '';
    } else {
      // Clear current page data
      if (scheduleBody) scheduleBody.innerHTML = '';
      if (callList) callList.innerHTML = '';
      if (planList) planList.innerHTML = '';
      if (locationGrid) locationGrid.innerHTML = '';
      if (bdList) bdList.innerHTML = '';
      const castList = document.getElementById('cast-list');
      if (castList) castList.innerHTML = '';
    }
  }
  
  renderProjects();
  renderProjectSelector();
};

// Update existing handlers to save on add/remove
if (addSchedule && scheduleBody && scheduleTemplate) {
  addSchedule.addEventListener('click', () => {
    if (!requireProject()) return;
    const clone = scheduleTemplate.content.cloneNode(true);
    scheduleBody.appendChild(clone);
    saveCurrentProjectData();
  });
}

if (scheduleBody) {
  scheduleBody.addEventListener('click', (e) => {
    if (e.target.classList.contains('remove-row')) {
      const row = e.target.closest('tr');
      row?.remove();
      saveCurrentProjectData();
    }
  });
}

if (addCall && callList && callTemplate) {
  addCall.addEventListener('click', () => {
    if (!requireProject()) return;
    const card = callTemplate.content.cloneNode(true);
    callList.appendChild(card);
    saveCurrentProjectData();
  });
}

if (addPlan && planList && planTemplate) {
  addPlan.addEventListener('click', () => {
    if (!requireProject()) return;
    const li = planTemplate.content.cloneNode(true);
    planList.appendChild(li);
    saveCurrentProjectData();
  });
}

if (addLocation && locationGrid && locationTemplate) {
  addLocation.addEventListener('click', () => {
    if (!requireProject()) return;
    const loc = locationTemplate.content.cloneNode(true);
    locationGrid.appendChild(loc);
    saveCurrentProjectData();
  });
}

// Breakdown form handler
if (bdForm && bdName && bdCategory && bdCost && bdDays && bdTotal) {
  bdForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!requireProject()) return;
    const name = bdName.value.trim();
    const category = bdCategory.value;
    const cost = parseFloat(bdCost.value) || 0;
    const days = parseInt(bdDays.value, 10) || 1;
    const lineTotal = cost * days;
    breakdownTotal += lineTotal;
    addBreakdownCard(name, category, cost, days, lineTotal);
    bdTotal.textContent = fmtCurrency(breakdownTotal);
    bdForm.reset();
    bdDays.value = 1;
    saveCurrentProjectData();
  });
}

// Casting form handler
const castingForm = document.getElementById('casting-form');
if (castingForm) {
  const castList = document.getElementById('cast-list');
  const castTemplate = document.getElementById('cast-card');
  castingForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!requireProject()) return;
    const name = document.getElementById('cast-name')?.value.trim();
    const role = document.getElementById('cast-role')?.value.trim();
    const contact = document.getElementById('cast-contact')?.value.trim();
    if (name && role && castList && castTemplate) {
      const card = castTemplate.content.cloneNode(true);
      const roleEl = card.querySelector('.mini-title');
      const nameEl = card.querySelector('p:not(.mini-title):not(.muted)');
      const contactEl = card.querySelector('.muted');
      if (roleEl) roleEl.textContent = role;
      if (nameEl) nameEl.textContent = name;
      if (contactEl) contactEl.textContent = contact || 'Contact details';
      castList.appendChild(card);
      castingForm.reset();
      saveCurrentProjectData();
    }
  });
}

// Save all current project data
function saveCurrentProjectData() {
  if (!currentProjectId) return;
  
  const project = projects.find(p => p.id === currentProjectId);
  if (!project) return;
  
  // Save script content
  if (scriptEditor) {
    project.content = scriptEditor.value;
  }
  
  // Save schedule data
  if (page === 'schedule' && scheduleBody) {
    project.schedule = saveScheduleData();
  }
  
  // Save call sheet data
  if (page === 'call-sheet') {
    project.callSheet = {
      people: saveCallSheetData(),
      plan: savePlanData()
    };
  }
  
  // Save locations data
  if (page === 'locations' && locationGrid) {
    project.locations = saveLocationsData();
  }
  
  // Save breakdown data
  if (page === 'scriptbreakdown' && bdList) {
    project.breakdown = saveBreakdownData();
  }
  
  // Save casting data
  if (page === 'casting') {
    const castList = document.getElementById('cast-list');
    if (castList) {
      project.casting = saveCastingData();
    }
  }
  
  project.updatedAt = new Date().toISOString();
  localStorage.setItem('projects', JSON.stringify(projects));
  
  if (page === 'script') {
    renderProjects();
  }
  renderProjectSelector();
}

// Legacy function for script page
function saveCurrentProject() {
  saveCurrentProjectData();
}

// Save/Load functions for each page type
function saveScheduleData() {
  if (!scheduleBody) return [];
  const rows = Array.from(scheduleBody.querySelectorAll('tr'));
  return rows.map(row => {
    const cells = Array.from(row.querySelectorAll('td:not(:last-child)'));
    return cells.map(cell => cell.textContent.trim());
  });
}

function loadScheduleData(data) {
  if (!scheduleBody || !scheduleTemplate) return;
  scheduleBody.innerHTML = '';
  if (data.length === 0) {
    // Show initial template row
    const clone = scheduleTemplate.content.cloneNode(true);
    scheduleBody.appendChild(clone);
  } else {
    data.forEach(rowData => {
      const row = document.createElement('tr');
      // Ensure we have 6 cells (Day, Scene, Pages, Location, Call Time, Notes)
      const cellTexts = rowData.length >= 6 ? rowData : [...rowData, ...Array(6 - rowData.length).fill('')];
      cellTexts.slice(0, 6).forEach((cellText) => {
        const td = document.createElement('td');
        td.contentEditable = 'true';
        td.textContent = cellText || '';
        row.appendChild(td);
      });
      const removeBtn = document.createElement('td');
      removeBtn.innerHTML = '<button class="icon danger remove-row">✕</button>';
      row.appendChild(removeBtn);
      scheduleBody.appendChild(row);
    });
  }
}

function saveCallSheetData() {
  if (!callList) return [];
  const cards = Array.from(callList.querySelectorAll('.card'));
  return cards.map(card => {
    const role = card.querySelector('.mini-title')?.textContent.trim() || '';
    const name = card.querySelector('p:not(.mini-title):not(.muted)')?.textContent.trim() || '';
    const time = card.querySelector('.tag')?.textContent.trim() || '';
    const contact = card.querySelector('.muted')?.textContent.trim() || '';
    return { role, name, time, contact };
  });
}

function loadCallSheetData(data) {
  if (!callList || !callTemplate) return;
  callList.innerHTML = '';
  data.forEach(item => {
    const card = callTemplate.content.cloneNode(true);
    const roleEl = card.querySelector('.mini-title');
    const nameEl = card.querySelector('p:not(.mini-title):not(.muted)');
    const timeEl = card.querySelector('.tag');
    const contactEl = card.querySelector('.muted');
    if (roleEl) roleEl.textContent = item.role;
    if (nameEl) nameEl.textContent = item.name;
    if (timeEl) timeEl.textContent = item.time;
    if (contactEl) contactEl.textContent = item.contact;
    callList.appendChild(card);
  });
}

function savePlanData() {
  if (!planList) return [];
  const items = Array.from(planList.querySelectorAll('li'));
  return items.map(item => item.textContent.trim());
}

function loadPlanData(data) {
  if (!planList || !planTemplate) return;
  planList.innerHTML = '';
  data.forEach(text => {
    const li = planTemplate.content.cloneNode(true);
    li.querySelector('li').textContent = text;
    planList.appendChild(li);
  });
}

function saveLocationsData() {
  if (!locationGrid) return [];
  const cards = Array.from(locationGrid.querySelectorAll('.location-card'));
  return cards.map(card => {
    const status = card.querySelector('.status')?.textContent.trim() || '';
    const name = card.querySelector('h4')?.textContent.trim() || '';
    const desc = card.querySelector('.muted:not(.mini-title)')?.textContent.trim() || '';
    const notes = Array.from(card.querySelectorAll('p')).find(p => p.previousElementSibling?.textContent === 'Notes')?.textContent.trim() || '';
    return { status, name, desc, notes };
  });
}

function loadLocationsData(data) {
  if (!locationGrid || !locationTemplate) return;
  locationGrid.innerHTML = '';
  data.forEach(item => {
    const card = locationTemplate.content.cloneNode(true);
    const statusEl = card.querySelector('.status');
    const nameEl = card.querySelector('h4');
    const descEl = card.querySelector('.muted');
    const notesEl = Array.from(card.querySelectorAll('p')).find(p => p.previousElementSibling?.textContent === 'Notes');
    if (statusEl) statusEl.textContent = item.status;
    if (nameEl) nameEl.textContent = item.name;
    if (descEl && !descEl.classList.contains('mini-title')) descEl.textContent = item.desc;
    if (notesEl) notesEl.textContent = item.notes;
    locationGrid.appendChild(card);
  });
}

function saveBreakdownData() {
  if (!bdList) return [];
  const cards = Array.from(bdList.querySelectorAll('.card'));
  return cards.map(card => {
    const category = card.querySelector('.mini-title')?.textContent.trim() || '';
    const name = card.querySelector('p:not(.mini-title):not(.muted)')?.textContent.trim() || '';
    const tag = card.querySelector('.tag')?.textContent.trim() || '';
    const total = card.querySelector('.muted')?.textContent.trim() || '';
    return { category, name, tag, total };
  });
}

function loadBreakdownData(data) {
  if (!bdList) return;
  bdList.innerHTML = '';
  breakdownTotal = 0;
  data.forEach(item => {
    const match = item.total.match(/Line total: \$([\d.]+)/);
    let lineTotal = 0;
    if (match) {
      lineTotal = parseFloat(match[1]);
      breakdownTotal += lineTotal;
    }
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <div class="card-row">
        <div>
          <p class="mini-title">${escapeHtml(item.category)}</p>
          <p>${escapeHtml(item.name)}</p>
        </div>
        <p class="tag">${escapeHtml(item.tag)}</p>
      </div>
      <p class="muted">Line total: ${fmtCurrency(lineTotal)}</p>
    `;
    bdList.appendChild(card);
  });
  if (bdTotal) bdTotal.textContent = fmtCurrency(breakdownTotal);
}

function saveCastingData() {
  const castList = document.getElementById('cast-list');
  if (!castList) return [];
  const cards = Array.from(castList.querySelectorAll('.card'));
  return cards.map(card => {
    const role = card.querySelector('.mini-title')?.textContent.trim() || '';
    const name = card.querySelector('p:not(.mini-title):not(.muted)')?.textContent.trim() || '';
    const status = card.querySelector('.tag')?.textContent.trim() || '';
    const contact = card.querySelector('.muted')?.textContent.trim() || '';
    return { role, name, status, contact };
  });
}

function loadCastingData(data) {
  const castList = document.getElementById('cast-list');
  const castTemplate = document.getElementById('cast-card');
  if (!castList || !castTemplate) return;
  castList.innerHTML = '';
  data.forEach(item => {
    const card = castTemplate.content.cloneNode(true);
    const roleEl = card.querySelector('.mini-title');
    const nameEl = card.querySelector('p:not(.mini-title):not(.muted)');
    const statusEl = card.querySelector('.tag');
    const contactEl = card.querySelector('.muted');
    if (roleEl) roleEl.textContent = item.role;
    if (nameEl) nameEl.textContent = item.name;
    if (statusEl) statusEl.textContent = item.status;
    if (contactEl) contactEl.textContent = item.contact;
    castList.appendChild(card);
  });
}

// Auto-save for all page types
function setupAutoSave() {
  // Script editor auto-save
  if (scriptEditor) {
    scriptEditor.addEventListener('input', () => {
      if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
      autoSaveTimeout = setTimeout(() => {
        saveCurrentProjectData();
      }, 1000);
    });
  }
  
  // Schedule auto-save
  if (scheduleBody) {
    scheduleBody.addEventListener('input', () => {
      if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
      autoSaveTimeout = setTimeout(() => {
        saveCurrentProjectData();
      }, 1000);
    });
  }
  
  // Call sheet auto-save
  if (callList) {
    callList.addEventListener('input', () => {
      if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
      autoSaveTimeout = setTimeout(() => {
        saveCurrentProjectData();
      }, 1000);
    });
  }
  
  if (planList) {
    planList.addEventListener('input', () => {
      if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
      autoSaveTimeout = setTimeout(() => {
        saveCurrentProjectData();
      }, 1000);
    });
  }
  
  // Locations auto-save
  if (locationGrid) {
    locationGrid.addEventListener('input', () => {
      if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
      autoSaveTimeout = setTimeout(() => {
        saveCurrentProjectData();
      }, 1000);
    });
  }
  
  // Casting auto-save
  const castList = document.getElementById('cast-list');
  if (castList) {
    castList.addEventListener('input', () => {
      if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
      autoSaveTimeout = setTimeout(() => {
        saveCurrentProjectData();
      }, 1000);
    });
  }
}

// Save on page unload
window.addEventListener('beforeunload', () => {
  saveCurrentProjectData();
});

// Save on visibility change (tab switch)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    saveCurrentProjectData();
  }
});

// Project modal handlers (script page specific)
if (createProjectBtn) {
  createProjectBtn.addEventListener('click', () => {
    if (createProjectModal) createProjectModal.classList.add('show');
    document.getElementById('project-name-input')?.focus();
  });
}

if (closeModal) {
  closeModal.addEventListener('click', closeProjectModal);
}

if (createProjectModal) {
  createProjectModal.addEventListener('click', (e) => {
    if (e.target === createProjectModal) {
      closeProjectModal();
    }
  });
}

function closeProjectModal() {
  if (createProjectModal) {
    createProjectModal.classList.remove('show');
    if (createProjectForm) createProjectForm.reset();
  }
  if (projectModalGlobal) {
    projectModalGlobal.classList.remove('show');
    if (createProjectFormGlobal) createProjectFormGlobal.reset();
  }
}

if (createProjectForm) {
  createProjectForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const nameInput = document.getElementById('project-name-input');
    const descInput = document.getElementById('project-desc-input');
    
    if (nameInput && nameInput.value.trim()) {
      createProject(nameInput.value, descInput?.value || '');
    }
  });
}

// Global project modal handlers
if (createProjectBtnGlobal) {
  createProjectBtnGlobal.addEventListener('click', () => {
    if (projectModalGlobal) projectModalGlobal.classList.add('show');
    document.getElementById('project-name-input-global')?.focus();
  });
}

if (closeModalGlobal) {
  closeModalGlobal.addEventListener('click', closeProjectModal);
}

if (projectModalGlobal) {
  projectModalGlobal.addEventListener('click', (e) => {
    if (e.target === projectModalGlobal) {
      closeProjectModal();
    }
  });
}

if (createProjectFormGlobal) {
  createProjectFormGlobal.addEventListener('submit', (e) => {
    e.preventDefault();
    const nameInput = document.getElementById('project-name-input-global');
    const descInput = document.getElementById('project-desc-input-global');
    
    if (nameInput && nameInput.value.trim()) {
      createProject(nameInput.value, descInput?.value || '');
    }
  });
}

// Project selector dropdown toggle
if (projectSelectorBtn) {
  projectSelectorBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (projectDropdown) {
      projectDropdown.classList.toggle('show');
    }
  });
  
  // Close dropdown when clicking outside
  document.addEventListener('click', (e) => {
    if (projectDropdown && !projectSelector.contains(e.target)) {
      projectDropdown.classList.remove('show');
    }
  });
}

// Back to projects button (script page)
if (backToProjectsBtn) {
  backToProjectsBtn.addEventListener('click', () => {
    saveCurrentProjectData();
    currentProjectId = null;
    localStorage.removeItem('lastProjectId');
    projectsSection.style.display = 'block';
    scriptSection.style.display = 'none';
    renderProjects();
    renderProjectSelector();
  });
}

// Initialize projects for all pages
if (projectPages.includes(page)) {
  initProjects();
  setupAutoSave();
  updatePageNumber();
}

// Mobile menu toggle
const mobileMenuToggle = document.getElementById('mobile-menu-toggle');
const mainNav = document.getElementById('main-nav');

if (mobileMenuToggle && mainNav) {
  mobileMenuToggle.addEventListener('click', () => {
    mainNav.classList.toggle('show');
    mobileMenuToggle.textContent = mainNav.classList.contains('show') ? '✕' : '☰';
  });
  
  // Close menu when clicking outside
  document.addEventListener('click', (e) => {
    if (!mainNav.contains(e.target) && !mobileMenuToggle.contains(e.target)) {
      mainNav.classList.remove('show');
      mobileMenuToggle.textContent = '☰';
    }
  });
  
  // Close menu when clicking a nav link
  mainNav.addEventListener('click', (e) => {
    if (e.target.tagName === 'A') {
      mainNav.classList.remove('show');
      mobileMenuToggle.textContent = '☰';
    }
  });
  
  // Close menu on escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mainNav.classList.contains('show')) {
      mainNav.classList.remove('show');
      mobileMenuToggle.textContent = '☰';
    }
  });
}

// Prevent zoom on double tap (iOS)
let lastTouchEnd = 0;
document.addEventListener('touchend', (e) => {
  const now = Date.now();
  if (now - lastTouchEnd <= 300) {
    e.preventDefault();
  }
  lastTouchEnd = now;
}, false);

// Improve contenteditable on mobile
if ('ontouchstart' in window) {
  document.querySelectorAll('[contenteditable="true"]').forEach(el => {
    el.addEventListener('focus', function() {
      // Scroll element into view on mobile
      setTimeout(() => {
        this.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 300);
    });
  });
}

// Keyboard shortcut: ctrl/cmd + s to save (script page)
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
    if (scriptEditor && page === 'script') {
      e.preventDefault();
      saveCurrentProject();
      // Show brief feedback
      const btn = exportTxt;
      if (btn) {
        const originalText = btn.textContent;
        btn.textContent = 'Saved!';
        setTimeout(() => {
          btn.textContent = originalText;
        }, 1000);
      }
    }
  }
});


