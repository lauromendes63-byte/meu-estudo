import { clearChildren, el } from '../dom.js';
import { normalizeText } from '../../domain/notes-parser.js';
import { getColorConfig } from '../../icons/palette.js';
import { wireDialogBackdropDismiss } from '../overlays.js';
import { attachSheetDrag } from '../gestures.js';
import { showToast, vibrate } from '../feedback.js';

export function createLessonSheet({ engine, router }) {
  const dlg = document.getElementById('sheet-lesson');
  const dragSurface = dlg?.querySelector('.dialog-card');
  const dragHandle = dlg?.querySelector('[data-dialog-drag]');
  const btnClose = document.getElementById('btn-close-sheet-lesson');
  const sheetTitleEl = document.getElementById('sheet-lesson-title');
  const form = document.getElementById('form-lesson');

  const idInput = document.getElementById('lesson-id-input');
  const moduleInput = document.getElementById('lesson-module-input');
  const qaBox = document.getElementById('lesson-qa-box');
  const titleInput = document.getElementById('lesson-title-input');
  const hintEl = document.getElementById('lesson-qa-hint');
  const saveFeedbackEl = document.getElementById('lesson-save-feedback');
  const saveFeedbackTextEl = document.getElementById('lesson-save-feedback-text');
  const btnUndoLast = document.getElementById('btn-undo-last-lesson');
  const chipsContainer = document.getElementById('lesson-module-chips');
  const studiedToggle = document.getElementById('lesson-studied-toggle');

  const btnToggleDetails = document.getElementById('btn-toggle-lesson-details');
  const detailsLabelEl = document.getElementById('lesson-details-label');
  const detailsPanel = document.getElementById('lesson-details-panel');
  const numberInput = document.getElementById('lesson-number-input');
  const examSelect = document.getElementById('lesson-exam-select');
  const notesInput = document.getElementById('lesson-notes-input');
  const tagBtns = Array.from(document.querySelectorAll('[data-note-tag]'));

  let lastUsedModuleId = null;
  let detailsOpen = false;
  let editingLessonId = null;
  let numberManuallyEdited = false;
  let moduleLockedByContext = false;
  let sessionAddedCount = 0;
  let lastAddedLessonId = null;
  let lastDetectedModuleId = null;

  async function close() {
    await router.closeDialogOverlay(dlg);
  }

  wireDialogBackdropDismiss(dlg, close);
  btnClose?.addEventListener('click', close);
  attachSheetDrag({ surface: dragSurface, handle: dragHandle, onDismiss: close });

  function updateCloseButtonLabel() {
    if (!btnClose) return;
    btnClose.textContent =
      !editingLessonId && sessionAddedCount > 0 ? `Pronto (${sessionAddedCount})` : 'Pronto';
  }

  function hideInlineFeedback() {
    if (saveFeedbackEl) saveFeedbackEl.hidden = true;
    lastAddedLessonId = null;
  }

  function showInlineFeedback(text, lessonId) {
    if (!saveFeedbackEl || !saveFeedbackTextEl) return;
    saveFeedbackTextEl.textContent = text;
    lastAddedLessonId = lessonId || null;
    if (btnUndoLast) btnUndoLast.hidden = !lastAddedLessonId;
    saveFeedbackEl.hidden = false;
    saveFeedbackEl.classList.remove('is-pulsing');
    void saveFeedbackEl.offsetWidth;
    saveFeedbackEl.classList.add('is-pulsing');
  }

  btnUndoLast?.addEventListener('click', () => {
    if (!lastAddedLessonId) return;
    const targetLesson = engine.getLesson(lastAddedLessonId);
    const modId = targetLesson?.moduleId || moduleInput?.value || null;
    const deleted = engine.deleteLesson(lastAddedLessonId);
    if (!deleted) return;

    vibrate([8, 16, 8]);
    sessionAddedCount = Math.max(0, sessionAddedCount - 1);
    updateCloseButtonLabel();
    hideInlineFeedback();
    numberManuallyEdited = false;
    if (modId) {
      syncNextNumber(modId);
      syncExamSelect(modId, examSelect?.value || '');
    }
    syncLiveHint();
    titleInput?.focus({ preventScroll: true });
  });

  function setDetailsOpen(open) {
    detailsOpen = Boolean(open);
    if (detailsPanel) detailsPanel.hidden = !detailsOpen;
    if (btnToggleDetails) btnToggleDetails.setAttribute('aria-expanded', String(detailsOpen));
    if (detailsLabelEl) {
      detailsLabelEl.textContent = detailsOpen
        ? 'Ocultar opções extras'
        : 'Mais opções (anotações, prova, número)';
    }
  }

  btnToggleDetails?.addEventListener('click', () => {
    vibrate(6);
    setDetailsOpen(!detailsOpen);
  });

  numberInput?.addEventListener('input', () => {
    numberManuallyEdited = true;
    syncLiveHint();
  });

  function getSelectedModule() {
    return (
      engine.getModule(moduleInput?.value) ||
      engine.getModule(lastUsedModuleId) ||
      engine.state.modules[0] ||
      null
    );
  }

  function findModuleByPrefix(prefixRaw) {
    const prefixNorm = normalizeText(prefixRaw);
    if (prefixNorm.length < 3 || engine.state.modules.length === 0) return null;
    return (
      engine.state.modules.find((m) => normalizeText(m.name).startsWith(prefixNorm)) || null
    );
  }

  function parseOneLineInput(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return null;

    if (editingLessonId) {
      return { mod: getSelectedModule(), title: trimmed, matchedPrefix: false };
    }

    // Sintaxe explícita com dois-pontos funciona sempre (ex.: "neuro: AVC hemorrágico")
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx >= 3 && colonIdx <= 24) {
      const prefix = trimmed.slice(0, colonIdx).trim();
      if (!prefix.includes(' ')) {
        const matchedMod = findModuleByPrefix(prefix);
        if (matchedMod) {
          const rest = trimmed.slice(colonIdx + 1).trim();
          const capRest = rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : '';
          return { mod: matchedMod, title: capRest, matchedPrefix: true };
        }
      }
    }

    // Auto-detecção por prefixo apenas quando aberto globalmente (sem módulo fixado)
    if (!moduleLockedByContext) {
      const parts = trimmed.split(/\s+/);
      const matchedMod = findModuleByPrefix(parts[0]);
      if (matchedMod) {
        const rest = parts.slice(1).join(' ').trim();
        const capRest = rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : '';
        return { mod: matchedMod, title: capRest, matchedPrefix: true };
      }
    }

    const capFull = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    return { mod: getSelectedModule(), title: capFull, matchedPrefix: false };
  }

  function syncExamSelect(moduleId, keepExamId = '') {
    if (!examSelect) return;
    const prev = keepExamId || examSelect.value || '';
    clearChildren(examSelect);
    examSelect.appendChild(el('option', { value: '', textContent: 'Sem vínculo com prova' }));

    const exams = [...engine.state.exams].sort((a, b) => a.date.localeCompare(b.date));
    for (const ex of exams) {
      const modIds = engine.getExamModuleIds(ex);
      if (moduleId && modIds.length > 0 && !modIds.includes(moduleId)) continue;
      const modNames = modIds
        .map((id) => engine.getModule(id)?.name)
        .filter(Boolean)
        .join(' + ');
      examSelect.appendChild(
        el('option', {
          value: ex.id,
          textContent: modNames ? `${ex.name} (${modNames})` : ex.name
        })
      );
    }

    if (prev && Array.from(examSelect.options).some((o) => o.value === prev)) {
      examSelect.value = prev;
    }
  }

  function syncNextNumber(moduleId) {
    if (!numberInput || editingLessonId) return;
    const nextNum = moduleId ? engine.getNextLessonNumber(moduleId) : 1;
    numberInput.value = String(nextNum);
  }

  function renderModuleChips(activeModuleId) {
    if (!chipsContainer) return;
    clearChildren(chipsContainer);

    for (const mod of engine.state.modules) {
      const colorObj = getColorConfig(mod.colorKey);
      const isSelected = mod.id === activeModuleId;
      chipsContainer.appendChild(
        el('button', {
          type: 'button',
          className: `chip-btn ${isSelected ? 'is-active' : ''}`.trim(),
          style: `--h: ${colorObj.hue};`,
          dataset: { modChip: mod.id },
          textContent: mod.name,
          onClick: () => {
            vibrate(6);
            if (moduleInput) moduleInput.value = mod.id;
            lastUsedModuleId = mod.id;
            moduleLockedByContext = true;
            numberManuallyEdited = false;
            syncNextNumber(mod.id);
            syncExamSelect(mod.id, examSelect?.value || '');
            syncLiveHint();
            titleInput?.focus({ preventScroll: true });
          }
        })
      );
    }
  }

  function syncLiveHint() {
    if (!hintEl) return;
    const parsed = parseOneLineInput(titleInput?.value || '');
    const activeMod = parsed?.mod || getSelectedModule();

    if (activeMod) {
      for (const chip of chipsContainer?.querySelectorAll('[data-mod-chip]') || []) {
        chip.classList.toggle('is-active', chip.dataset.modChip === activeMod.id);
      }
      if (!editingLessonId && activeMod.id !== lastDetectedModuleId) {
        lastDetectedModuleId = activeMod.id;
        if (!numberManuallyEdited) {
          syncNextNumber(activeMod.id);
        }
        syncExamSelect(activeMod.id, examSelect?.value || '');
      }
    }

    if (editingLessonId) {
      hintEl.textContent = activeMod ? `Editando aula em ${activeMod.name}` : 'Editando aula';
      hintEl.classList.remove('is-ready');
      return;
    }

    const existingCount = activeMod ? engine.getLessonsForModule(activeMod.id).length : 0;
    const previewNum = numberManuallyEdited
      ? Math.max(1, parseInt(numberInput?.value, 10) || 1)
      : activeMod
        ? engine.getNextLessonNumber(activeMod.id)
        : 1;
    const paddedNum = String(previewNum).padStart(2, '0');

    if (!parsed) {
      if (!activeMod) {
        hintEl.textContent = 'Crie um módulo antes de cadastrar uma aula';
      } else if (existingCount > 0) {
        hintEl.textContent = `${activeMod.name} (${existingCount} ${existingCount === 1 ? 'aula' : 'aulas'}) · próxima: Aula ${paddedNum}`;
      } else {
        hintEl.textContent = `${activeMod.name} · primeira aula (01)`;
      }
      hintEl.classList.remove('is-ready');
      return;
    }

    if (!parsed.title) {
      hintEl.textContent = `${parsed.mod?.name || 'Módulo'} (Aula ${paddedNum}) — agora digite o nome da aula`;
      hintEl.classList.remove('is-ready');
      return;
    }

    hintEl.textContent = `${parsed.mod?.name || 'Módulo'} · Aula ${paddedNum} · “${parsed.title}”`;
    hintEl.classList.add('is-ready');
  }

  titleInput?.addEventListener('input', syncLiveHint);

  for (const btn of tagBtns) {
    btn.addEventListener('click', () => {
      const tag = btn.dataset.noteTag || '';
      if (!notesInput || !tag) return;
      const cur = notesInput.value;
      const prefix = cur.trim().length > 0 && !cur.endsWith('\n') ? '\n' : '';
      notesInput.value = `${cur}${prefix}${tag}`;
      notesInput.focus();
      vibrate(6);
    });
  }

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (engine.state.modules.length === 0) {
      showToast({ message: 'Crie um módulo primeiro para adicionar aulas.', isError: true });
      return;
    }

    const parsed = parseOneLineInput(titleInput?.value || '');
    if (!parsed || !parsed.title || !parsed.mod) {
      qaBox?.classList.remove('is-shaking');
      void qaBox?.offsetWidth;
      qaBox?.classList.add('is-shaking');
      titleInput?.focus();
      return;
    }

    const targetMod = parsed.mod;
    const isStudied = Boolean(studiedToggle?.checked);
    const desiredNumber = parseInt(numberInput?.value, 10);
    const hasCustomNum = Number.isFinite(desiredNumber) && desiredNumber >= 1;
    const examId = examSelect?.value || null;
    const notes = notesInput?.value || '';

    const res = engine.saveLesson({
      id: editingLessonId || null,
      moduleId: targetMod.id,
      title: parsed.title,
      number: editingLessonId || numberManuallyEdited ? (hasCustomNum ? desiredNumber : undefined) : undefined,
      notes,
      examId,
      isStudied
    });

    if (!res) {
      showToast({ message: 'Não foi possível salvar a aula.', isError: true });
      return;
    }

    lastUsedModuleId = targetMod.id;
    if (moduleInput) moduleInput.value = targetMod.id;
    lastDetectedModuleId = targetMod.id;
    vibrate(12);

    if (editingLessonId) {
      showToast(`Aula “${res.lesson.title}” atualizada`);
      await close();
      return;
    }

    // Modo cadastro rápido: limpa, atualiza o próximo número automaticamente e mostra confirmação visível dentro do sheet!
    sessionAddedCount += 1;
    numberManuallyEdited = false;
    updateCloseButtonLabel();

    if (titleInput) titleInput.value = '';
    if (notesInput) notesInput.value = '';
    syncNextNumber(targetMod.id);
    syncExamSelect(targetMod.id, examId || '');
    renderModuleChips(targetMod.id);
    syncLiveHint();

    const savedNumLabel = String(res.lesson.number).padStart(2, '0');
    showInlineFeedback(
      isStudied
        ? `Aula ${savedNumLabel} “${res.lesson.title}” salva em ${targetMod.name} · revisões agendadas`
        : `Aula ${savedNumLabel} “${res.lesson.title}” salva em ${targetMod.name}`,
      res.lesson.id
    );

    titleInput?.focus({ preventScroll: true });
  });

  function openCreate(preferredModuleId = null) {
    if (engine.state.modules.length === 0) {
      showToast({ message: 'Crie pelo menos um módulo antes de adicionar aulas.', isError: true });
      return;
    }

    editingLessonId = null;
    numberManuallyEdited = false;
    sessionAddedCount = 0;
    hideInlineFeedback();
    updateCloseButtonLabel();

    const preferredMod = preferredModuleId ? engine.getModule(preferredModuleId) : null;
    moduleLockedByContext = Boolean(preferredMod);

    if (idInput) idInput.value = '';
    if (sheetTitleEl) sheetTitleEl.textContent = 'Nova aula';

    const defaultMod =
      preferredMod ||
      engine.getModule(lastUsedModuleId) ||
      engine.state.modules[0];

    lastDetectedModuleId = defaultMod?.id || null;
    if (moduleInput) moduleInput.value = defaultMod?.id || '';
    if (titleInput) {
      titleInput.value = '';
      titleInput.placeholder = moduleLockedByContext
        ? `Nova aula em ${defaultMod.name}…`
        : 'Ex.: neuro AVC hemorrágico';
    }
    if (notesInput) notesInput.value = '';
    if (studiedToggle) studiedToggle.checked = false;

    setDetailsOpen(false);
    syncNextNumber(defaultMod?.id);
    syncExamSelect(defaultMod?.id, '');
    renderModuleChips(defaultMod?.id);
    syncLiveHint();

    router.openDialogOverlay(dlg);
    setTimeout(() => titleInput?.focus({ preventScroll: true }), 140);
  }

  function openEdit(lessonId) {
    const lesson = engine.getLesson(lessonId);
    if (!lesson) return;

    editingLessonId = lesson.id;
    numberManuallyEdited = false;
    moduleLockedByContext = true;
    sessionAddedCount = 0;
    hideInlineFeedback();
    updateCloseButtonLabel();

    lastDetectedModuleId = lesson.moduleId;
    if (idInput) idInput.value = lesson.id;
    if (sheetTitleEl) sheetTitleEl.textContent = 'Editar aula';
    if (moduleInput) moduleInput.value = lesson.moduleId;
    if (titleInput) {
      titleInput.value = lesson.title;
      titleInput.placeholder = 'Nome da aula';
    }
    if (numberInput) numberInput.value = String(lesson.number || 1);
    if (notesInput) notesInput.value = lesson.notes || '';
    if (studiedToggle) studiedToggle.checked = Boolean(lesson.isStudied);

    setDetailsOpen(true);
    syncExamSelect(lesson.moduleId, lesson.examId || '');
    renderModuleChips(lesson.moduleId);
    syncLiveHint();

    router.openDialogOverlay(dlg);
    setTimeout(() => titleInput?.focus({ preventScroll: true }), 140);
  }

  return { openCreate, openEdit };
}
