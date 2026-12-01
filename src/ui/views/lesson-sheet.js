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

  async function close() {
    await router.closeDialogOverlay(dlg);
  }

  wireDialogBackdropDismiss(dlg, close);
  btnClose?.addEventListener('click', close);
  attachSheetDrag({ surface: dragSurface, handle: dragHandle, onDismiss: close });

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

  function getSelectedModule() {
    return (
      engine.getModule(moduleInput?.value) ||
      engine.getModule(lastUsedModuleId) ||
      engine.state.modules[0] ||
      null
    );
  }

  function parseOneLineInput(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return null;

    // Em modo de edição, não remove o primeiro termo do título
    if (editingLessonId) {
      return { mod: getSelectedModule(), title: trimmed, matchedPrefix: false };
    }

    const parts = trimmed.split(/\s+/);
    const firstNorm = normalizeText(parts[0]);

    if (firstNorm.length >= 3 && engine.state.modules.length > 0) {
      const matchedMod = engine.state.modules.find((m) => {
        const mNorm = normalizeText(m.name);
        return (
          mNorm.startsWith(firstNorm) ||
          mNorm.split(/\s+/).some((word) => word.startsWith(firstNorm))
        );
      });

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
    if (!moduleId) {
      numberInput.value = '1';
      return;
    }
    const existing = engine.state.lessons.filter((l) => l.moduleId === moduleId);
    const maxNum = existing.reduce((max, l) => Math.max(max, Number(l.number) || 0), 0);
    numberInput.value = String(maxNum + 1);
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
    }

    if (editingLessonId) {
      hintEl.textContent = activeMod ? `Editando aula em ${activeMod.name}` : 'Editando aula';
      hintEl.classList.remove('is-ready');
      return;
    }

    if (!parsed) {
      hintEl.textContent = activeMod
        ? `Comece pelo módulo (neuro, orto, endo…) · atual: ${activeMod.name}`
        : 'Crie um módulo antes de cadastrar uma aula';
      hintEl.classList.remove('is-ready');
      return;
    }

    if (!parsed.title) {
      hintEl.textContent = `${parsed.mod?.name || 'Módulo'} selecionado — agora digite o nome da aula`;
      hintEl.classList.remove('is-ready');
      return;
    }

    hintEl.textContent = `${parsed.mod?.name || 'Módulo'} · “${parsed.title}” · aperte Enter para salvar`;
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
    const desiredNumber = Number(numberInput?.value) || undefined;
    const examId = examSelect?.value || null;
    const notes = notesInput?.value || '';

    const res = engine.saveLesson({
      id: editingLessonId || null,
      moduleId: targetMod.id,
      title: parsed.title,
      number: editingLessonId ? desiredNumber : undefined,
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
    vibrate(12);

    if (editingLessonId) {
      showToast(`Aula “${res.lesson.title}” atualizada`);
      await close();
      return;
    }

    // Modo cadastro rápido: limpa e mantém pronto para cadastrar a próxima aula em 1 linha!
    if (titleInput) titleInput.value = '';
    if (notesInput) notesInput.value = '';
    syncNextNumber(targetMod.id);
    syncExamSelect(targetMod.id, examId || '');
    renderModuleChips(targetMod.id);
    syncLiveHint();
    titleInput?.focus({ preventScroll: true });

    showToast(
      isStudied
        ? `Salva em ${targetMod.name} · revisões D+1, D+7 e D+30 agendadas`
        : `Salva em ${targetMod.name} · pronto para a próxima`
    );
  });

  function openCreate(preferredModuleId = null) {
    if (engine.state.modules.length === 0) {
      showToast({ message: 'Crie pelo menos um módulo antes de adicionar aulas.', isError: true });
      return;
    }

    editingLessonId = null;
    if (idInput) idInput.value = '';
    if (sheetTitleEl) sheetTitleEl.textContent = 'Nova aula';

    const defaultMod =
      engine.getModule(preferredModuleId) ||
      engine.getModule(lastUsedModuleId) ||
      engine.state.modules[0];

    if (moduleInput) moduleInput.value = defaultMod?.id || '';
    if (titleInput) titleInput.value = '';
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
    if (idInput) idInput.value = lesson.id;
    if (sheetTitleEl) sheetTitleEl.textContent = 'Editar aula';
    if (moduleInput) moduleInput.value = lesson.moduleId;
    if (titleInput) titleInput.value = lesson.title;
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
