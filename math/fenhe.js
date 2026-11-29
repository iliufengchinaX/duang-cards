(function () {
  'use strict';

  var MIN_N = 2;
  var MAX_N = 10;
  var DEFAULT_N = 5;
  var STORE_KEY = 'duang.math.fenhe';
  var GEM_SRC = 'assets/lapis.png';

  var CN_NUM = {
    1: '一',
    2: '二',
    3: '三',
    4: '四',
    5: '五',
    6: '六',
    7: '七',
    8: '八',
    9: '九',
    10: '十'
  };

  var elTitle = document.getElementById('num-title');
  var elRail = document.getElementById('num-rail');
  var elTrays = document.getElementById('trays');
  var elTrayLeft = document.getElementById('tray-left');
  var elTrayRight = document.getElementById('tray-right');
  var elGemsLeft = document.getElementById('gems-left');
  var elGemsRight = document.getElementById('gems-right');
  var elCountLeft = document.getElementById('count-left');
  var elCountRight = document.getElementById('count-right');
  var elSentence = document.getElementById('sentence');
  var elSentSplit = document.getElementById('sent-split');
  var elSentJoin = document.getElementById('sent-join');
  var elBtnListen = document.getElementById('btn-listen');
  var elSplits = document.getElementById('splits');
  var elBtnAgain = document.getElementById('btn-again');
  var elLive = document.getElementById('live');

  var state = {
    n: DEFAULT_N,
    left: 2,
    right: 3
  };

  var audio = new Audio();
  audio.preload = 'none';
  var playToken = 0;

  function clampN(val) {
    var num = parseInt(val, 10);
    if (!isFinite(num) || num < MIN_N || num > MAX_N) return null;
    return num;
  }

  function getSplits(n) {
    var list = [];
    for (var a = 1; a <= n - 1; a++) {
      list.push([a, n - a]);
    }
    return list;
  }

  function defaultSplit(n) {
    var left = Math.floor(n / 2);
    return [left, n - left];
  }

  function isValidSplit(n, left, right) {
    return left >= 1 && right >= 1 && left + right === n;
  }

  function loadLast() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data.last !== 'number') return null;
      return clampN(data.last);
    } catch (err) {
      return null;
    }
  }

  function saveLast(n) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ last: n }));
    } catch (err) {}
  }

  function readUrlN() {
    try {
      var params = new URLSearchParams(location.search);
      var qn = clampN(params.get('n'));
      if (qn !== null) return qn;
    } catch (err) {}
    var hash = (location.hash || '').replace(/^#/, '').replace(/^n=/i, '');
    return clampN(hash);
  }

  function syncUrl(n, push) {
    var targetHash = '#' + n;
    if (location.hash === targetHash) return;
    try {
      if (push) history.pushState(null, '', targetHash);
      else history.replaceState(null, '', targetHash);
    } catch (err) {
      location.hash = targetHash;
    }
  }

  function announce(text) {
    if (elLive) elLive.textContent = text;
  }

  function setPlayingUi(on) {
    if (!elBtnListen) return;
    elBtnListen.classList.toggle('is-playing', !!on);
    elBtnListen.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function stopSpeech() {
    playToken++;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch (err) {}
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch (err) {}
    setPlayingUi(false);
  }

  function pickZhVoice() {
    if (!('speechSynthesis' in window)) return null;
    var voices = window.speechSynthesis.getVoices() || [];
    for (var i = 0; i < voices.length; i++) {
      if (/^zh[-_]CN/i.test(voices[i].lang)) return voices[i];
    }
    for (var j = 0; j < voices.length; j++) {
      if (/^zh/i.test(voices[j].lang)) return voices[j];
    }
    return null;
  }

  function speakWithSynthesis(n, a, b, token) {
    if (!('speechSynthesis' in window)) {
      setPlayingUi(false);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      var s1 = CN_NUM[n] + '可以分成' + CN_NUM[a] + '和' + CN_NUM[b] + '。';
      var s2 = CN_NUM[a] + '和' + CN_NUM[b] + '合起来是' + CN_NUM[n] + '。';
      var voice = pickZhVoice();

      var u1 = new SpeechSynthesisUtterance(s1);
      u1.lang = 'zh-CN';
      u1.rate = 0.82;
      if (voice) u1.voice = voice;

      var u2 = new SpeechSynthesisUtterance(s2);
      u2.lang = 'zh-CN';
      u2.rate = 0.82;
      if (voice) u2.voice = voice;

      u2.onend = function () {
        if (token === playToken) setPlayingUi(false);
      };
      u2.onerror = function () {
        if (token === playToken) setPlayingUi(false);
      };
      u1.onerror = function () {
        if (token === playToken) setPlayingUi(false);
      };

      setPlayingUi(true);
      window.speechSynthesis.speak(u1);
      window.speechSynthesis.speak(u2);
    } catch (err) {
      setPlayingUi(false);
    }
  }

  function speakSplit(n, a, b) {
    if (!isValidSplit(n, a, b)) return;
    stopSpeech();
    var token = playToken;
    var src = 'audio/' + n + '_' + a + '_' + b + '.m4a';
    setPlayingUi(true);

    audio.onended = function () {
      if (token === playToken) setPlayingUi(false);
    };
    audio.onerror = function () {
      if (token !== playToken) return;
      speakWithSynthesis(n, a, b, token);
    };

    audio.src = src;
    var pending = audio.play();
    if (pending && typeof pending.catch === 'function') {
      pending.catch(function (err) {
        if (token !== playToken) return;
        if (err && err.name === 'AbortError') return;
        speakWithSynthesis(n, a, b, token);
      });
    }
  }

  function densityFor(count) {
    if (count >= 7) return 's';
    if (count >= 4) return 'm';
    return 'l';
  }

  function renderTray(container, trayEl, countEl, count, side, animatePop) {
    container.innerHTML = '';
    container.setAttribute('data-density', densityFor(count));
    trayEl.classList.toggle('is-empty', count === 0);
    countEl.textContent = String(count);

    var sideLabel = side === 'left' ? '左边宝石，拖到右边' : '右边宝石，拖到左边';
    for (var i = 0; i < count; i++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = animatePop ? 'gem is-pop' : 'gem';
      btn.setAttribute('data-side', side);
      btn.setAttribute('aria-label', sideLabel);
      var img = document.createElement('img');
      img.src = GEM_SRC;
      img.alt = '';
      img.width = 68;
      img.height = 68;
      img.draggable = false;
      btn.appendChild(img);
      container.appendChild(btn);
    }
  }

  function renderRail() {
    var links = elRail.querySelectorAll('a[data-n]');
    for (var i = 0; i < links.length; i++) {
      var num = clampN(links[i].getAttribute('data-n'));
      var on = num === state.n;
      links[i].classList.toggle('is-current', on);
      if (on) links[i].setAttribute('aria-current', 'page');
      else links[i].removeAttribute('aria-current');
    }
  }

  function renderSplits() {
    var list = getSplits(state.n);
    var valid = isValidSplit(state.n, state.left, state.right);
    elSplits.innerHTML = '';

    for (var i = 0; i < list.length; i++) {
      var a = list[i][0];
      var b = list[i][1];
      var btn = document.createElement('button');
      btn.type = 'button';
      var isOn = valid && a === state.left && b === state.right;
      btn.className = isOn ? 'split is-on' : 'split';
      btn.setAttribute('data-a', String(a));
      btn.setAttribute('data-b', String(b));
      btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
      if (list.length === 1) btn.setAttribute('data-only', 'true');
      btn.textContent = a + ' 和 ' + b;
      elSplits.appendChild(btn);
    }
  }

  function renderSentence() {
    var valid = isValidSplit(state.n, state.left, state.right);
    elSentence.classList.toggle('is-waiting', !valid);
    if (valid) {
      elSentSplit.textContent = state.n + ' 可以分成 ' + state.left + ' 和 ' + state.right + '。';
      elSentJoin.textContent = state.left + ' 和 ' + state.right + ' 合起来是 ' + state.n + '。';
      elBtnListen.disabled = false;
      elBtnListen.setAttribute('aria-label', '听：' + state.n + '可以分成' + state.left + '和' + state.right);
    } else {
      elSentSplit.textContent = '把宝石分到两边看看。';
      elSentJoin.textContent = '两边都有宝石，就可以听这一种分法。';
      elBtnListen.disabled = true;
      elBtnListen.setAttribute('aria-label', '两边都有宝石后就可以听');
    }
  }

  function renderAll(animatePop) {
    document.title = state.n + ' · 10以内分与合 · Hello Duang';
    elTitle.textContent = String(state.n);
    renderRail();
    renderTray(elGemsLeft, elTrayLeft, elCountLeft, state.left, 'left', animatePop);
    renderTray(elGemsRight, elTrayRight, elCountRight, state.right, 'right', animatePop);
    renderSentence();
    renderSplits();
  }

  function selectNumber(n, opts) {
    var nextN = clampN(n);
    if (nextN === null) return;
    stopSpeech();
    var def = defaultSplit(nextN);
    state.n = nextN;
    state.left = def[0];
    state.right = def[1];
    saveLast(nextN);
    if (!opts || opts.syncUrl !== false) {
      syncUrl(nextN, !!(opts && opts.push));
    }
    renderAll(true);
    announce('已切换到数字 ' + nextN);
  }

  function selectSplit(a, b, shouldSpeak) {
    if (!isValidSplit(state.n, a, b)) return;
    state.left = a;
    state.right = b;
    renderAll(false);
    if (shouldSpeak) speakSplit(state.n, a, b);
  }

  function reshuffle() {
    stopSpeech();
    var list = getSplits(state.n);
    if (list.length === 1) {
      state.left = list[0][0];
      state.right = list[0][1];
      renderAll(true);
      announce('2 可以分成 1 和 1');
      return;
    }
    var others = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i][0] !== state.left || list[i][1] !== state.right) {
        others.push(list[i]);
      }
    }
    var pick = others[Math.floor(Math.random() * others.length)] || list[0];
    state.left = pick[0];
    state.right = pick[1];
    renderAll(true);
    announce('换成分法 ' + state.left + ' 和 ' + state.right);
  }

  function moveOneGem(fromSide, toSide) {
    if (fromSide === toSide) return;
    if (fromSide === 'left' && toSide === 'right' && state.left > 0) {
      state.left -= 1;
      state.right += 1;
    } else if (fromSide === 'right' && toSide === 'left' && state.right > 0) {
      state.right -= 1;
      state.left += 1;
    } else {
      return;
    }

    renderAll(false);
    if (isValidSplit(state.n, state.left, state.right)) {
      speakSplit(state.n, state.left, state.right);
    } else {
      stopSpeech();
    }
  }

  // Rail clicks
  elRail.addEventListener('click', function (e) {
    var link = e.target && e.target.closest ? e.target.closest('a[data-n]') : null;
    if (!link) return;
    e.preventDefault();
    var num = clampN(link.getAttribute('data-n'));
    if (num !== null) selectNumber(num, { push: true });
  });

  // Split chip clicks
  elSplits.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.split') : null;
    if (!btn) return;
    var a = parseInt(btn.getAttribute('data-a'), 10);
    var b = parseInt(btn.getAttribute('data-b'), 10);
    selectSplit(a, b, true);
  });

  // Listen button
  elBtnListen.addEventListener('click', function () {
    if (!isValidSplit(state.n, state.left, state.right)) return;
    speakSplit(state.n, state.left, state.right);
  });

  // Again / reshuffle button
  elBtnAgain.addEventListener('click', reshuffle);

  // Keyboard support for gems (ArrowLeft / ArrowRight)
  elTrays.addEventListener('keydown', function (e) {
    var gem = e.target && e.target.closest ? e.target.closest('.gem') : null;
    if (!gem) return;
    var side = gem.getAttribute('data-side');
    if (e.key === 'ArrowRight' && side === 'left') {
      e.preventDefault();
      moveOneGem('left', 'right');
    } else if (e.key === 'ArrowLeft' && side === 'right') {
      e.preventDefault();
      moveOneGem('right', 'left');
    }
  });

  // Pointer-based drag & drop (works across iOS/Android touch and desktop mouse)
  var drag = null;

  function hitTraySide(x, y) {
    var leftRect = elTrayLeft.getBoundingClientRect();
    var rightRect = elTrayRight.getBoundingClientRect();
    var traysRect = elTrays.getBoundingClientRect();
    var padX = 36;
    var padY = 48;

    if (
      x < traysRect.left - padX ||
      x > traysRect.right + padX ||
      y < traysRect.top - padY ||
      y > traysRect.bottom + padY
    ) {
      return null;
    }

    var midX = (leftRect.right + rightRect.left) / 2;
    return x < midX ? 'left' : 'right';
  }

  function clearDropHighlight() {
    elTrayLeft.classList.remove('is-drop');
    elTrayRight.classList.remove('is-drop');
  }

  function cleanupDrag() {
    if (!drag) return;
    if (drag.ghost && drag.ghost.parentNode) {
      drag.ghost.parentNode.removeChild(drag.ghost);
    }
    if (drag.el) {
      drag.el.classList.remove('is-dragging');
    }
    clearDropHighlight();
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    drag = null;
  }

  function startGhost(d, x, y) {
    var img = d.el.querySelector('img');
    var rect = img ? img.getBoundingClientRect() : d.el.getBoundingClientRect();
    var ghost = document.createElement('img');
    ghost.src = GEM_SRC;
    ghost.alt = '';
    ghost.className = 'gem-ghost';
    ghost.style.width = Math.max(40, Math.round(rect.width)) + 'px';
    ghost.style.height = Math.max(40, Math.round(rect.height)) + 'px';
    ghost.style.left = x + 'px';
    ghost.style.top = y + 'px';
    document.body.appendChild(ghost);
    d.ghost = ghost;
    d.el.classList.add('is-dragging');
    d.active = true;
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    var dx = e.clientX - drag.startX;
    var dy = e.clientY - drag.startY;
    if (!drag.active && Math.hypot(dx, dy) >= 6) {
      startGhost(drag, e.clientX, e.clientY);
    }
    if (!drag.active) return;

    drag.ghost.style.left = e.clientX + 'px';
    drag.ghost.style.top = e.clientY + 'px';

    var over = hitTraySide(e.clientX, e.clientY);
    elTrayLeft.classList.toggle('is-drop', over === 'left' && drag.fromSide !== 'left');
    elTrayRight.classList.toggle('is-drop', over === 'right' && drag.fromSide !== 'right');
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    var wasActive = drag.active;
    var fromSide = drag.fromSide;
    var dropSide = wasActive ? hitTraySide(e.clientX, e.clientY) : null;
    cleanupDrag();
    if (wasActive && dropSide && dropSide !== fromSide) {
      moveOneGem(fromSide, dropSide);
    } else if (!wasActive) {
      moveOneGem(fromSide, fromSide === 'left' ? 'right' : 'left');
    }
  }

  function onPointerCancel(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    cleanupDrag();
  }

  elTrays.addEventListener('pointerdown', function (e) {
    if (e.button && e.button !== 0) return;
    var gem = e.target && e.target.closest ? e.target.closest('.gem') : null;
    if (!gem) return;
    e.preventDefault();
    cleanupDrag();
    drag = {
      pointerId: e.pointerId,
      el: gem,
      fromSide: gem.getAttribute('data-side'),
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      ghost: null
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
  });

  window.addEventListener('hashchange', function () {
    var urlN = readUrlN();
    if (urlN !== null && urlN !== state.n) {
      selectNumber(urlN, { syncUrl: false });
    }
  });

  window.addEventListener('pagehide', stopSpeech);

  // Initialize from URL -> localStorage -> default 5
  var initialN = readUrlN();
  if (initialN === null) initialN = loadLast();
  if (initialN === null) initialN = DEFAULT_N;
  selectNumber(initialN, { push: false });

  // Pre-warm speechSynthesis voice list if available
  if ('speechSynthesis' in window && typeof window.speechSynthesis.getVoices === 'function') {
    window.speechSynthesis.getVoices();
  }
})();
