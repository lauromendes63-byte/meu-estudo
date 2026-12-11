import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CANDIDATE_BROWSERS = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].filter(Boolean);

function findBrowserExecutable() {
  for (const candidate of CANDIDATE_BROWSERS) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    `No Chromium/Edge executable found. Checked: ${CANDIDATE_BROWSERS.join(', ')}`
  );
}

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`);
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Wait and retry
    }
    await new Promise((r) => setTimeout(r, 180));
  }
  throw new Error(`Preview server did not become ready at ${url} within ${timeoutMs}ms`);
}

function getIsoDateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function run() {
  const executablePath = findBrowserExecutable();
  const viteBin = path.join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');
  const BASE_URL = 'http://127.0.0.1:4173/';

  const preview = spawn(
    process.execPath,
    [viteBin, 'preview', '--port', '4173', '--strictPort', '--host', '127.0.0.1'],
    { cwd: process.cwd(), stdio: 'pipe' }
  );

  let serverLogs = '';
  preview.stdout.on('data', (chunk) => { serverLogs += chunk.toString(); });
  preview.stderr.on('data', (chunk) => { serverLogs += chunk.toString(); });

  let browser;
  try {
    await waitForServer(BASE_URL);

    // 0. Core HTTP & PWA assets verification
    for (const ep of [
      '',
      'manifest.json',
      'version.json',
      'icon.svg',
      'icon-192.png',
      'icon-512.png',
      'icon-maskable-192.png',
      'icon-maskable-512.png',
      'apple-touch-icon.png',
      'sw.js'
    ]) {
      const res = await fetch(`${BASE_URL}${ep}`);
      assert(res.status === 200, `Endpoint /${ep} returned HTTP ${res.status}`);
    }

    const versionJson = await (await fetch(`${BASE_URL}version.json`)).json();
    assert(versionJson.version === '4.2.0', `Expected version.json 4.2.0, got ${versionJson.version}`);

    // 0b. Persistent WebAPK installability check via CDP
    const auditProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meu-estudo-pwa-'));
    try {
      const persistentCtx = await chromium.launchPersistentContext(auditProfileDir, {
        executablePath,
        headless: true
      });
      const auditPage = persistentCtx.pages()[0] || (await persistentCtx.newPage());
      await auditPage.addInitScript(() => {
        window.addEventListener('beforeinstallprompt', (e) => {
          e.preventDefault();
          window.__e2eBipFired = true;
        });
      });
      const cdp = await persistentCtx.newCDPSession(auditPage);
      await auditPage.goto(BASE_URL, { waitUntil: 'networkidle' });
      await auditPage.waitForTimeout(1000);
      const cdpManifest = await cdp.send('Page.getAppManifest');
      const cdpInstall = await cdp.send('Page.getInstallabilityErrors');
      const bipFired = await auditPage.evaluate(() => !!window.__e2eBipFired);
      const swReady = await auditPage.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        return Boolean(reg && reg.active && reg.active.state === 'activated');
      });
      assert(cdpManifest.errors.length === 0, `CDP manifest errors: ${JSON.stringify(cdpManifest.errors)}`);
      assert(
        cdpInstall.installabilityErrors.length === 0,
        `CDP installabilityErrors: ${JSON.stringify(cdpInstall.installabilityErrors)}`
      );
      assert(swReady, 'Service Worker did not activate promptly on first load');
      assert(bipFired, 'beforeinstallprompt did not fire on clean browser context');
      await persistentCtx.close();
    } finally {
      try {
        fs.rmSync(auditProfileDir, { recursive: true, force: true });
      } catch {
        // Ignore transient Windows file lock on temp Edge profile dir
      }
    }

    browser = await chromium.launch({ executablePath, headless: true });

    const context = await browser.newContext({
      viewport: { width: 412, height: 915 },
      deviceScaleFactor: 2.625,
      isMobile: true,
      hasTouch: true,
      locale: 'pt-BR'
    });

    const todayStr = getIsoDateOffset(0);
    // Legacy v1-v3 schema payload to prove 100% direct data compatibility!
    const seedPayload = {
      modules: [
        { id: 'm-orto', name: 'Ortopedia', iconKey: 'bone', colorKey: 'orange' },
        { id: 'm-neuro', name: 'Neurologia', iconKey: 'brain', colorKey: 'blue' },
        { id: 'm-reuma', name: 'Reumatologia', iconKey: 'joint', colorKey: 'rose' },
        { id: 'm-psiq', name: 'Psiquiatria', iconKey: 'brain', colorKey: 'amber' }
      ],
      lessons: [
        {
          id: 'l-1',
          moduleId: 'm-orto',
          number: 1,
          title: 'Fraturas do fêmur proximal',
          notes: '[Alerta:] Avaliar risco de necrose avascular\n• **Garden III/IV**',
          examId: 'e-1',
          isStudied: true,
          studiedDate: getIsoDateOffset(-7),
          reviews: {
            d1: { dueDate: getIsoDateOffset(-6), done: true, doneAt: getIsoDateOffset(-6) },
            d7: { dueDate: getIsoDateOffset(-1), done: false },
            d30: { dueDate: getIsoDateOffset(23), done: false }
          }
        },
        {
          id: 'l-2',
          moduleId: 'm-orto',
          number: 2,
          title: 'Luxação glenoumeral',
          notes: '',
          examId: null,
          isStudied: false,
          studiedDate: null,
          reviews: { d1: null, d7: null, d30: null }
        },
        {
          id: 'l-3',
          moduleId: 'm-reuma',
          number: 1,
          title: 'Artrite reumatoide',
          notes: '[Padrão-Ouro:] Anti-CCP <script>window.__xss=1</script>',
          examId: 'e-1',
          isStudied: true,
          studiedDate: getIsoDateOffset(-1),
          reviews: {
            d1: { dueDate: todayStr, done: false },
            d7: { dueDate: getIsoDateOffset(6), done: false },
            d30: { dueDate: getIsoDateOffset(29), done: false }
          }
        }
      ],
      exams: [
        {
          id: 'e-1',
          moduleId: 'm-orto',
          moduleIds: ['m-orto', 'm-reuma'],
          name: 'N2 · Orto & Reumato',
          date: getIsoDateOffset(4),
          lessonIds: ['l-1', 'l-2', 'l-3']
        }
      ]
    };

    await context.addInitScript((payloadStr) => {
      if (!localStorage.getItem('__e2e_seeded')) {
        localStorage.setItem('__e2e_seeded', '1');
        localStorage.setItem('meu_estudo_data_v1', payloadStr);
      }
    }, JSON.stringify(seedPayload));

    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    const failedResponses = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400) failedResponses.push(`${res.status()} ${res.url()}`);
    });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);

    // 1. Typography (Roboto, zero monospace), tab order, legacy migration, zero overflow
    const bootAudit = await page.evaluate(() => {
      const headerFont = getComputedStyle(document.querySelector('.header-title')).fontFamily;
      const bodyFont = getComputedStyle(document.body).fontFamily;
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      const overflow = document.documentElement.scrollWidth > window.innerWidth;
      const navLabels = Array.from(document.querySelectorAll('#app-dock .nav-btn > span:nth-child(2)')).map(
        (s) => s.textContent.trim()
      );
      return {
        headerFont,
        bodyFont,
        theme: document.documentElement.dataset.theme,
        activeTabVisible: !document.getElementById('tab-modulos').hidden,
        iconKeys: stored.modules.map((m) => m.iconKey),
        overflow,
        navLabels
      };
    });

    assert(bootAudit.headerFont.includes('Roboto'), `Expected Roboto header font, got ${bootAudit.headerFont}`);
    assert(bootAudit.bodyFont.includes('Roboto'), `Expected Roboto body font, got ${bootAudit.bodyFont}`);
    assert(!bootAudit.bodyFont.toLowerCase().includes('mono'), `Monospace font found: ${bootAudit.bodyFont}`);
    assert(bootAudit.theme === 'oceano-light', `Default theme should be oceano-light, got ${bootAudit.theme}`);
    assert(bootAudit.activeTabVisible, 'First tab Módulos must be visible on boot');
    assert(
      JSON.stringify(bootAudit.navLabels) === JSON.stringify(['Módulos', 'Agenda', 'Notas']),
      `Expected tab order [Módulos, Agenda, Notas], got ${JSON.stringify(bootAudit.navLabels)}`
    );
    assert(
      JSON.stringify(bootAudit.iconKeys) === JSON.stringify(['bone', 'brain', 'reuma', 'psiq']),
      `Legacy icon migration failed: ${JSON.stringify(bootAudit.iconKeys)}`
    );
    assert(!bootAudit.overflow, 'Horizontal overflow detected on Módulos');

    // 2. Theme toggle Oceano Claro -> Oceano Escuro + persistence across reload
    await page.click('#btn-toggle-theme');
    await page.waitForTimeout(100);
    const darkTheme = await page.evaluate(() => document.documentElement.dataset.theme);
    assert(darkTheme === 'oceano-dark', `Theme did not switch to oceano-dark: ${darkTheme}`);

    await page.reload({ waitUntil: 'networkidle' });
    const persistedTheme = await page.evaluate(() => document.documentElement.dataset.theme);
    assert(persistedTheme === 'oceano-dark', `Theme did not persist after reload: ${persistedTheme}`);

    // 3. 1-line quick lesson capture ('neuro AVC hemorrágico' + Enter) + inline visible feedback
    await page.click('#fab-quick-add');
    await page.waitForSelector('#sheet-lesson[open]');
    await page.fill('#lesson-title-input', 'neuro AVC hemorrágico');
    await page.press('#lesson-title-input', 'Enter');
    await page.waitForTimeout(150);

    const feedbackVisible = await page.locator('#lesson-save-feedback').isVisible();
    assert(feedbackVisible, 'Inline save feedback banner did not appear inside #sheet-lesson');

    const addedLesson = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      return stored.lessons.find((l) => l.title === 'AVC hemorrágico');
    });
    assert(Boolean(addedLesson), '1-line quick capture failed to save AVC hemorrágico');
    assert(addedLesson.moduleId === 'm-neuro', `Prefix auto-detect failed, got ${addedLesson.moduleId}`);
    assert(addedLesson.number === 1, `First Neuro lesson should be #1, got ${addedLesson.number}`);

    // Add a 2nd lesson right after in Neurologia -> MUST auto-number as 2 (never 1!)
    await page.fill('#lesson-title-input', 'Epilepsia focal');
    await page.press('#lesson-title-input', 'Enter');
    await page.waitForTimeout(150);
    const secondNeuro = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      return stored.lessons.find((l) => l.title === 'Epilepsia focal');
    });
    assert(Boolean(secondNeuro), '2nd sequential lesson failed to save');
    assert(secondNeuro.number === 2, `2nd Neuro lesson should be #2, got ${secondNeuro.number}`);

    await page.click('#btn-close-sheet-lesson');
    await page.waitForTimeout(250);

    // 4. Module Detail: sequential add inside module (Ortopedia already has 2 -> must become 03),
    // easy 48x48 check button, direct delete + Undo, and rock-solid Reorder Mode
    await page.click('button[aria-label="Abrir módulo Ortopedia"]');
    await page.waitForSelector('#tab-modulo-detail:not([hidden])');

    // Add lesson from inside Ortopedia -> must recognize existing 2 lessons and assign #3!
    await page.click('#btn-add-lesson-in-module');
    await page.waitForSelector('#sheet-lesson[open]');
    const hintBeforeType = await page.locator('#lesson-qa-hint').textContent();
    assert(hintBeforeType.includes('03'), `Expected live hint to show Aula 03, got: ${hintBeforeType}`);
    await page.fill('#lesson-title-input', 'Lesão de menisco');
    await page.press('#lesson-title-input', 'Enter');
    await page.waitForTimeout(150);
    await page.click('#btn-close-sheet-lesson');
    await page.waitForTimeout(220);

    const thirdOrto = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      return stored.lessons.find((l) => l.title === 'Lesão de menisco');
    });
    assert(Boolean(thirdOrto) && thirdOrto.moduleId === 'm-orto', 'Failed to add Lesão de menisco to Ortopedia');
    assert(thirdOrto.number === 3, `Expected Lesão de menisco to get number 3, got ${thirdOrto.number}`);

    // Verify large 48x48 check hit target & tapping check toggles studied WITHOUT opening modal
    const checkBoxMetrics = await page.evaluate(() => {
      const btn = document.querySelector('#detail-lessons-list .lesson-check-hit');
      const r = btn.getBoundingClientRect();
      return { width: r.width, height: r.height };
    });
    assert(checkBoxMetrics.width >= 44 && checkBoxMetrics.height >= 44, `Check hit target too small: ${JSON.stringify(checkBoxMetrics)}`);

    await page.click('button[aria-label="Marcar Lesão de menisco como estudada"]');
    await page.waitForTimeout(150);
    const modalOpenedByCheck = await page.evaluate(() => document.getElementById('modal-lesson-view').open);
    assert(!modalOpenedByCheck, 'Tapping studied check unexpectedly opened lesson viewer');
    const isNowStudied = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      return stored.lessons.find((l) => l.title === 'Lesão de menisco')?.isStudied;
    });
    assert(isNowStudied === true, 'Lesão de menisco was not marked as studied');

    // Reorder mode: arrow up + position jump select + inline undo
    await page.click('#btn-toggle-reorder');
    await page.waitForSelector('#detail-reorder-banner:not([hidden])');

    // Jump lesson #3 directly to position #1 via select
    await page.selectOption('select[aria-label="Posição da aula Lesão de menisco"]', '1');
    await page.waitForTimeout(150);
    let reordered = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      return stored.lessons
        .filter((l) => l.moduleId === 'm-orto')
        .sort((a, b) => a.number - b.number)
        .map((l) => l.title);
    });
    assert(reordered[0] === 'Lesão de menisco', `Position jump reorder failed: ${JSON.stringify(reordered)}`);

    // Undo via top banner button
    await page.click('#btn-undo-reorder');
    await page.waitForTimeout(150);
    reordered = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      return stored.lessons
        .filter((l) => l.moduleId === 'm-orto')
        .sort((a, b) => a.number - b.number)
        .map((l) => l.title);
    });
    assert(reordered[2] === 'Lesão de menisco', `Banner Undo reorder failed: ${JSON.stringify(reordered)}`);

    // Move 2nd lesson up to position 1 via arrow button
    await page.click('button[aria-label="Subir aula Luxação glenoumeral"]');
    await page.waitForTimeout(150);
    reordered = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      return stored.lessons
        .filter((l) => l.moduleId === 'm-orto')
        .sort((a, b) => a.number - b.number)
        .map((l) => l.title);
    });
    assert(
      reordered[0] === 'Luxação glenoumeral' && reordered[1] === 'Fraturas do fêmur proximal',
      `Lesson arrow reorder failed: ${JSON.stringify(reordered)}`
    );
    await page.click('#btn-done-reorder');
    await page.waitForTimeout(120);

    // Direct delete lesson inside module + confirm + Undo restore
    await page.click('button[aria-label="Excluir aula Lesão de menisco"]');
    await page.waitForSelector('#modal-confirm[open]');
    await page.click('#btn-confirm-ok');
    await page.waitForTimeout(200);
    const afterDelete = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      return stored.lessons.some((l) => l.title === 'Lesão de menisco');
    });
    assert(afterDelete === false, 'Direct delete inside module did not remove lesson');

    await page.waitForSelector('#toast-undo-btn:not([hidden])');
    await page.click('#toast-undo-btn');
    await page.waitForTimeout(150);
    const afterUndoDelete = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      return stored.lessons.some((l) => l.title === 'Lesão de menisco');
    });
    assert(afterUndoDelete === true, 'Undo toast failed to restore deleted lesson');

    await page.click('#btn-back-modulos');
    await page.waitForSelector('#tab-modulos:not([hidden])');

    // 5. Agenda tab + week strip + smooth review completion + Undo
    await page.click('#app-dock .nav-btn[data-tab="tab-estudo"]');
    await page.waitForSelector('#tab-estudo:not([hidden])');
    const weekDaysCount = await page.locator('#agenda-week-strip .wday-btn').count();
    assert(weekDaysCount === 7, `Expected 7 days in week strip, got ${weekDaysCount}`);

    // Complete today's review & undo it
    await page.click('button[aria-label*="Artrite reumatoide"]');
    await page.waitForTimeout(550);
    await page.waitForSelector('#toast-undo-btn:not([hidden])');
    await page.click('#toast-undo-btn');
    await page.waitForTimeout(150);

    // 6. Notas & Faltas tab (Estilo 3 — Bento + Aba Faltas) + Fluid Grade Sheet + Simulator + Undo
    await page.click('#app-dock .nav-btn[data-tab="tab-notas"]');
    await page.waitForSelector('#tab-notas:not([hidden])');

    const notasHeaderKicker = await page.locator('#header-kicker').textContent();
    assert(
      !notasHeaderKicker.includes('Excelente') && !notasHeaderKicker.includes('Regular'),
      `Header kicker must not show concept legend: ${notasHeaderKicker}`
    );

    const bentoCount = await page.locator('.grades-bento-card').count();
    assert(bentoCount === 4, `Expected 4 Bento module grade cards, got ${bentoCount}`);

    // Open Ortopedia fluid grade sheet
    await page.click('button[aria-label="Notas e metas de Ortopedia"]');
    await page.waitForSelector('#modal-module-grades[open]');

    // Apply 1-tap preset P1 + P2 + OSCE (Soma até 10)
    await page.click('#gs-presets-wrap button:has-text("P1 + P2 + OSCE")');
    await page.waitForTimeout(100);

    // Type comma decimal scores WITHOUT losing focus (zero lag / zero modal re-animation!)
    const scoreInputs = page.locator('#gs-assessments-list .gs-score-input');
    await scoreInputs.nth(0).focus();
    await scoreInputs.nth(0).fill('3,4');
    const stillFocused = await scoreInputs.nth(0).evaluate((el) => document.activeElement === el);
    assert(stillFocused, 'Score input lost focus while typing — indicates destructive re-render!');

    await scoreInputs.nth(1).fill('3,6');
    await page.waitForTimeout(100);

    const targetText = await page.locator('#gs-targets-grid').textContent();
    assert(targetText.includes('2,0 / 2,0'), `Expected live Exc target 2,0 / 2,0, got: ${targetText}`);
    assert(targetText.includes('Garantido'), `Expected Bom Garantido in targets, got: ${targetText}`);

    // Set absence limit via 1-tap chip (6) and add 1 absence inside sheet
    await page.click('#gs-abs-limit-chips button:has-text("6")');
    await page.click('#btn-gs-abs-inc');
    await page.waitForTimeout(80);
    await page.click('#btn-close-grade-sheet');
    await page.waitForSelector('#modal-module-grades:not([open])');

    // Switch to Faltas sub-tab and tap +1 absence + Undo
    await page.click('#grades-subtab-seg [data-grades-sub="faltas"]');
    await page.waitForTimeout(100);
    await page.click('button[aria-label="Adicionar falta em Neurologia"]');
    await page.waitForTimeout(150);
    const neuroAbs = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      return stored.modules.find((m) => m.id === 'm-neuro')?.grading?.absences;
    });
    assert(neuroAbs === 1, `Expected Neurologia absences to be 1, got ${neuroAbs}`);

    await page.waitForSelector('#toast-undo-btn:not([hidden])');
    await page.click('#toast-undo-btn');
    await page.waitForTimeout(120);
    const neuroAbsAfterUndo = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      return stored.modules.find((m) => m.id === 'm-neuro')?.grading?.absences;
    });
    assert(neuroAbsAfterUndo === 0, `Expected Neurologia absences to restore to 0, got ${neuroAbsAfterUndo}`);

    // 7. Horizontal touch swipe navigation (Notas -> Agenda -> Módulos)
    const cdpPage = await context.newCDPSession(page);
    async function swipeHorizontal(startX, endX, y = 420) {
      await cdpPage.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: startX, y, id: 1 }]
      });
      for (let s = 1; s <= 6; s++) {
        const x = Math.round(startX + ((endX - startX) * s) / 6);
        await cdpPage.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x, y, id: 1 }]
        });
        await page.waitForTimeout(14);
      }
      await cdpPage.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: []
      });
      await page.waitForTimeout(220);
    }

    await swipeHorizontal(80, 330, 220);
    await page.waitForSelector('#tab-estudo:not([hidden])', { timeout: 3000 });
    await swipeHorizontal(80, 330, 220);
    await page.waitForSelector('#tab-modulos:not([hidden])', { timeout: 3000 });

    // 8. Safe XSS check on lesson viewer
    await page.click('button[aria-label="Abrir módulo Reumatologia"]');
    await page.waitForSelector('#tab-modulo-detail:not([hidden])');
    await page.click('#detail-lessons-list button.lesson-open-btn');
    await page.waitForSelector('#modal-lesson-view[open]');
    const xssTriggered = await page.evaluate(() => Boolean(window.__xss));
    assert(!xssTriggered, 'XSS script executed in lesson notes!');
    await page.click('#btn-close-lesson-view');

    // 8b. Settings: New Semester safe flow (Backup + Reset + Undo restore)
    await page.click('#btn-back-modulos');
    await page.waitForSelector('#tab-modulos:not([hidden])');
    await page.click('#btn-open-settings');
    await page.waitForSelector('#modal-settings[open]');
    await page.click('#btn-new-semester');
    await page.waitForSelector('#modal-confirm[open]');
    await page.click('#btn-confirm-ok');
    await page.waitForTimeout(250);
    const afterResetCount = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      return stored.modules.length;
    });
    assert(afterResetCount === 0, `Expected 0 modules after semester reset, got ${afterResetCount}`);
    await page.waitForSelector('#toast-undo-btn:not([hidden])');
    await page.click('#toast-undo-btn');
    await page.waitForTimeout(150);
    const afterUndoResetCount = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('meu_estudo_data_v1'));
      return stored.modules.length;
    });
    assert(afterUndoResetCount === 4, `Undo failed to restore 4 modules after semester reset, got ${afterUndoResetCount}`);

    // 9. Desktop viewport check (1280x800)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(150);
    const deskAudit = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      railVisible: getComputedStyle(document.querySelector('.nav-desk-brand')).display !== 'none'
    }));
    assert(!deskAudit.overflow, 'Horizontal overflow detected on Desktop');
    assert(deskAudit.railVisible, 'Desktop left rail not visible at 1280px');

    assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join('; ')}`);
    assert(pageErrors.length === 0, `Page errors: ${pageErrors.join('; ')}`);
    assert(failedResponses.length === 0, `Failed HTTP responses: ${failedResponses.join('; ')}`);

    console.log('E2E_ALL_CHECKS_PASSED');
  } finally {
    if (browser) await browser.close();
    preview.kill('SIGTERM');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
