import { clearChildren, el } from '../dom.js';
import { addDays, daysDiff, getDayParts } from '../../domain/dates.js';
import { getColorConfig } from '../../icons/palette.js';
import { wireDialogBackdropDismiss } from '../overlays.js';
import { attachSheetDrag } from '../gestures.js';
import { showToast, vibrate } from '../feedback.js';

function formatFriendlyDate(dateStr, todayStr) {
  if (!dateStr || !dateStr.includes('-')) return '';
  const parts = getDayParts(dateStr);
  const diff = daysDiff(dateStr, todayStr);
  if (diff === 0) return `${parts.mediumLabel} · hoje`;
  if (diff === 1) return `${parts.mediumLabel} · amanhã`;
  if (diff > 1) return `${parts.mediumLabel} · em ${diff} dias`;
  return `${parts.mediumLabel} · há ${Math.abs(diff)} dias`;
}

export function createExamModal({ engine, router, onNeedModule }) {
  const dlg = document.getElementById('modal-exam');
  const dragSurface = dlg?.querySelector('.dialog-card');
  const dragHandle = dlg?.querySelector('[data-dialog-drag]');
  const btnClose = document.getElementById('btn-close-modal-exam');
  const titleEl = document.getElementById('modal-exam-title');
  const form = document.getElementById('form-exam');
  const idInput = document.getElementById('exam-id-input');
  const nameInput = document.getElementById('exam-name-input');
  const dateInput = document.getElementById('exam-date-input');
  const dateFriendlyEl = document.getElementById('exam-date-friendly');
  const datePresetsEl = document.getElementById('exam-date-presets');
  const modulesSelectorEl = document.getElementById('exam-modules-selector');
  const btnToggleAllModules = document.getElementById('btn-exam-toggle-all-modules');
  const checklistEl = document.getElementById('exam-lessons-container');
  const selectedCountEl = document.getElementById('exam-selected-count');

  let selectedModuleIds = new Set();
  let selectedLessonIds = new Set();

  async function close() {
    await router.closeDialogOverlay(dlg);
  }

  wireDialogBackdropDismiss(dlg, close);
  btnClose?.addEventListener('click', close);
  attachSheetDrag({ surface: dragSurface, handle: dragHandle, onDismiss: close });

  function getActiveModules() {
    return engine.state.modules.filter((m) => selectedModuleIds.has(m.id));
  }

  function syncDateUI() {
    const todayStr = engine.getTodayStr();
    const val = dateInput?.value || '';
    if (dateFriendlyEl) {
      dateFriendlyEl.textContent = val ? formatFriendlyDate(val, todayStr) : '';
    }
    if (datePresetsEl) {
      for (const btn of datePresetsEl.querySelectorAll('[data-exam-days]')) {
        const offset = Number(btn.dataset.examDays);
        const match = Boolean(val) && val === addDays(todayStr, offset);
        btn.classList.toggle('is-accent', match);
        btn.setAttribute('aria-pressed', String(match));
      }
    }
  }

  function updateCounters() {
    const activeModules = getActiveModules();
    const validLessonIds = new Set(
      activeModules.flatMap((m) => engine.getLessonsForModule(m.id)).map((l) => l.id)
    );
    for (const lid of Array.from(selectedLessonIds)) {
      if (!validLessonIds.has(lid)) selectedLessonIds.delete(lid);
    }

    if (selectedCountEl) {
      const n = selectedLessonIds.size;
      selectedCountEl.textContent = `${n} ${n === 1 ? 'selecionada' : 'selecionadas'}`;
    }

    if (btnToggleAllModules) {
      const all = engine.state.modules.length > 0 && selectedModuleIds.size === engine.state.modules.length;
      btnToggleAllModules.textContent = all ? 'Limpar' : 'Todos';
    }
  }

  function renderModuleChips() {
    if (!modulesSelectorEl) return;
    clearChildren(modulesSelectorEl);

    for (const mod of engine.state.modules) {
      const colorObj = getColorConfig(mod.colorKey);
      const isSelected = selectedModuleIds.has(mod.id);
      modulesSelectorEl.appendChild(
        el('button', {
          type: 'button',
          className: `chip-btn ${isSelected ? 'is-active' : ''}`.trim(),
          style: `--h: ${colorObj.hue};`,
          'aria-pressed': String(isSelected),
          textContent: mod.name,
          onClick: () => {
            vibrate(6);
            if (selectedModuleIds.has(mod.id)) {
              selectedModuleIds.delete(mod.id);
              for (const l of engine.getLessonsForModule(mod.id)) {
                selectedLessonIds.delete(l.id);
              }
            } else {
              selectedModuleIds.add(mod.id);
            }
            renderModuleChips();
            renderLessonsChecklist();
          }
        })
      );
    }
  }

  function renderLessonsChecklist() {
    if (!checklistEl) return;
    clearChildren(checklistEl);

    const activeModules = getActiveModules();
    if (activeModules.length === 0) {
      checklistEl.appendChild(
        el('p', {
          style: 'font-size: 0.82rem; color: var(--ink-muted); text-align: center; padding: 12px 6px;',
          textContent: 'Selecione ao menos um módulo acima para escolher as aulas.'
        })
      );
      updateCounters();
      return;
    }

    for (const mod of activeModules) {
      const lessons = engine.getLessonsForModule(mod.id);
      const allGroupChecked = lessons.length > 0 && lessons.every((l) => selectedLessonIds.has(l.id));

      const groupHead = el(
        'div',
        { className: 'exam-mod-group-head' },
        el('span', { textContent: mod.name }),
        lessons.length > 0
          ? el('button', {
              type: 'button',
              className: 'exam-mod-toggle-btn',
              textContent: allGroupChecked ? 'Limpar' : `Marcar todas (${lessons.length})`,
              onClick: () => {
                vibrate(6);
                for (const l of lessons) {
                  if (allGroupChecked) selectedLessonIds.delete(l.id);
                  else selectedLessonIds.add(l.id);
                }
                renderLessonsChecklist();
              }
            })
          : null
      );

      const groupWrap = el('div', {}, groupHead);

      if (lessons.length === 0) {
        groupWrap.appendChild(
          el('p', {
            style: 'font-size: 0.78rem; color: var(--ink-muted); padding: 2px 0 6px;',
            textContent: 'Sem aulas cadastradas neste módulo.'
          })
        );
      } else {
        for (const lesson of lessons) {
          const cb = el('input', {
            type: 'checkbox',
            checked: selectedLessonIds.has(lesson.id),
            onChange: () => {
              if (cb.checked) selectedLessonIds.add(lesson.id);
              else selectedLessonIds.delete(lesson.id);
              updateCounters();
            }
          });
          groupWrap.appendChild(
            el(
              'label',
              { className: 'exam-lesson-pick' },
              cb,
              el('span', {
                className: 'tabular-nums',
                style: 'font-size: 0.76rem; color: var(--ink-muted); flex-shrink: 0;',
                textContent: String(lesson.number || 1).padStart(2, '0')
              }),
              el('span', {
                style: 'flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;',
                textContent: lesson.title
              })
            )
          );
        }
      }

      checklistEl.appendChild(groupWrap);
    }

    updateCounters();
  }

  datePresetsEl?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-exam-days]');
    if (!btn || !dateInput) return;
    const offset = Number(btn.dataset.examDays);
    if (!Number.isFinite(offset)) return;
    vibrate(6);
    dateInput.value = addDays(engine.getTodayStr(), offset);
    syncDateUI();
  });

  dateInput?.addEventListener('input', syncDateUI);
  dateInput?.addEventListener('change', syncDateUI);

  btnToggleAllModules?.addEventListener('click', () => {
    vibrate(6);
    const total = engine.state.modules.length;
    if (total === 0) return;
    if (selectedModuleIds.size === total) {
      selectedModuleIds.clear();
      selectedLessonIds.clear();
    } else {
      for (const m of engine.state.modules) selectedModuleIds.add(m.id);
    }
    renderModuleChips();
    renderLessonsChecklist();
  });

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const activeModIds = getActiveModules().map((m) => m.id);
    if (activeModIds.length === 0) {
      showToast({ message: 'Selecione ao menos um módulo para a prova', isError: true });
      return;
    }

    const res = engine.saveExam({
      id: idInput?.value || null,
      name: nameInput?.value || '',
      date: dateInput?.value || '',
      moduleIds: activeModIds,
      lessonIds: Array.from(selectedLessonIds)
    });

    if (!res) {
      showToast({ message: 'Preencha o nome e a data da prova', isError: true });
      nameInput?.focus();
      return;
    }

    vibrate(12);
    showToast(res.isNew ? 'Prova cadastrada' : 'Prova atualizada');
    await close();
  });

  function open(editExamId = null) {
    if (engine.state.modules.length === 0) {
      showToast('Cadastre ao menos um módulo antes da prova');
      onNeedModule?.();
      return;
    }

    const existing = editExamId ? engine.getExam(editExamId) : null;
    if (existing) {
      if (titleEl) titleEl.textContent = 'Editar prova';
      if (idInput) idInput.value = existing.id;
      if (nameInput) nameInput.value = existing.name;
      if (dateInput) dateInput.value = existing.date;
      selectedModuleIds = new Set(engine.getExamModuleIds(existing));
      selectedLessonIds = new Set(
        (existing.lessonIds || []).filter((lid) => Boolean(engine.getLesson(lid)))
      );
    } else {
      if (titleEl) titleEl.textContent = 'Nova prova';
      if (idInput) idInput.value = '';
      if (nameInput) nameInput.value = '';
      if (dateInput) dateInput.value = addDays(engine.getTodayStr(), 7);
      const firstModId = engine.state.modules[0]?.id;
      selectedModuleIds = firstModId ? new Set([firstModId]) : new Set();
      selectedLessonIds = new Set();
    }

    syncDateUI();
    renderModuleChips();
    renderLessonsChecklist();
    router.openDialogOverlay(dlg);
    if (!existing) {
      setTimeout(() => nameInput?.focus(), 140);
    }
  }

  return { open };
}
