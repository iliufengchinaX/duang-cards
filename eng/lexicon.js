(function () {
  var STORE = 'duang.wb';
  var DATA_URL = 'lexicon-data.json';

  var audio = new Audio();
  audio.preload = 'none';
  var SLOW_EXAMPLE_RATE = 0.72;

  function applyPlaybackRate(rate) {
    try {
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;
      if ('preservesPitch' in audio) audio.preservesPitch = true;
      if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
    } catch (e) {}
  }

  var state = {
    data: null,
    query: '',
    currentPlay: null, // { id, kind: 'word' | 'example' | 'example-slow', rate, card, btn }
    unitObserver: null
  };

  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // DOM references
  var searchInput = document.getElementById('lex-search-input');
  var searchClear = document.getElementById('lex-search-clear');
  var bankPanel = document.getElementById('lex-bank');
  var azRail = document.getElementById('az-rail');
  var azSheets = document.getElementById('az-sheets');
  var searchResultsSec = document.getElementById('lex-search-results');
  var resultsSummary = document.getElementById('lex-results-summary');
  var resultsGrid = document.getElementById('lex-results-grid');
  var resultsEmpty = document.getElementById('lex-results-empty');
  var resultsReset = document.getElementById('lex-results-reset');
  var emptyClear = document.getElementById('lex-empty-clear');
  var liveEl = document.getElementById('live');

  function live(msg) {
    if (liveEl) liveEl.textContent = msg;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function findCardsById(id) {
    var all = document.querySelectorAll('.lex-card');
    var hits = [];
    for (var i = 0; i < all.length; i++) {
      if (all[i].getAttribute('data-id') === id) hits.push(all[i]);
    }
    return hits;
  }

  // Strip Chinese tone marks & spaces for forgiving pinyin search
  var TONE_MAP = {
    'ā': 'a', 'á': 'a', 'ǎ': 'a', 'à': 'a',
    'ē': 'e', 'é': 'e', 'ě': 'e', 'è': 'e',
    'ī': 'i', 'í': 'i', 'ǐ': 'i', 'ì': 'i',
    'ō': 'o', 'ó': 'o', 'ǒ': 'o', 'ò': 'o',
    'ū': 'u', 'ú': 'u', 'ǔ': 'u', 'ù': 'u',
    'ǖ': 'v', 'ǘ': 'v', 'ǚ': 'v', 'ǜ': 'v', 'ü': 'v'
  };

  function stripPinyin(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/g, function (ch) {
        return TONE_MAP[ch] || ch;
      });
  }

  function compactText(str) {
    return String(str || '').toLowerCase().replace(/[\s\-_'"’.,!?]/g, '');
  }

  // LocalStorage progress (shared with cards/index.html via duang.wb)
  function loadProgress() {
    var empty = { played: [], last: '', practice: false };
    try {
      var raw = localStorage.getItem(STORE);
      if (!raw) return empty;
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.played)) return empty;
      return {
        played: parsed.played,
        last: parsed.last || '',
        practice: !!parsed.practice
      };
    } catch (e) {
      return empty;
    }
  }

  function saveProgress(prog) {
    try {
      localStorage.setItem(STORE, JSON.stringify(prog));
    } catch (e) {}
  }

  function getHeardSet() {
    var prog = loadProgress();
    var map = Object.create(null);
    for (var i = 0; i < prog.played.length; i++) {
      map[prog.played[i]] = true;
    }
    return map;
  }

  function paintProgress() {
    var prog = loadProgress();
    var total = state.data && state.data.words ? state.data.words.length : 203;
    var count = Math.min(prog.played.length, total);
    var nodes = document.querySelectorAll('[data-progress]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute('data-total', String(total));
      nodes[i].textContent = '已听 ' + count + ' / ' + total;
    }
    var meters = document.querySelectorAll('[data-meter]');
    var pct = Math.max(0, Math.min(100, (count / (total || 1)) * 100));
    for (var j = 0; j < meters.length; j++) {
      meters[j].setAttribute('aria-valuemax', String(total));
      meters[j].setAttribute('aria-valuenow', String(count));
      var bar = meters[j].firstElementChild;
      if (bar) bar.style.width = pct + '%';
    }
  }

  // Tamara click effect (Codrops ClickEffects)
  function triggerTamaraButton(el) {
    if (!el || reducedMotion) return;
    el.classList.remove('cbutton--click');
    void el.offsetWidth;
    el.classList.add('cbutton--click');
    clearTimeout(el._tamaraTimer);
    el._tamaraTimer = setTimeout(function () {
      el.classList.remove('cbutton--click');
    }, 540);
  }

  function triggerTamaraCard(card, clientX, clientY) {
    if (!card || reducedMotion) return;
    var rect = card.getBoundingClientRect();
    var x = typeof clientX === 'number' && clientX > 0 ? clientX - rect.left : rect.width / 2;
    var y = typeof clientY === 'number' && clientY > 0 ? clientY - rect.top : rect.height / 2;
    var ring = document.createElement('span');
    ring.className = 'tamara-ring';
    ring.setAttribute('aria-hidden', 'true');
    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    card.appendChild(ring);
    setTimeout(function () {
      if (ring.parentNode) ring.parentNode.removeChild(ring);
    }, 540);
  }

  // Highlight target word once in English example sentence
  function formatExampleEn(sentence, word) {
    var safeSentence = esc(sentence);
    if (!word) return safeSentence;
    var escapedWord = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    var re = new RegExp('(\\b' + escapedWord + '\\b)', 'i');
    var m = sentence.match(re);
    if (!m) return safeSentence;
    var idx = m.index;
    return (
      esc(sentence.slice(0, idx)) +
      '<mark>' + esc(m[0]) + '</mark>' +
      esc(sentence.slice(idx + m[0].length))
    );
  }

  function formatWordHeading(item) {
    var w = item.word || '';
    if (!w) return '';
    var lt = (item.letter || '').toUpperCase();
    if (lt && w.charAt(0).toUpperCase() === lt) {
      return '<span class="cap">' + esc(w.charAt(0)) + '</span>' + esc(w.slice(1));
    }
    if (lt === 'X' && w.charAt(w.length - 1).toLowerCase() === 'x') {
      return esc(w.slice(0, -1)) + '<span class="cap">' + esc(w.charAt(w.length - 1)) + '</span>';
    }
    return esc(w);
  }

  var PLAY_SVG = '<svg class="lex-ico-play" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2.2 1.2v9.6L10.6 6z" fill="currentColor"/></svg>';
  var FLIP_SVG = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M13 7a5 5 0 0 0-8.6-3.4M3 9a5 5 0 0 0 8.6 3.4M4.4 1.6v2.3h2.3M11.6 14.4v-2.3H9.3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function renderCard(item, opts) {
    opts = opts || {};
    var hasWordAudio = !!item.audio_n;
    var hasExampleAudio = !!item.example_audio;
    var isHeard = opts.heardSet && !!opts.heardSet[item.word];

    var hasTheme = !!item.theme_zh;
    var badgeText = hasTheme ? item.theme_zh : ('字母 ' + item.letter);
    var badgeClass = hasTheme ? 'lex-badge lex-badge-theme' : 'lex-badge lex-badge-letter';

    var activePlay = state.currentPlay && state.currentPlay.id === item.id;
    var playingWord = activePlay && state.currentPlay.kind === 'word';
    var playingExample = activePlay && state.currentPlay.kind === 'example';
    var playingExampleSlow = activePlay && state.currentPlay.kind === 'example-slow';

    var frontAudioHtml = hasWordAudio
      ? '<div class="lex-audio-row">' +
          '<button class="lex-play lex-play-primary cbutton--effect-tamara' + (playingWord ? ' is-play' : '') + '" type="button" data-play="word"' +
            (playingWord ? ' aria-pressed="true"' : '') +
            ' aria-label="播放单词 ' + esc(item.word) + '">' +
            PLAY_SVG +
            '<span class="bars"' + (playingWord ? '' : ' hidden') + '><i></i><i></i><i></i></span>' +
            '<span>听单词</span>' +
          '</button>' +
        '</div>'
      : '<div class="lex-audio-row">' +
          '<button class="lex-play lex-play-disabled" type="button" disabled aria-disabled="true" aria-label="' + esc(item.word) + ' 暂无单词音频">' +
            PLAY_SVG +
            '<span>暂无音频</span>' +
          '</button>' +
        '</div>';

    var backAudioHtml = hasExampleAudio
      ? '<div class="lex-audio-row lex-back-audio-row">' +
          '<button class="lex-play lex-play-sm lex-play-primary cbutton--effect-tamara' + (playingExample ? ' is-play' : '') + '" type="button" data-play="example"' +
            (playingExample ? ' aria-pressed="true"' : '') +
            ' aria-label="正常语速播放例句 ' + esc(item.example_en) + '">' +
            PLAY_SVG +
            '<span class="bars"' + (playingExample ? '' : ' hidden') + '><i></i><i></i><i></i></span>' +
            '<span>正常</span>' +
          '</button>' +
          '<button class="lex-play lex-play-sm lex-play-secondary cbutton--effect-tamara' + (playingExampleSlow ? ' is-play' : '') + '" type="button" data-play="example-slow"' +
            (playingExampleSlow ? ' aria-pressed="true"' : '') +
            ' aria-label="慢速播放例句 ' + esc(item.example_en) + '">' +
            PLAY_SVG +
            '<span class="bars"' + (playingExampleSlow ? '' : ' hidden') + '><i></i><i></i><i></i></span>' +
            '<span>慢速</span>' +
          '</button>' +
        '</div>'
      : '<div class="lex-audio-row lex-back-audio-row lex-back-audio-single">' +
          '<button class="lex-play lex-play-sm lex-play-disabled" type="button" disabled aria-disabled="true" aria-label="暂无例句音频">' +
            PLAY_SVG +
            '<span>暂无例句音频</span>' +
          '</button>' +
        '</div>';

    var pinyinHtml = item.pinyin
      ? '<p class="lex-pinyin">' + esc(item.pinyin) + '</p>'
      : '';

    var cardClass = 'lex-card' + (isHeard ? ' is-heard' : '') + (activePlay ? ' is-on' : '');

    return (
      '<article class="' + cardClass + '" tabindex="0" role="button" aria-expanded="false"' +
        ' aria-label="' + esc(item.word) + '，轻点翻面查看中文和例句"' +
        ' data-id="' + esc(item.id) + '"' +
        ' data-word="' + esc(item.word) + '"' +
        ' data-letter="' + esc(item.letter || '') + '"' +
        (hasWordAudio ? ' data-n="' + esc(item.audio_n) + '"' : '') +
        (hasExampleAudio ? ' data-ex-audio="' + esc(item.example_audio) + '"' : '') +
      '>' +
        '<div class="lex-card-inner">' +
          '<div class="lex-face lex-front" aria-hidden="false">' +
            '<div class="lex-card-top">' +
              '<span class="' + badgeClass + '">' +
                '<span class="lex-heard-dot" aria-hidden="true"></span>' +
                esc(badgeText) +
              '</span>' +
              '<span class="lex-flip-cue" aria-hidden="true">' + FLIP_SVG + '<span>翻面</span></span>' +
            '</div>' +
            '<div class="lex-art-wrap">' +
              '<img src="' + esc(item.img) + '" alt="' + esc(item.word) + '" width="320" height="320" loading="lazy" decoding="async">' +
            '</div>' +
            '<div class="lex-front-copy">' +
              '<h3 class="lex-word">' + formatWordHeading(item) + '</h3>' +
              '<p class="lex-ipa">' + esc(item.ipa) + '</p>' +
              '<p class="lex-oops">没能播放，再点一次</p>' +
            '</div>' +
            frontAudioHtml +
          '</div>' +
          '<div class="lex-face lex-back" aria-hidden="true">' +
            '<div class="lex-back-head">' +
              '<div class="lex-back-word-wrap">' +
                '<p class="lex-back-word">' + esc(item.word) + '</p>' +
                '<p class="lex-back-ipa">' + esc(item.ipa) + '</p>' +
              '</div>' +
              '<span class="lex-flip-cue" aria-hidden="true">' + FLIP_SVG + '<span>正面</span></span>' +
            '</div>' +
            '<div class="lex-back-meaning">' +
              pinyinHtml +
              '<p class="lex-zh-big">' + esc(item.zh) + '</p>' +
            '</div>' +
            '<div class="lex-example">' +
              '<p class="lex-ex-en">' + formatExampleEn(item.example_en, item.word) + '</p>' +
              '<p class="lex-ex-zh">' + esc(item.example_zh) + '</p>' +
            '</div>' +
            '<p class="lex-oops">没能播放，再点一次</p>' +
            backAudioHtml +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }

  // Audio playback controls (single Audio instance: word and example are mutually exclusive)
  function clearPlayUI() {
    if (!state.currentPlay) return;
    var id = state.currentPlay.id;
    var cards = findCardsById(id);
    for (var i = 0; i < cards.length; i++) {
      cards[i].classList.remove('is-on');
      var btns = cards[i].querySelectorAll('.lex-play.is-play');
      for (var j = 0; j < btns.length; j++) {
        btns[j].classList.remove('is-play');
        btns[j].removeAttribute('aria-pressed');
        var bars = btns[j].querySelector('.bars');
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

  function handleAudioError() {
    if (!state.currentPlay) return;
    var id = state.currentPlay.id;
    clearPlayUI();
    var cards = findCardsById(id);
    for (var i = 0; i < cards.length; i++) {
      cards[i].classList.add('is-err');
    }
    live('没能播放，再点一次');
  }

  audio.addEventListener('ended', clearPlayUI);
  audio.addEventListener('error', handleAudioError);
  audio.addEventListener('loadedmetadata', function () {
    if (state.currentPlay && state.currentPlay.rate) {
      applyPlaybackRate(state.currentPlay.rate);
    }
  });

  function togglePlayCard(card, kind, clickedBtn) {
    if (!card) return;
    var isExample = kind === 'example' || kind === 'example-slow';
    var src = isExample ? card.getAttribute('data-ex-audio') : card.getAttribute('data-n');
    if (!src) return; // Missing audio file: never fake playback

    var id = card.getAttribute('data-id');
    var word = card.getAttribute('data-word') || '';
    var letter = card.getAttribute('data-letter') || '';
    var rate = kind === 'example-slow' ? SLOW_EXAMPLE_RATE : 1.0;

    // Clicking the currently playing button stops playback
    if (state.currentPlay && state.currentPlay.id === id && state.currentPlay.kind === kind) {
      stopAudio();
      live('已停止播放 ' + word);
      return;
    }

    stopAudio();

    var sameCards = findCardsById(id);
    for (var c = 0; c < sameCards.length; c++) {
      sameCards[c].classList.remove('is-err');
      sameCards[c].classList.add('is-on');
      var matchingBtns = sameCards[c].querySelectorAll('.lex-play[data-play="' + kind + '"]');
      for (var i = 0; i < matchingBtns.length; i++) {
        matchingBtns[i].classList.add('is-play');
        matchingBtns[i].setAttribute('aria-pressed', 'true');
        var bars = matchingBtns[i].querySelector('.bars');
        if (bars) bars.removeAttribute('hidden');
      }
    }

    state.currentPlay = { id: id, kind: kind, rate: rate, card: card, btn: clickedBtn };
    live((kind === 'example-slow' ? '正在慢速播放例句 ' : kind === 'example' ? '正在播放例句 ' : '正在播放单词 ') + word);

    audio.src = src;
    applyPlaybackRate(rate);
    var pending = audio.play();
    if (pending && pending.then) {
      pending.then(function () {
        if (state.currentPlay && state.currentPlay.id === id && state.currentPlay.kind === kind) {
          applyPlaybackRate(rate);
        }
      }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        handleAudioError();
      });
    } else if (pending && pending.catch) {
      pending.catch(function (err) {
        if (err && err.name === 'AbortError') return;
        handleAudioError();
      });
    }

    // Track listened progress across all 203 words
    if (word) {
      var prog = loadProgress();
      if (prog.played.indexOf(word) === -1) {
        prog.played.push(word);
      }
      if (letter) prog.last = letter;
      saveProgress(prog);
      paintProgress();
      for (var k = 0; k < sameCards.length; k++) {
        sameCards[k].classList.add('is-heard');
      }
    }
  }

  function flipCard(card, clientX, clientY) {
    if (!card) return;
    var next = !card.classList.contains('is-flipped');
    card.classList.toggle('is-flipped', next);
    card.setAttribute('aria-expanded', next ? 'true' : 'false');
    var front = card.querySelector('.lex-front');
    var back = card.querySelector('.lex-back');
    if (front) front.setAttribute('aria-hidden', next ? 'true' : 'false');
    if (back) back.setAttribute('aria-hidden', next ? 'false' : 'true');
    triggerTamaraCard(card, clientX, clientY);
  }

  // Render unified Word Bank A-Z across all 203 words
  function renderWordBank() {
    var heardSet = getHeardSet();
    var allWords = state.data.words || [];
    var byLetter = Object.create(null);

    for (var i = 0; i < allWords.length; i++) {
      var w = allWords[i];
      var lt = (w.letter || w.word.charAt(0) || '').toUpperCase();
      if (!byLetter[lt]) byLetter[lt] = [];
      byLetter[lt].push(w);
    }

    var letters = Object.keys(byLetter).sort();
    for (var j = 0; j < letters.length; j++) {
      byLetter[letters[j]].sort(function (a, b) {
        return a.word.toLowerCase().localeCompare(b.word.toLowerCase());
      });
    }

    azRail.innerHTML = letters.map(function (lt, idx) {
      return '<a href="#L' + lt + '"' + (idx === 0 ? ' class="is-current" aria-current="true"' : '') + '>' + lt + '</a>';
    }).join('');

    var unitNotes = state.data.unit_notes || {};
    azSheets.innerHTML = letters.map(function (lt) {
      var list = byLetter[lt];
      var noteHtml = unitNotes[lt] ? '<span class="note">' + esc(unitNotes[lt]) + '</span>' : '';
      return (
        '<section class="unit" id="L' + lt + '">' +
          '<header class="unit-h">' +
            '<h2>' + lt + '</h2>' +
            '<p class="count">' + list.length + ' 个单词</p>' +
            noteHtml +
          '</header>' +
          '<div class="lex-grid">' +
            list.map(function (item) {
              return renderCard(item, { heardSet: heardSet });
            }).join('') +
          '</div>' +
        '</section>'
      );
    }).join('');

    setupRailObserver();
  }

  function centerRail(anchor) {
    if (!azRail || !anchor) return;
    if (azRail.scrollWidth > azRail.clientWidth + 8) {
      azRail.scrollLeft = anchor.offsetLeft - azRail.clientWidth / 2 + anchor.offsetWidth / 2;
    } else if (azRail.scrollHeight > azRail.clientHeight + 8) {
      azRail.scrollTop = anchor.offsetTop - azRail.clientHeight / 2 + anchor.offsetHeight / 2;
    }
  }

  function setCurrentRail(id) {
    var links = azRail.querySelectorAll('a');
    var found = null;
    for (var i = 0; i < links.length; i++) {
      var on = links[i].getAttribute('href') === '#' + id;
      links[i].classList.toggle('is-current', on);
      if (on) {
        links[i].setAttribute('aria-current', 'true');
        found = links[i];
      } else {
        links[i].removeAttribute('aria-current');
      }
    }
    centerRail(found);
  }

  function setupRailObserver() {
    if (state.unitObserver) {
      state.unitObserver.disconnect();
      state.unitObserver = null;
    }
    if (!('IntersectionObserver' in window)) return;
    var units = azSheets.querySelectorAll('.unit');
    if (!units.length) return;
    state.unitObserver = new IntersectionObserver(function (entries) {
      if (state.query) return;
      var best = null;
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        if (!best || entries[i].intersectionRatio >= best.intersectionRatio) best = entries[i];
      }
      if (best) setCurrentRail(best.target.id);
    }, { rootMargin: '-26% 0px -58% 0px', threshold: [0.1, 0.35] });

    for (var u = 0; u < units.length; u++) {
      state.unitObserver.observe(units[u]);
    }
  }

  // Search across all 203 words (English, Chinese, Pinyin)
  function scoreMatch(item, rawQ, qLower, qCompact, qPinyin, qPinyinCompact) {
    var wLower = item.word.toLowerCase();
    var wCompact = compactText(item.word);
    var zh = item.zh || '';
    var altZh = item.alt_zh || '';
    var pyRaw = (item.pinyin || '').toLowerCase();
    var pyPlain = stripPinyin(pyRaw);
    var pyCompact = pyPlain.replace(/\s+/g, '');

    if (wLower === qLower || wCompact === qCompact || zh === rawQ || pyCompact === qPinyinCompact) return 100;
    if (wLower.indexOf(qLower) === 0 || wCompact.indexOf(qCompact) === 0) return 85;
    if (zh.indexOf(rawQ) === 0 || altZh.indexOf(rawQ) === 0) return 80;
    if (pyPlain.indexOf(qPinyin) === 0 || pyCompact.indexOf(qPinyinCompact) === 0) return 75;
    if (wLower.indexOf(qLower) !== -1 || (qCompact.length >= 2 && wCompact.indexOf(qCompact) !== -1)) return 60;
    if (zh.indexOf(rawQ) !== -1 || altZh.indexOf(rawQ) !== -1) return 55;
    if (pyRaw.indexOf(qLower) !== -1 || pyPlain.indexOf(qPinyin) !== -1 || (qPinyinCompact.length >= 2 && pyCompact.indexOf(qPinyinCompact) !== -1)) return 50;
    if (item.theme_zh && item.theme_zh.indexOf(rawQ) !== -1) return 30;
    if (item.theme_en && item.theme_en.toLowerCase().indexOf(qLower) !== -1) return 25;
    return 0;
  }

  function applySearch(query) {
    if (!state.data) return;
    state.query = query.trim();
    searchClear.hidden = !state.query;

    if (!state.query) {
      searchResultsSec.hidden = true;
      bankPanel.hidden = false;
      return;
    }

    var rawQ = state.query;
    var qLower = rawQ.toLowerCase();
    var qCompact = compactText(rawQ);
    var qPinyin = stripPinyin(rawQ).replace(/\s+/g, ' ').trim();
    var qPinyinCompact = qPinyin.replace(/\s+/g, '');

    var scored = [];
    for (var i = 0; i < state.data.words.length; i++) {
      var item = state.data.words[i];
      var score = scoreMatch(item, rawQ, qLower, qCompact, qPinyin, qPinyinCompact);
      if (score > 0) scored.push({ item: item, score: score });
    }
    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.item.word.toLowerCase().localeCompare(b.item.word.toLowerCase());
    });

    bankPanel.hidden = true;
    searchResultsSec.hidden = false;

    if (!scored.length) {
      resultsSummary.textContent = '搜索 “' + rawQ + '” · 0 个结果';
      resultsGrid.innerHTML = '';
      resultsEmpty.hidden = false;
      live('没有找到与 ' + rawQ + ' 匹配的单词');
      return;
    }

    resultsEmpty.hidden = true;
    resultsSummary.textContent = '找到 ' + scored.length + ' 个单词';
    var heardSet = getHeardSet();
    resultsGrid.innerHTML = scored.map(function (entry) {
      return renderCard(entry.item, { heardSet: heardSet });
    }).join('');
    live('找到 ' + scored.length + ' 个单词');
  }

  function clearSearch() {
    searchInput.value = '';
    applySearch('');
    searchInput.focus();
  }

  function scrollToElement(id, behavior) {
    var el = document.getElementById(id);
    if (!el) return false;
    var nav = document.querySelector('.topbar');
    var navH = nav ? nav.offsetHeight : 0;
    var railH = 0;
    if (azRail && window.innerWidth < 960) {
      railH = azRail.offsetHeight + 8;
    }
    var y = window.pageYOffset + el.getBoundingClientRect().top - navH - railH - 12;
    window.scrollTo({ top: y < 0 ? 0 : y, left: 0, behavior: behavior || 'auto' });
    return true;
  }

  function handleHash(behavior) {
    var raw = (location.hash || '').replace(/^#/, '');
    if (!raw) return;
    if (/^L[A-Z]$/.test(raw)) {
      if (state.query) {
        searchInput.value = '';
        applySearch('');
      }
      setTimeout(function () {
        if (scrollToElement(raw, behavior)) setCurrentRail(raw);
      }, 20);
    }
  }

  // Event delegation
  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;

    // Play button click (NEVER flips card)
    var playBtn = target.closest('[data-play]');
    if (playBtn) {
      e.stopPropagation();
      if (playBtn.disabled) return;
      triggerTamaraButton(playBtn);
      var card = playBtn.closest('.lex-card');
      var rawKind = playBtn.getAttribute('data-play');
      var kind = (rawKind === 'example' || rawKind === 'example-slow') ? rawKind : 'word';
      togglePlayCard(card, kind, playBtn);
      return;
    }

    // Clicking disabled play button or audio row also NEVER flips card
    if (target.closest('.lex-audio-row')) {
      e.stopPropagation();
      return;
    }

    // A-Z rail anchor click
    var railLink = target.closest('#az-rail a');
    if (railLink) {
      var href = railLink.getAttribute('href') || '';
      if (href.charAt(0) === '#') {
        e.preventDefault();
        var id = href.slice(1);
        if (location.hash !== href) {
          try { history.pushState(null, '', href); } catch (err) {}
        }
        scrollToElement(id, reducedMotion ? 'auto' : 'smooth');
        setCurrentRail(id);
      }
      return;
    }

    // Flashcard flip click
    var lexCard = target.closest('.lex-card');
    if (lexCard) {
      flipCard(lexCard, e.clientX, e.clientY);
    }
  });

  // Keyboard support for flipping cards with Enter / Space
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var active = document.activeElement;
    if (!active || !active.classList || !active.classList.contains('lex-card')) return;
    e.preventDefault();
    flipCard(active);
  });

  // Search events
  searchInput.addEventListener('input', function () {
    applySearch(searchInput.value);
  });

  searchClear.addEventListener('click', clearSearch);
  resultsReset.addEventListener('click', clearSearch);
  emptyClear.addEventListener('click', clearSearch);

  window.addEventListener('hashchange', function () {
    handleHash('auto');
  });

  // Boot: load unified 203-word JSON
  fetch(DATA_URL)
    .then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then(function (data) {
      state.data = data;
      var total = data.words ? data.words.length : (data.total || 203);
      var elAll = document.querySelector('[data-total-all]');
      if (elAll) elAll.textContent = String(total);

      paintProgress();
      renderWordBank();
      handleHash('auto');
    })
    .catch(function (err) {
      azSheets.innerHTML =
        '<div class="lex-empty glass">' +
          '<p class="lex-empty-title">词库数据加载失败</p>' +
          '<p class="lex-empty-sub">请通过本地预览服务打开此页面（' + esc(err && err.message || '网络错误') + '）。</p>' +
        '</div>';
    });
})();
