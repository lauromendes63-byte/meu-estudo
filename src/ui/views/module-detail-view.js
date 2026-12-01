import { clearChildren, createProgressRingNode, el } from '../dom.js';
import { getColorConfig } from '../../icons/palette.js';
import { UI_ICONS } from '../../icons/medical-icons.js';
import { askConfirmation } from '../overlays.js';
import { showToast, vibrate } from '../feedback.js';

export function createModuleDetailView({
  engine,
  router,
  onEditModule,
  onAddLesson,
  onViewLesson
}) {
  const btnBack = document.getElementById('btn-back-modulos');
  const btnToggleReorder = document.getElementById('btn-toggle-reorder');
  const reorderLabelEl = document.getElementById('detail-reorder-label');
  const reorderBannerEl = document.getElementById('detail-reorder-banner');
  const btnDoneReorder = document.getElementById('btn-done-reorder');
  const btnEditMod = document.getElementById('btn-edit-current-module');
  const btnDeleteMod = document.getElementById('btn-delete-current-module');
  const btnAddLesson = document.getElementById('btn-add-lesson-in-module');

  const ringHost = document.getElementById('detail-progress-ring');
  const nameEl = document.getElementById('detail-module-name');
  const summaryEl = document.getElementById('detail-module-summary');
  const listEl = document.getElementById('detail-lessons-list');

  const filterAllCount = document.getElementById('filter-count-all');
  const filterPendingCount = document.getElementById('filter-count-pending');
  const filterStudiedCount = document.getElementById('filter-count-studied');
  const filterBtns = Array.from(document.querySelectorAll('[data-lesson-filter]'));

  // Inject icons
  const backIc = document.getElementById('detail-back-icon');
  if (backIc) backIc.innerHTML = UI_ICONS.chevronLeft;
  const reorderIc = document.getElementById('detail-reorder-icon');
  if (reorderIc) reorderIc.innerHTML = UI_ICONS.edit;
  if (btnEditMod) btnEditMod.innerHTML = UI_ICONS.settings;
  if (btnDeleteMod) btnDeleteMod.innerHTML = UI_ICONS.trash;

  let isReordering = false;

  function setReordering(next) {
    isReordering = Boolean(next);
    if (isReordering) {
      engine.state.moduleLessonFilter = 'all';
    }
    render();
  }

  btnBack?.addEventListener('click', () => {
    isReordering = false;
    vibrate(8);
    router.closeModuleDetail();
  });

  btnToggleReorder?.addEventListener('click', () => {
    vibrate(8);
    setReordering(!isReordering);
  });

  btnDoneReorder?.addEventListener('click', () => {
    vibrate(8);
    setReordering(false);
  });

  btnEditMod?.addEventListener('click', () => {
    if (!engine.state.currentModuleId) return;
    vibrate(8);
    onEditModule?.(engine.state.currentModuleId);
  });

  btnDeleteMod?.addEventListener('click', async () => {
    const mod = engine.getModule(engine.state.currentModuleId);
    if (!mod) return;
    const lessonCount = engine.state.lessons.filter((l) => l.moduleId === mod.id).length;
    const ok = await askConfirmation({
      title: `Excluir ${mod.name}?`,
      message:
        lessonCount > 0
          ? `Isso removerá o módulo e suas ${lessonCount} aula${lessonCount > 1 ? 's' : ''}. Provas com outros módulos serão preservadas.`
          : 'Este módulo será removido do seu caderno.',
      confirmLabel: 'Excluir módulo',
      danger: true
    });
    if (ok) {
      isReordering = false;
      engine.deleteModule(mod.id);
      vibrate([12, 24, 12]);
      showToast(`${mod.name} removido`);
      router.closeModuleDetail();
    }
  });

  btnAddLesson?.addEventListener('click', () => {
    if (!engine.state.currentModuleId) return;
    vibrate(10);
    onAddLesson?.(engine.state.currentModuleId);
  });

  for (const btn of filterBtns) {
    btn.addEventListener('click', () => {
      const filter = btn.dataset.lessonFilter || 'all';
      if (isReordering && filter !== 'all') {
        isReordering = false;
      }
      engine.state.moduleLessonFilter = filter;
      vibrate(6);
      render();
    });
  }

  function attachVerticalDragReorder(cardEl, moduleId) {
    let draggedRow = null;
    let pointerId = null;
    let startY = 0;
    let moved = false;

    function refreshLiveNumbers() {
      const rows = Array.from(cardEl.querySelectorAll('.lesson-row'));
      rows.forEach((row, idx) => {
        const numEl = row.querySelector('.lesson-num');
        if (numEl) numEl.textContent = String(idx + 1).padStart(2, '0');
        const upBtn = row.querySelector('[data-move-dir="-1"]');
        const downBtn = row.querySelector('[data-move-dir="1"]');
        if (upBtn) upBtn.disabled = idx === 0;
        if (downBtn) downBtn.disabled = idx === rows.length - 1;
      });
    }

    function onPointerMove(e) {
      if (!draggedRow || e.pointerId !== pointerId) return;
      const dy = e.clientY - startY;
      if (Math.abs(dy) > 3) moved = true;
      draggedRow.style.transform = `translate3d(0, ${dy}px, 0)`;

      const rect = draggedRow.getBoundingClientRect();
      const centerY = rect.top + rect.height / 2;

      const prev = draggedRow.previousElementSibling;
      if (prev && prev.classList.contains('lesson-row')) {
        const prevRect = prev.getBoundingClientRect();
        if (centerY < prevRect.top + prevRect.height / 2) {
          cardEl.insertBefore(draggedRow, prev);
          startY -= prevRect.height;
          draggedRow.style.transform = `translate3d(0, ${e.clientY - startY}px, 0)`;
          vibrate(6);
          refreshLiveNumbers();
          return;
        }
      }

      const next = draggedRow.nextElementSibling;
      if (next && next.classList.contains('lesson-row')) {
        const nextRect = next.getBoundingClientRect();
        if (centerY > nextRect.top + nextRect.height / 2) {
          cardEl.insertBefore(next, draggedRow);
          startY += nextRect.height;
          draggedRow.style.transform = `translate3d(0, ${e.clientY - startY}px, 0)`;
          vibrate(6);
          refreshLiveNumbers();
        }
      }
    }

    function finishDrag(e) {
      if (!draggedRow || (e && e.pointerId !== pointerId)) return;
      const row = draggedRow;
      row.classList.remove('is-dragging');
      row.style.transform = '';
      try {
        row.releasePointerCapture(pointerId);
      } catch {
        // Ignore if pointer capture already released
      }

      draggedRow = null;
      pointerId = null;

      if (moved) {
        const orderedIds = Array.from(cardEl.querySelectorAll('.lesson-row')).map(
          (r) => r.dataset.lessonId
        );
        const res = engine.reorderModuleLessons(moduleId, orderedIds);
        if (res) {
          showToast({ message: 'Ordem das aulas atualizada', undoFn: res.undo });
        }
      }
    }

    cardEl.addEventListener('pointerdown', (e) => {
      if (!isReordering) return;
      if (e.target.closest('button')) return;
      const row = e.target.closest('.lesson-row');
      if (!row) return;

      e.preventDefault();
      draggedRow = row;
      pointerId = e.pointerId;
      startY = e.clientY;
      moved = false;
      row.classList.add('is-dragging');
      vibrate(8);
      try {
        row.setPointerCapture(pointerId);
      } catch {
        // Ignore capture failure on synthetic events
      }
    });

    cardEl.addEventListener('pointermove', onPointerMove);
    cardEl.addEventListener('pointerup', finishDrag);
    cardEl.addEventListener('pointercancel', finishDrag);
  }

  function render() {
    const mod = engine.getModule(engine.state.currentModuleId);
    if (!mod) return;

    const colorObj = getColorConfig(mod.colorKey);
    const allLessons = engine.state.lessons
      .filter((l) => l.moduleId === mod.id)
      .sort((a, b) => (a.number || 0) - (b.number || 0) || (a.createdAt || 0) - (b.createdAt || 0));

    if (allLessons.length < 2 && isReordering) {
      isReordering = false;
    }

    const studiedCount = allLessons.filter((l) => l.isStudied).length;
    const pendingCount = allLessons.length - studiedCount;
    const ratio = allLessons.length > 0 ? studiedCount / allLessons.length : 0;
    const pct = Math.round(ratio * 100);

    if (nameEl) nameEl.textContent = mod.name;
    if (summaryEl) {
      summaryEl.textContent =
        allLessons.length === 0
          ? 'Nenhuma aula cadastrada ainda'
          : pendingCount > 0
            ? `${studiedCount} de ${allLessons.length} estudadas · faltam ${pendingCount}`
            : `${studiedCount} de ${allLessons.length} estudadas · módulo em dia`;
    }

    if (ringHost) {
      clearChildren(ringHost);
      ringHost.appendChild(
        createProgressRingNode({
          ratio,
          size: 62,
          strokeWidth: 5.5,
          color: colorObj.ring || colorObj.hex,
          label: `${pct}%`
        })
      );
    }

    if (filterAllCount) filterAllCount.textContent = String(allLessons.length);
    if (filterPendingCount) filterPendingCount.textContent = String(pendingCount);
    if (filterStudiedCount) filterStudiedCount.textContent = String(studiedCount);

    for (const btn of filterBtns) {
      btn.classList.toggle('is-active', btn.dataset.lessonFilter === engine.state.moduleLessonFilter);
    }

    if (btnToggleReorder) {
      btnToggleReorder.hidden = allLessons.length < 2;
      btnToggleReorder.classList.toggle('is-active', isReordering);
      btnToggleReorder.setAttribute('aria-pressed', String(isReordering));
    }
    if (reorderLabelEl) {
      reorderLabelEl.textContent = isReordering ? 'Concluir' : 'Ordem';
    }
    if (reorderBannerEl) {
      reorderBannerEl.hidden = !isReordering;
    }

    if (!listEl) return;
    clearChildren(listEl);

    const activeFilter = isReordering ? 'all' : engine.state.moduleLessonFilter;
    const filtered = allLessons.filter((l) => {
      if (activeFilter === 'pending') return !l.isStudied;
      if (activeFilter === 'studied') return l.isStudied;
      return true;
    });

    if (filtered.length === 0) {
      listEl.appendChild(
        el(
          'div',
          { className: 'surf empty-card' },
          el('h3', {
            className: 'empty-title',
            textContent: allLessons.length === 0 ? 'Nenhuma aula ainda' : 'Nada neste filtro'
          }),
          el('p', {
            className: 'empty-copy',
            textContent:
              allLessons.length === 0
                ? 'Toque no botão + para cadastrar suas primeiras aulas em sequência.'
                : 'Altere o filtro acima para ver todas as aulas deste módulo.'
          })
        )
      );
      return;
    }

    const card = el('div', {
      className: `surf group-card lessons-list ${isReordering ? 'is-reordering' : ''}`.trim()
    });

    filtered.forEach((lesson, idx) => {
      const numText = String(lesson.number || idx + 1).padStart(2, '0');

      if (isReordering) {
        const upBtn = el('button', {
          type: 'button',
          className: 'order-step-btn',
          disabled: idx === 0,
          dataset: { moveDir: '-1' },
          'aria-label': `Subir aula ${lesson.title}`,
          innerHTML: UI_ICONS.arrowUp,
          onClick: (e) => {
            e.stopPropagation();
            vibrate(8);
            const res = engine.moveLessonOrder(lesson.id, -1);
            if (res) showToast({ message: 'Posição atualizada', undoFn: res.undo });
          }
        });

        const downBtn = el('button', {
          type: 'button',
          className: 'order-step-btn',
          disabled: idx === filtered.length - 1,
          dataset: { moveDir: '1' },
          'aria-label': `Descer aula ${lesson.title}`,
          innerHTML: UI_ICONS.arrowDown,
          onClick: (e) => {
            e.stopPropagation();
            vibrate(8);
            const res = engine.moveLessonOrder(lesson.id, 1);
            if (res) showToast({ message: 'Posição atualizada', undoFn: res.undo });
          }
        });

        card.appendChild(
          el(
            'div',
            { className: 'lesson-row', dataset: { lessonId: lesson.id } },
            el('span', { className: 'drag-grip', innerHTML: UI_ICONS.grip, 'aria-hidden': 'true' }),
            el('span', { className: 'lesson-num tabular-nums', textContent: numText }),
            el(
              'div',
              { className: 'lesson-main' },
              el('span', { className: 'lesson-title', textContent: lesson.title })
            ),
            el('div', { className: 'lesson-row-actions' }, upBtn, downBtn)
          )
        );
        return;
      }

      const checkBtn = el('button', {
        type: 'button',
        className: `circle-check ${lesson.isStudied ? 'is-done' : ''}`.trim(),
        style: `--h: ${colorObj.hue};`,
        'aria-label': lesson.isStudied
          ? `Desmarcar ${lesson.title} como estudada`
          : `Marcar ${lesson.title} como estudada`,
        innerHTML: UI_ICONS.check,
        onClick: (e) => {
          e.stopPropagation();
          vibrate(12);
          const res = engine.toggleLessonStudied(lesson.id);
          if (!res) return;
          showToast({
            message: res.isStudied
              ? `Estudada · revisões D+1, D+7 e D+30 agendadas`
              : `“${lesson.title}” voltou para a estudar`,
            undoFn: res.undo
          });
        }
      });

      const metaItems = [];
      if (lesson.notes && lesson.notes.trim()) {
        metaItems.push('Com anotações');
      }
      if (lesson.isStudied && lesson.reviews) {
        const doneCount = ['d1', 'd7', 'd30'].filter((k) => lesson.reviews[k]?.done).length;
        metaItems.push(`Revisões ${doneCount}/3`);
      }

      card.appendChild(
        el(
          'div',
          { className: 'lesson-row', dataset: { lessonId: lesson.id } },
          el('span', { className: 'lesson-num tabular-nums', textContent: numText }),
          checkBtn,
          el(
            'div',
            { className: 'lesson-main' },
            el('button', {
              type: 'button',
              className: `card-open-trigger lesson-title ${lesson.isStudied ? 'is-studied' : ''}`.trim(),
              textContent: lesson.title,
              onClick: () => {
                vibrate(6);
                onViewLesson?.(lesson.id);
              }
            }),
            metaItems.length > 0
              ? el('div', { className: 'lesson-sub-meta', textContent: metaItems.join(' · ') })
              : null
          ),
          el('span', {
            className: 'chev-muted icon-sm',
            innerHTML: UI_ICONS.chevronRight,
            'aria-hidden': 'true'
          })
        )
      );
    });

    if (isReordering) {
      attachVerticalDragReorder(card, mod.id);
    }

    listEl.appendChild(card);
  }

  return {
    render,
    exitReorderMode() {
      isReordering = false;
    }
  };
}
