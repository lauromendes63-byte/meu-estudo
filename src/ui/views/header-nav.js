import { APP_CREST_SVG, UI_ICONS } from '../../icons/medical-icons.js';
import { formatHeaderDate } from '../../domain/dates.js';
import { computeSemesterSummary, formatGrade } from '../../domain/grades-engine.js';
import { vibrate } from '../feedback.js';

export function createHeaderNav({
  engine,
  router,
  onOpenSearch,
  onOpenSettings,
  onOpenQuickLesson
}) {
  const appHeader = document.getElementById('app-header');
  const kickerEl = document.getElementById('header-kicker');
  const titleEl = document.getElementById('header-title');
  const btnTheme = document.getElementById('btn-toggle-theme');
  const btnSearch = document.getElementById('btn-open-search');
  const btnSettings = document.getElementById('btn-open-settings');
  const fabAdd = document.getElementById('fab-quick-add');
  const btnDeskAdd = document.getElementById('btn-desk-quick-add');
  const deskStatusEl = document.getElementById('nav-desk-status');
  const revDotEl = document.getElementById('nav-rev-dot');
  const notasBadgeEl = document.getElementById('nav-notas-badge');
  const metaThemeColor = document.getElementById('meta-theme-color');

  // Inject crisp SVG icons once
  const inject = (id, svg) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = svg;
  };

  inject('btn-open-search', UI_ICONS.search);
  inject('btn-open-settings', UI_ICONS.settings);
  inject('fab-quick-add', UI_ICONS.plus);
  inject('desk-add-icon', UI_ICONS.plus);
  inject('nav-brand-crest', APP_CREST_SVG);
  inject('nav-icon-modulos', UI_ICONS.grid);
  inject('nav-icon-estudo', UI_ICONS.calendar);
  inject('nav-icon-notas', UI_ICONS.clipboardCheck);

  btnSearch?.addEventListener('click', () => {
    vibrate(8);
    onOpenSearch?.();
  });

  btnSettings?.addEventListener('click', () => {
    vibrate(8);
    onOpenSettings?.();
  });

  btnTheme?.addEventListener('click', () => {
    vibrate(8);
    engine.toggleTheme();
  });

  const handleQuickAdd = () => {
    vibrate(10);
    const preferredModId = engine.state.currentModuleId || null;
    onOpenQuickLesson?.(preferredModId);
  };

  fabAdd?.addEventListener('click', handleQuickAdd);
  btnDeskAdd?.addEventListener('click', handleQuickAdd);

  for (const btn of document.querySelectorAll('#app-dock .nav-btn[data-tab]')) {
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.tab;
      if (!targetTab) return;
      vibrate(8);
      router.switchTab(targetTab);
    });
  }

  for (const btn of document.querySelectorAll('[data-set-theme]')) {
    btn.addEventListener('click', () => {
      const next = btn.dataset.setTheme;
      if (!next) return;
      vibrate(8);
      engine.setTheme(next);
    });
  }

  function applyTheme(theme) {
    const isDark = theme === 'oceano-dark';
    document.documentElement.dataset.theme = isDark ? 'oceano-dark' : 'oceano-light';
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', isDark ? '#071024' : '#EBF1FA');
    }
    if (btnTheme) {
      btnTheme.innerHTML = isDark ? UI_ICONS.sun : UI_ICONS.moon;
      btnTheme.setAttribute(
        'aria-label',
        isDark ? 'Mudar para Oceano Claro' : 'Mudar para Oceano Escuro'
      );
      btnTheme.title = isDark ? 'Oceano Claro' : 'Oceano Escuro';
    }
    for (const el of document.querySelectorAll('[data-set-theme]')) {
      el.classList.toggle('is-active', el.dataset.setTheme === (isDark ? 'oceano-dark' : 'oceano-light'));
    }
  }

  function sync() {
    applyTheme(engine.state.theme);

    const activeTab = engine.state.activeTab;
    const isDetail = Boolean(engine.state.currentModuleId);

    if (appHeader) {
      appHeader.hidden = isDetail;
    }

    if (fabAdd) {
      fabAdd.hidden = !isDetail && activeTab === 'tab-notas';
    }

    const pendingReviews = engine.getPendingReviews().length;
    const unstudiedCount = engine.state.lessons.filter((l) => !l.isStudied).length;
    const gradeSummary = computeSemesterSummary(engine.state.modules);

    if (kickerEl && titleEl) {
      if (activeTab === 'tab-estudo') {
        kickerEl.textContent = formatHeaderDate();
        titleEl.textContent = 'Agenda';
      } else if (activeTab === 'tab-notas') {
        const absLabel =
          gradeSummary.totalAbsences === 1
            ? '1 falta'
            : `${gradeSummary.totalAbsences} faltas`;
        if (gradeSummary.average !== null) {
          kickerEl.textContent = `Média geral ${formatGrade(gradeSummary.average)} · ${absLabel}`;
        } else {
          const modCount = engine.state.modules.length;
          const modLabel = modCount === 1 ? '1 módulo' : `${modCount} módulos`;
          kickerEl.textContent = `${modLabel} · ${absLabel}`;
        }
        titleEl.textContent = 'Notas & Faltas';
      } else {
        const modCount = engine.state.modules.length;
        kickerEl.textContent =
          modCount === 1 ? '1 especialidade' : `${modCount} especialidades`;
        titleEl.textContent = 'Módulos';
      }
    }

    if (deskStatusEl) {
      if (pendingReviews > 0) {
        deskStatusEl.textContent =
          pendingReviews === 1 ? '1 revisão hoje' : `${pendingReviews} revisões hoje`;
      } else if (unstudiedCount > 0) {
        deskStatusEl.textContent =
          unstudiedCount === 1 ? '1 aula a estudar' : `${unstudiedCount} aulas a estudar`;
      } else {
        deskStatusEl.textContent = 'Tudo em dia';
      }
    }

    if (revDotEl) {
      revDotEl.hidden = pendingReviews === 0;
    }

    if (notasBadgeEl) {
      notasBadgeEl.textContent = String(gradeSummary.alertCount);
      notasBadgeEl.hidden = gradeSummary.alertCount === 0;
    }

    const logicalTab = isDetail ? 'tab-modulos' : activeTab;
    for (const btn of document.querySelectorAll('#app-dock .nav-btn[data-tab]')) {
      const isCurrent = btn.dataset.tab === logicalTab;
      btn.classList.toggle('is-active', isCurrent);
      if (isCurrent) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    }
  }

  return { sync, applyTheme };
}
