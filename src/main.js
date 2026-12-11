import '@fontsource/roboto/latin-300.css';
import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-700.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/motion.css';

import { createLocalStorageAdapter } from './domain/storage-adapter.js';
import { createStudyEngine } from './domain/study-engine.js';
import { initToastListeners, vibrate } from './ui/feedback.js';
import { attachMasterDetailSwipeBack, attachTabSwipe } from './ui/gestures.js';
import { createRouter } from './ui/router.js';
import { createPwaUpdater } from './pwa/updater.js';

import { createHeaderNav } from './ui/views/header-nav.js';
import { createModulesView } from './ui/views/modules-view.js';
import { createModuleDetailView } from './ui/views/module-detail-view.js';
import { createStudyView } from './ui/views/study-view.js';
import { createGradesView } from './ui/views/grades-view.js';
import { createLessonSheet } from './ui/views/lesson-sheet.js';
import { createLessonViewer } from './ui/views/lesson-viewer.js';
import { createModuleModal } from './ui/views/module-modal.js';
import { createGradeSheet } from './ui/views/grade-sheet.js';
import { createSearchModal } from './ui/views/search-modal.js';
import { createSettingsModal } from './ui/views/settings-modal.js';

function bootstrap() {
  initToastListeners();

  const storageAdapter = createLocalStorageAdapter();
  const engine = createStudyEngine({ storageAdapter });
  const updater = createPwaUpdater();

  let headerNav = null;
  let modulesView = null;
  let moduleDetailView = null;
  let studyView = null;
  let gradesView = null;
  let lessonViewer = null;
  let moduleModal = null;
  let lessonSheet = null;
  let gradeSheet = null;
  let searchModal = null;
  let settingsModal = null;

  function renderAll() {
    modulesView?.render();
    if (engine.state.currentModuleId) {
      moduleDetailView?.render();
    }
    studyView?.render();
    gradesView?.render();
    lessonViewer?.render();
  }

  const router = createRouter({
    engine,
    renderAll,
    syncHeaderAndNav: () => headerNav?.sync(),
    onDetailShown: () => {
      moduleDetailView?.exitReorderMode();
      moduleDetailView?.render();
    },
    onStudyPaneShown: () => {}
  });

  moduleModal = createModuleModal({ engine, router });
  lessonSheet = createLessonSheet({ engine, router });
  gradeSheet = createGradeSheet({ engine, router });

  lessonViewer = createLessonViewer({
    engine,
    router,
    onEditLesson: (lessonId) => lessonSheet.openEdit(lessonId)
  });

  searchModal = createSearchModal({
    engine,
    router,
    onOpenModuleDetail: (moduleId) => router.openModuleDetail(moduleId),
    onViewLesson: (lessonId) => lessonViewer.open(lessonId)
  });

  settingsModal = createSettingsModal({
    engine,
    router,
    updater
  });

  headerNav = createHeaderNav({
    engine,
    router,
    onOpenSearch: () => searchModal.open(),
    onOpenSettings: () => settingsModal.open(),
    onOpenQuickLesson: (preferredModId) => lessonSheet.openCreate(preferredModId)
  });

  modulesView = createModulesView({
    engine,
    onOpenModuleDetail: (moduleId) => router.openModuleDetail(moduleId),
    onOpenCreateModule: (editId) => moduleModal.open(editId)
  });

  moduleDetailView = createModuleDetailView({
    engine,
    router,
    onEditModule: (moduleId) => moduleModal.open(moduleId),
    onAddLesson: (moduleId) => lessonSheet.openCreate(moduleId),
    onViewLesson: (lessonId) => lessonViewer.open(lessonId)
  });

  studyView = createStudyView({
    engine,
    onViewLesson: (lessonId) => lessonViewer.open(lessonId)
  });

  gradesView = createGradesView({
    engine,
    onOpenModuleGrades: (moduleId, opts) => gradeSheet.open(moduleId, opts),
    onOpenCreateModule: () => moduleModal.open(null)
  });

  engine.subscribe((_, change) => {
    if (change?.scope === 'theme') {
      headerNav.sync();
      return;
    }
    if (change?.scope === 'grades-silent') {
      gradesView?.render();
      headerNav.sync();
      return;
    }
    renderAll();
    headerNav.sync();
  });

  // Left-edge swipe-back on module detail (disabled while reordering so drag handle never conflicts)
  attachMasterDetailSwipeBack({
    pane: document.getElementById('tab-modulo-detail'),
    shouldIgnoreStart: () => moduleDetailView.isReordering(),
    onCommitBack: () => {
      moduleDetailView.exitReorderMode();
      router.closeModuleDetail({ skipTransition: true });
    }
  });

  // Horizontal swipe navigation between Módulos <-> Agenda <-> Notas
  attachTabSwipe({
    container: document.getElementById('main-content'),
    shouldIgnoreStart: () => router.isOverlayOpen() || Boolean(engine.state.currentModuleId),
    getAdjacentTab: (delta) => router.getAdjacentTab(delta),
    getActivePane: () => router.getActiveTabPane(),
    onCommitTab: (targetTabId, direction) => {
      vibrate(6);
      router.switchTab(targetTabId, { direction });
    }
  });

  router.initHistoryListener();
  renderAll();
  headerNav.sync();
  updater.init();
}

bootstrap();
