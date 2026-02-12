const CATEGORY_OPTIONS = ["科技", "财经", "体育", "商业", "职场", "心理学"];

const CONTENT_POOL = [
  {
    id: "tech-1",
    category: "科技",
    type: "文章",
    title: "AI Agent 正在重塑工作流",
    body: "企业开始将 AI Agent 接入客服、运营和研发流程。实践显示，先从高频重复任务切入，建立可量化指标，再逐步扩展，是落地成功的关键路径。"
  },
  {
    id: "finance-1",
    category: "财经",
    type: "简讯",
    title: "消费板块出现结构性复苏",
    body: "最新财报显示，头部消费企业在高端和性价比两端同时增长。分析认为，精细化分层运营和供应链效率提升是主要驱动。"
  },
  {
    id: "sports-1",
    category: "体育",
    type: "文章",
    title: "高水平运动员如何做赛后复盘",
    body: "顶尖运动员会在比赛结束后 24 小时内完成复盘：先还原关键节点，再分析决策质量，最后明确下一次训练的一个最小改进动作。"
  },
  {
    id: "work-1",
    category: "职场",
    type: "简讯",
    title: "中层管理者沟通难点观察",
    body: "研究发现，中层管理者常在跨部门沟通中陷入信息堆砌。更有效的方法是先讲结论，再讲依据，最后给出可执行建议。"
  }
];

const state = {
  selectedCategories: new Set(["科技", "财经"]),
  dailyContent: null,
  favorites: JSON.parse(localStorage.getItem("favorites") || "[]"),
  rssFeeds: JSON.parse(localStorage.getItem("rssFeeds") || "[]"),
  recognition: null,
  listening: false
};

const el = {
  categoryFilters: document.getElementById("category-filters"),
  dailyContent: document.getElementById("daily-content"),
  refreshBtn: document.getElementById("refresh-btn"),
  loadRssBtn: document.getElementById("load-rss-btn"),
  favoriteBtn: document.getElementById("favorite-btn"),
  favoriteState: document.getElementById("favorite-state"),
  favoritesList: document.getElementById("favorites-list"),
  voiceBtn: document.getElementById("voice-btn"),
  voiceStatus: document.getElementById("voice-status"),
  summaryInput: document.getElementById("summary-input"),
  analyzeBtn: document.getElementById("analyze-btn"),
  rawPanel: document.getElementById("raw-panel"),
  optimizedPanel: document.getElementById("optimized-panel"),
  aiPanel: document.getElementById("ai-panel"),
  rssInput: document.getElementById("rss-input"),
  addRssBtn: document.getElementById("add-rss-btn"),
  rssList: document.getElementById("rss-list"),
  serverState: document.getElementById("server-state"),
  tabs: document.querySelectorAll(".tab")
};

function renderCategoryFilters() {
  el.categoryFilters.innerHTML = "";
  CATEGORY_OPTIONS.forEach((category) => {
    const btn = document.createElement("button");
    btn.textContent = category;
    btn.classList.toggle("active", state.selectedCategories.has(category));
    btn.addEventListener("click", () => {
      if (state.selectedCategories.has(category)) {
        state.selectedCategories.delete(category);
      } else {
        state.selectedCategories.add(category);
      }
      if (state.selectedCategories.size === 0) {
        state.selectedCategories.add(category);
      }
      renderCategoryFilters();
      pickDailyContent();
      renderDailyContent();
    });
    el.categoryFilters.appendChild(btn);
  });
}

function getTodaySeed() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function pickDailyContent() {
  const filtered = CONTENT_POOL.filter((item) => state.selectedCategories.has(item.category));
  const pool = filtered.length ? filtered : CONTENT_POOL;
  const hash = [...getTodaySeed()].reduce((acc, c) => acc + c.charCodeAt(0), 0);
  state.dailyContent = pool[hash % pool.length];
}

function isFavorite(contentId) {
  return state.favorites.some((x) => x.id === contentId);
}

function renderDailyContent() {
  const c = state.dailyContent;
  if (!c) return;
  el.dailyContent.innerHTML = `
    <h3>${c.title}</h3>
    <p class="muted">方向：${c.category} ｜ 类型：${c.type}</p>
    <p>${c.body}</p>
  `;
  el.favoriteState.textContent = isFavorite(c.id) ? "已收藏" : "未收藏";
}

function toggleFavorite() {
  const c = state.dailyContent;
  if (!c) return;
  if (isFavorite(c.id)) {
    state.favorites = state.favorites.filter((item) => item.id !== c.id);
  } else {
    state.favorites.push(c);
  }
  localStorage.setItem("favorites", JSON.stringify(state.favorites));
  renderDailyContent();
  renderFavorites();
}

function renderFavorites() {
  el.favoritesList.innerHTML = "";
  if (state.favorites.length === 0) {
    el.favoritesList.innerHTML = "<li class='muted'>暂无收藏</li>";
    return;
  }
  state.favorites.forEach((f) => {
    const li = document.createElement("li");
    li.textContent = `[${f.category}/${f.type}] ${f.title}`;
    el.favoritesList.appendChild(li);
  });
}

function renderRssFeeds() {
  el.rssList.innerHTML = "";
  if (state.rssFeeds.length === 0) {
    el.rssList.innerHTML = "<li class='muted'>暂无 RSS。可一次一行粘贴到输入框并添加。</li>";
    return;
  }
  state.rssFeeds.forEach((feed) => {
    const li = document.createElement("li");
    li.textContent = feed;
    el.rssList.appendChild(li);
  });
}

function addRssFeed() {
  const inputText = el.rssInput.value.trim();
  if (!inputText) return;
  const urls = inputText.split(/\n|,|;/).map((x) => x.trim()).filter(Boolean);
  let added = 0;
  urls.forEach((url) => {
    try {
      new URL(url);
      if (!state.rssFeeds.includes(url)) {
        state.rssFeeds.push(url);
        added += 1;
      }
    } catch {
      // noop
    }
  });

  if (added === 0) {
    alert("没有可添加的有效 URL，请检查格式。");
    return;
  }

  localStorage.setItem("rssFeeds", JSON.stringify(state.rssFeeds));
  el.rssInput.value = "";
  renderRssFeeds();
}

function optimizeSummary(rawText) {
  const cleaned = rawText.replace(/\s+/g, " ").trim();
  if (!cleaned) return "（请先输入语音总结）";
  return [
    "结论：这篇内容的核心观点是需要先提炼关键结论，再给出支撑理由。",
    `依据：用户总结提到“${cleaned.slice(0, 45)}${cleaned.length > 45 ? "..." : ""}”。`,
    "建议：对外表达时按“结论→理由→行动”三段式输出，增强说服力。"
  ].join("\n");
}

function aiSummary(content) {
  if (!content) return "（暂无文章）";
  return [
    `主题：${content.title}`,
    `核心：${content.body.slice(0, 40)}...`,
    "结构化输出：",
    "1) 先给结论；2) 再给证据；3) 最后给行动建议。"
  ].join("\n");
}

async function analyze() {
  const raw = el.summaryInput.value.trim();
  el.rawPanel.textContent = raw || "（你还没有输入总结）";
  el.optimizedPanel.textContent = "AI 处理中...";
  el.aiPanel.textContent = "AI 处理中...";

  try {
    const response = await fetch('/api/ai/summarize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        articleTitle: state.dailyContent?.title,
        articleText: state.dailyContent?.body,
        userSummary: raw
      })
    });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'AI 调用失败');
    }

    el.optimizedPanel.textContent = result.optimizedSummary || "（AI 未返回优化结果）";
    el.aiPanel.textContent = result.directSummary || "（AI 未返回文章总结）";
  } catch (error) {
    el.optimizedPanel.textContent = `${optimizeSummary(raw)}\n\n[提示] ${error.message}`;
    el.aiPanel.textContent = `${aiSummary(state.dailyContent)}\n\n[提示] ${error.message}`;
  }
}

function setupTabs() {
  el.tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      el.tabs.forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById(tab.dataset.target).classList.add("active");
    });
  });
}

async function pullFromRss() {
  if (state.rssFeeds.length === 0) {
    alert('请先添加至少一个 RSS URL');
    return;
  }

  const response = await fetch('/api/rss/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: state.rssFeeds[0] })
  });
  const data = await response.json();
  if (!response.ok) {
    alert(data.error || 'RSS 读取失败');
    return;
  }

  if (data.items.length === 0) {
    alert('RSS 没有可用内容');
    return;
  }

  const item = data.items[0];
  state.dailyContent = {
    id: `rss-${Date.now()}`,
    category: 'RSS',
    type: '文章',
    title: item.title,
    body: item.contentSnippet || item.link || '无内容摘要'
  };
  renderDailyContent();
}

function setupVoice() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    el.voiceStatus.textContent = "当前浏览器不支持语音识别，请手动输入。";
    el.voiceBtn.disabled = true;
    return;
  }
  const recognition = new SpeechRecognition();
  recognition.lang = "zh-CN";
  recognition.continuous = true;
  recognition.interimResults = true;

  recognition.onresult = (event) => {
    let finalText = "";
    for (let i = 0; i < event.results.length; i += 1) {
      finalText += event.results[i][0].transcript;
    }
    el.summaryInput.value = finalText;
  };

  recognition.onstart = () => {
    state.listening = true;
    el.voiceStatus.textContent = "语音识别中...";
  };

  recognition.onend = () => {
    state.listening = false;
    el.voiceStatus.textContent = "语音识别已停止";
  };

  recognition.onerror = () => {
    el.voiceStatus.textContent = "识别异常，请重试或手动输入";
  };

  state.recognition = recognition;

  el.voiceBtn.addEventListener("click", () => {
    if (!state.recognition) return;
    if (state.listening) {
      state.recognition.stop();
    } else {
      state.recognition.start();
    }
  });
}

async function checkServer() {
  try {
    const response = await fetch('/api/health');
    if (response.ok) {
      el.serverState.textContent = '服务端已连接（可用 RSS 与真实 AI）';
    } else {
      throw new Error();
    }
  } catch {
    el.serverState.textContent = '仅静态模式：请用 npm start 启动（否则无法用 RSS/真实 AI）';
  }
}

function bindEvents() {
  el.refreshBtn.addEventListener("click", () => {
    pickDailyContent();
    renderDailyContent();
  });
  el.loadRssBtn.addEventListener('click', pullFromRss);
  el.favoriteBtn.addEventListener("click", toggleFavorite);
  el.addRssBtn.addEventListener("click", addRssFeed);
  el.analyzeBtn.addEventListener("click", analyze);
}

function init() {
  renderCategoryFilters();
  pickDailyContent();
  renderDailyContent();
  renderFavorites();
  renderRssFeeds();
  setupTabs();
  setupVoice();
  bindEvents();
  checkServer();
}

init();
