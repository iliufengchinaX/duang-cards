(function () {
  'use strict';

  var INV_URL = 'pinyin-lexicon/pinyin_inventory.json';
  var MANIFEST_URL = 'pinyin-lexicon/audio/MANIFEST.json';
  var AUDIO_BASE = 'pinyin-lexicon/audio/';
  var STORE_KEY = 'duang.pinyin';

  var CATEGORIES = [
    {
      id: 'shengmu',
      title: '声母',
      short: '声母',
      desc: '23 个声母，读得轻而短。',
      order: ['b','p','m','f','d','t','n','l','g','k','h','j','q','x','zh','ch','sh','r','z','c','s','y','w']
    },
    {
      id: 'yunmu_dan',
      title: '单韵母',
      short: '单韵母',
      desc: '6 个单韵母，点符号听阴平，下方可听四声。',
      order: ['a','o','e','i','u','ü']
    },
    {
      id: 'yunmu_fu',
      title: '复韵母',
      short: '复韵母',
      desc: '9 个复韵母（含特殊韵母 er），支持四声点读。',
      order: ['ai','ei','ui','ao','ou','iu','ie','üe','er']
    },
    {
      id: 'yunmu_qianbi',
      title: '前鼻韵母',
      short: '前鼻韵母',
      desc: '5 个前鼻韵母，收音舌尖轻抵上齿龈。',
      order: ['an','en','in','un','ün']
    },
    {
      id: 'yunmu_houbi',
      title: '后鼻韵母',
      short: '后鼻韵母',
      desc: '4 个后鼻韵母，舌根后缩抬起。',
      order: ['ang','eng','ing','ong']
    },
    {
      id: 'zhengti',
      title: '整体认读音节',
      short: '整体认读',
      desc: '16 个整体认读音节，直接读出、不用拼读。',
      order: ['zhi','chi','shi','ri','zi','ci','si','yi','wu','yu','ye','yue','yuan','yin','yun','ying']
    },
    {
      id: 'yunmu_extra',
      title: '补充韵母',
      short: '补充韵母',
      desc: '13 个《汉语拼音方案》补充韵母，便于单独查阅点读（ê 暂缺录音）。',
      order: ['ê','ia','iao','ian','iang','iong','ua','uo','uai','uan','uang','ueng','üan']
    }
  ];

  var TONE_CHARS = {
    a: ['ā', 'á', 'ǎ', 'à'],
    o: ['ō', 'ó', 'ǒ', 'ò'],
    e: ['ē', 'é', 'ě', 'è'],
    i: ['ī', 'í', 'ǐ', 'ì'],
    u: ['ū', 'ú', 'ǔ', 'ù'],
    'ü': ['ǖ', 'ǘ', 'ǚ', 'ǜ']
  };

  var audio = new Audio();
  audio.preload = 'none';
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var state = {
    items: [],
    byId: Object.create(null),
    manifestById: Object.create(null),
    speaker: 'FV1',
    query: '',
    currentPlay: null, // { id, tone: 0|1|2|3|4 }
    playableTotal: 75
  };

  var elRail = document.getElementById('py-rail');
  var elSections = document.getElementById('py-sections');
  var elSearchInput = document.getElementById('py-search-input');
  var elSearchClear = document.getElementById('py-search-clear');
  var elSearchResults = document.getElementById('py-search-results');
  var elResultsSummary = document.getElementById('py-results-summary');
  var elResultsGrid = document.getElementById('py-results-grid');
  var elResultsEmpty = document.getElementById('py-results-empty');
  var elResultsReset = document.getElementById('py-results-reset');
  var elEmptyClear = document.getElementById('py-empty-clear');
  var elProgress = document.getElementById('py-progress');
  var elMeter = document.getElementById('py-meter');
  var elLive = document.getElementById('live');

  var PLAY_SVG = '<svg class="py-ico-play" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2.2 1.2v9.6L10.6 6z" fill="currentColor"/></svg>';

  function live(msg) {
    if (elLive) elLive.textContent = msg;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function loadStore() {
    var def = { played: [], speaker: 'FV1' };
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return def;
      var data = JSON.parse(raw);
      return {
        played: Array.isArray(data.played) ? data.played : [],
        speaker: data.speaker === 'MV2' ? 'MV2' : 'FV1'
      };
    } catch (e) {
      return def;
    }
  }

  function saveStore(st) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch (e) {}
  }

  function getHeardSet() {
    var st = loadStore();
    var map = Object.create(null);
    for (var i = 0; i < st.played.length; i++) map[st.played[i]] = true;
    return map;
  }

  function paintProgress() {
    var st = loadStore();
    var total = state.playableTotal || 75;
    var count = Math.min(st.played.length, total);
    if (elProgress) elProgress.textContent = '已听 ' + count + ' / ' + total;
    if (elMeter) {
      elMeter.setAttribute('aria-valuemax', String(total));
      elMeter.setAttribute('aria-valuenow', String(count));
      var bar = elMeter.firstElementChild;
      if (bar) bar.style.width = Math.max(0, Math.min(100, (count / total) * 100)) + '%';
    }
  }

  function paintSpeaker() {
    var btns = document.querySelectorAll('[data-speaker]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-speaker') === state.speaker;
      btns[i].classList.toggle('is-active', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  // Standard Hanyu Pinyin tone placement: a > o > e; iu -> u, ui -> i; otherwise lone vowel
  function markTone(symbol, tone) {
    if (!tone || tone < 1 || tone > 4) return symbol;
    var idx = -1;
    if (symbol.indexOf('a') !== -1) idx = symbol.indexOf('a');
    else if (symbol.indexOf('o') !== -1) idx = symbol.indexOf('o');
    else if (symbol.indexOf('e') !== -1) idx = symbol.indexOf('e');
    else if (symbol.indexOf('iu') !== -1) idx = symbol.indexOf('iu') + 1;
    else if (symbol.indexOf('ui') !== -1) idx = symbol.indexOf('ui') + 1;
    else {
      var vowels = ['i', 'u', 'ü'];
      for (var k = 0; k < vowels.length; k++) {
        var pos = symbol.indexOf(vowels[k]);
        if (pos !== -1) { idx = pos; break; }
      }
    }
    if (idx === -1) return symbol;
    var ch = symbol.charAt(idx);
    var rep = TONE_CHARS[ch] && TONE_CHARS[ch][tone - 1];
    if (!rep) return symbol;
    return symbol.slice(0, idx) + rep + symbol.slice(idx + 1);
  }

  function triggerTamara(el) {
    if (!el || reducedMotion) return;
    el.classList.remove('cbutton--click');
    void el.offsetWidth;
    el.classList.add('cbutton--click');
    clearTimeout(el._tamaraTimer);
    el._tamaraTimer = setTimeout(function () {
      el.classList.remove('cbutton--click');
    }, 540);
  }

  function getDefaultSrc(item) {
    if (!item || !item.audio || item.audio.status === 'gap') return '';
    var m = state.manifestById[item.id];
    var rel = m && m.files && m.files[state.speaker];
    return rel ? (AUDIO_BASE + rel) : '';
  }

  function getToneSrc(item, tone) {
    if (!item || !item.audio || item.audio.status !== 'available') return '';
    var tones = item.audio.tones_available || [];
    if (tones.indexOf(tone) === -1) return '';
    var base = item.symbol.replace(/ü/g, 'v');
    return AUDIO_BASE + 'tones/' + base + tone + '_' + state.speaker + '.mp3';
  }

  function findCards(id) {
    var list = document.querySelectorAll('.py-card');
    var hits = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].getAttribute('data-id') === id) hits.push(list[i]);
    }
    return hits;
  }

  function clearPlayUI() {
    if (!state.currentPlay) return;
    var cards = findCards(state.currentPlay.id);
    for (var i = 0; i < cards.length; i++) {
      cards[i].classList.remove('is-on');
      var playing = cards[i].querySelectorAll('.is-play');
      for (var j = 0; j < playing.length; j++) {
        playing[j].classList.remove('is-play');
        playing[j].removeAttribute('aria-pressed');
        var bars = playing[j].querySelector('.bars');
        if (bars) bars.setAttribute('hidden', '');
      }
    }
    state.currentPlay = null;
  }

  function stopAudio() {
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch (e) {}
    clearPlayUI();
  }

  function failAudio() {
    if (!state.currentPlay) return;
    var id = state.currentPlay.id;
    clearPlayUI();
    var cards = findCards(id);
    for (var i = 0; i < cards.length; i++) cards[i].classList.add('is-err');
    live('没能播放，再点一次');
  }

  audio.addEventListener('ended', clearPlayUI);
  audio.addEventListener('error', failAudio);

  function playItem(id, tone) {
    var item = state.byId[id];
    if (!item || !item.audio || item.audio.status === 'gap') return;

    var src = tone ? getToneSrc(item, tone) : getDefaultSrc(item);
    if (!src) return;

    if (state.currentPlay && state.currentPlay.id === id && state.currentPlay.tone === tone) {
      stopAudio();
      live('已停止播放 ' + item.symbol);
      return;
    }

    stopAudio();

    var cards = findCards(id);
    var sel = tone ? ('[data-tone="' + tone + '"]') : '[data-play-default]';
    for (var i = 0; i < cards.length; i++) {
      cards[i].classList.remove('is-err');
      cards[i].classList.add('is-on');
      var btns = cards[i].querySelectorAll(sel);
      for (var j = 0; j < btns.length; j++) {
        btns[j].classList.add('is-play');
        btns[j].setAttribute('aria-pressed', 'true');
        var bars = btns[j].querySelector('.bars');
        if (bars) bars.removeAttribute('hidden');
      }
    }

    state.currentPlay = { id: id, tone: tone };
    live('正在播放 ' + (tone ? markTone(item.symbol, tone) : item.symbol));

    audio.src = src;
    var p = audio.play();
    if (p && p.catch) {
      p.catch(function (err) {
        if (err && err.name === 'AbortError') return;
        failAudio();
      });
    }

    var st = loadStore();
    if (st.played.indexOf(id) === -1) {
      st.played.push(id);
      saveStore(st);
      paintProgress();
    }
    for (var k = 0; k < cards.length; k++) cards[k].classList.add('is-heard');
  }

  function renderCard(item, heardSet) {
    var isGap = !item.audio || item.audio.status === 'gap';
    var isHeard = !!heardSet[item.id];
    var active = state.currentPlay && state.currentPlay.id === item.id;
    var playingDef = active && state.currentPlay.tone === 0;

    if (isGap) {
      return (
        '<article class="py-card is-gap" data-id="' + esc(item.id) + '" aria-label="' + esc(item.symbol) + '，暂缺录音">' +
          '<div class="py-card-top">' +
            '<span class="py-gap-badge">暂缺录音</span>' +
            (item.example_char ? '<span class="py-ex-char">' + esc(item.example_char) + '</span>' : '') +
          '</div>' +
          '<div class="py-gap-body">' +
            '<span class="py-symbol">' + esc(item.symbol) + '</span>' +
            (item.example_word ? '<span class="py-word">' + esc(item.example_word) + '</span>' : '') +
            '<p class="py-gap-note">暂未收录音频，不以 e / ei 代替</p>' +
          '</div>' +
        '</article>'
      );
    }

    var hasTones = item.audio.status === 'available' && Array.isArray(item.audio.tones_available) && item.audio.tones_available.length === 4;
    var tonesHtml = '';
    if (hasTones) {
      var btns = [];
      for (var t = 1; t <= 4; t++) {
        var onT = active && state.currentPlay.tone === t;
        var marked = markTone(item.symbol, t);
        btns.push(
          '<button type="button" class="py-tone-btn cbutton--effect-tamara' + (onT ? ' is-play' : '') + '"' +
            ' data-tone="' + t + '"' +
            (onT ? ' aria-pressed="true"' : '') +
            ' aria-label="播放 ' + esc(marked) + ' 第' + t + '声">' +
            esc(marked) +
          '</button>'
        );
      }
      tonesHtml = '<div class="py-tones" role="group" aria-label="' + esc(item.symbol) + ' 四声">' + btns.join('') + '</div>';
    }

    var cardClass = 'py-card' + (isHeard ? ' is-heard' : '') + (active ? ' is-on' : '');
    return (
      '<article class="' + cardClass + '" data-id="' + esc(item.id) + '">' +
        '<div class="py-card-top">' +
          '<span class="py-heard-dot" aria-hidden="true"></span>' +
          (item.example_char ? '<span class="py-ex-char">' + esc(item.example_char) + '</span>' : '') +
        '</div>' +
        '<button type="button" class="py-main-btn cbutton--effect-tamara' + (playingDef ? ' is-play' : '') + '" data-play-default' +
          (playingDef ? ' aria-pressed="true"' : '') +
          ' aria-label="播放拼音 ' + esc(item.symbol) + '，默认读音">' +
          '<span class="py-symbol">' + esc(item.symbol) + '</span>' +
          (item.example_word ? '<span class="py-word">' + esc(item.example_word) + '</span>' : '') +
          '<span class="py-play-pill">' +
            PLAY_SVG +
            '<span class="bars"' + (playingDef ? '' : ' hidden') + '><i></i><i></i><i></i></span>' +
            '<span>听读音</span>' +
          '</span>' +
        '</button>' +
        '<p class="py-oops">没能播放，再点一次</p>' +
        tonesHtml +
      '</article>'
    );
  }

  function renderAll() {
    var heardSet = getHeardSet();
    var byCat = Object.create(null);
    for (var i = 0; i < state.items.length; i++) {
      var it = state.items[i];
      if (!byCat[it.category]) byCat[it.category] = [];
      byCat[it.category].push(it);
    }

    elRail.innerHTML = CATEGORIES.map(function (cat, idx) {
      var count = (byCat[cat.id] || []).length;
      return '<a href="#cat-' + cat.id + '"' + (idx === 0 ? ' class="is-current"' : '') + '>' +
        esc(cat.short) + '<small>' + count + '</small></a>';
    }).join('');

    elSections.innerHTML = CATEGORIES.map(function (cat) {
      var list = (byCat[cat.id] || []).slice();
      var rank = Object.create(null);
      for (var r = 0; r < cat.order.length; r++) rank[cat.order[r]] = r;
      list.sort(function (a, b) {
        var ra = a.symbol in rank ? rank[a.symbol] : 999;
        var rb = b.symbol in rank ? rank[b.symbol] : 999;
        return ra !== rb ? ra - rb : (a.sort || 0) - (b.sort || 0);
      });
      return (
        '<section class="py-sec" id="cat-' + cat.id + '">' +
          '<header class="py-sec-head">' +
            '<h2>' + esc(cat.title) + '</h2>' +
            '<span class="py-sec-count">' + list.length + ' 项</span>' +
            '<p class="py-sec-desc">' + esc(cat.desc) + '</p>' +
          '</header>' +
          '<div class="py-grid">' +
            list.map(function (item) { return renderCard(item, heardSet); }).join('') +
          '</div>' +
        '</section>'
      );
    }).join('');

    setupRailObserver();
  }

  function setCurrentRail(secId) {
    var links = elRail.querySelectorAll('a');
    for (var i = 0; i < links.length; i++) {
      var on = links[i].getAttribute('href') === '#' + secId;
      links[i].classList.toggle('is-current', on);
      if (on) links[i].setAttribute('aria-current', 'true');
      else links[i].removeAttribute('aria-current');
    }
  }

  function setupRailObserver() {
    if (!('IntersectionObserver' in window)) return;
    var secs = elSections.querySelectorAll('.py-sec');
    if (!secs.length) return;
    var io = new IntersectionObserver(function (entries) {
      if (state.query) return;
      var best = null;
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        if (!best || entries[i].intersectionRatio >= best.intersectionRatio) best = entries[i];
      }
      if (best) setCurrentRail(best.target.id);
    }, { rootMargin: '-25% 0px -60% 0px', threshold: [0.08, 0.3] });
    for (var j = 0; j < secs.length; j++) io.observe(secs[j]);
  }

  function normalizeQuery(str) {
    return String(str || '').trim().toLowerCase().replace(/v/g, 'ü');
  }

  function applySearch(raw) {
    state.query = raw.trim();
    elSearchClear.hidden = !state.query;
    if (!state.query) {
      elSearchResults.hidden = true;
      elSections.hidden = false;
      elRail.hidden = false;
      return;
    }

    var q = state.query.toLowerCase();
    var qU = normalizeQuery(raw);
    var hits = [];
    for (var i = 0; i < state.items.length; i++) {
      var it = state.items[i];
      var sym = (it.symbol || '').toLowerCase();
      var symV = sym.replace(/ü/g, 'v');
      var ex = (it.example_char || '') + ' ' + (it.example_word || '');
      var score = 0;
      if (sym === q || sym === qU || symV === q) score = 100;
      else if (sym.indexOf(q) === 0 || sym.indexOf(qU) === 0 || symV.indexOf(q) === 0) score = 80;
      else if (sym.indexOf(q) !== -1 || sym.indexOf(qU) !== -1 || symV.indexOf(q) !== -1) score = 60;
      else if (ex.indexOf(state.query) !== -1) score = 50;
      if (score > 0) hits.push({ item: it, score: score });
    }
    hits.sort(function (a, b) { return b.score - a.score || (a.item.sort || 0) - (b.item.sort || 0); });

    elSections.hidden = true;
    elRail.hidden = true;
    elSearchResults.hidden = false;

    if (!hits.length) {
      elResultsSummary.textContent = '搜索 “' + state.query + '” · 0 个结果';
      elResultsGrid.innerHTML = '';
      elResultsEmpty.hidden = false;
      live('没有找到与 ' + state.query + ' 匹配的拼音');
      return;
    }

    elResultsEmpty.hidden = true;
    elResultsSummary.textContent = '找到 ' + hits.length + ' 项';
    var heardSet = getHeardSet();
    elResultsGrid.innerHTML = hits.map(function (h) { return renderCard(h.item, heardSet); }).join('');
    live('找到 ' + hits.length + ' 项拼音');
  }

  function clearSearch() {
    elSearchInput.value = '';
    applySearch('');
    elSearchInput.focus();
  }

  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;

    var spkBtn = target.closest('[data-speaker]');
    if (spkBtn) {
      triggerTamara(spkBtn);
      var nextSpk = spkBtn.getAttribute('data-speaker') === 'MV2' ? 'MV2' : 'FV1';
      if (nextSpk !== state.speaker) {
        stopAudio();
        state.speaker = nextSpk;
        var st = loadStore();
        st.speaker = nextSpk;
        saveStore(st);
        paintSpeaker();
        live('已切换到' + (nextSpk === 'MV2' ? '男声' : '女声'));
      }
      return;
    }

    var toneBtn = target.closest('[data-tone]');
    if (toneBtn) {
      triggerTamara(toneBtn);
      var cardT = toneBtn.closest('.py-card');
      if (cardT) playItem(cardT.getAttribute('data-id'), parseInt(toneBtn.getAttribute('data-tone'), 10));
      return;
    }

    var defBtn = target.closest('[data-play-default]');
    if (defBtn) {
      triggerTamara(defBtn);
      var cardD = defBtn.closest('.py-card');
      if (cardD) playItem(cardD.getAttribute('data-id'), 0);
      return;
    }

    var railLink = target.closest('#py-rail a');
    if (railLink) {
      var href = railLink.getAttribute('href') || '';
      if (href.charAt(0) === '#') {
        var el = document.getElementById(href.slice(1));
        if (el) {
          e.preventDefault();
          var nav = document.querySelector('.topbar');
          var navH = nav ? nav.offsetHeight : 0;
          var railH = elRail ? elRail.offsetHeight + 12 : 0;
          var y = window.pageYOffset + el.getBoundingClientRect().top - navH - railH - 8;
          window.scrollTo({ top: y < 0 ? 0 : y, left: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
          setCurrentRail(href.slice(1));
        }
      }
    }
  });

  elSearchInput.addEventListener('input', function () { applySearch(elSearchInput.value); });
  elSearchClear.addEventListener('click', clearSearch);
  elResultsReset.addEventListener('click', clearSearch);
  elEmptyClear.addEventListener('click', clearSearch);
  window.addEventListener('pagehide', stopAudio);

  // Boot: restore speaker & fetch inventory + manifest
  state.speaker = loadStore().speaker;
  paintSpeaker();

  Promise.all([
    fetch(INV_URL).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }),
    fetch(MANIFEST_URL).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
  ]).then(function (res) {
    var inv = res[0];
    var man = res[1];
    state.items = Array.isArray(inv.items) ? inv.items : [];
    var playable = 0;
    for (var i = 0; i < state.items.length; i++) {
      var it = state.items[i];
      state.byId[it.id] = it;
      if (it.audio && it.audio.status !== 'gap') playable++;
    }
    state.playableTotal = playable;
    var mItems = Array.isArray(man.items) ? man.items : [];
    for (var j = 0; j < mItems.length; j++) {
      state.manifestById[mItems[j].id] = mItems[j];
    }
    paintProgress();
    renderAll();
  }).catch(function (err) {
    elSections.innerHTML =
      '<div class="py-empty glass">' +
        '<p class="py-empty-title">拼音音库加载失败</p>' +
        '<p class="py-empty-sub">请通过本地预览服务打开此页面（' + esc(err && err.message || '网络错误') + '）。</p>' +
      '</div>';
  });
})();
