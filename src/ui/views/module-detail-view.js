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
  const btnUndoReorder = document.getElementById('btn-undo-reorder');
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
  let lastReorderUndo = null;

  function syncUndoBannerBtn() {
    if (btnUndoReorder) {
      btnUndoReorder.hidden = !isReordering || typeof lastReorderUndo !== 'function';
    }
  }

  function setReordering(next) {
    isReordering = Boolean(next);
    if (!isReordering) {
      lastReorderUndo = null;
    } else {
      engine.state.moduleLessonFilter = 'all';
    }
    syncUndoBannerBtn();
    render();
  }

  btnBack?.addEventListener('click', () => {
    isReordering = false;
    lastReorderUndo = null;
    vibrate(8);
    router.closeModuleDetail();
  });

  btnToggleReorder?.addEventListener('click', () => {
    vibrate(8);
    setReordering(!isReordering);
  });

  btnUndoReorder?.addEventListener('click', () => {
    if (typeof lastReorderUndo !== 'function') return;
    const undoFn = lastReorderUndo;
    lastReorderUndo = null;
    vibrate([8, 16, 8]);
    undoFn();
    syncUndoBannerBtn();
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
      lastReorderUndo = null;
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
        lastReorderUndo = null;
      }
      engine.state.moduleLessonFilter = filter;
      vibrate(6);
      render();
    });
  }

  function animateDisplacedRow(row, deltaY) {
    if (!deltaY || typeof row.animate !== 'function') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) return;
    try {
      row.animate(
        [{ transform: `translate3d(0, ${deltaY}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
        { duration: 150, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
      );
    } catch {
      // Ignore unsupported WAAPI environments
    }
  }

  function attachVerticalDragReorder(cardEl, moduleId) {
    const scrollContainer = document.getElementById('main-content');
    let draggedRow = null;
    let activeGrip = null;
    let pointerId = null;
    let startY = 0;
    let lastClientY = 0;
    let initialOrder = [];
    let autoScrollRaf = null;

    function getCurrentIds() {
      return Array.from(cardEl.querySelectorAll('.lesson-row')).map((r) => r.dataset.lessonId);
    }

    function refreshLiveControls() {
      const rows = Array.from(cardEl.querySelectorAll('.lesson-row'));
      rows.forEach((row, idx) => {
        const posSelect = row.querySelector('.order-pos-select');
        if (posSelect) posSelect.value = String(idx + 1);
        const upBtn = row.querySelector('[data-move-dir="-1"]');
        const downBtn = row.querySelector('[data-move-dir="1"]');
        if (upBtn) upBtn.disabled = idx === 0;
        if (downBtn) downBtn.disabled = idx === rows.length - 1;
      });
    }

    function updateDragPosition(clientY) {
      if (!draggedRow) return;
      const dy = clientY - startY;
      draggedRow.style.transform = `translate3d(0, ${dy}px, 0)`;

      const prev = draggedRow.previousElementSibling;
      if (prev && prev.classList.contains('lesson-row')) {
        const prevRect = prev.getBoundingClientRect();
        const threshold = prevRect.top + prevRect.height * 0.56;
        if (clientY < threshold) {
          const oldTop = prevRect.top;
          cardEl.insertBefore(draggedRow, prev);
          const newTop = prev.getBoundingClientRect().top;
          startY -= prevRect.height;
          draggedRow.style.transform = `translate3d(0, ${clientY - startY}px, 0)`;
          animateDisplacedRow(prev, oldTop - newTop);
          vibrate(6);
          refreshLiveControls();
          return;
        }
      }

      const next = draggedRow.nextElementSibling;
      if (next && next.classList.contains('lesson-row')) {
        const nextRect = next.getBoundingClientRect();
        const threshold = nextRect.top + nextRect.height * 0.44;
        if (clientY > threshold) {
          const oldTop = nextRect.top;
          cardEl.insertBefore(next, draggedRow);
          const newTop = next.getBoundingClientRect().top;
          startY += nextRect.height;
          draggedRow.style.transform = `translate3d(0, ${clientY - startY}px, 0)`;
          animateDisplacedRow(next, oldTop - newTop);
          vibrate(6);
          refreshLiveControls();
        }
      }
    }

    function stopAutoScroll() {
      if (autoScrollRaf !== null) {
        cancelAnimationFrame(autoScrollRaf);
        autoScrollRaf = null;
      }
    }

    function runAutoScroll() {
      if (!draggedRow || !scrollContainer) {
        autoScrollRaf = null;
        return;
      }
      const bounds = scrollContainer.getBoundingClientRect();
      const edge = 68;
      let speed = 0;

      if (lastClientY < bounds.top + edge) {
        const ratio = Math.min(1, (bounds.top + edge - lastClientY) / edge);
        speed = -Math.round(4 + ratio * 10);
      } else if (lastClientY > bounds.bottom - edge) {
        const ratio = Math.min(1, (lastClientY - (bounds.bottom - edge)) / edge);
        speed = Math.round(4 + ratio * 10);
      }

      if (speed !== 0) {
        const prevScroll = scrollContainer.scrollTop;
        scrollContainer.scrollTop += speed;
        const actualDelta = scrollContainer.scrollTop - prevScroll;
        if (actualDelta !== 0) {
          startY -= actualDelta;
          updateDragPosition(lastClientY);
        }
      }
      autoScrollRaf = requestAnimationFrame(runAutoScroll);
    }

    function onPointerMove(e) {
      if (!draggedRow || e.pointerId !== pointerId) return;
      e.preventDefault();
      lastClientY = e.clientY;
      updateDragPosition(e.clientY);
    }

    function finishDrag(e) {
      if (!draggedRow || (e && e.pointerId !== undefined && e.pointerId !== pointerId)) return;
      stopAutoScroll();

      const row = draggedRow;
      const grip = activeGrip;
      const capturedId = pointerId;

      row.classList.remove('is-dragging');
      row.style.transform = '';
      cardEl.classList.remove('is-drag-active');

      try {
        if (grip && grip.hasPointerCapture?.(capturedId)) {
          grip.releasePointerCapture(capturedId);
        }
      } catch {
        // Ignore if pointer capture already released
      }

      draggedRow = null;
      activeGrip = null;
      pointerId = null;

      const finalOrder = getCurrentIds();
      const changed =
        finalOrder.length === initialOrder.length &&
        finalOrder.some((id, idx) => id !== initialOrder[idx]);

      if (changed) {
        const res = engine.reorderModuleLessons(moduleId, finalOrder);
        if (res) {
          lastReorderUndo = res.undo;
          syncUndoBannerBtn();
        }
      }
    }

    cardEl.addEventListener('pointerdown', (e) => {
      if (!isReordering) return;
      if (e.button !== undefined && e.button !== 0) return;

      // Arrasto SOMENTE pelo botão dedicado .drag-grip (mantém rolagem da lista 100% livre!)
      const grip = e.target.closest('.drag-grip');
      if (!grip) return;
      const row = grip.closest('.lesson-row');
      if (!row) return;

      e.preventDefault();
      e.stopPropagation();

      draggedRow = row;
      activeGrip = grip;
      pointerId = e.pointerId;
      startY = e.clientY;
      lastClientY = e.clientY;
      initialOrder = getCurrentIds();

      cardEl.classList.add('is-drag-active');
      row.classList.add('is-dragging');
      vibrate(8);

      try {
        grip.setPointerCapture(pointerId);
      } catch {
        // Ignore capture failure on synthetic events
      }

      stopAutoScroll();
      autoScrollRaf = requestAnimationFrame(runAutoScroll);
    });

    cardEl.addEventListener('pointermove', onPointerMove);
    cardEl.addEventListener('pointerup', finishDrag);
    cardEl.addEventListener('pointercancel', finishDrag);
    cardEl.addEventListener('lostpointercapture', finishDrag);
  }

  function render() {
    const mod = engine.getModule(engine.state.currentModuleId);
    if (!mod) return;

    const colorObj = getColorConfig(mod.colorKey);
    const allLessons = engine.getLessonsForModule(mod.id);

    if (allLessons.length < 2 && isReordering) {
      isReordering = false;
      lastReorderUndo = null;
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
    syncUndoBannerBtn();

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
        const gripBtn = el('button', {
          type: 'button',
          className: 'drag-grip',
          'aria-label': `Arrastar aula ${lesson.title}`,
          innerHTML: UI_ICONS.grip
        });

        const posSelect = el('select', {
          className: 'order-pos-select tabular-nums',
          'aria-label': `Posição da aula ${lesson.title}`,
          onChange: (e) => {
            const targetPos = parseInt(e.target.value, 10);
            if (!Number.isFinite(targetPos)) return;
            vibrate(8);
            const res = engine.moveLessonToPosition(lesson.id, targetPos);
            if (res) {
              lastReorderUndo = res.undo;
              syncUndoBannerBtn();
            }
          }
        });
        for (let p = 1; p <= filtered.length; p++) {
          const opt = el('option', {
            value: String(p),
            textContent: String(p).padStart(2, '0')
          });
          if (p === idx + 1) opt.selected = true;
          posSelect.appendChild(opt);
        }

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
            if (res) {
              lastReorderUndo = res.undo;
              syncUndoBannerBtn();
            }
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
            if (res) {
              lastReorderUndo = res.undo;
              syncUndoBannerBtn();
            }
          }
        });

        card.appendChild(
          el(
            'div',
            { className: 'lesson-row lesson-row--reorder', dataset: { lessonId: lesson.id } },
            gripBtn,
            posSelect,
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

      // Modo normal: zona dedicada 48×48px à esquerda para dar check sem errar,
      // área central limpa para abrir detalhes, e botão discreto de excluir aula à direita
      const checkBtn = el(
        'button',
        {
          type: 'button',
          className: 'lesson-check-hit',
          'aria-pressed': String(Boolean(lesson.isStudied)),
          'aria-label': lesson.isStudied
            ? `Desmarcar ${lesson.title} como estudada`
            : `Marcar ${lesson.title} como estudada`,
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
        },
        el('span', {
          className: `circle-check ${lesson.isStudied ? 'is-done' : ''}`.trim(),
          style: `--h: ${colorObj.hue};`,
          innerHTML: UI_ICONS.check,
          'aria-hidden': 'true'
        })
      );

      const metaItems = [];
      if (lesson.notes && lesson.notes.trim()) {
        metaItems.push('Com anotações');
      }
      if (lesson.isStudied && lesson.reviews) {
        const doneCount = ['d1', 'd7', 'd30'].filter((k) => lesson.reviews[k]?.done).length;
        metaItems.push(`Revisões ${doneCount}/3`);
      }

      const openBtn = el(
        'button',
        {
          type: 'button',
          className: 'lesson-open-btn',
          onClick: () => {
            vibrate(6);
            onViewLesson?.(lesson.id);
          }
        },
        el(
          'span',
          { className: 'lesson-open-head' },
          el('span', { className: 'lesson-num tabular-nums', textContent: numText }),
          el('span', {
            className: `lesson-title ${lesson.isStudied ? 'is-studied' : ''}`.trim(),
            textContent: lesson.title
          })
        ),
        metaItems.length > 0
          ? el('span', { className: 'lesson-sub-meta', textContent: metaItems.join(' · ') })
          : null
      );

      const deleteBtn = el('button', {
        type: 'button',
        className: 'lesson-delete-btn',
        'aria-label': `Excluir aula ${lesson.title}`,
        title: 'Excluir aula',
        innerHTML: UI_ICONS.trash,
        onClick: async (e) => {
          e.stopPropagation();
          vibrate(8);
          const ok = await askConfirmation({
            title: 'Excluir aula?',
            message: `Remover “${lesson.title}” deste módulo?`,
            confirmLabel: 'Excluir',
            danger: true
          });
          if (!ok) return;
          const res = engine.deleteLesson(lesson.id);
          if (res) {
            vibrate([10, 20, 10]);
            showToast({ message: `“${lesson.title}” removida`, undoFn: res.undo });
          }
        }
      });

      card.appendChild(
        el(
          'div',
          { className: 'lesson-row', dataset: { lessonId: lesson.id } },
          checkBtn,
          openBtn,
          deleteBtn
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
    isReordering() {
      return isReordering;
    },
    exitReorderMode() {
      isReordering = false;
      lastReorderUndo = null;
      syncUndoBannerBtn();
    }
  };
}
