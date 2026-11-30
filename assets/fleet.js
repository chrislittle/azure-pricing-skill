(function () {
  'use strict';
  var printDetails = [];
  window.addEventListener('beforeprint', function () {
    printDetails = Array.from(document.querySelectorAll('.regional-summary:not([open]), .inventory-decisions:not([open]), .inventory-provenance:not([open]), .shared-detail:not([open]), .calculation-notes:not([open])'));
    printDetails.forEach(function (details) { details.open = true; });
  });
  window.addEventListener('afterprint', function () {
    printDetails.forEach(function (details) { details.open = false; });
    printDetails = [];
  });
  document.querySelectorAll('.scenario').forEach(function (scenario) {
    var tabs = Array.from(scenario.querySelectorAll('.purchase-tab'));
    var panels = Array.from(scenario.querySelectorAll('.purchase-panel'));
    if (tabs.length) {
      scenario.querySelector('.purchase-tabs').setAttribute('role', 'tablist');
      tabs.forEach(function (tab, index) {
        tab.setAttribute('role', 'tab');
        tab.addEventListener('click', function () { show(index); });
        tab.addEventListener('keydown', function (event) {
          var next = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
          if (next != null) { event.preventDefault(); show(next); tabs[next].focus(); }
        });
      });
      function show(index) {
        tabs.forEach(function (tab, i) {
          tab.setAttribute('aria-selected', String(i === index));
          tab.tabIndex = i === index ? 0 : -1;
          panels[i].hidden = i !== index;
          panels[i].setAttribute('role', 'tabpanel');
        });
        if (state) update();
      }
      show(0);
    }

    var state = { query: '', region: '', sort: 'name', selected: new Set(), only: false, page: 0, size: 25 };
    var fleets = Array.from(scenario.querySelectorAll('.fleet')).map(function (root) {
      return { root: root, rows: Array.from(root.querySelectorAll('.vm-entry')) };
    });
    function searchMatch(row) {
      var queries = state.query.toLowerCase().split(/[,;\n]+/).map(function (q) { return q.trim(); }).filter(Boolean);
      return (!state.region || row.dataset.region === state.region) && (!queries.length || queries.some(function (q) { return row.dataset.search.includes(q); }));
    }
    function sum(rows, field) { return rows.reduce(function (n, row) { return n + Number(row.dataset[field]); }, 0); }
    function update() {
      fleets.forEach(function (fleet) {
        var root = fleet.root;
        if (root.closest('.purchase-panel').hidden) return;
        var money = function (n) { return new Intl.NumberFormat('en-US', { style: 'currency', currency: root.dataset.currency }).format(n / 100); };
        var text = function (selector, value) { root.querySelector(selector).textContent = value; };
        root.querySelector('.fleet-search').value = state.query;
        root.querySelector('.fleet-region').value = state.region;
        root.querySelector('.fleet-sort').value = state.sort;
        root.querySelector('.selected-only').checked = state.only;
        root.querySelector('.page-size').value = String(state.size);
        var matches = fleet.rows.filter(function (row) { return searchMatch(row) && (!state.only || state.selected.has(row.dataset.name)); });
        matches.sort(function (a, b) {
          var diff = state.sort === 'cost-desc' ? Number(b.dataset.your) - Number(a.dataset.your) : state.sort === 'cost-asc' ? Number(a.dataset.your) - Number(b.dataset.your) : state.sort === 'region' ? a.dataset.region.localeCompare(b.dataset.region) : 0;
          return diff || a.dataset.name.localeCompare(b.dataset.name);
        });
        var pageCount = Math.max(1, state.size ? Math.ceil(matches.length / state.size) : 1);
        var page = Math.min(state.page, pageCount - 1), start = state.size ? page * state.size : 0;
        state.page = page;
        var visible = new Set(matches.slice(start, state.size ? start + state.size : matches.length));
        var matched = new Set(matches), body = root.querySelector('.vm-table');
        fleet.rows.forEach(function (row) {
          row.classList.toggle('filtered-out', !matched.has(row));
          row.classList.toggle('page-hidden', matched.has(row) && !visible.has(row));
          row.querySelector('.vm-select').checked = state.selected.has(row.dataset.name);
        });
        matches.forEach(function (row) { body.appendChild(row); });
        var selected = fleet.rows.filter(function (row) { return state.selected.has(row.dataset.name); });
        text('.scope-count', matches.length + ' matching VMs');
        text('.scope-your', money(sum(matches, 'your')));
        text('.scope-list', 'List ' + money(sum(matches, 'list')) + ' / month');
        text('.selection-your', money(sum(selected, 'your')));
        text('.selection-count', selected.length + ' selected; list ' + money(sum(selected, 'list')) + ' / month. Use Selected only to filter regional costs.');
        var shared = 0;
        root.querySelectorAll('.region-rollup').forEach(function (rollup) {
          var inRegion = matches.filter(function (row) { return row.dataset.region === rollup.dataset.region; });
          var active = !state.region || state.region === rollup.dataset.region;
          rollup.hidden = !active;
          var sharedYour = active ? Number(rollup.dataset.sharedYour) : 0;
          var sharedList = active ? Number(rollup.dataset.sharedList) : 0;
          shared += sharedYour;
          rollup.querySelector('.region-count').textContent = inRegion.length;
          rollup.querySelector('.region-vms').textContent = money(sum(inRegion, 'your'));
          rollup.querySelector('.region-shared').textContent = money(sharedYour);
          rollup.querySelector('.region-list').textContent = money(sum(inRegion, 'list') + sharedList);
          rollup.querySelector('.region-total').textContent = money(sum(inRegion, 'your') + sharedYour);
        });
        text('.scope-shared', money(shared));
        text('.fleet-status', (matches.length ? (start + 1) + '-' + Math.min(start + visible.size, matches.length) : '0') + ' of ' + matches.length + ' matching VMs (' + fleet.rows.length + ' in fleet). Totals include all matches, not just this page.');
        text('.page-status', 'Page ' + (page + 1) + ' of ' + pageCount);
        root.querySelector('.previous-page').disabled = page === 0;
        root.querySelector('.next-page').disabled = page === pageCount - 1;
        root.querySelector('.no-matches').hidden = matches.length > 0;
      });
    }
    fleets.forEach(function (fleet) {
      var root = fleet.root;
      root.querySelector('.fleet-search').addEventListener('input', function (event) { state.query = event.target.value; state.page = 0; update(); });
      root.querySelector('.fleet-region').addEventListener('change', function (event) { state.region = event.target.value; state.page = 0; update(); });
      root.querySelector('.fleet-sort').addEventListener('change', function (event) { state.sort = event.target.value; state.page = 0; update(); });
      root.querySelector('.selected-only').addEventListener('change', function (event) { state.only = event.target.checked; state.page = 0; update(); });
      root.querySelector('.page-size').addEventListener('change', function (event) { state.size = Number(event.target.value); state.page = 0; update(); });
      root.querySelector('.next-page').addEventListener('click', function () { state.page++; update(); });
      root.querySelector('.previous-page').addEventListener('click', function () { state.page = Math.max(0, state.page - 1); update(); });
      root.querySelector('.select-matches').addEventListener('click', function () {
        fleet.rows.filter(searchMatch).forEach(function (row) { state.selected.add(row.dataset.name); });
        update();
      });
      root.querySelector('.clear-selection').addEventListener('click', function () { state.selected.clear(); update(); });
      root.querySelector('.reset-fleet').addEventListener('click', function () {
        state.query = ''; state.region = ''; state.sort = 'name'; state.selected.clear(); state.only = false; state.page = 0; update();
      });
      root.querySelectorAll('.vm-select').forEach(function (checkbox) {
        checkbox.addEventListener('change', function () {
          var name = checkbox.closest('.vm-entry').dataset.name;
          if (checkbox.checked) state.selected.add(name); else state.selected.delete(name);
          update();
        });
      });
    });
    update();
  });
})();
