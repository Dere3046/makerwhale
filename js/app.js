(function () {
  'use strict';

  var allGames = window.__GAMES__ || [];
  var activeTag = null;
  var allTags = [];
  var searchQuery = '';

  var CARD_GRADIENTS = [
    'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
    'linear-gradient(135deg, #ede9fe 0%, #c4b5fd 100%)',
    'linear-gradient(135deg, #dbeafe 0%, #93c5fd 100%)',
    'linear-gradient(135deg, #d1fae5 0%, #6ee7b7 100%)',
    'linear-gradient(135deg, #ffe4e6 0%, #fda4af 100%)',
    'linear-gradient(135deg, #e0e7ff 0%, #a5b4fc 100%)',
    'linear-gradient(135deg, #fce7f3 0%, #f9a8d4 100%)',
    'linear-gradient(135deg, #ccfbf1 0%, #5eead4 100%)',
    'linear-gradient(135deg, #fef9c3 0%, #fde047 100%)',
    'linear-gradient(135deg, #f3e8ff 0%, #d8b4fe 100%)',
    'linear-gradient(135deg, #dcfce7 0%, #86efac 100%)',
    'linear-gradient(135deg, #ffedd5 0%, #fdba74 100%)'
  ];

  function hashColor(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) { h = str.charCodeAt(i) + ((h << 5) - h); }
    return CARD_GRADIENTS[Math.abs(h) % CARD_GRADIENTS.length];
  }

  var tagColors = ['#6366f1','#ec4899','#f59e0b','#10b981','#3b82f6','#8b5cf6','#ef4444','#14b8a6','#f97316'];
  var tagColorMap = {};

  function getTagColor(tag) {
    if (!tagColorMap[tag]) {
      tagColorMap[tag] = tagColors[Object.keys(tagColorMap).length % tagColors.length];
    }
    return tagColorMap[tag];
  }

  function buildTagFilters() {
    var container = document.getElementById('tagFilters');
    container.innerHTML = '';

    var btn = document.createElement('button');
    btn.className = 'tag-btn active';
    btn.textContent = '全部';
    btn.addEventListener('click', function () { setActiveTag(null); });
    container.appendChild(btn);

    allTags.forEach(function (tag) {
      var b = document.createElement('button');
      b.className = 'tag-btn';
      b.textContent = tag;
      b.addEventListener('click', function () { setActiveTag(tag); });
      container.appendChild(b);
    });
  }

  function setActiveTag(tag) {
    activeTag = tag;
    searchQuery = '';
    document.getElementById('searchInput').value = '';

    var btns = document.querySelectorAll('.tag-btn');
    btns.forEach(function (b) {
      b.classList.toggle('active',
        (tag === null && b.textContent === '全部') || b.textContent === tag);
    });
    renderGrid();
  }

  function matchesSearch(game, q) {
    if (!q) return true;
    q = q.toLowerCase();
    return (
      game.name.toLowerCase().indexOf(q) !== -1 ||
      (game.name_en && game.name_en.toLowerCase().indexOf(q) !== -1) ||
      (game.description && game.description.toLowerCase().indexOf(q) !== -1) ||
      (game.tags || []).some(function (t) { return t.toLowerCase().indexOf(q) !== -1; })
    );
  }

  function getFilteredGames() {
    return allGames.filter(function (g) {
      if (activeTag && g.tags.indexOf(activeTag) === -1) return false;
      if (searchQuery && !matchesSearch(g, searchQuery)) return false;
      return true;
    });
  }

  function buildCard(game) {
    var card = document.createElement('div');
    card.className = 'card';

    var thumb = document.createElement('div');
    thumb.className = 'card-thumb';
    thumb.style.background = hashColor(game.folder);
    thumb.textContent = game.emoji || '🎮';

    var body = document.createElement('div');
    body.className = 'card-body';

    var h3 = document.createElement('h3');
    h3.textContent = game.name;
    body.appendChild(h3);

    if (game.name_en) {
      var nameEn = document.createElement('div');
      nameEn.className = 'name-en';
      nameEn.textContent = game.name_en;
      body.appendChild(nameEn);
    }

    var desc = document.createElement('div');
    desc.className = 'desc';
    desc.textContent = game.description || '';
    body.appendChild(desc);

    var tagsDiv = document.createElement('div');
    tagsDiv.className = 'card-tags';
    (game.tags || []).forEach(function (t) {
      var span = document.createElement('span');
      span.textContent = t;
      span.style.background = getTagColor(t) + '18';
      span.style.color = getTagColor(t);
      tagsDiv.appendChild(span);
    });
    body.appendChild(tagsDiv);

    card.appendChild(thumb);
    card.appendChild(body);

    card.addEventListener('click', function () {
      window.open('game/' + encodeURI(game.folder) + '/index.html', '_blank');
    });

    return card;
  }

  function renderGrid() {
    var grid = document.getElementById('gameGrid');
    grid.innerHTML = '';
    var filtered = getFilteredGames();

    if (filtered.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '没有匹配的游戏';
      grid.appendChild(empty);
    } else {
      filtered.forEach(function (g) { grid.appendChild(buildCard(g)); });
    }

    document.getElementById('gameCount').textContent =
      '共 ' + filtered.length + ' 款游戏';
  }

  function init() {
    if (!allGames.length) {
      document.getElementById('gameGrid').innerHTML =
        '<div class="empty">无法加载游戏列表</div>';
      document.getElementById('gameCount').textContent = '0 款游戏';
      return;
    }

    var tagSet = {};
    allGames.forEach(function (g) {
      (g.tags || []).forEach(function (t) { tagSet[t] = true; });
    });
    allTags = Object.keys(tagSet).sort();

    buildTagFilters();
    renderGrid();
  }

  var searchTimer = null;
  document.getElementById('searchInput').addEventListener('input', function () {
    clearTimeout(searchTimer);
    var self = this;
    searchTimer = setTimeout(function () {
      searchQuery = self.value.trim();
      if (searchQuery) {
        activeTag = null;
        var btns = document.querySelectorAll('.tag-btn');
        btns.forEach(function (b) {
          b.classList.toggle('active', b.textContent === '全部');
        });
      }
      renderGrid();
    }, 200);
  });

  init();
})();
