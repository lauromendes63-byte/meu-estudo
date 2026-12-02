import { clearChildren, createSquircleNode, el } from '../dom.js';
import { buildNotesFragment } from '../../domain/notes-parser.js';
import { formatDateDisplay } from '../../domain/dates.js';
import { getMedicalIconSvg } from '../../icons/medical-icons.js';
import { getColorConfig } from '../../icons/palette.js';
import { askConfirmation, wireDialogBackdropDismiss } from '../overlays.js';
import { attachSheetDrag } from '../gestures.js';
import { showToast, vibrate } from '../feedback.js';

export function createLessonViewer({ engine, router, onEditLesson }) {
  const dlg = document.getElementById('modal-lesson-view');
  const dragSurface = dlg?.querySelector('.dialog-card');
  const dragHandle = dlg?.querySelector('[data-dialog-drag]');
  const btnClose = document.getElementById('btn-close-lesson-view');

  const squircleHost = document.getElementById('view-lesson-squircle');
  const kickerEl = document.getElementById('view-lesson-kicker');
  const titleEl = document.getElementById('view-lesson-title');
  const badgesEl = document.getElementById('view-lesson-badges');
  const reviewsEl = document.getElementById('view-lesson-reviews');
  const notesEl = document.getElementById('view-lesson-notes');

  const btnToggleStudied = document.getElementById('btn-view-toggle-studied');
  const btnEdit = document.getElementById('btn-view-edit-lesson');
  const btnDelete = document.getElementById('btn-view-delete-lesson');

  let currentLessonId = null;

  async function close() {
    currentLessonId = null;
    await router.closeDialogOverlay(dlg);
  }

  wireDialogBackdropDismiss(dlg, close);
  btnClose?.addEventListener('click', close);
  attachSheetDrag({ surface: dragSurface, handle: dragHandle, onDismiss: close });

  btnEdit?.addEventListener('click', async () => {
    const id = currentLessonId;
    if (!id) return;
    await close();
    onEditLesson?.(id);
  });

  btnDelete?.addEventListener('click', async () => {
    const lesson = engine.getLesson(currentLessonId);
    if (!lesson) return;
    const ok = await askConfirmation({
      title: 'Excluir aula?',
      message: `Remover “${lesson.title}” e suas anotações?`,
      confirmLabel: 'Excluir',
      danger: true
    });
    if (ok) {
      const res = engine.deleteLesson(lesson.id);
      vibrate([10, 20, 10]);
      showToast({ message: `“${lesson.title}” removida`, undoFn: res?.undo });
      await close();
    }
  });

  btnToggleStudied?.addEventListener('click', () => {
    const lesson = engine.getLesson(currentLessonId);
    if (!lesson) return;
    vibrate(12);
    const res = engine.toggleLessonStudied(lesson.id);
    if (res) {
      showToast({
        message: res.isStudied
          ? 'Estudada · revisões D+1, D+7 e D+30 criadas'
          : 'Aula voltou para a estudar',
        undoFn: res.undo
      });
    }
    render();
  });

  function render() {
    const lesson = engine.getLesson(currentLessonId);
    if (!lesson) return;

    const mod = engine.getModule(lesson.moduleId);
    const colorObj = getColorConfig(mod?.colorKey);

    if (squircleHost) {
      clearChildren(squircleHost);
      squircleHost.appendChild(
        createSquircleNode(getMedicalIconSvg(mod?.iconKey || 'heart'), colorObj, 'module-squircle--sm')
      );
    }

    if (kickerEl) {
      kickerEl.textContent = `${mod ? mod.name : 'Módulo'} · Aula ${String(lesson.number || 1).padStart(2, '0')}`;
    }
    if (titleEl) titleEl.textContent = lesson.title;

    if (badgesEl) {
      clearChildren(badgesEl);
      badgesEl.appendChild(
        el('span', {
          className: lesson.isStudied ? 'pill-ok' : 'pill-warn',
          textContent: lesson.isStudied ? 'Estudada' : 'A estudar'
        })
      );
      if (lesson.examId) {
        const ex = engine.getExam(lesson.examId);
        if (ex) {
          badgesEl.appendChild(el('span', { className: 'pill-neutral', textContent: `Prova: ${ex.name}` }));
        }
      }
    }

    if (btnToggleStudied) {
      btnToggleStudied.textContent = lesson.isStudied ? 'Voltar para a estudar' : 'Marcar como estudada';
    }

    if (reviewsEl) {
      clearChildren(reviewsEl);
      if (lesson.isStudied && lesson.reviews) {
        const stages = [
          { key: 'd1', label: 'D+1' },
          { key: 'd7', label: 'D+7' },
          { key: 'd30', label: 'D+30' }
        ];
        const grid = el('div', { className: 'viewer-stages-grid' });
        for (const st of stages) {
          const rev = lesson.reviews[st.key];
          if (!rev) continue;
          const btn = el(
            'button',
            {
              type: 'button',
              className: `viewer-stage-btn ${rev.done ? 'is-done' : ''}`.trim(),
              onClick: () => {
                vibrate(10);
                if (rev.done) {
                  engine.toggleReviewStage(lesson.id, st.key);
                  showToast(`Revisão ${st.label} reaberta`);
                } else {
                  const res = engine.completeReview(lesson.id, st.key);
                  if (res) {
                    showToast({ message: `Revisão ${st.label} concluída`, undoFn: res.undo });
                  }
                }
                render();
              }
            },
            el('strong', { textContent: rev.done ? `${st.label} ✓` : st.label }),
            el('span', {
              className: 'tabular-nums',
              textContent: rev.done ? 'Concluída' : formatDateDisplay(rev.dueDate)
            })
          );
          grid.appendChild(btn);
        }
        reviewsEl.appendChild(grid);
      }
    }

    if (notesEl) {
      clearChildren(notesEl);
      if (lesson.notes && lesson.notes.trim()) {
        notesEl.appendChild(buildNotesFragment(document, lesson.notes));
      } else {
        notesEl.appendChild(
          el('p', {
            style: 'font-size: 0.86rem; color: var(--ink-muted); padding: 8px 0;',
            textContent: 'Sem anotações ainda. Toque em Editar para adicionar pontos-chave clínicos.'
          })
        );
      }
    }
  }

  function open(lessonId) {
    if (!engine.getLesson(lessonId)) return;
    currentLessonId = lessonId;
    render();
    router.openDialogOverlay(dlg);
  }

  return { open, render };
}
