// 工作台外壳：左侧导航、浅深主题与视图切换（作品库 / 作品详情 / 模型配置）
(function () {
  const q = (s) => document.querySelector(s);
  const THEME_KEY = "jbrs-theme-mode";
  const themeMedia = window.matchMedia("(prefers-color-scheme: dark)");

  const VIEW_META = {
    library: { title: "作品库", sub: "新建作品 · 管理你的剧本项目" },
    detail: { title: "作品详情", sub: "播放器 · 发布设置 · 角色 · 故事板" },
    config: { title: "模型配置", sub: "配置大模型、图片与配音服务" },
  };

  function getThemeMode() {
    try {
      const mode = localStorage.getItem(THEME_KEY);
      return mode === "light" ||
        mode === "dark" ||
        mode === "liuguang" ||
        mode === "system"
        ? mode
        : "light";
    } catch {
      return "light";
    }
  }

  function applyTheme(mode) {
    const dark = mode === "dark" || (mode === "system" && themeMedia.matches);
    document.documentElement.dataset.theme =
      mode === "liuguang" ? "liuguang" : dark ? "dark" : "light";
    document.documentElement.dataset.themeMode = mode;
    document.querySelectorAll(".theme-btn").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.themeMode === mode));
    });
    try {
      localStorage.setItem(THEME_KEY, mode);
    } catch {
      /* 存不了就只在本次会话生效 */
    }
  }

  function createShell({ getCurrent, stopPlayback, loadProjects }) {
    function setActiveView(view) {
      const meta = VIEW_META[view] || VIEW_META.library;
      document.querySelectorAll(".nav-item[data-nav]").forEach((el) => {
        const active = el.dataset.nav === view;
        el.classList.toggle("active", active);
        if (active) el.setAttribute("aria-current", "page");
        else el.removeAttribute("aria-current");
      });
      q("#pageTitle").textContent = meta.title;
      q("#pageSub").textContent = meta.sub;
      const crumb = q("#crumbCurrent");
      if (crumb) crumb.textContent = meta.title;
      const navDetail = q("#navDetail");
      if (navDetail) {
        const current = getCurrent();
        navDetail.disabled = !current;
        q("#navDetailLabel").textContent = current ? current.title : "未打开";
        navDetail.title = current ? current.title : "先打开一个作品";
      }
    }

    function hideAllViews() {
      q("#libraryView").hidden = true;
      q("#detailView").hidden = true;
      q("#configView").hidden = true;
    }

    function showConfigView() {
      if (!q("#detailView").hidden) stopPlayback();
      hideAllViews();
      q("#configView").hidden = false;
      setActiveView("config");
      if (window.ModelConfigPage) window.ModelConfigPage.onShow();
      window.scrollTo({ top: 0 });
    }

    function showDetailView() {
      if (!getCurrent()) return;
      hideAllViews();
      q("#detailView").hidden = false;
      setActiveView("detail");
      window.scrollTo({ top: 0 });
    }

    function showLibraryView(target, { reload = false } = {}) {
      if (!q("#detailView").hidden) stopPlayback();
      hideAllViews();
      q("#libraryView").hidden = false;
      setActiveView("library");
      if (reload) loadProjects();
      if (target) {
        setTimeout(() => {
          const el = q(target);
          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 60);
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }

    function init() {
      applyTheme(getThemeMode());
      document.querySelectorAll(".theme-btn").forEach((btn) => {
        btn.addEventListener("click", () => applyTheme(btn.dataset.themeMode));
      });
      themeMedia.addEventListener("change", () => {
        if (getThemeMode() === "system") applyTheme("system");
      });
      q("#navLibrary").addEventListener("click", () => showLibraryView());
      q("#navCreate").addEventListener("click", () =>
        showLibraryView("#createForm"),
      );
      q("#newProjectBtn").addEventListener("click", () =>
        showLibraryView("#createForm"),
      );
      q("#navDetail").addEventListener("click", showDetailView);
      q("#navConfig").addEventListener("click", showConfigView);
      if (window.ModelConfigPage) window.ModelConfigPage.init();
      const view = !q("#configView").hidden
        ? "config"
        : q("#detailView").hidden
          ? "library"
          : "detail";
      setActiveView(view);
    }

    return {
      init,
      setActiveView,
      showLibraryView,
      showDetailView,
      showConfigView,
    };
  }

  window.WorkbenchShell = { create: createShell };
})();
