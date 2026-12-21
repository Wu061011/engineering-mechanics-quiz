(() => {
  'use strict';

  const QUESTIONS = Array.isArray(window.QUESTIONS) ? window.QUESTIONS : [];
  const META = window.QUIZ_META || { count: QUESTIONS.length, photos: 0, title: '工程力学刷题' };
  const BY_ID = new Map(QUESTIONS.map(q => [q.id, q]));
  const STORAGE_KEY = 'engineering-mechanics-quiz-v1';
  const MODE_LABEL = { order: '顺序刷题', random: '随机刷题', wrong: '错题练习' };
  const MODE_SHORT = { order: '顺序', random: '随机', wrong: '错题' };
  const SINGLE_CHOICES = ['A', 'B', 'C', 'D'];
  const choicesFor = q => q && q.type === 'judge' ? ['对', '错'] : SINGLE_CHOICES;
  const typeLabel = q => q && q.type === 'judge' ? '判断题' : '单选题';

  const app = document.getElementById('app');
  const toastEl = document.getElementById('toast');
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const modal = document.getElementById('modal');

  const ui = {
    toastTimer: null,
    confirmAction: null,
    storageFailed: false
  };

  const I = {
    pause: '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    arrow: '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h13m-5-5 5 5-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    play: '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 7 8 5-8 5V7Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    shuffle: '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h2.5c4 0 5 10 9 10H20M4 17h2.5c1.5 0 2.5-1.5 3.5-3.5M14 7h6m0 0-2-2m2 2-2 2m2 8-2 2m2-2-2-2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    book: '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v16H7.5A2.5 2.5 0 0 0 5 21.5v-16Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M5 18.5A2.5 2.5 0 0 1 7.5 16H19M9 7h6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    clock: '<svg class="icon-sm" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.7"/><path d="M12 7.5V12l3 2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    crop: '<svg class="icon-sm" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 3v14h14M3 7h14v14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    trash: '<svg class="icon-sm" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v5M14 11v5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    check: '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    refresh: '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 6M20 5v6h-6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    home: '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m4 11 8-7 8 7v9H4v-9Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9.5 20v-6h5v6" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    plainCheck: '<svg class="icon-sm" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    empty: '<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v16H7.5A2.5 2.5 0 0 0 5 21.5v-16Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m9 10 2 2 4-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  function defaultStore() {
    return {
      version: 1,
      sessions: { order: null, random: null, wrong: null },
      wrong: {},
      seen: {},
      lastSession: null,
      activeMode: null
    };
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultStore();
      const parsed = JSON.parse(raw);
      const base = defaultStore();
      return {
        ...base,
        ...parsed,
        sessions: { ...base.sessions, ...(parsed.sessions || {}) },
        wrong: parsed.wrong || {},
        seen: parsed.seen || {}
      };
    } catch (err) {
      ui.storageFailed = true;
      return defaultStore();
    }
  }

  let store = loadStore();

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (err) {
      if (!ui.storageFailed) {
        ui.storageFailed = true;
        showToast('浏览器未允许本地存储，进度可能无法保留');
      }
    }
  }

  function esc(value) {
    return String(value)
      .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;').replaceAll("'", '&#039;');
  }

  function showToast(message) {
    clearTimeout(ui.toastTimer);
    toastEl.textContent = message;
    toastEl.classList.add('show');
    ui.toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  function formatDuration(ms) {
    const total = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function modeName(mode) { return MODE_LABEL[mode] || '刷题'; }

  function questionOf(id) { return BY_ID.get(Number(id)); }

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function answeredCount(session) {
    return session ? Object.keys(session.responses || {}).length : 0;
  }

  function correctCount(session) {
    if (!session) return 0;
    return Object.values(session.responses || {}).filter(r => r.correct).length;
  }

  function overallStats() {
    const seenIds = Object.keys(store.seen || {});
    let attempts = 0, correct = 0;
    for (const item of Object.values(store.seen || {})) {
      attempts += Number(item.attempts) || 0;
      correct += Number(item.correct) || 0;
    }
    return {
      seen: seenIds.length,
      attempts,
      correct,
      accuracy: attempts ? Math.round(correct / attempts * 100) : null
    };
  }

  function wrongCount() { return Object.keys(store.wrong || {}).length; }

  function latestUnfinished() {
    if (store.activeMode && store.sessions[store.activeMode] && !store.sessions[store.activeMode].finished) {
      return store.activeMode;
    }
    let best = null;
    for (const mode of ['order', 'random', 'wrong']) {
      const s = store.sessions[mode];
      if (s && !s.finished && (!best || (s.updatedAt || 0) > (store.sessions[best].updatedAt || 0))) best = mode;
    }
    return best;
  }

  function sessionProgress(session) {
    if (!session) return 0;
    return Math.round(answeredCount(session) / Math.max(1, session.ids.length) * 100);
  }

  function navigate(route, scroll = true) {
    const hash = '#/' + route;
    if (location.hash === hash) {
      render();
    } else {
      location.hash = hash;
    }
    if (scroll) window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function currentRoute() {
    return (location.hash.replace(/^#\/?/, '') || 'home').split('?')[0];
  }

  function newSession(mode, ids) {
    const now = Date.now();
    return {
      mode,
      ids: ids.slice(),
      cursor: 0,
      responses: {},
      pending: null,
      startedAt: now,
      updatedAt: now,
      finished: false,
      finishedAt: null
    };
  }

  function startSession(mode, ids) {
    if (mode === 'wrong' && (!ids || !ids.length)) {
      showToast('错题本是空的，先去刷几题吧');
      return;
    }
    const session = newSession(mode, ids);
    store.sessions[mode] = session;
    store.activeMode = mode;
    store.lastSession = mode;
    save();
    navigate('quiz');
  }

  function startMode(mode) {
    if (mode === 'wrong') {
      const ids = Object.keys(store.wrong).map(Number).sort((a, b) => a - b);
      startSession('wrong', ids);
      return;
    }
    const ids = mode === 'random'
      ? shuffle(QUESTIONS.map(q => q.id))
      : QUESTIONS.map(q => q.id);
    startSession(mode, ids);
  }

  function openMode(mode) {
    const session = store.sessions[mode];
    if (session && !session.finished && session.ids && session.ids.length) {
      store.activeMode = mode;
      store.lastSession = mode;
      save();
      navigate('quiz');
      return;
    }
    if (mode === 'wrong') {
      const ids = Object.keys(store.wrong).map(Number).sort((a, b) => a - b);
      if (!ids.length) { showToast('错题本是空的'); return; }
      startSession('wrong', ids);
      return;
    }
    startMode(mode);
  }

  function restartMode(mode) {
    const session = store.sessions[mode];
    const hasProgress = session && !session.finished && answeredCount(session) > 0;
    const doRestart = () => {
      if (mode === 'wrong') {
        const ids = Object.keys(store.wrong).map(Number).sort((a, b) => a - b);
        if (!ids.length) { showToast('错题本已经清空了'); return; }
        startSession('wrong', ids);
      } else {
        startMode(mode);
      }
    };
    if (hasProgress) {
      openConfirm({
        title: '重新开始这一轮？',
        body: '当前这一轮的作答记录会被清空，错题本和其他模式不受影响。',
        confirmText: '重新开始',
        onConfirm: doRestart
      });
    } else {
      doRestart();
    }
  }

  function activeSession() {
    const mode = store.activeMode;
    const session = mode ? store.sessions[mode] : null;
    if (!session || !session.ids || !session.ids.length) return null;
    return session;
  }

  function currentQuestion(session) {
    if (!session) return null;
    const id = session.ids[session.cursor];
    return questionOf(id);
  }

  /* ---------- rendering ---------- */
  function render() {
    const route = currentRoute();
    if (route === 'quiz') {
      if (!activeSession()) { navigate('home', false); return; }
      renderQuiz();
    } else if (route === 'result') {
      if (!activeSession()) { navigate('home', false); return; }
      renderResult();
    } else if (route === 'wrong') {
      renderWrongBook();
    } else {
      renderHome();
    }
  }

  function header() {
    return `
      <header class="site-head">
        <a class="brand" href="#/home" aria-label="回到首页">
          <span class="brand-mark">力</span>
          <span class="brand-text"><strong>工程力学</strong><small>随身刷题</small></span>
        </a>
        <span class="top-note">${QUESTIONS.length} 道题 · ${META.photos || 94} 张题图</span>
      </header>`;
  }

  function renderHome() {
    const stats = overallStats();
    const wrong = wrongCount();
    const resumeMode = latestUnfinished();
    const resume = resumeMode ? store.sessions[resumeMode] : null;
    const resumeQ = resume ? questionOf(resume.ids[resume.cursor]) : null;
    const progressPct = Math.round(stats.seen / Math.max(1, QUESTIONS.length) * 100);

    const modeCard = (mode, index, icon, title, desc) => {
      const s = store.sessions[mode];
      const answered = answeredCount(s);
      const total = s ? s.ids.length : (mode === 'wrong' ? wrong : QUESTIONS.length);
      let status;
      if (s && !s.finished) status = `<strong>${answered}</strong> / ${total} 已作答`;
      else if (s && s.finished) status = `上一轮 <strong>${correctCount(s)}</strong> / ${s.ids.length} 正确`;
      else if (mode === 'wrong' && wrong > 0) status = `<strong>${wrong}</strong> 道待消化`;
      else status = '尚未开始';

      const click = mode === 'wrong' && wrong === 0
        ? `data-action="go-wrong"`
        : `data-action="open-mode" data-mode="${mode}"`;

      return `
        <div class="mode-card ${mode}" ${click} role="button" tabindex="0" aria-label="${title}">
          <span class="mode-index">${index}</span>
          <span class="mode-icon">${icon}</span>
          <h3>${title}</h3>
          <p>${desc}</p>
          <div class="mode-foot">
            <span class="mode-status">${status}</span>
            <span class="mode-arrow">${I.arrow}</span>
          </div>
        </div>`;
    };

    app.innerHTML = `
      ${header()}
      <main class="home">
        <section class="home-hero">
          <div class="hero-copy">
            <div class="kicker">ENGINEERING MECHANICS · ${QUESTIONS.length} QUESTIONS</div>
            <h1>把错题，<br><em>变成会做的题。</em></h1>
            <p>${META.photos || 94} 张课堂题图整理成 ${QUESTIONS.length} 道题（${META.single || 0} 道单选 · ${META.judge || 0} 道判断）。顺序推进，或随机抽题；每一次选择都会自动保存，随时可以离开。</p>
          </div>
          <aside class="hero-panel" aria-label="学习概览">
            <div class="hero-panel-label"><span>学习进度</span><strong>${stats.seen} / ${QUESTIONS.length}</strong></div>
            <div class="dial-wrap">
              <div class="dial" style="--pct:${progressPct}">
                <div class="dial-value"><strong>${progressPct}%</strong><span>已练</span></div>
              </div>
              <div class="dial-copy">
                <strong>${stats.accuracy === null ? '还没有记录' : `正确率 ${stats.accuracy}%`}</strong>
                累计作答 ${stats.attempts} 次<br>错题本 ${wrong} 道
              </div>
            </div>
          </aside>
        </section>

        <section class="stats-row" aria-label="数据概览">
          <div class="stat"><strong>${QUESTIONS.length}</strong><span>道题</span><small>题库总量</small></div>
          <div class="stat"><strong>${stats.seen}</strong><span>道已练</span><small>去重统计</small></div>
          <div class="stat"><strong>${wrong}</strong><span>道错题</span><small>待巩固</small></div>
        </section>

        ${resume ? `
        <section class="resume-card">
          <span class="resume-icon">${I.play}</span>
          <div class="resume-copy">
            <small>CONTINUE · 自动保存</small>
            <strong>继续${modeName(resumeMode)}</strong>
            <p>停在第 ${resume.cursor + 1} / ${resume.ids.length} 题${resumeQ ? ` · 第 ${resumeQ.set} 组` : ''}，还有 ${resume.ids.length - answeredCount(resume)} 题未作答</p>
          </div>
          <button class="btn btn-light" data-action="resume" data-mode="${resumeMode}">继续刷题 ${I.arrow}</button>
        </section>` : ''}

        <section class="mode-section">
          <div class="section-head">
            <h2>选择刷题方式</h2>
            <p>两种模式各自保存进度</p>
          </div>
          <div class="mode-grid">
            ${modeCard('order', '01', I.book, '顺序刷题', '从第 1 题开始，按题号一路往下。适合完整过一遍题库。')}
            ${modeCard('random', '02', I.shuffle, '随机刷题', '每轮重新打乱题序，避免只记住位置。适合考前抽检。')}
          </div>
        </section>

        <section class="wrong-banner">
          <div class="wrong-banner-left">
            <span class="wrong-icon">${I.book}</span>
            <div>
              <h3>错题本 ${wrong ? `<span style="color:var(--bad)">· ${wrong}</span>` : ''}</h3>
              <p>${wrong ? '答错的题会自动收进来；在错题练习中答对一次，就会移出。' : '还没有错题。刷题时答错的题会自动收进来，随时回来重做。'}</p>
            </div>
          </div>
          <button class="btn ${wrong ? 'btn-danger-soft' : 'btn-light'}" data-action="go-wrong">${wrong ? '打开错题本' : '查看错题本'}</button>
        </section>

        <footer class="home-foot">
          <span>题库来自上传的 ${META.photos || 94} 张照片 · 已裁切隐藏答案</span>
          <span>${ui.storageFailed ? '⚠ 本地存储不可用' : '进度保存在本机浏览器'}</span>
        </footer>
      </main>`;
  }

  function renderQuiz() {
    const session = activeSession();
    if (!session) { navigate('home'); return; }
    if (session.finished) { navigate('result'); return; }
    if (session.cursor >= session.ids.length) session.cursor = session.ids.length - 1;
    const q = currentQuestion(session);
    if (!q) { navigate('home'); return; }

    const response = session.responses[q.id];
    const graded = !!response;
    const pending = session.pending && session.pending.id === q.id ? session.pending.choice : null;
    const selected = graded ? response.choice : pending;
    const answered = answeredCount(session);
    const correct = correctCount(session);
    const progress = Math.round((session.cursor / Math.max(1, session.ids.length)) * 100);

    const opts = choicesFor(q);
    const isJudge = q.type === 'judge';
    const choices = opts.map(choice => {
      const classes = ['choice'];
      if (!graded && selected === choice) classes.push('is-selected');
      if (graded && choice === q.answer) classes.push('is-correct');
      if (graded && selected === choice && !response.correct) classes.push('is-wrong');
      const mark = graded && choice === q.answer
        ? '<span class="choice-mark">✓</span>'
        : graded && selected === choice && !response.correct
          ? '<span class="choice-mark">×</span>' : '';
      return `<button class="${classes.join(' ')}" type="button" data-action="choose" data-choice="${choice}" ${graded ? 'disabled' : ''} aria-pressed="${selected === choice}">
        <span class="choice-letter${isJudge ? ' is-word' : ''}">${choice}</span>${mark}
      </button>`;
    }).join('');

    let feedback = '';
    if (graded) {
      const mastered = session.mode === 'wrong' && response.correct;
      feedback = `
        <div class="feedback ${response.correct ? 'ok' : 'bad'}">
          <span class="feedback-icon">${response.correct ? '✓' : '×'}</span>
          <div class="feedback-copy">
            <strong>${response.correct ? '答对了' : '答错了'}</strong>
            <p>正确答案是 <b>${q.answer}</b>，你选择了 <b>${selected}</b>。${response.correct ? (mastered ? '这道题已从错题本移出。' : '继续保持。') : '已自动加入错题本，之后可以专门重做。'}</p>
            ${q.answerImage ? `<details class="source-answer"><summary>查看原题答案页${session.mode === 'wrong' ? '' : '（含拍题时的旧作答）'}</summary><img src="${esc(q.answerImage)}" alt="第 ${q.id} 题原题答案页" loading="lazy"></details>` : ''}
          </div>
        </div>`;
    }

    const total = session.ids.length;
    const nextLabel = session.cursor >= total - 1 ? '完成本轮' : '下一题';
    const images = (q.images || []).map((src, i) => `
      <img class="question-image" src="${esc(src)}" alt="第 ${q.id} 题题目${q.images.length > 1 ? `（第 ${i + 1} 页）` : ''}" data-action="zoom" data-src="${esc(src)}" loading="${i === 0 ? 'eager' : 'lazy'}">
    `).join('');

    app.innerHTML = `
      <div class="quiz-wrap">
        <header class="quiz-head">
          <button class="btn btn-ghost" type="button" data-action="pause">${I.pause} 保存并退出</button>
          <div class="quiz-mode"><strong>${modeName(session.mode)}</strong><span id="elapsed">${formatDuration(Date.now() - session.startedAt)}</span></div>
          <div class="quiz-count">${session.cursor + 1}<span> / ${total}</span></div>
        </header>
        <div class="progress-track" aria-label="本轮进度"><div class="progress-fill" style="width:${progress}%"></div></div>

        <main class="quiz-shell">
          <div class="quiz-meta">
            <span class="chip chip-teal">${typeLabel(q)}</span>
            <span class="chip chip-gray">第 ${q.set} 组</span>
            <span class="meta-dot">·</span>
            <span>题库第 ${q.id} 题</span>
            <span style="margin-left:auto">${I.clock} ${answered} 已答 · ${correct} 答对</span>
          </div>
          <div class="quiz-body">
            <div class="image-stack">${images}</div>
            <div class="image-hint">${I.crop} 点击题图可放大查看公式</div>

            <section class="answer-zone" aria-label="作答区">
              <div class="answer-head">
                <h2>${graded ? '本题结果' : '选择你的答案'}</h2>
                <span>${graded ? '已保存' : isJudge ? '键盘 A = 对 · B = 错' : '键盘 A – D 可快速选择'}</span>
              </div>
              <div class="choice-grid${isJudge ? ' is-judge' : ''}">${choices}</div>
              ${graded ? feedback : `<div class="submit-row"><button class="btn btn-primary btn-wide btn-lg" type="button" data-action="submit" ${selected ? '' : 'disabled'}>确认答案</button></div>`}
              ${graded ? `<div class="next-row"><button class="btn btn-primary btn-lg" type="button" data-action="next">${nextLabel} ${I.arrow}</button><button class="btn btn-light btn-lg" type="button" data-action="pause">稍后再做</button></div>` : ''}
            </section>
          </div>
        </main>
        <div class="quiz-foot">
          <span>本轮 <strong>${answered}</strong> / ${total} 题</span>
          <span>${session.mode === 'wrong' ? '错题练习答对即移出错题本' : '进度实时保存在本机'}</span>
        </div>
      </div>`;
  }

  function renderResult() {
    const session = activeSession();
    if (!session) { navigate('home'); return; }
    if (!session.finished) { navigate('quiz'); return; }
    const total = session.ids.length;
    const answered = answeredCount(session);
    const correct = correctCount(session);
    const pct = answered ? Math.round(correct / answered * 100) : 0;
    const wrongIds = session.ids.filter(id => session.responses[id] && !session.responses[id].correct);
    const duration = formatDuration((session.finishedAt || Date.now()) - session.startedAt);
    let headline = '这一轮完成了。';
    if (pct === 100) headline = '全对，漂亮。';
    else if (pct >= 80) headline = '很稳，再来一轮。';
    else if (pct >= 60) headline = '基础不错，收好错题。';

    const chips = wrongIds.slice(0, 10).map(id => `<span class="wrong-chip">第 ${id} 题</span>`).join('');

    app.innerHTML = `
      <div class="result-wrap">
        ${header()}
        <div class="result-card">
          <div class="score-dial" style="--pct:${pct}">
            <div class="score-dial-inner"><strong>${pct}<small style="font-size:18px">%</small></strong><span>本轮正确率</span></div>
          </div>
          <div class="result-copy">
            <div class="kicker">${modeName(session.mode)} · ROUND COMPLETE</div>
            <h1>${headline}</h1>
            <p>${wrongIds.length ? `本轮答错 ${wrongIds.length} 道，已经收进错题本。趁热再刷一轮，或者去错题本把它们逐个解决。` : '本轮没有新增错题。可以换个模式再来一轮，保持手感。'}</p>
            <div class="result-stats">
              <div class="result-stat"><strong>${correct} / ${answered}</strong><span>答对 / 已答</span></div>
              <div class="result-stat"><strong>${wrongIds.length}</strong><span>本轮错题</span></div>
              <div class="result-stat"><strong>${duration}</strong><span>本轮用时</span></div>
            </div>
            ${chips ? `<div class="wrong-chip-row">${chips}${wrongIds.length > 10 ? `<span class="wrong-chip">+${wrongIds.length - 10}</span>` : ''}</div>` : ''}
            <div class="result-actions">
              <button class="btn btn-primary btn-lg" type="button" data-action="result-restart">${I.refresh} 再刷一轮</button>
              <button class="btn btn-light btn-lg" type="button" data-action="go-wrong">${I.book} 错题本</button>
              <button class="btn btn-ghost btn-lg" type="button" data-action="home">${I.home} 返回首页</button>
            </div>
          </div>
        </div>
      </div>`;
  }

  function renderWrongBook() {
    const ids = Object.keys(store.wrong).map(Number)
      .sort((a, b) => (store.wrong[b].lastAt || 0) - (store.wrong[a].lastAt || 0));
    const session = store.sessions.wrong;
    const canResume = session && !session.finished && session.ids.length && answeredCount(session) > 0;

    const items = ids.map(id => {
      const q = questionOf(id);
      if (!q) return '';
      const item = store.wrong[id];
      return `
        <article class="wrong-item">
          <div class="wrong-thumb" data-action="zoom" data-src="${esc(q.images[0])}" title="查看题目大图">
            <img src="${esc(q.images[0])}" alt="第 ${id} 题缩略图" loading="eager">
          </div>
          <div class="wrong-info">
            <small>第 ${q.set} 组 · 题库第 ${id} 题</small>
            <h3>${item.count > 1 ? `错过 ${item.count} 次` : '答错过 1 次'} · 正确答案 ${q.answer}</h3>
            <p>做错后会一直留在这里；在错题练习中答对一次，自动移出。</p>
          </div>
          <div class="wrong-actions">
            <button class="btn btn-soft" type="button" data-action="practice-one" data-id="${id}">重做</button>
            <button class="icon-btn" type="button" data-action="remove-wrong" data-id="${id}" title="移出错题本" aria-label="把第 ${id} 题移出错题本">${I.trash}</button>
          </div>
        </article>`;
    }).join('');

    app.innerHTML = `
      ${header()}
      <main class="wrong-wrap">
        <div class="page-head">
          <div>
            <div class="kicker">MISTAKE NOTEBOOK</div>
            <h1>错题本</h1>
            <p>${ids.length ? `${ids.length} 道题等待巩固。错题练习中答对一次，就会自动移出。` : '这里暂时是空的。答错的题会自动出现。'}</p>
          </div>
          <div class="page-actions">
            ${ids.length ? `<button class="btn btn-primary" type="button" data-action="${canResume ? 'resume-wrong' : 'start-wrong'}">${canResume ? '继续错题练习' : '开始错题练习'} ${I.arrow}</button>` : ''}
            ${ids.length ? `<button class="btn btn-light" type="button" data-action="clear-wrong">${I.trash} 清空</button>` : ''}
            <button class="btn btn-ghost" type="button" data-action="home">返回首页</button>
          </div>
        </div>
        ${ids.length ? `<div class="wrong-list">${items}</div>` : `
          <section class="empty-state">
            <div class="empty-icon">${I.empty}</div>
            <h2>错题本还是空的</h2>
            <p>去顺序或随机模式刷几题吧。<br>答错的题会自动收进这里，不用手动记录。</p>
            <div style="margin-top:20px"><button class="btn btn-primary" type="button" data-action="open-mode" data-mode="order">去刷题 ${I.arrow}</button></div>
          </section>`}
      </main>`;
  }

  /* ---------- actions ---------- */
  function choose(letter) {
    const session = activeSession();
    if (!session) return;
    const q = currentQuestion(session);
    if (!q || session.responses[q.id]) return;
    if (!choicesFor(q).includes(letter)) return;
    session.pending = { id: q.id, choice: letter };
    session.updatedAt = Date.now();
    store.lastSession = session.mode;
    save();

    document.querySelectorAll('.choice').forEach(btn => {
      btn.classList.toggle('is-selected', btn.dataset.choice === letter);
      btn.setAttribute('aria-pressed', btn.dataset.choice === letter ? 'true' : 'false');
    });
    const submit = document.querySelector('[data-action="submit"]');
    if (submit) submit.disabled = false;
  }

  function submitAnswer() {
    const session = activeSession();
    if (!session) return;
    const q = currentQuestion(session);
    if (!q || session.responses[q.id]) return;
    const pending = session.pending && session.pending.id === q.id ? session.pending.choice : null;
    if (!pending) { showToast('先选一个答案'); return; }
    const correct = pending === q.answer;
    session.responses[q.id] = { choice: pending, correct, answeredAt: Date.now() };
    session.pending = null;
    session.updatedAt = Date.now();
    store.lastSession = session.mode;

    const prev = store.seen[q.id] || { attempts: 0, correct: 0 };
    store.seen[q.id] = {
      attempts: (prev.attempts || 0) + 1,
      correct: (prev.correct || 0) + (correct ? 1 : 0),
      lastAt: Date.now()
    };

    if (correct) {
      if (session.mode === 'wrong' && store.wrong[q.id]) delete store.wrong[q.id];
    } else {
      const entry = store.wrong[q.id] || { count: 0 };
      store.wrong[q.id] = { count: (entry.count || 0) + 1, lastAt: Date.now() };
    }
    save();
    renderQuiz();
    requestAnimationFrame(() => {
      const feedback = document.querySelector('.feedback');
      if (feedback) feedback.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function nextQuestion() {
    const session = activeSession();
    if (!session) return;
    const q = currentQuestion(session);
    if (!q || !session.responses[q.id]) return;
    if (session.cursor >= session.ids.length - 1) {
      session.finished = true;
      session.finishedAt = Date.now();
      session.updatedAt = Date.now();
      store.lastSession = null;
      save();
      navigate('result');
      return;
    }
    session.cursor += 1;
    session.pending = null;
    session.updatedAt = Date.now();
    save();
    renderQuiz();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function pauseAndExit() {
    const session = activeSession();
    if (session) {
      session.updatedAt = Date.now();
      store.lastSession = session.mode;
      save();
    }
    navigate('home');
    showToast('已保存，下次从当前题继续');
  }

  function practiceOne(id) {
    const q = questionOf(id);
    if (!q) return;
    const session = newSession('wrong', [id]);
    store.sessions.wrong = session;
    store.activeMode = 'wrong';
    store.lastSession = 'wrong';
    save();
    navigate('quiz');
  }

  function clearWrongBook() {
    openConfirm({
      title: '清空错题本？',
      body: '所有错题记录会被删除，已完成的练习统计不受影响。这个操作不能撤销。',
      confirmText: '清空',
      danger: true,
      onConfirm: () => {
        store.wrong = {};
        if (store.sessions.wrong && !store.sessions.wrong.finished) {
          store.sessions.wrong = null;
        }
        save();
        renderWrongBook();
        showToast('错题本已清空');
      }
    });
  }

  function removeWrong(id) {
    openConfirm({
      title: '移出这道题？',
      body: `第 ${id} 题会从错题本中移除，本轮练习进度不受影响。`,
      confirmText: '移出',
      onConfirm: () => {
        delete store.wrong[id];
        save();
        renderWrongBook();
        showToast('已移出错题本');
      }
    });
  }

  function openConfirm({ title, body, confirmText = '确认', danger = false, onConfirm }) {
    ui.confirmAction = onConfirm;
    modal.innerHTML = `
      <div class="modal-card">
        <h2>${esc(title)}</h2>
        <p>${esc(body)}</p>
        <div class="modal-actions">
          <button class="btn btn-light" type="button" data-action="modal-cancel">取消</button>
          <button class="btn ${danger ? 'btn-danger-soft' : 'btn-primary'}" type="button" data-action="modal-confirm">${esc(confirmText)}</button>
        </div>
      </div>`;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    modal.hidden = true;
    modal.innerHTML = '';
    ui.confirmAction = null;
    document.body.style.overflow = '';
  }

  function openLightbox(src) {
    if (!src) return;
    lightboxImg.src = src;
    lightbox.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    lightbox.hidden = true;
    lightboxImg.removeAttribute('src');
    document.body.style.overflow = '';
  }

  document.addEventListener('click', (event) => {
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) {
      if (event.target === lightbox) closeLightbox();
      if (event.target === modal) closeModal();
      return;
    }
    const action = actionEl.dataset.action;

    switch (action) {
      case 'home':
        navigate('home');
        break;
      case 'open-mode':
        openMode(actionEl.dataset.mode);
        break;
      case 'resume':
        openMode(actionEl.dataset.mode);
        break;
      case 'restart-mode':
        restartMode(actionEl.dataset.mode);
        break;
      case 'go-wrong':
        navigate('wrong');
        break;
      case 'choose':
        choose(actionEl.dataset.choice);
        break;
      case 'submit':
        submitAnswer();
        break;
      case 'next':
        nextQuestion();
        break;
      case 'pause':
        pauseAndExit();
        break;
      case 'zoom':
        openLightbox(actionEl.dataset.src || actionEl.querySelector('img')?.src);
        break;
      case 'result-restart':
        restartMode(store.activeMode);
        break;
      case 'start-wrong': {
        const ids = Object.keys(store.wrong).map(Number).sort((a, b) => a - b);
        if (!ids.length) { showToast('错题本是空的'); break; }
        openMode('wrong');
        break;
      }
      case 'resume-wrong':
        openMode('wrong');
        break;
      case 'practice-one':
        practiceOne(Number(actionEl.dataset.id));
        break;
      case 'remove-wrong':
        removeWrong(Number(actionEl.dataset.id));
        break;
      case 'clear-wrong':
        clearWrongBook();
        break;
      case 'modal-confirm': {
        const fn = ui.confirmAction;
        closeModal();
        if (fn) fn();
        break;
      }
      case 'modal-cancel':
        closeModal();
        break;
      default:
        break;
    }
  });

  document.addEventListener('keydown', (event) => {
    if (!lightbox.hidden) {
      if (event.key === 'Escape') closeLightbox();
      return;
    }
    if (!modal.hidden) {
      if (event.key === 'Escape') closeModal();
      return;
    }
    if (currentRoute() !== 'quiz') return;
    const key = event.key.toUpperCase();
    const session = activeSession();
    const q = session ? currentQuestion(session) : null;
    if (q) {
      if (q.type === 'judge') {
        if (key === 'A' || event.key === '1') { choose('对'); return; }
        if (key === 'B' || event.key === '2') { choose('错'); return; }
      } else if (SINGLE_CHOICES.includes(key)) {
        choose(key);
        return;
      }
    }
    if (event.key === 'Enter') {
      const graded = document.querySelector('.feedback');
      if (graded) nextQuestion();
      else {
        const submit = document.querySelector('[data-action="submit"]:not([disabled])');
        if (submit) submitAnswer();
      }
    }
    if (event.key === 'ArrowRight' && document.querySelector('.feedback')) nextQuestion();
  });

  document.getElementById('app').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target.matches('.mode-card[role="button"]')) {
      event.target.click();
    }
  });

  lightbox.querySelector('.lightbox-close').addEventListener('click', closeLightbox);

  window.addEventListener('hashchange', () => {
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  });

  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save();
  });

  // iPhone / iPad: show a one-time "Add to Home Screen" hint.
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true
    || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  const installHint = document.getElementById('ios-install');
  const installClose = document.getElementById('ios-install-close');
  if (installHint && isIOS && !standalone) {
    let dismissed = false;
    try { dismissed = localStorage.getItem('pcq-install-dismissed') === '1'; } catch (_) { /* ignore */ }
    if (!dismissed) installHint.hidden = false;
    if (installClose) {
      installClose.addEventListener('click', () => {
        installHint.hidden = true;
        try { localStorage.setItem('pcq-install-dismissed', '1'); } catch (_) { /* ignore */ }
      });
    }
  }

  // Service worker only works in secure contexts (https:// or localhost).
  // Over plain HTTP LAN access on iPhone, localStorage still keeps progress.
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  setInterval(() => {
    const el = document.getElementById('elapsed');
    const session = activeSession();
    if (el && session) el.textContent = formatDuration(Date.now() - session.startedAt);
  }, 1000);

  if (!location.hash) location.hash = '#/home';
  render();
})();
