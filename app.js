(() => {
  'use strict';

  const STORAGE_KEY = 'ktv-songbook-v1';
  const languages = { zh: '華語', ja: '日語', ko: '韓語', en: '英語' };
  const $ = (selector) => document.querySelector(selector);
  const elements = {
    users: $('#userSelect'), addUser: $('#addUserBtn'), deleteUser: $('#deleteUserBtn'),
    form: $('#songForm'), formTitle: $('#formTitle'), submit: $('#submitSongBtn'),
    cancel: $('#cancelEditBtn'), search: $('#searchInput'), filters: $('#languageFilters'),
    favorites: $('#favoriteFilter'), list: $('#songList'), empty: $('#emptyState'),
    count: $('#songCount'), total: $('#totalCount'), favoriteCount: $('#favoriteCount'),
    export: $('#exportBtn'), import: $('#importInput'), feedback: $('#feedback')
  };
  const field = (name) => elements.form.elements.namedItem(name);
  const id = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const initialState = () => {
    const user = { id: id(), name: '我的歌單', songs: [] };
    return { version: 1, currentUserId: user.id, users: [user] };
  };
  const isText = (value, max, required = false) => typeof value === 'string' && value.length <= max && (!required || value.trim().length > 0);
  function validateState(value) {
    if (!value || value.version !== 1 || !Array.isArray(value.users) || value.users.length < 1 || value.users.length > 100) return false;
    const userIds = new Set();
    const songIds = new Set();
    for (const user of value.users) {
      if (!user || !isText(user.id, 128, true) || userIds.has(user.id) || !isText(user.name, 40, true) || !Array.isArray(user.songs) || user.songs.length > 10000) return false;
      userIds.add(user.id);
      for (const song of user.songs) {
        if (!song || !isText(song.id, 128, true) || songIds.has(song.id) || !isText(song.title, 120, true) || !isText(song.artist, 120, true) || !Object.hasOwn(languages, song.language) || !isText(song.note, 300) || typeof song.favorite !== 'boolean') return false;
        songIds.add(song.id);
      }
    }
    return userIds.has(value.currentUserId);
  }
  let state;
  let initialWarning = '';
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!validateState(parsed)) throw new Error('Invalid data');
      state = parsed;
    } else state = initialState();
  } catch (_) {
    state = initialState();
    initialWarning = '無法讀取原有資料，請檢查瀏覽器儲存空間或匯入備份。';
  }
  let activeLanguage = 'all';
  let favoritesOnly = false;
  let editingId = null;
  let feedbackTimer;
  function announce(message) {
    clearTimeout(feedbackTimer);
    elements.feedback.textContent = message;
    feedbackTimer = setTimeout(() => { elements.feedback.textContent = ''; }, 5000);
  }
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (_) {
      announce('無法儲存資料，請確認瀏覽器允許儲存且有足夠空間。');
      return false;
    }
  }
  function commit(message) {
    if (save() && message) announce(message);
    render();
  }
  function user() { return state.users.find((item) => item.id === state.currentUserId); }
  function resetForm() {
    editingId = null;
    elements.form.reset();
    elements.formTitle.textContent = '新增歌曲';
    elements.submit.textContent = '加入歌單';
    elements.cancel.hidden = true;
  }
  function makeButton(label, className, onClick, ariaLabel) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    if (ariaLabel) button.setAttribute('aria-label', ariaLabel);
    button.addEventListener('click', onClick);
    return button;
  }
  function songCard(song) {
    const card = document.createElement('article');
    card.className = 'song-card';
    const main = document.createElement('div');
    main.className = 'song-main';
    const title = document.createElement('h3');
    title.className = 'song-title';
    title.textContent = song.title;
    const meta = document.createElement('div');
    meta.className = 'song-meta';
    const artist = document.createElement('span');
    artist.className = 'song-artist';
    artist.textContent = song.artist;
    const tag = document.createElement('span');
    tag.className = `language-tag language-${song.language}`;
    tag.textContent = languages[song.language];
    meta.append(artist, tag);
    main.append(title, meta);
    if (song.note) {
      const note = document.createElement('p');
      note.className = 'song-note';
      note.textContent = song.note;
      main.append(note);
    }
    const actions = document.createElement('div');
    actions.className = 'song-actions';
    const favorite = makeButton(song.favorite ? '★' : '☆', `icon-btn favorite-btn${song.favorite ? ' is-favorite' : ''}`, () => {
      song.favorite = !song.favorite;
      commit(song.favorite ? '已加入收藏' : '已取消收藏');
    }, `${song.favorite ? '取消收藏' : '收藏'} ${song.title}`);
    favorite.setAttribute('aria-pressed', String(song.favorite));
    const edit = makeButton('編輯', 'icon-btn edit-btn', () => {
      editingId = song.id;
      field('title').value = song.title;
      field('artist').value = song.artist;
      field('language').value = song.language;
      field('note').value = song.note;
      elements.formTitle.textContent = '編輯歌曲';
      elements.submit.textContent = '儲存修改';
      elements.cancel.hidden = false;
      elements.form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      field('title').focus({ preventScroll: true });
    }, `編輯 ${song.title}`);
    const remove = makeButton('刪除', 'icon-btn delete-btn', () => {
      if (!confirm(`確定要刪除「${song.title}」嗎？`)) return;
      user().songs = user().songs.filter((item) => item.id !== song.id);
      if (editingId === song.id) resetForm();
      commit('歌曲已刪除');
    }, `刪除 ${song.title}`);
    actions.append(favorite, edit, remove);
    card.append(main, actions);
    return card;
  }
  function render() {
    elements.users.replaceChildren();
    for (const item of state.users) {
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = item.name;
      option.selected = item.id === state.currentUserId;
      elements.users.append(option);
    }
    elements.deleteUser.disabled = state.users.length === 1;
    const songs = user().songs;
    const query = elements.search.value.trim().toLocaleLowerCase();
    const visible = songs.filter((song) => {
      const matchesText = !query || [song.title, song.artist, song.note].some((part) => part.toLocaleLowerCase().includes(query));
      return matchesText && (activeLanguage === 'all' || song.language === activeLanguage) && (!favoritesOnly || song.favorite);
    });
    elements.list.replaceChildren(...visible.map(songCard));
    elements.empty.hidden = visible.length > 0;
    elements.empty.textContent = songs.length === 0 ? '歌單還是空的，先加入一首想唱的歌吧！' : '找不到符合條件的歌曲，試試其他關鍵字或分類。';
    elements.count.textContent = String(visible.length);
    elements.total.textContent = String(songs.length);
    elements.favoriteCount.textContent = String(songs.filter((song) => song.favorite).length);
    for (const button of elements.filters.querySelectorAll('[data-language]')) {
      const active = button.dataset.language === activeLanguage;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    elements.favorites.classList.toggle('is-active', favoritesOnly);
    elements.favorites.setAttribute('aria-pressed', String(favoritesOnly));
  }
  elements.addUser.addEventListener('click', () => {
    const input = prompt('輸入使用者名稱（最多 40 字）');
    if (input === null) return;
    const name = input.trim();
    if (!name || name.length > 40) return announce('請輸入 1 至 40 字的使用者名稱。');
    if (state.users.some((item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return announce('這個使用者名稱已存在。');
    if (state.users.length >= 100) return announce('使用者數量已達上限。');
    const next = { id: id(), name, songs: [] };
    state.users.push(next);
    state.currentUserId = next.id;
    resetForm();
    commit(`已新增使用者：${name}`);
  });
  elements.users.addEventListener('change', () => {
    state.currentUserId = elements.users.value;
    resetForm();
    commit();
  });
  elements.deleteUser.addEventListener('click', () => {
    if (state.users.length <= 1) return;
    const current = user();
    if (!confirm(`確定要刪除「${current.name}」及其全部 ${current.songs.length} 首歌曲嗎？此操作無法復原。`)) return;
    state.users = state.users.filter((item) => item.id !== current.id);
    state.currentUserId = state.users[0].id;
    resetForm();
    commit('使用者及其歌單已刪除');
  });
  elements.form.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = field('title').value.trim();
    const artist = field('artist').value.trim();
    const language = field('language').value;
    const note = field('note').value.trim();
    if (!isText(title, 120, true) || !isText(artist, 120, true) || !Object.hasOwn(languages, language) || !isText(note, 300)) return announce('請填寫歌名、歌手和語言，並確認文字長度。');
    const song = editingId && user().songs.find((item) => item.id === editingId);
    if (song) Object.assign(song, { title, artist, language, note });
    else {
      if (user().songs.length >= 10000) return announce('歌曲數量已達上限。');
      user().songs.unshift({ id: id(), title, artist, language, note, favorite: false });
    }
    const message = song ? '歌曲已更新' : '已加入歌單';
    resetForm();
    commit(message);
  });
  elements.cancel.addEventListener('click', resetForm);
  elements.search.addEventListener('input', render);
  elements.filters.addEventListener('click', (event) => {
    const button = event.target.closest('[data-language]');
    if (!button || !elements.filters.contains(button)) return;
    const value = button.dataset.language;
    if (value !== 'all' && !Object.hasOwn(languages, value)) return;
    activeLanguage = value;
    render();
  });
  elements.favorites.addEventListener('click', () => { favoritesOnly = !favoritesOnly; render(); });
  elements.export.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ktv-songbook-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce('備份檔已下載');
  });
  elements.import.addEventListener('change', async () => {
    const file = elements.import.files[0];
    elements.import.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return announce('備份檔太大，請選擇小於 10 MB 的檔案。');
    try {
      const imported = JSON.parse(await file.text());
      if (!validateState(imported)) throw new Error('Invalid backup');
      if (!confirm('匯入會取代此瀏覽器目前所有使用者與歌單。建議先匯出備份，確定繼續嗎？')) return;
      state = imported;
      resetForm();
      commit('備份已匯入');
    } catch (_) { announce('無法匯入：檔案格式不正確或內容不完整。'); }
  });
  render();
  if (initialWarning) announce(initialWarning);
})();
