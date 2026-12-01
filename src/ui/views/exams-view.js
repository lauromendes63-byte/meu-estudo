import { clearChildren, createProgressRingNode, el } from '../dom.js';
import { daysDiff, getDayParts } from '../../domain/dates.js';
import { getColorConfig } from '../../icons/palette.js';
import { UI_ICONS } from '../../icons/medical-icons.js';
import { askConfirmation } from '../overlays.js';
import { showToast, vibrate } from '../feedback.js';

export function createExamsView({
  engine,
  onOpenCreateExam,
  onOpenEditExam,
  onOpenModuleDetail
}) {
  const listEl = document.getElementById('exams-list');
  const btnCreate = document.getElementById('btn-open-create-exam');

  const expandedExams = new Set();
  let initializedFirstExpand = false;

  btnCreate?.addEventListener('click', () => {
    vibrate(8);
    if (engine.state.modules.length === 0) {
      showToast({ message: 'Crie pelo menos um módulo antes de cadastrar uma prova.', isError: true });
      return;
    }
    onOpenCreateExam?.(null);
  });

  function resolveExamLessons(exam) {
    const modIds = engine.getExamModuleIds(exam);
    const explicitIds = Array.isArray(exam.lessonIds) ? exam.lessonIds : [];
    const lessons =
      explicitIds.length > 0
        ? explicitIds.map((id) => engine.getLesson(id)).filter(Boolean)
        : engine.state.lessons.filter((l) => modIds.includes(l.moduleId));

    return lessons.sort(
      (a, b) => (a.number || 0) - (b.number || 0) || (a.createdAt || 0) - (b.createdAt || 0)
    );
  }

  function renderModulePills(modIds) {
    const wrap = el('div', { className: 'mod-pills' });
    for (const mid of modIds) {
      const mod = engine.getModule(mid);
      if (!mod) continue;
      const colorObj = getColorConfig(mod.colorKey);
      wrap.appendChild(
        el(
          'button',
          {
            type: 'button',
            className: 'mod-pill',
            style: `--h: ${colorObj.hue};`,
            onClick: () => {
              vibrate(6);
              onOpenModuleDetail?.(mod.id);
            }
          },
          el('span', { className: 'mod-pill-dot', 'aria-hidden': 'true' }),
          mod.name
        )
      );
    }
    return wrap;
  }

  function renderChecklist(exam, lessons, modIds) {
    if (!expandedExams.has(exam.id)) return null;
    if (lessons.length === 0) {
      return el(
        'div',
        { className: 'exam-checklist' },
        el('div', {
          style: 'font-size: 0.82rem; color: var(--ink-muted); padding: 4px 0;',
          textContent: 'Nenhuma aula vinculada ainda. Edite a prova para selecionar aulas.'
        })
      );
    }

    const showModTag = modIds.length > 1;
    const wrap = el('div', { className: 'exam-checklist' });

    for (const lesson of lessons) {
      const mod = engine.getModule(lesson.moduleId);
      const row = el(
        'button',
        {
          type: 'button',
          className: 'ec-row',
          onClick: () => {
            vibrate(10);
            const res = engine.toggleLessonStudied(lesson.id);
            if (!res) return;
            showToast({
              message: res.isStudied
                ? `“${lesson.title}” marcada como estudada`
                : `“${lesson.title}” voltou para a estudar`,
              undoFn: res.undo
            });
          }
        },
        el('span', {
          className: `ec-box ${lesson.isStudied ? 'is-done' : ''}`.trim(),
          innerHTML: UI_ICONS.check
        }),
        el('span', {
          className: `ec-title ${lesson.isStudied ? 'is-done' : ''}`.trim(),
          textContent: lesson.title
        }),
        showModTag && mod ? el('span', { className: 'ec-mod-tag', textContent: mod.name }) : null
      );
      wrap.appendChild(row);
    }

    return wrap;
  }

  function renderActionIcons(exam) {
    return el(
      'div',
      { className: 'exam-icon-actions' },
      el('button', {
        type: 'button',
        className: 'icon-btn-xs',
        'aria-label': `Editar prova ${exam.name}`,
        title: 'Editar prova',
        innerHTML: UI_ICONS.edit,
        onClick: () => {
          vibrate(8);
          onOpenEditExam?.(exam.id);
        }
      }),
      el('button', {
        type: 'button',
        className: 'icon-btn-xs is-danger',
        'aria-label': `Excluir prova ${exam.name}`,
        title: 'Excluir prova',
        innerHTML: UI_ICONS.trash,
        onClick: async () => {
          const ok = await askConfirmation({
            title: 'Excluir prova?',
            message: `Remover “${exam.name}” do calendário? Suas aulas continuam salvas normalmente.`,
            confirmLabel: 'Excluir',
            danger: true
          });
          if (ok) {
            engine.deleteExam(exam.id);
            vibrate(12);
            showToast('Prova removida');
          }
        }
      })
    );
  }

  function renderHeroExam(exam, todayStr) {
    const diff = daysDiff(exam.date, todayStr);
    const modIds = engine.getExamModuleIds(exam);
    const lessons = resolveExamLessons(exam);
    const ready = lessons.filter((l) => l.isStudied).length;
    const total = lessons.length;
    const ratio = total > 0 ? ready / total : 0;
    const pct = Math.round(ratio * 100);
    const parts = getDayParts(exam.date);

    let badgeText = '';
    let badgeClass = 'countdown-pill';
    if (diff < 0) {
      badgeText = 'Realizada';
      badgeClass += ' is-past';
    } else if (diff === 0) {
      badgeText = 'Hoje';
    } else if (diff === 1) {
      badgeText = 'Amanhã';
    } else {
      badgeText = `Em ${diff} dias`;
      if (diff > 5) badgeClass += ' is-calm';
    }

    const isOpen = expandedExams.has(exam.id);
    const subText =
      total === 0
        ? 'Nenhuma aula vinculada'
        : ready === total
          ? `${ready} de ${total} aulas prontas · tudo pronto`
          : `${ready} de ${total} aulas prontas · faltam ${total - ready}`;

    const hero = el(
      'article',
      { className: 'exam-hero' },
      el(
        'div',
        { className: 'exam-hero-top' },
        el('span', { className: badgeClass }, el('span', { className: 'countdown-dot', 'aria-hidden': 'true' }), badgeText),
        el('span', { className: 'exam-date-label', textContent: parts.mediumLabel })
      ),
      el(
        'div',
        { className: 'exam-hero-body' },
        el(
          'div',
          { className: 'exam-hero-left' },
          el('h2', { className: 'exam-hero-name', textContent: exam.name }),
          el('div', { className: 'exam-hero-sub tabular-nums', textContent: subText }),
          renderModulePills(modIds)
        ),
        createProgressRingNode({
          ratio,
          size: 70,
          strokeWidth: 6,
          color: 'var(--acc)',
          label: `${pct}%`,
          className: 'ring-box--lg'
        })
      ),
      el(
        'div',
        { className: 'exam-foot-actions' },
        renderActionIcons(exam),
        el(
          'button',
          {
            type: 'button',
            className: `expand-btn ${isOpen ? 'is-open' : ''}`.trim(),
            onClick: () => {
              vibrate(6);
              if (isOpen) expandedExams.delete(exam.id);
              else expandedExams.add(exam.id);
              render();
            }
          },
          el('span', { textContent: isOpen ? 'Ocultar aulas' : 'Ver aulas da prova' }),
          el('span', { innerHTML: UI_ICONS.chevronDown, 'aria-hidden': 'true' })
        )
      ),
      renderChecklist(exam, lessons, modIds)
    );

    return hero;
  }

  function renderCompactExam(exam, todayStr) {
    const diff = daysDiff(exam.date, todayStr);
    const modIds = engine.getExamModuleIds(exam);
    const lessons = resolveExamLessons(exam);
    const ready = lessons.filter((l) => l.isStudied).length;
    const total = lessons.length;
    const pct = total > 0 ? Math.round((ready / total) * 100) : 0;
    const parts = getDayParts(exam.date);
    const isOpen = expandedExams.has(exam.id);

    const daysNode =
      diff < 0
        ? el('div', { className: 'exam-days' }, el('span', { textContent: 'Realizada' }))
        : diff === 0
          ? el('div', { className: 'exam-days' }, el('strong', { textContent: 'Hoje' }))
          : el(
              'div',
              { className: 'exam-days' },
              el('strong', { className: 'tabular-nums', textContent: String(diff) }),
              el('span', { textContent: diff === 1 ? 'dia' : 'dias' })
            );

    return el(
      'article',
      { className: 'surf exam-card' },
      el(
        'div',
        { className: 'exam-card-head' },
        el(
          'div',
          { style: 'flex: 1; min-width: 0;' },
          el('h3', { className: 'exam-card-title', textContent: exam.name }),
          renderModulePills(modIds)
        ),
        daysNode
      ),
      el(
        'div',
        { className: 'pbar', 'aria-hidden': 'true' },
        el('div', { className: 'pbar-fill', style: `width: ${pct}%;` })
      ),
      el(
        'div',
        { className: 'exam-foot' },
        el('span', {
          className: 'tabular-nums',
          textContent: `${ready} de ${total} aulas prontas · ${parts.shortLabel}`
        }),
        el(
          'div',
          { style: 'display: inline-flex; align-items: center; gap: 6px;' },
          renderActionIcons(exam),
          el(
            'button',
            {
              type: 'button',
              className: `expand-btn ${isOpen ? 'is-open' : ''}`.trim(),
              onClick: () => {
                vibrate(6);
                if (isOpen) expandedExams.delete(exam.id);
                else expandedExams.add(exam.id);
                render();
              }
            },
            el('span', { textContent: isOpen ? 'Ocultar' : 'Aulas' }),
            el('span', { innerHTML: UI_ICONS.chevronDown, 'aria-hidden': 'true' })
          )
        )
      ),
      renderChecklist(exam, lessons, modIds)
    );
  }

  function render() {
    if (!listEl) return;
    clearChildren(listEl);

    const todayStr = engine.getTodayStr();
    const allExams = [...engine.state.exams].sort((a, b) => a.date.localeCompare(b.date));

    if (allExams.length === 0) {
      listEl.appendChild(
        el(
          'div',
          { className: 'surf empty-card', style: 'margin-top: 8px;' },
          el('div', { className: 'empty-icon-box', innerHTML: UI_ICONS.flag, 'aria-hidden': 'true' }),
          el('h3', { className: 'empty-title', textContent: 'Calendário de provas' }),
          el('p', {
            className: 'empty-copy',
            textContent:
              'Cadastre avaliações com um ou vários módulos e acompanhe quantas aulas já estão prontas.'
          })
        )
      );
      return;
    }

    const upcoming = allExams.filter((e) => daysDiff(e.date, todayStr) >= 0);
    const past = allExams.filter((e) => daysDiff(e.date, todayStr) < 0).reverse();

    if (upcoming.length > 0) {
      if (!initializedFirstExpand) {
        expandedExams.add(upcoming[0].id);
        initializedFirstExpand = true;
      }
      listEl.appendChild(renderHeroExam(upcoming[0], todayStr));

      const rest = upcoming.slice(1);
      if (rest.length > 0) {
        listEl.appendChild(
          el(
            'div',
            { className: 'section-label-row' },
            el('span', { textContent: 'Próximas provas' }),
            el('span', { className: 'tabular-nums', textContent: String(rest.length) })
          )
        );
        for (const exam of rest) {
          listEl.appendChild(renderCompactExam(exam, todayStr));
        }
      }
    }

    if (past.length > 0) {
      listEl.appendChild(
        el(
          'div',
          { className: 'section-label-row' },
          el('span', { textContent: 'Provas anteriores' }),
          el('span', { className: 'tabular-nums', textContent: String(past.length) })
        )
      );
      for (const exam of past) {
        listEl.appendChild(renderCompactExam(exam, todayStr));
      }
    }
  }

  return { render };
}
