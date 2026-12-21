(function () {
  'use strict';

  const STORAGE_KEY = 'budget-app-v1';
  const COLORS = ['#6ee7b7', '#4ea8ff', '#c084fc', '#fb7185', '#fbbf24', '#34d399', '#f472b6', '#a3e635'];
  const QUICK_AMOUNTS = [5, 10, 25, 50, 100];
  const MAX_CENTS = 99999999999;
  const LOCALE = 'fr-CA';
  const CURRENCY_CODE = 'CAD';

  let currency;
  try {
    currency = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY_CODE });
  } catch (error) {
    currency = {
      format: function (value) {
        const sign = value < 0 ? '-' : '';
        return sign + '$' + Math.abs(value).toFixed(2);
      }
    };
  }

  const el = {
    grandTotal: document.getElementById('grandTotal'),
    summaryMeta: document.getElementById('summaryMeta'),
    categoryCount: document.getElementById('categoryCount'),
    categoryList: document.getElementById('categoryList'),
    emptyState: document.getElementById('emptyState'),
    addCategoryButton: document.getElementById('addCategoryButton'),
    transferButton: document.getElementById('transferButton'),
    alertContent: document.getElementById('alertContent'),
    alertCount: document.getElementById('alertCount'),
    activitySection: document.getElementById('activitySection'),
    activityList: document.getElementById('activityList'),
    backdrop: document.getElementById('backdrop'),
    categorySheet: document.getElementById('categorySheet'),
    categorySheetTitle: document.getElementById('categorySheetTitle'),
    categoryNameInput: document.getElementById('categoryNameInput'),
    categoryError: document.getElementById('categoryError'),
    colorOptions: document.getElementById('colorOptions'),
    saveCategoryButton: document.getElementById('saveCategoryButton'),
    amountSheet: document.getElementById('amountSheet'),
    amountSheetTitle: document.getElementById('amountSheetTitle'),
    amountSheetSubtitle: document.getElementById('amountSheetSubtitle'),
    amountInput: document.getElementById('amountInput'),
    amountError: document.getElementById('amountError'),
    quickAmounts: document.getElementById('quickAmounts'),
    confirmAmountButton: document.getElementById('confirmAmountButton'),
    transferSheet: document.getElementById('transferSheet'),
    transferFromSelect: document.getElementById('transferFromSelect'),
    transferToSelect: document.getElementById('transferToSelect'),
    transferFromHint: document.getElementById('transferFromHint'),
    transferAmountInput: document.getElementById('transferAmountInput'),
    transferError: document.getElementById('transferError'),
    transferQuickAmounts: document.getElementById('transferQuickAmounts'),
    confirmTransferButton: document.getElementById('confirmTransferButton'),
    optionsSheet: document.getElementById('optionsSheet'),
    optionsSheetSubtitle: document.getElementById('optionsSheetSubtitle'),
    editCategoryButton: document.getElementById('renameCategoryButton'),
    deleteCategoryButton: document.getElementById('deleteCategoryButton'),
    backupStatus: document.getElementById('backupStatus'),
    exportButton: document.getElementById('exportButton'),
    importButton: document.getElementById('importButton'),
    importFileInput: document.getElementById('importFileInput'),
    toast: document.getElementById('toast')
  };

  let state = loadState();
  let activeSheet = null;
  let lastFocused = null;
  let sheetMode = null;
  let targetId = null;
  let selectedColor = COLORS[0];
  let toastTimer = null;
  let hideTimer = null;
  const SHEETS = [el.categorySheet, el.amountSheet, el.transferSheet, el.optionsSheet];

  function emptyState() {
    return { categories: [], activity: [], lastBackupAt: null };
  }

  function sanitizeData(data) {
    if (!data || !Array.isArray(data.categories)) return null;
    const backupTime = Number(data.lastBackupAt);
    return {
      categories: data.categories.filter(isValidCategory).map(function (category) {
        return {
          id: String(category.id),
          name: String(category.name).slice(0, 32),
          cents: Number.isFinite(Number(category.cents)) ? Math.trunc(Number(category.cents)) : 0,
          color: COLORS.indexOf(category.color) >= 0 ? category.color : COLORS[0],
          createdAt: Number(category.createdAt) || Date.now()
        };
      }),
      activity: Array.isArray(data.activity)
        ? data.activity.filter(function (item) {
            return item && typeof item.categoryName === 'string' && Number.isFinite(Number(item.deltaCents));
          }).slice(0, 30)
        : [],
      lastBackupAt: Number.isFinite(backupTime) && backupTime > 0 ? backupTime : null
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      return sanitizeData(JSON.parse(raw)) || emptyState();
    } catch (error) {
      return emptyState();
    }
  }

  function isValidCategory(category) {
    return category && category.id != null && typeof category.name === 'string' && category.name.trim();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      requestPersistence();
    } catch (error) {
      showToast('Could not save on this device. Changes are kept until you close the app.');
    }
  }

  let persistenceRequested = false;
  function requestPersistence() {
    if (persistenceRequested || !navigator.storage || !navigator.storage.persist) return;
    persistenceRequested = true;
    try {
      navigator.storage.persist().catch(function () {});
    } catch (error) {}
  }

  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function money(cents) {
    return currency.format(cents / 100);
  }

  function signedMoney(cents) {
    return (cents < 0 ? '-' : '+') + money(Math.abs(cents));
  }

  function parseAmount(raw) {
    const cleaned = String(raw).trim().replace(/[$,\s]/g, '');
    if (!cleaned) return null;
    if (!/^\d+(\.\d{0,2})?$/.test(cleaned) && !/^\.\d{1,2}$/.test(cleaned)) return null;
    const parts = cleaned.split('.');
    const whole = parts[0] || '0';
    const fraction = (parts[1] || '') + '00';
    const cents = Number(whole) * 100 + Number(fraction.slice(0, 2));
    if (!Number.isSafeInteger(cents) || cents <= 0 || cents > MAX_CENTS) return null;
    return cents;
  }

  function findCategory(id) {
    return state.categories.find(function (category) { return category.id === id; });
  }

  function on(target, type, handler) {
    if (target && typeof target.addEventListener === 'function') target.addEventListener(type, handler);
  }

  function setChildren(parent, nodes) {
    if (!parent) return;
    const list = Array.isArray(nodes) ? nodes : [nodes];
    if (typeof parent.replaceChildren === 'function') {
      parent.replaceChildren.apply(parent, list);
      return;
    }
    while (parent.firstChild) parent.removeChild(parent.firstChild);
    list.forEach(function (node) {
      if (node) parent.appendChild(node);
    });
  }

  function render() {
    const total = state.categories.reduce(function (sum, category) { return sum + category.cents; }, 0);
    const count = state.categories.length;
    const under = state.categories.filter(function (category) { return category.cents < 0; });

    let meta = count === 0
      ? 'No categories yet'
      : count === 1
        ? 'Money invested across 1 category'
        : 'Money invested across ' + count + ' categories';
    if (under.length) meta += ' · ' + under.length + ' under';

    el.grandTotal.textContent = money(total);
    el.summaryMeta.textContent = meta;
    el.categoryCount.textContent = String(count);
    el.emptyState.hidden = count > 0;
    el.alertCount.textContent = String(under.length);
    el.alertCount.classList.toggle('active', under.length > 0);
    renderAlerts(under);

    const cards = state.categories.map(createCategoryCard);
    setChildren(el.categoryList, cards);

    el.activitySection.hidden = state.activity.length === 0;
    const items = state.activity.slice(0, 6).map(createActivityItem);
    setChildren(el.activityList, items);
    renderBackupStatus();
  }

  function renderAlerts(under) {
    if (!under.length) {
      const ok = document.createElement('p');
      ok.className = 'alert-ok';
      ok.textContent = '✓ All categories are on track';
      setChildren(el.alertContent, ok);
      return;
    }

    const items = under.map(function (category) {
      const row = document.createElement('div');
      row.className = 'alert-item';

      const dot = document.createElement('span');
      dot.className = 'alert-dot';
      dot.style.backgroundColor = category.color;
      dot.setAttribute('aria-hidden', 'true');

      const name = document.createElement('span');
      name.className = 'alert-name';
      name.textContent = category.name;

      const amount = document.createElement('span');
      amount.className = 'alert-amount';
      amount.textContent = 'Under by ' + money(Math.abs(category.cents));

      row.append(dot, name, amount);
      return row;
    });
    setChildren(el.alertContent, items);
  }

  function renderBackupStatus() {
    if (!state.lastBackupAt) {
      el.backupStatus.textContent = 'No backup saved yet. Save a file to protect your data if browsing data is cleared.';
      el.backupStatus.classList.add('warning');
      return;
    }

    const days = Math.floor((Date.now() - state.lastBackupAt) / 86400000);
    let date;
    try {
      date = new Date(state.lastBackupAt).toLocaleString(LOCALE);
    } catch (error) {
      date = new Date(state.lastBackupAt).toISOString().slice(0, 16).replace('T', ' ');
    }
    el.backupStatus.textContent = 'Last backup: ' + date + (days >= 7 ? ' — save a fresh copy soon.' : '');
    el.backupStatus.classList.toggle('warning', days >= 7);
  }

  function createCategoryCard(category) {
    const card = document.createElement('article');
    card.className = 'category-card' + (category.cents < 0 ? ' under' : '');

    const stripe = document.createElement('span');
    stripe.className = 'category-stripe';
    stripe.style.backgroundColor = category.color;
    stripe.setAttribute('aria-hidden', 'true');

    const info = document.createElement('div');
    info.className = 'category-info';

    const name = document.createElement('p');
    name.className = 'category-name';
    name.textContent = category.name;

    const amount = document.createElement('p');
    amount.className = 'category-amount';
    const strong = document.createElement('strong');
    strong.textContent = money(category.cents);
    amount.append('Balance ', strong);

    if (category.cents < 0) {
      const badge = document.createElement('span');
      badge.className = 'under-badge';
      badge.textContent = 'Under by ' + money(Math.abs(category.cents));
      amount.append(badge);
    }

    info.append(name, amount);

    const controls = document.createElement('div');
    controls.className = 'category-controls';

    controls.append(
      makeControlButton('+', 'Add money to ' + category.name, 'add', category.id),
      makeControlButton('-', 'Subtract money from ' + category.name, 'subtract', category.id),
      makeControlButton('···', 'Options for ' + category.name, 'options', category.id, 'icon-button')
    );

    card.append(stripe, info, controls);
    return card;
  }

  function makeControlButton(label, accessibleName, action, id, extraClass) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = (extraClass || 'amount-button') + (action === 'add' ? ' add' : '') + (action === 'subtract' ? ' subtract' : '');
    button.textContent = label;
    button.setAttribute('aria-label', accessibleName);
    button.dataset.action = action;
    button.dataset.id = id;
    return button;
  }

  function createActivityItem(item) {
    const li = document.createElement('li');
    li.className = 'activity-item';

    const label = document.createElement('span');
    label.className = 'activity-label';

    const dot = document.createElement('span');
    dot.className = 'activity-dot';
    dot.style.backgroundColor = item.color || COLORS[0];
    dot.setAttribute('aria-hidden', 'true');

    const name = document.createElement('span');
    name.className = 'activity-name';
    name.textContent = item.categoryName;

    label.append(dot, name);

    const isTransfer = item.type === 'transfer';
    const delta = document.createElement('span');
    delta.className = 'activity-delta ' + (isTransfer ? 'neutral' : Number(item.deltaCents) < 0 ? 'negative' : 'positive');
    delta.textContent = isTransfer
      ? money(Number(item.amountCents) || 0) + ' moved'
      : signedMoney(Number(item.deltaCents));

    li.append(label, delta);
    return li;
  }

  function showError(node, message) {
    node.textContent = message;
    node.hidden = false;
  }

  function clearError(node) {
    node.textContent = '';
    node.hidden = true;
  }

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.hidden = false;
    requestAnimationFrame(function () { el.toast.classList.add('visible'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.toast.classList.remove('visible');
      setTimeout(function () { el.toast.hidden = true; }, 220);
    }, 2600);
  }

  function renderColorOptions() {
    const options = COLORS.map(function (color) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'color-option' + (color === selectedColor ? ' selected' : '');
      button.style.backgroundColor = color;
      button.dataset.color = color;
      button.setAttribute('aria-label', 'Use color ' + color);
      button.setAttribute('aria-pressed', String(color === selectedColor));
      return button;
    });
    setChildren(el.colorOptions, options);
  }

  function renderQuickAmounts(container) {
    const chips = QUICK_AMOUNTS.map(function (value) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.textContent = money(value * 100);
      chip.dataset.value = String(value);
      return chip;
    });
    setChildren(container, chips);
  }

  function hideInactiveSheets(except) {
    SHEETS.forEach(function (s) {
      if (s === except) return;
      s.classList.remove('open');
      s.hidden = true;
    });
  }

  function openSheet(sheet, focusTarget) {
    clearTimeout(hideTimer);
    activeSheet = null;
    hideInactiveSheets(sheet);
    el.backdrop.classList.remove('visible');
    lastFocused = document.activeElement;
    activeSheet = sheet;
    sheet.hidden = false;
    el.backdrop.hidden = false;
    document.body.classList.add('sheet-open');
    requestAnimationFrame(function () {
      el.backdrop.classList.add('visible');
      sheet.classList.add('open');
    });
    if (focusTarget) {
      setTimeout(function () {
        if (activeSheet === sheet) focusTarget.focus();
      }, 80);
    }
  }

  function closeSheet(immediate) {
    if (!activeSheet) return;
    const sheet = activeSheet;
    activeSheet = null;
    sheet.classList.remove('open');
    el.backdrop.classList.remove('visible');
    document.body.classList.remove('sheet-open');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      hideInactiveSheets(activeSheet);
      if (!activeSheet) el.backdrop.hidden = true;
    }, immediate ? 0 : 260);
    if (lastFocused && typeof lastFocused.focus === 'function' && document.contains(lastFocused)) {
      lastFocused.focus();
    }
    lastFocused = null;
  }

  function openCategoryEditor(mode, id) {
    sheetMode = mode;
    targetId = id || null;
    const category = mode === 'edit' ? findCategory(id) : null;
    if (mode === 'edit' && !category) return;

    el.categorySheetTitle.textContent = mode === 'edit' ? 'Edit category' : 'New category';
    el.saveCategoryButton.textContent = mode === 'edit' ? 'Save changes' : 'Create category';
    el.categoryNameInput.value = category ? category.name : '';
    selectedColor = category ? category.color : COLORS[state.categories.length % COLORS.length];
    clearError(el.categoryError);
    renderColorOptions();
    openSheet(el.categorySheet, el.categoryNameInput);
  }

  function openAmountEditor(id, mode) {
    const category = findCategory(id);
    if (!category) return;
    sheetMode = mode;
    targetId = id;

    el.amountSheetTitle.textContent = mode === 'add' ? 'Add money' : 'Subtract money';
    el.amountSheetSubtitle.textContent = category.name + ' · balance ' + money(category.cents);
    el.confirmAmountButton.textContent = mode === 'add' ? 'Add money' : 'Subtract money';
    el.amountInput.value = '';
    clearError(el.amountError);
    renderQuickAmounts(el.quickAmounts);
    openSheet(el.amountSheet, el.amountInput);
  }

  function openOptions(id) {
    const category = findCategory(id);
    if (!category) return;
    targetId = id;
    el.optionsSheetSubtitle.textContent = category.name + ' · ' + money(category.cents) + ' balance';
    openSheet(el.optionsSheet, null);
  }

  function populateCategorySelect(select) {
    const options = state.categories.map(function (category) {
      const option = document.createElement('option');
      option.value = category.id;
      option.textContent = category.name + ' (' + money(category.cents) + ')';
      return option;
    });
    setChildren(select, options);
  }

  function updateTransferHint() {
    const from = findCategory(el.transferFromSelect.value);
    el.transferFromHint.classList.remove('low');
    if (!from) {
      el.transferFromHint.textContent = '';
      return;
    }
    if (from.cents <= 0) {
      el.transferFromHint.textContent = from.name + ' is under by ' + money(Math.abs(from.cents)) + '. Add funds before moving money.';
      el.transferFromHint.classList.add('low');
    } else {
      el.transferFromHint.textContent = 'Available to move: ' + money(from.cents);
    }
  }

  function openTransferSheet() {
    if (state.categories.length < 2) {
      showToast('Create at least two categories to move funds.');
      return;
    }

    populateCategorySelect(el.transferFromSelect);
    populateCategorySelect(el.transferToSelect);
    const primary = state.categories[0];
    const secondary = state.categories[1];
    el.transferFromSelect.value = primary.id;
    el.transferToSelect.value = secondary.id;

    el.transferAmountInput.value = '';
    clearError(el.transferError);
    renderQuickAmounts(el.transferQuickAmounts);
    updateTransferHint();
    openSheet(el.transferSheet, el.transferAmountInput);
  }

  function handleTransfer() {
    const from = findCategory(el.transferFromSelect.value);
    const to = findCategory(el.transferToSelect.value);
    if (!from || !to) return closeSheet();

    if (from.id === to.id) {
      showError(el.transferError, 'Choose two different categories.');
      return;
    }

    const cents = parseAmount(el.transferAmountInput.value);
    if (cents === null) {
      showError(el.transferError, 'Enter an amount above zero with up to 2 decimal places.');
      return;
    }

    if (cents > from.cents) {
      showError(el.transferError, 'Only ' + money(Math.max(0, from.cents)) + ' can be moved from ' + from.name + '.');
      return;
    }

    from.cents -= cents;
    to.cents += cents;
    state.activity.unshift({
      type: 'transfer',
      categoryId: from.id,
      categoryName: from.name + ' → ' + to.name,
      color: from.color,
      amountCents: cents,
      deltaCents: 0,
      timestamp: Date.now()
    });
    state.activity = state.activity.slice(0, 30);
    saveState();
    render();
    showToast('Moved ' + money(cents) + ' from ' + from.name + ' to ' + to.name);
    closeSheet();
    el.transferButton.focus();
  }

  function addActivity(category, deltaCents) {
    state.activity.unshift({
      categoryId: category.id,
      categoryName: category.name,
      color: category.color,
      deltaCents: deltaCents,
      timestamp: Date.now()
    });
    state.activity = state.activity.slice(0, 30);
  }

  function focusCategoryControl(id, action) {
    const button = Array.prototype.find.call(
      el.categoryList.querySelectorAll('button[data-action]'),
      function (node) { return node.dataset.id === id && node.dataset.action === action; }
    );
    if (button) button.focus();
  }

  function handleSaveCategory() {
    const name = el.categoryNameInput.value.trim().replace(/\s+/g, ' ');
    if (!name) {
      showError(el.categoryError, 'Give the category a name.');
      el.categoryNameInput.focus();
      return;
    }

    const duplicate = state.categories.some(function (category) {
      return category.id !== targetId && category.name.toLowerCase() === name.toLowerCase();
    });
    if (duplicate) {
      showError(el.categoryError, 'A category with that name already exists.');
      return;
    }

    let savedId = targetId;
    let focusAction = 'options';
    if (sheetMode === 'edit') {
      const category = findCategory(targetId);
      if (!category) return closeSheet();
      category.name = name;
      category.color = selectedColor;
      state.activity.forEach(function (item) {
        if (item.categoryId === category.id) {
          item.categoryName = name;
          item.color = selectedColor;
        }
      });
      showToast('Category updated');
    } else {
      savedId = uid();
      focusAction = 'add';
      state.categories.push({
        id: savedId,
        name: name,
        cents: 0,
        color: selectedColor,
        createdAt: Date.now()
      });
      showToast('Category created');
    }

    saveState();
    render();
    closeSheet();
    focusCategoryControl(savedId, focusAction);
  }

  function handleConfirmAmount() {
    const category = findCategory(targetId);
    if (!category) return closeSheet();

    const cents = parseAmount(el.amountInput.value);
    if (cents === null) {
      showError(el.amountError, 'Enter an amount above zero with up to 2 decimal places.');
      return;
    }

    const delta = sheetMode === 'add' ? cents : -cents;
    category.cents += delta;
    addActivity(category, delta);
    saveState();
    render();
    const action = sheetMode;
    showToast((action === 'add' ? 'Added ' : 'Subtracted ') + money(cents) + (action === 'add' ? ' to ' : ' from ') + category.name);
    closeSheet();
    focusCategoryControl(category.id, action);
  }

  function handleDeleteCategory() {
    const category = findCategory(targetId);
    if (!category) return closeSheet();
    const confirmed = window.confirm('Delete "' + category.name + '"? Its balance and activity will be removed.');
    if (!confirmed) return;
    state.categories = state.categories.filter(function (item) { return item.id !== category.id; });
    state.activity = state.activity.filter(function (item) { return item.categoryId !== category.id; });
    saveState();
    render();
    showToast('Category deleted');
    closeSheet();
    el.addCategoryButton.focus();
  }

  function makeBackupFile(timestamp) {
    const payload = {
      app: 'Budget — Category Tracker',
      version: 2,
      exportedAt: new Date(timestamp).toISOString(),
      lastBackupAt: timestamp,
      categories: state.categories,
      activity: state.activity
    };
    const json = JSON.stringify(payload, null, 2);
    const filename = 'budget-backup-' + new Date(timestamp).toISOString().slice(0, 10) + '.json';
    try {
      return {
        file: new File([json], filename, { type: 'application/json' }),
        filename: filename
      };
    } catch (error) {
      return {
        file: new Blob([json], { type: 'application/json' }),
        filename: filename
      };
    }
  }

  function markBackup(timestamp) {
    state.lastBackupAt = timestamp;
    saveState();
    renderBackupStatus();
  }

  async function exportBackup() {
    const timestamp = Date.now();
    const backup = makeBackupFile(timestamp);

    if (typeof File !== 'undefined' && backup.file instanceof File &&
        typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
      try {
        if (navigator.canShare({ files: [backup.file] })) {
          await navigator.share({ files: [backup.file], title: 'Budget backup' });
          markBackup(timestamp);
          showToast('Backup saved to your chosen location');
          return;
        }
      } catch (error) {
        if (error && error.name === 'AbortError') return;
      }
    }

    const url = URL.createObjectURL(backup.file);
    const link = document.createElement('a');
    link.href = url;
    link.download = backup.filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    markBackup(timestamp);
    showToast('Backup file created');
  }

  function importBackup(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function () {
      let parsed;
      try {
        parsed = JSON.parse(String(reader.result));
      } catch (error) {
        showToast('That file is not a valid backup.');
        return;
      }

      const restored = sanitizeData(parsed);
      if (!restored) {
        showToast('That file does not contain budget data.');
        return;
      }

      if (!window.confirm('Replace the current categories and activity with this backup?')) return;
      state = restored;
      saveState();
      render();
      showToast('Backup restored');
    };
    reader.onerror = function () { showToast('Could not read that file.'); };
    reader.readAsText(file);
  }

  on(el.addCategoryButton, 'click', function () { openCategoryEditor('create'); });
  on(el.transferButton, 'click', openTransferSheet);
  on(el.confirmTransferButton, 'click', handleTransfer);
  on(el.exportButton, 'click', exportBackup);
  on(el.importButton, 'click', function () {
    if (el.importFileInput) el.importFileInput.click();
  });
  on(el.importFileInput, 'change', importBackup);

  on(el.transferFromSelect, 'change', function () {
    clearError(el.transferError);
    updateTransferHint();
  });

  on(el.transferToSelect, 'change', function () { clearError(el.transferError); });
  on(el.transferAmountInput, 'input', function () { clearError(el.transferError); });

  on(el.transferQuickAmounts, 'click', function (event) {
    const chip = event.target.closest('button[data-value]');
    if (!chip) return;
    el.transferAmountInput.value = chip.dataset.value;
    clearError(el.transferError);
    el.transferAmountInput.focus();
  });

  on(el.categoryList, 'click', function (event) {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'add' || action === 'subtract') openAmountEditor(button.dataset.id, action);
    if (action === 'options') openOptions(button.dataset.id);
  });

  on(el.colorOptions, 'click', function (event) {
    const button = event.target.closest('button[data-color]');
    if (!button) return;
    selectedColor = button.dataset.color;
    Array.prototype.forEach.call(el.colorOptions.children, function (option) {
      const isSelected = option.dataset.color === selectedColor;
      option.classList.toggle('selected', isSelected);
      option.setAttribute('aria-pressed', String(isSelected));
    });
  });

  on(el.quickAmounts, 'click', function (event) {
    const chip = event.target.closest('button[data-value]');
    if (!chip) return;
    el.amountInput.value = chip.dataset.value;
    clearError(el.amountError);
    el.amountInput.focus();
  });

  on(el.saveCategoryButton, 'click', handleSaveCategory);
  on(el.confirmAmountButton, 'click', handleConfirmAmount);
  on(el.editCategoryButton, 'click', function () {
    const id = targetId;
    const trigger = Array.prototype.find.call(
      el.categoryList.querySelectorAll('button[data-action="options"]'),
      function (button) { return button.dataset.id === id; }
    );
    openCategoryEditor('edit', id);
    if (trigger) lastFocused = trigger;
  });
  on(el.deleteCategoryButton, 'click', handleDeleteCategory);

  on(el.backdrop, 'click', function () { closeSheet(); });

  document.addEventListener('click', function (event) {
    if (event.target.closest('[data-close]')) closeSheet();
  });

  document.addEventListener('keydown', function (event) {
    if (!activeSheet) return;
    if (event.key === 'Escape') return closeSheet();
    if (event.key !== 'Tab') return;

    const focusables = Array.prototype.slice.call(
      activeSheet.querySelectorAll('button:not([disabled]), input:not([disabled])')
    ).filter(function (node) { return !node.hidden && node.offsetParent !== null; });
    if (!focusables.length) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  on(el.categoryNameInput, 'input', function () { clearError(el.categoryError); });
  on(el.amountInput, 'input', function () { clearError(el.amountError); });

  [el.categoryNameInput, el.amountInput, el.transferAmountInput].forEach(function (input) {
    input.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      if (input === el.categoryNameInput) handleSaveCategory();
      else if (input === el.amountInput) handleConfirmAmount();
      else handleTransfer();
    });
  });

  const canUseServiceWorker = 'serviceWorker' in navigator && (
    location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1'
  );
  if (canUseServiceWorker) {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  }

  render();
  window.__budgetBooted = true;
})();
