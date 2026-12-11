const SUPABASE_URL = 'https://bgrxrvjyusiojhswyyti.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_z2IKqsAWbQ0E5Xj7haUxxQ_KvEosrkU';
const STORAGE_BUCKET = 'rexter-vault';
const MAX_STORAGE_BYTES = 1024 * 1024 * 1024;

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let state = {
  user: null,
  buckets: [],
  items: [],
  activeBucketId: null,
  currentFolderId: null,
  searchQuery: '',
  selectedFileId: null,
  modalMode: null,
  isRegisterMode: false,
  confirmAction: null,
  menuBucketId: null,
  mobileTab: 'home',
  // Level alur di tab Files mobile: 'buckets' | 'folders' | 'files'
  mobileExplorerLevel: 'buckets'
};

const PALETTE = [
  { color: '#ff9f1c', soft: '#fff5e6', code: 'AKD' },
  { color: '#7b61ff', soft: '#f1eeff', code: 'DSN' },
  { color: '#ff6b6b', soft: '#ffefef', code: 'MTR' },
  { color: '#3b82f6', soft: '#eff6ff', code: 'ADM' },
  { color: '#10b981', soft: '#ecfdf5', code: 'ARS' },
  { color: '#06b6d4', soft: '#ecfeff', code: 'BKT' }
];

const DEFAULT_TEMPLATE = [
  {
    name: 'bucket-akademik',
    description: 'Penyimpanan data mahasiswa',
    folders: ['Data_Mahasiswa', 'Data_Nilai', 'Kartu_Rencana_Studi', 'Transkrip_Nilai']
  },
  {
    name: 'bucket-dosen',
    description: 'Penyimpanan data dosen',
    folders: ['Data_Dosen', 'RPS', 'Materi_Pengajaran']
  },
  {
    name: 'bucket-materi',
    description: 'Penyimpanan materi perkuliahan',
    folders: ['Modul_Praktikum', 'Slide_Presentasi', 'Referensi_Jurnal']
  },
  {
    name: 'bucket-administrasi',
    description: 'Dokumen administrasi',
    folders: ['Surat_Keputusan', 'Jadwal_Perkuliahan', 'Laporan_Keuangan']
  },
  {
    name: 'bucket-arsip',
    description: 'Penyimpanan arsip akademik',
    folders: ['Arsip_Wisuda', 'Arsip_Akreditasi', 'Dokumen_Kurikulum']
  }
];

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function formatDate(ts) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(new Date(Number(ts)));
}

function showToast(msg, type = 'info') {
  const box = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function openMobileDrawer() {
  document.getElementById('mobileSlideSidebar').classList.add('open');
  document.getElementById('mobileDrawerBackdrop').classList.remove('hidden');
}

function closeMobileDrawer() {
  document.getElementById('mobileSlideSidebar').classList.remove('open');
  document.getElementById('mobileDrawerBackdrop').classList.add('hidden');
}

function syncMobileMounts() {
  const isMobile = window.innerWidth <= 820;
  const storageBlock = document.getElementById('storageCoreBlock');
  const previewBlock = document.getElementById('filePreviewBlock');
  const rightPanel = document.getElementById('rightStoragePanel');
  const drawerStorageMount = document.getElementById('mobileDrawerStorageMount');
  const mobStorageMount = document.getElementById('mobStorageMount');
  const mobilePreviewMount = document.getElementById('mobileFilePreviewMount');

  if (!isMobile) {
    if (storageBlock && storageBlock.parentElement !== rightPanel) {
      rightPanel.insertBefore(storageBlock, previewBlock);
    }
    if (previewBlock && previewBlock.parentElement !== rightPanel) {
      rightPanel.appendChild(previewBlock);
    }
    return;
  }

  // Di mobile: preview selalu berada di dalam tab Files, bukan di Storage
  if (previewBlock && previewBlock.parentElement !== mobilePreviewMount) {
    mobilePreviewMount.appendChild(previewBlock);
  }

  // Storage ditempatkan di drawer sidebar (atau di Home jika drawer tertutup)
  const drawerOpen = document.getElementById('mobileSlideSidebar').classList.contains('open');
  const targetStorage = drawerOpen ? drawerStorageMount : mobStorageMount;
  if (storageBlock && storageBlock.parentElement !== targetStorage) {
    targetStorage.appendChild(storageBlock);
  }
}

function setMobileTab(tabName) {
  state.mobileTab = tabName;
  document.body.setAttribute('data-mobtab', tabName);
  document.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mobtab === tabName);
  });
  if (tabName === 'files' && !state.mobileExplorerLevel) {
    state.mobileExplorerLevel = 'buckets';
  }
  syncMobileMounts();
  renderMobileViews();
}

function openConfirmModal({ title, message, confirmText = 'Hapus', onConfirm }) {
  state.confirmAction = onConfirm;
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMessage').textContent = message;
  document.getElementById('btnAcceptConfirm').textContent = confirmText;
  document.getElementById('confirmOverlay').classList.remove('hidden');
}

function closeConfirmModal() {
  state.confirmAction = null;
  document.getElementById('confirmOverlay').classList.add('hidden');
}

function openBucketActionMenu(bucket) {
  if (!bucket) return;
  state.menuBucketId = bucket.id;
  const bFiles = state.items.filter((i) => i.bucketId === bucket.id && i.type === 'file');
  const bSize = bFiles.reduce((s, f) => s + (f.size || 0), 0);

  document.getElementById('bucketMenuTitle').textContent = bucket.name;
  document.getElementById('bucketMenuDesc').textContent =
    `${bucket.description || 'Bucket penyimpanan'} • ${bFiles.length} file (${formatBytes(bSize)})`;
  document.getElementById('bucketMenuOverlay').classList.remove('hidden');
}

function closeBucketActionMenu() {
  state.menuBucketId = null;
  document.getElementById('bucketMenuOverlay').classList.add('hidden');
}

function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
}

function getUserDisplayLabel(user) {
  if (!user) return 'Belum Masuk';
  return user.user_metadata?.full_name || user.email || 'Pengguna Aktif';
}

async function getSignedFileUrl(storagePath) {
  if (!storagePath) return '';
  const { data, error } = await sb.storage.from(STORAGE_BUCKET).createSignedUrl(storagePath, 300);
  if (error || !data?.signedUrl) return '';
  return data.signedUrl;
}

async function seedDefaultForUser(forceReset = false) {
  if (!state.user) return;
  const uid = state.user.id;

  if (forceReset) {
    const existingFiles = state.items.filter((i) => i.type === 'file' && i.storagePath);
    if (existingFiles.length > 0) {
      await sb.storage.from(STORAGE_BUCKET).remove(existingFiles.map((f) => f.storagePath));
    }
    await sb.from('storage_items').delete().eq('user_id', uid);
    await sb.from('buckets').delete().eq('user_id', uid);
  }

  const { data: existingBuckets } = await sb.from('buckets').select('id').eq('user_id', uid);
  if (existingBuckets && existingBuckets.length > 0 && !forceReset) return;

  const now = Date.now();
  for (let i = 0; i < DEFAULT_TEMPLATE.length; i++) {
    const tpl = DEFAULT_TEMPLATE[i];
    const bId = makeId('bkt');
    await sb.from('buckets').insert({
      id: bId,
      user_id: uid,
      name: tpl.name,
      description: tpl.description,
      created_at: now + i
    });

    const folderRows = tpl.folders.map((fName, j) => ({
      id: makeId('fld'),
      user_id: uid,
      bucket_id: bId,
      parent_id: '',
      type: 'folder',
      name: fName,
      updated_at: now + j
    }));
    if (folderRows.length > 0) {
      await sb.from('storage_items').insert(folderRows);
    }
  }
}

async function refreshData() {
  if (!state.user) return;
  const uid = state.user.id;

  const [bRes, iRes] = await Promise.all([
    sb.from('buckets').select('*').eq('user_id', uid).order('created_at', { ascending: true }),
    sb.from('storage_items').select('*').eq('user_id', uid).order('updated_at', { ascending: false })
  ]);

  state.buckets = bRes.data || [];
  state.items = (iRes.data || []).map((row) => ({
    id: row.id,
    bucketId: row.bucket_id,
    parentId: row.parent_id || '',
    type: row.type,
    name: row.name,
    mimeType: row.mime_type || '',
    size: row.size || 0,
    storagePath: row.storage_path || '',
    updatedAt: row.updated_at
  }));

  if (state.buckets.length === 0) {
    await seedDefaultForUser(false);
    return refreshData();
  }

  if (!state.buckets.some((b) => b.id === state.activeBucketId)) {
    state.activeBucketId = state.buckets[0].id;
    state.currentFolderId = '';
  }

  renderAll();
}

function selectBucket(bucketId) {
  state.activeBucketId = bucketId;
  state.currentFolderId = '';
  state.searchQuery = '';
  document.getElementById('searchInput').value = '';
  document.getElementById('btnClearSearch').classList.add('hidden');
  renderAll();
}

function getFolderPath(folderId) {
  if (!folderId) return '';
  const chain = [];
  let cur = state.items.find((i) => i.id === folderId);
  while (cur) {
    chain.unshift(cur.name);
    cur = state.items.find((i) => i.id === cur.parentId);
  }
  return chain.join('/') + '/';
}

function getFileStyle(filename) {
  const ext = filename.split('.').pop().toLowerCase();
  if (['doc', 'docx'].includes(ext)) return { label: 'W', cls: 'ft-doc', type: 'Word Document' };
  if (ext === 'pdf') return { label: 'PDF', cls: 'ft-pdf', type: 'PDF Document' };
  if (['xls', 'xlsx'].includes(ext)) return { label: 'XLS', cls: 'ft-xls', type: 'Excel Sheet' };
  return { label: 'JPG', cls: 'ft-img', type: 'Image File' };
}

function renderSidebar() {
  const nav = document.getElementById('bucketNavList');
  const drawerList = document.getElementById('mobileDrawerBucketList');
  nav.innerHTML = '';
  drawerList.innerHTML = '';

  state.buckets.forEach((b) => {
    const count = state.items.filter((i) => i.bucketId === b.id && i.type === 'file').length;
    const isActive = b.id === state.activeBucketId;

    const div = document.createElement('div');
    div.className = `nav-bucket-item ${isActive ? 'active' : ''}`;
    div.innerHTML = `
      <div class="nav-item-left">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="3" y="3" width="7" height="7" rx="1.5"></rect>
          <rect x="14" y="3" width="7" height="7" rx="1.5"></rect>
          <rect x="14" y="14" width="7" height="7" rx="1.5"></rect>
          <rect x="3" y="14" width="7" height="7" rx="1.5"></rect>
        </svg>
        <span>${b.name}</span>
      </div>
      <div class="nav-item-right">
        <span class="nav-count-pill">${count}</span>
        <button type="button" class="btn-x-plain" title="Hapus bucket ${b.name}">&times;</button>
      </div>
    `;

    div.onclick = () => selectBucket(b.id);
    div.querySelector('.btn-x-plain').onclick = (e) => {
      e.stopPropagation();
      requestDeleteBucket(b);
    };
    nav.appendChild(div);

    // Item di drawer sidebar mobile
    const dBtn = document.createElement('button');
    dBtn.type = 'button';
    dBtn.className = `mob-drawer-bucket-btn ${isActive ? 'active' : ''}`;
    dBtn.innerHTML = `<span>${b.name}</span><span>${count} file</span>`;
    dBtn.onclick = () => {
      selectBucket(b.id);
      state.mobileExplorerLevel = 'folders';
      setMobileTab('files');
      closeMobileDrawer();
    };
    drawerList.appendChild(dBtn);
  });
}

function renderFeaturedAndCloudCards() {
  const featuredRow = document.getElementById('featuredCardsRow');
  const cloudGrid = document.getElementById('myCloudCards');
  featuredRow.innerHTML = '';
  cloudGrid.innerHTML = '';

  const allFiles = state.items.filter((i) => i.type === 'file');
  const totalUsedBytes = allFiles.reduce((s, f) => s + (f.size || 0), 0);

  const activeIdx = Math.max(0, state.buckets.findIndex((b) => b.id === state.activeBucketId));
  const orderedForFeatured = [];
  if (state.buckets[activeIdx]) orderedForFeatured.push(state.buckets[activeIdx]);
  const nextBucket = state.buckets.find((_, i) => i !== activeIdx);
  if (nextBucket) orderedForFeatured.push(nextBucket);

  orderedForFeatured.forEach((b, pos) => {
    const bFiles = state.items.filter((i) => i.bucketId === b.id && i.type === 'file');
    const bSize = bFiles.reduce((s, f) => s + (f.size || 0), 0);
    const isActive = b.id === state.activeBucketId;

    const card = document.createElement('div');
    card.className = `featured-card ${pos === 0 ? 'orange' : 'purple'} ${isActive ? 'active-card' : ''}`;
    card.innerHTML = `
      <div class="featured-top">
        <div class="avatar-cluster">
          <div class="mini-badge-circle">RX</div>
          <div class="mini-badge-circle">${isActive ? 'AKT' : 'BKT'}</div>
          <div class="mini-badge-circle">${bFiles.length}F</div>
          <div class="dashed-add-circle">+</div>
        </div>
        <button type="button" class="btn-card-dots" title="Menu bucket ${b.name}">•••</button>
      </div>
      <div class="featured-bottom">
        <div class="featured-title">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/>
          </svg>
          <span>${b.name}</span>
        </div>
        <span class="size-pill-white">${formatBytes(bSize)}</span>
      </div>
    `;
    card.onclick = () => selectBucket(b.id);
    card.querySelector('.btn-card-dots').onclick = (e) => {
      e.stopPropagation();
      openBucketActionMenu(b);
    };
    featuredRow.appendChild(card);
  });

  state.buckets.forEach((b, idx) => {
    const theme = PALETTE[idx % PALETTE.length];
    const bFiles = state.items.filter((i) => i.bucketId === b.id && i.type === 'file');
    const bSize = bFiles.reduce((s, f) => s + (f.size || 0), 0);
    const shareOfQuotaPct = bSize === 0 ? 0 : Math.min(100, Math.max(1, Math.round((bSize / MAX_STORAGE_BYTES) * 100)));
    const shareOfUsedPct = totalUsedBytes > 0 ? Math.round((bSize / totalUsedBytes) * 100) : 0;

    const card = document.createElement('div');
    card.className = `cloud-storage-card ${b.id === state.activeBucketId ? 'active' : ''}`;
    card.innerHTML = `
      <div class="cloud-card-top-row">
        <div class="cloud-card-icon" style="background:${theme.soft}; color:${theme.color}">
          ${theme.code}
        </div>
        <button type="button" class="btn-x-plain" title="Hapus bucket ${b.name}">&times;</button>
      </div>
      <div class="cloud-card-name-row">
        <span class="cloud-card-name">${b.name}</span>
        <span class="cloud-card-files">${bFiles.length} File</span>
      </div>
      <div class="cloud-card-quota">${formatBytes(bSize)} (${shareOfQuotaPct}% dari 1 GB)</div>
      <div class="mini-progress-bg">
        <div class="mini-progress-fill" style="width:${shareOfUsedPct}%; background:${theme.color}"></div>
      </div>
    `;
    card.onclick = () => selectBucket(b.id);
    card.querySelector('.btn-x-plain').onclick = (e) => {
      e.stopPropagation();
      requestDeleteBucket(b);
    };
    cloudGrid.appendChild(card);
  });
}

function renderBreadcrumbAndFolders() {
  const crumbEl = document.getElementById('activePathBreadcrumb');
  const foldersGrid = document.getElementById('foldersGrid');
  const folderCountLabel = document.getElementById('folderCountLabel');
  const targetPathText = document.getElementById('targetPathText');
  const backBtn = document.getElementById('btnBackFolder');

  const activeBucket = state.buckets.find((b) => b.id === state.activeBucketId);
  foldersGrid.innerHTML = '';

  if (!activeBucket) {
    crumbEl.innerHTML = '';
    targetPathText.textContent = '-';
    backBtn.classList.add('hidden');
    return;
  }

  const chain = [];
  let cur = state.items.find((i) => i.id === state.currentFolderId);
  while (cur) {
    chain.unshift(cur);
    cur = state.items.find((i) => i.id === cur.parentId);
  }

  if (chain.length > 0) {
    backBtn.classList.remove('hidden');
    backBtn.onclick = () => {
      const currentFolderObj = chain[chain.length - 1];
      state.currentFolderId = currentFolderObj.parentId || '';
      renderAll();
    };
  } else {
    backBtn.classList.add('hidden');
  }

  let html = `<span class="${chain.length === 0 ? 'crumb-current' : 'crumb-btn'}" data-id="">${activeBucket.name}</span>`;
  chain.forEach((f, idx) => {
    const isLast = idx === chain.length - 1;
    html += `<span>/</span><span class="${isLast ? 'crumb-current' : 'crumb-btn'}" data-id="${f.id}">${f.name}</span>`;
  });
  crumbEl.innerHTML = html;

  crumbEl.querySelectorAll('.crumb-btn').forEach((btn) => {
    btn.onclick = () => {
      state.currentFolderId = btn.dataset.id || '';
      renderAll();
    };
  });

  targetPathText.textContent = `${activeBucket.name}/${getFolderPath(state.currentFolderId)}`;

  const query = state.searchQuery.trim().toLowerCase();
  const folders = state.items
    .filter((i) => {
      if (i.bucketId !== activeBucket.id || i.type !== 'folder') return false;
      if (query) return i.name.toLowerCase().includes(query);
      return (i.parentId || '') === (state.currentFolderId || '');
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  folderCountLabel.textContent = `${folders.length} Folders`;

  folders.forEach((folder, idx) => {
    const theme = PALETTE[idx % PALETTE.length];
    const childCount = state.items.filter((i) => i.parentId === folder.id).length;
    const tile = document.createElement('div');
    tile.className = 'folder-tile';
    tile.innerHTML = `
      <div class="folder-tile-left">
        <div class="folder-square-icon" style="background:${theme.color}">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/>
          </svg>
        </div>
        <div class="folder-tile-info">
          <div class="folder-tile-name">${folder.name}</div>
          <div class="folder-tile-count">${childCount} Items</div>
        </div>
      </div>
      <button type="button" class="btn-x-plain" title="Hapus folder">&times;</button>
    `;

    tile.onclick = (e) => {
      if (e.target.closest('.btn-x-plain')) return;
      state.currentFolderId = folder.id;
      state.searchQuery = '';
      document.getElementById('searchInput').value = '';
      document.getElementById('btnClearSearch').classList.add('hidden');
      renderAll();
    };

    tile.querySelector('.btn-x-plain').onclick = (e) => {
      e.stopPropagation();
      requestDeleteItem(folder);
    };

    foldersGrid.appendChild(tile);
  });
}

function renderFilesList() {
  const listEl = document.getElementById('filesListContainer');
  const emptyBox = document.getElementById('emptyFilesState');
  const searchTag = document.getElementById('searchStatusLabel');
  listEl.innerHTML = '';

  const activeBucket = state.buckets.find((b) => b.id === state.activeBucketId);
  if (!activeBucket) {
    emptyBox.classList.remove('hidden');
    return;
  }

  const query = state.searchQuery.trim().toLowerCase();
  const files = state.items
    .filter((i) => {
      if (i.bucketId !== activeBucket.id || i.type !== 'file') return false;
      if (query) return i.name.toLowerCase().includes(query);
      return (i.parentId || '') === (state.currentFolderId || '');
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);

  if (query) {
    searchTag.classList.remove('hidden');
    searchTag.textContent = `Hasil pencarian "${state.searchQuery}": ${files.length} file`;
  } else {
    searchTag.classList.add('hidden');
  }

  if (files.length === 0) {
    emptyBox.classList.remove('hidden');
    return;
  }

  emptyBox.classList.add('hidden');

  if (!state.selectedFileId || !files.some((f) => f.id === state.selectedFileId)) {
    state.selectedFileId = files[0].id;
  }

  files.forEach((file) => {
    const st = getFileStyle(file.name);
    const parts = file.name.split('.');
    const ext = parts.pop();
    const baseName = parts.join('.');
    const pathStr = `/${getFolderPath(file.parentId)}`;

    const row = document.createElement('div');
    row.className = `file-row-card ${file.id === state.selectedFileId ? 'selected' : ''}`;
    row.innerHTML = `
      <div class="file-name-cell">
        <div class="file-type-square ${st.cls}">${st.label}</div>
        <div class="file-title-wrap">${baseName}<span>.${ext}</span></div>
      </div>
      <div class="file-col-muted">${formatBytes(file.size)}</div>
      <div class="file-col-muted">${pathStr}</div>
      <div class="file-col-muted">${formatDate(file.updatedAt)}</div>
      <div class="text-right">
        <button type="button" class="btn-del-tiny" title="Hapus file">Hapus</button>
      </div>
    `;

    row.onclick = (e) => {
      if (e.target.closest('.btn-del-tiny')) return;
      state.selectedFileId = file.id;
      renderFilesList();
      renderRightPanel();
    };

    row.querySelector('.btn-del-tiny').onclick = (e) => {
      e.stopPropagation();
      requestDeleteItem(file);
    };

    listEl.appendChild(row);
  });
}

function renderMobileViews() {
  if (window.innerWidth > 820) return;

  const activeBucket = state.buckets.find((b) => b.id === state.activeBucketId) || state.buckets[0];
  const bFiles = activeBucket
    ? state.items.filter((i) => i.bucketId === activeBucket.id && i.type === 'file')
    : [];
  const bSize = bFiles.reduce((s, f) => s + (f.size || 0), 0);

  document.getElementById('mobHomeBucketTitle').textContent = activeBucket ? activeBucket.name : 'Belum ada bucket';
  document.getElementById('mobHomeBucketSub').textContent = `${bFiles.length} File • ${formatBytes(bSize)} terpakai`;

  const homeBucketGrid = document.getElementById('mobHomeBucketCards');
  homeBucketGrid.innerHTML = '';
  state.buckets.forEach((b) => {
    const cnt = state.items.filter((i) => i.bucketId === b.id && i.type === 'file').length;
    const card = document.createElement('div');
    card.className = 'mob-home-bkt-card';
    card.innerHTML = `<strong>${b.name}</strong><span>${cnt} File</span>`;
    card.onclick = () => {
      selectBucket(b.id);
      state.mobileExplorerLevel = 'folders';
      setMobileTab('files');
    };
    homeBucketGrid.appendChild(card);
  });

  // Explorer bertingkat di tab Files: buckets -> folders -> files
  const stageBuckets = document.getElementById('mobStageBuckets');
  const stageFolders = document.getElementById('mobStageFolders');
  const stageFiles = document.getElementById('mobStageFiles');
  const backBtn = document.getElementById('btnMobExplorerBack');
  const crumb = document.getElementById('mobExplorerBreadcrumb');

  const level = state.mobileExplorerLevel || 'buckets';
  stageBuckets.classList.toggle('hidden', level !== 'buckets');
  stageFolders.classList.toggle('hidden', level !== 'folders');
  stageFiles.classList.toggle('hidden', level !== 'files');

  if (level === 'buckets') {
    backBtn.classList.add('hidden');
    crumb.innerHTML = `<span class="crumb-current">Buckets</span>`;

    const bList = document.getElementById('mobBucketsList');
    bList.innerHTML = '';
    const q = state.searchQuery.trim().toLowerCase();
    const filteredBuckets = state.buckets.filter((b) => !q || b.name.toLowerCase().includes(q));

    filteredBuckets.forEach((b, idx) => {
      const theme = PALETTE[idx % PALETTE.length];
      const fCount = state.items.filter((i) => i.bucketId === b.id && i.type === 'folder').length;
      const fileCount = state.items.filter((i) => i.bucketId === b.id && i.type === 'file').length;

      const row = document.createElement('div');
      row.className = 'mob-list-row';
      row.innerHTML = `
        <div class="mob-list-row-main">
          <div class="cloud-card-icon" style="background:${theme.soft}; color:${theme.color}">${theme.code}</div>
          <div>
            <div class="mob-list-row-title">${b.name}</div>
            <div class="mob-list-row-sub">${fCount} Folder • ${fileCount} File</div>
          </div>
        </div>
        <button type="button" class="btn-x-plain" title="Hapus bucket">&times;</button>
      `;
      row.onclick = (e) => {
        if (e.target.closest('.btn-x-plain')) return;
        state.activeBucketId = b.id;
        state.currentFolderId = '';
        state.mobileExplorerLevel = 'folders';
        renderAll();
      };
      row.querySelector('.btn-x-plain').onclick = (e) => {
        e.stopPropagation();
        requestDeleteBucket(b);
      };
      bList.appendChild(row);
    });
  } else if (level === 'folders') {
    backBtn.classList.remove('hidden');
    backBtn.onclick = () => {
      if (state.currentFolderId) {
        const curFld = state.items.find((i) => i.id === state.currentFolderId);
        state.currentFolderId = curFld ? curFld.parentId || '' : '';
        renderAll();
      } else {
        state.mobileExplorerLevel = 'buckets';
        renderAll();
      }
    };

    const folderPathStr = getFolderPath(state.currentFolderId);
    crumb.innerHTML = `<span class="crumb-btn" id="mobCrumbBuckets">Buckets</span><span>/</span><span class="crumb-current">${activeBucket.name}/${folderPathStr}</span>`;
    document.getElementById('mobCrumbBuckets').onclick = () => {
      state.mobileExplorerLevel = 'buckets';
      renderAll();
    };

    const q = state.searchQuery.trim().toLowerCase();
    const folders = state.items
      .filter((i) => {
        if (i.bucketId !== activeBucket.id || i.type !== 'folder') return false;
        if (q) return i.name.toLowerCase().includes(q);
        return (i.parentId || '') === (state.currentFolderId || '');
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    document.getElementById('mobFolderCountLabel').textContent = `${folders.length} Folders`;
    const fList = document.getElementById('mobFoldersList');
    fList.innerHTML = '';

    folders.forEach((folder, idx) => {
      const theme = PALETTE[idx % PALETTE.length];
      const filesInFolder = state.items.filter((i) => i.parentId === folder.id && i.type === 'file').length;
      const subFolders = state.items.filter((i) => i.parentId === folder.id && i.type === 'folder').length;

      const row = document.createElement('div');
      row.className = 'mob-list-row';
      row.innerHTML = `
        <div class="mob-list-row-main">
          <div class="folder-square-icon" style="background:${theme.color}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
              <path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/>
            </svg>
          </div>
          <div>
            <div class="mob-list-row-title">${folder.name}</div>
            <div class="mob-list-row-sub">${subFolders} Subfolder • ${filesInFolder} File</div>
          </div>
        </div>
        <button type="button" class="btn-x-plain" title="Hapus folder">&times;</button>
      `;
      row.onclick = (e) => {
        if (e.target.closest('.btn-x-plain')) return;
        state.currentFolderId = folder.id;
        state.mobileExplorerLevel = 'files';
        renderAll();
      };
      row.querySelector('.btn-x-plain').onclick = (e) => {
        e.stopPropagation();
        requestDeleteItem(folder);
      };
      fList.appendChild(row);
    });
  } else if (level === 'files') {
    backBtn.classList.remove('hidden');
    backBtn.onclick = () => {
      state.mobileExplorerLevel = 'folders';
      renderAll();
    };

    const folderObj = state.items.find((i) => i.id === state.currentFolderId);
    crumb.innerHTML = `<span class="crumb-btn" id="mobCrumbBkt">${activeBucket.name}</span><span>/</span><span class="crumb-current">${folderObj ? folderObj.name : 'Root'}</span>`;
    document.getElementById('mobCrumbBkt').onclick = () => {
      state.currentFolderId = '';
      state.mobileExplorerLevel = 'folders';
      renderAll();
    };

    const q = state.searchQuery.trim().toLowerCase();
    const files = state.items
      .filter((i) => {
        if (i.bucketId !== activeBucket.id || i.type !== 'file') return false;
        if (q) return i.name.toLowerCase().includes(q);
        return (i.parentId || '') === (state.currentFolderId || '');
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);

    document.getElementById('mobFileCountLabel').textContent = `${files.length} Files`;
    const mFilesEl = document.getElementById('mobFilesList');
    const mEmptyEl = document.getElementById('mobEmptyFilesState');
    mFilesEl.innerHTML = '';

    if (files.length === 0) {
      mEmptyEl.classList.remove('hidden');
    } else {
      mEmptyEl.classList.add('hidden');
      if (!state.selectedFileId || !files.some((f) => f.id === state.selectedFileId)) {
        state.selectedFileId = files[0].id;
      }
      files.forEach((file) => {
        const st = getFileStyle(file.name);
        const row = document.createElement('div');
        row.className = `file-row-card ${file.id === state.selectedFileId ? 'selected' : ''}`;
        row.innerHTML = `
          <div class="file-name-cell">
            <div class="file-type-square ${st.cls}">${st.label}</div>
            <div class="file-title-wrap">${file.name}</div>
          </div>
          <div class="file-col-muted">${formatBytes(file.size)}</div>
          <div class="text-right">
            <button type="button" class="btn-del-tiny">Hapus</button>
          </div>
        `;
        row.onclick = (e) => {
          if (e.target.closest('.btn-del-tiny')) return;
          state.selectedFileId = file.id;
          renderMobileViews();
          renderRightPanel();
        };
        row.querySelector('.btn-del-tiny').onclick = (e) => {
          e.stopPropagation();
          requestDeleteItem(file);
        };
        mFilesEl.appendChild(row);
      });
    }
  }
}

async function renderRightPanel() {
  const allFiles = state.items.filter((i) => i.type === 'file');
  const totalBytes = allFiles.reduce((s, f) => s + (f.size || 0), 0);
  const remainingBytes = Math.max(0, MAX_STORAGE_BYTES - totalBytes);
  const pct = totalBytes === 0 ? 0 : Math.min(100, Math.max(1, Math.round((totalBytes / MAX_STORAGE_BYTES) * 100)));

  document.getElementById('donutPercentText').textContent = `${pct}%`;
  document.getElementById('donutTotalBytes').textContent = `${formatBytes(totalBytes)} / 1 GB`;
  document.getElementById('quotaUsedText').textContent = formatBytes(totalBytes);
  document.getElementById('quotaLimitText').textContent = '1 GB (1024 MB)';
  document.getElementById('quotaRemainingText').textContent = formatBytes(remainingBytes);

  const breakdownEl = document.getElementById('bucketBreakdownList');
  breakdownEl.innerHTML = '';

  const segments = [];
  let cursorDeg = 0;

  state.buckets.forEach((b, idx) => {
    const theme = PALETTE[idx % PALETTE.length];
    const bBytes = state.items
      .filter((i) => i.bucketId === b.id && i.type === 'file')
      .reduce((s, f) => s + (f.size || 0), 0);

    const isSelectedBucket = b.id === state.activeBucketId;
    const shareUsedPct = totalBytes > 0 ? Math.round((bBytes / totalBytes) * 100) : 0;

    if (bBytes > 0) {
      const deg = (bBytes / MAX_STORAGE_BYTES) * 360;
      const nextDeg = cursorDeg + deg;
      segments.push(`${theme.color} ${cursorDeg.toFixed(1)}deg ${nextDeg.toFixed(1)}deg`);
      cursorDeg = nextDeg;
    }

    const item = document.createElement('div');
    item.innerHTML = `
      <div class="breakdown-item-head">
        <div class="breakdown-label-wrap">
          <span class="breakdown-dot" style="background:${theme.color}"></span>
          <span>${b.name}${isSelectedBucket ? ' (Aktif)' : ''}</span>
        </div>
        <span>${formatBytes(bBytes)}</span>
      </div>
      <div class="mini-progress-bg">
        <div class="mini-progress-fill" style="width:${shareUsedPct}%; background:${theme.color}"></div>
      </div>
    `;
    breakdownEl.appendChild(item);
  });

  if (cursorDeg < 360) {
    segments.push(`#e6ebf3 ${cursorDeg.toFixed(1)}deg 360deg`);
  }
  document.getElementById('storageDonutChart').style.background = `conic-gradient(${segments.join(', ')})`;

  const selectedFile = state.items.find((i) => i.id === state.selectedFileId && i.type === 'file');
  const thumbBox = document.getElementById('previewThumbnailBox');
  const nameEl = document.getElementById('previewFileName');
  const typeEl = document.getElementById('previewFileType');
  const sizeEl = document.getElementById('previewFileSize');
  const locEl = document.getElementById('previewFileLocation');
  const actionRow = document.getElementById('fileActionButtons');
  const openBtn = document.getElementById('btnOpenSelected');
  const dlBtn = document.getElementById('btnDownloadSelected');

  if (!selectedFile) {
    thumbBox.innerHTML = `<div class="preview-placeholder"><span>Pilih file untuk melihat pratinjau</span></div>`;
    nameEl.textContent = 'Belum ada file dipilih';
    typeEl.textContent = '—';
    sizeEl.textContent = '0 B';
    locEl.textContent = 'Klik salah satu file pada daftar untuk membuka atau mengunduh.';
    actionRow.classList.add('hidden');
    return;
  }

  const st = getFileStyle(selectedFile.name);
  const bucketObj = state.buckets.find((b) => b.id === selectedFile.bucketId);
  const ext = selectedFile.name.split('.').pop().toLowerCase();

  nameEl.textContent = selectedFile.name;
  typeEl.textContent = st.type;
  sizeEl.textContent = formatBytes(selectedFile.size);
  locEl.textContent = `${bucketObj ? bucketObj.name : ''}/${getFolderPath(selectedFile.parentId)}`;
  thumbBox.innerHTML = `<div class="preview-placeholder"><span>Memuat pratinjau...</span></div>`;

  const fileUrl = await getSignedFileUrl(selectedFile.storagePath);

  if (fileUrl && ['jpg', 'jpeg', 'png'].includes(ext)) {
    thumbBox.innerHTML = `<img src="${fileUrl}" alt="${selectedFile.name}" />`;
  } else if (fileUrl && ext === 'pdf') {
    thumbBox.innerHTML = `<iframe src="${fileUrl}"></iframe>`;
  } else {
    thumbBox.innerHTML = `<div class="preview-placeholder"><span>${st.type}<br/>Klik Buka File untuk melihat</span></div>`;
  }

  actionRow.classList.remove('hidden');

  openBtn.onclick = async () => {
    const freshUrl = fileUrl || (await getSignedFileUrl(selectedFile.storagePath));
    if (!freshUrl) {
      showToast('Gagal membuka tautan file', 'danger');
      return;
    }
    window.open(freshUrl, '_blank', 'noopener,noreferrer');
  };

  dlBtn.onclick = async () => {
    const freshUrl = fileUrl || (await getSignedFileUrl(selectedFile.storagePath));
    if (!freshUrl) {
      showToast('Gagal menyiapkan file untuk diunduh', 'danger');
      return;
    }
    const res = await fetch(freshUrl);
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = selectedFile.name;
    a.click();
    showToast(`Mengunduh "${selectedFile.name}"`, 'info');
  };
}

function renderAll() {
  syncMobileMounts();
  renderSidebar();
  renderFeaturedAndCloudCards();
  renderBreadcrumbAndFolders();
  renderFilesList();
  renderMobileViews();
  renderRightPanel();
}

function openModal(mode) {
  state.modalMode = mode;
  const overlay = document.getElementById('modalOverlay');
  const title = document.getElementById('modalTitle');
  const label = document.getElementById('modalLabel');
  const input = document.getElementById('modalInput');
  const descGroup = document.getElementById('modalDescGroup');

  input.value = '';
  document.getElementById('modalDescInput').value = '';

  if (mode === 'bucket') {
    title.textContent = 'Buat Bucket Storage Baru';
    label.textContent = 'Nama Bucket';
    input.placeholder = 'contoh: bucket-akademik';
    descGroup.classList.remove('hidden');
  } else {
    title.textContent = 'Buat Folder Baru';
    label.textContent = 'Nama Folder';
    input.placeholder = 'contoh: Data_Mahasiswa';
    descGroup.classList.add('hidden');
  }

  overlay.classList.remove('hidden');
  setTimeout(() => input.focus(), 50);
}

function openProfileModal() {
  if (!state.user) return;
  const totalBuckets = state.buckets.length;
  const totalFiles = state.items.filter((i) => i.type === 'file').length;
  const totalBytes = state.items
    .filter((i) => i.type === 'file')
    .reduce((sum, f) => sum + (f.size || 0), 0);

  document.getElementById('profileNameInput').value = state.user.user_metadata?.full_name || '';
  document.getElementById('profileEmailText').textContent = state.user.email || '—';
  document.getElementById('profileStatsText').textContent =
    `${formatBytes(totalBytes)} / 1 GB • ${totalBuckets} Bucket • ${totalFiles} File`;

  document.getElementById('profileOverlay').classList.remove('hidden');
}

async function handleModalSubmit(e) {
  e.preventDefault();
  if (!state.user) return;
  const val = document.getElementById('modalInput').value.trim();
  if (!val) return;

  if (state.modalMode === 'bucket') {
    const clean = val.toLowerCase().replace(/\s+/g, '-');
    const id = makeId('bkt');
    const { error } = await sb.from('buckets').insert({
      id,
      user_id: state.user.id,
      name: clean,
      description: document.getElementById('modalDescInput').value.trim() || 'Penyimpanan objek cloud',
      created_at: Date.now()
    });
    if (error) {
      showToast(error.message || 'Gagal membuat bucket', 'danger');
      return;
    }
    state.activeBucketId = id;
    state.currentFolderId = '';
    showToast(`Bucket "${clean}" berhasil dibuat`, 'success');
  } else {
    if (!state.activeBucketId) return;
    const { error } = await sb.from('storage_items').insert({
      id: makeId('fld'),
      user_id: state.user.id,
      bucket_id: state.activeBucketId,
      parent_id: state.currentFolderId || '',
      type: 'folder',
      name: val,
      updated_at: Date.now()
    });
    if (error) {
      showToast('Gagal membuat folder', 'danger');
      return;
    }
    showToast(`Folder "${val}" berhasil dibuat`, 'success');
  }

  document.getElementById('modalOverlay').classList.add('hidden');
  await refreshData();
}

async function handleFilesUpload(fileList) {
  if (!state.user || !state.activeBucketId) {
    showToast('Pilih bucket terlebih dahulu', 'danger');
    return;
  }

  const currentUsed = state.items
    .filter((i) => i.type === 'file')
    .reduce((sum, f) => sum + (f.size || 0), 0);

  const allowed = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png'];
  let uploadedCount = 0;
  let runningBytes = currentUsed;

  for (const file of Array.from(fileList)) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (!allowed.includes(ext)) {
      showToast(`Format .${ext} tidak didukung`, 'danger');
      continue;
    }

    if (runningBytes + file.size > MAX_STORAGE_BYTES) {
      showToast('Kapasitas penyimpanan 1 GB penuh', 'danger');
      break;
    }

    const itemId = makeId('fil');
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${state.user.id}/${state.activeBucketId}/${itemId}_${cleanName}`;

    const { error: upErr } = await sb.storage.from(STORAGE_BUCKET).upload(storagePath, file, {
      contentType: file.type || 'application/octet-stream',
      upsert: false
    });
    if (upErr) {
      showToast(`Upload gagal: ${upErr.message}`, 'danger');
      continue;
    }

    const { error: dbErr } = await sb.from('storage_items').insert({
      id: itemId,
      user_id: state.user.id,
      bucket_id: state.activeBucketId,
      parent_id: state.currentFolderId || '',
      type: 'file',
      name: file.name,
      mime_type: file.type || 'application/octet-stream',
      size: file.size,
      storage_path: storagePath,
      updated_at: Date.now()
    });

    if (!dbErr) {
      state.selectedFileId = itemId;
      runningBytes += file.size;
      uploadedCount++;
    }
  }

  if (uploadedCount > 0) {
    showToast(`${uploadedCount} file berhasil diunggah`, 'success');
    await refreshData();
  }
}

function collectDescendantFolders(folderId) {
  const result = [folderId];
  let added = true;
  while (added) {
    added = false;
    for (const it of state.items) {
      if (it.type === 'folder' && result.includes(it.parentId) && !result.includes(it.id)) {
        result.push(it.id);
        added = true;
      }
    }
  }
  return result;
}

function requestDeleteItem(item) {
  openConfirmModal({
    title: item.type === 'folder' ? 'Hapus Folder' : 'Hapus File',
    message: `Yakin ingin menghapus "${item.name}"? Tindakan ini akan menghapus data terkait di penyimpanan.`,
    confirmText: 'Hapus',
    onConfirm: async () => {
      if (item.type === 'folder') {
        const folderIds = collectDescendantFolders(item.id);
        const filesInside = state.items.filter(
          (i) => i.type === 'file' && folderIds.includes(i.parentId) && i.storagePath
        );
        if (filesInside.length > 0) {
          await sb.storage.from(STORAGE_BUCKET).remove(filesInside.map((f) => f.storagePath));
        }
        await sb.from('storage_items').delete().in('parent_id', folderIds);
        await sb.from('storage_items').delete().in('id', folderIds);
      } else {
        if (item.storagePath) {
          await sb.storage.from(STORAGE_BUCKET).remove([item.storagePath]);
        }
        await sb.from('storage_items').delete().eq('id', item.id);
      }

      showToast(`"${item.name}" berhasil dihapus`, 'success');
      await refreshData();
    }
  });
}

function requestDeleteBucket(bucket) {
  if (!bucket) return;
  openConfirmModal({
    title: 'Hapus Bucket',
    message: `Yakin ingin menghapus bucket "${bucket.name}" beserta seluruh folder dan file di dalamnya?`,
    confirmText: 'Hapus Bucket',
    onConfirm: async () => {
      const bucketFiles = state.items.filter(
        (i) => i.bucketId === bucket.id && i.type === 'file' && i.storagePath
      );
      if (bucketFiles.length > 0) {
        await sb.storage.from(STORAGE_BUCKET).remove(bucketFiles.map((f) => f.storagePath));
      }

      await sb.from('buckets').delete().eq('id', bucket.id);
      showToast(`Bucket "${bucket.name}" berhasil dihapus`, 'success');
      await refreshData();
    }
  });
}

function syncAuthUI(user) {
  state.user = user;
  const authOverlay = document.getElementById('authOverlay');
  if (!user) {
    authOverlay.classList.remove('hidden');
    document.getElementById('userEmailLabel').textContent = 'Belum Masuk';
  } else {
    authOverlay.classList.add('hidden');
    document.getElementById('userEmailLabel').textContent = getUserDisplayLabel(user);
    refreshData();
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  setMobileTab('home');
  syncMobileMounts();

  window.addEventListener('resize', () => {
    syncMobileMounts();
    renderMobileViews();
  });

  const now = new Date();
  const year = now.getFullYear();
  document.getElementById('copyrightYear').textContent = year;
  document.querySelectorAll('.js-year').forEach((el) => {
    el.textContent = year;
  });
  document.getElementById('currentDateText').textContent = formatDate(now);

  // Slide sidebar mobile
  document.getElementById('btnOpenMobileDrawer').onclick = () => {
    openMobileDrawer();
    syncMobileMounts();
  };
  document.getElementById('btnCloseMobileDrawer').onclick = () => {
    closeMobileDrawer();
    syncMobileMounts();
  };
  document.getElementById('mobileDrawerBackdrop').onclick = () => {
    closeMobileDrawer();
    syncMobileMounts();
  };
  document.getElementById('btnDrawerNewBucket').onclick = () => {
    closeMobileDrawer();
    syncMobileMounts();
    openModal('bucket');
  };

  // Navigasi 2 menu bawah mobile (Home & Files)
  document.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
    btn.onclick = () => setMobileTab(btn.dataset.mobtab);
  });

  document.getElementById('btnMobGoFiles').onclick = () => {
    state.mobileExplorerLevel = 'folders';
    setMobileTab('files');
  };
  document.getElementById('btnMobAddBucketHome').onclick = () => openModal('bucket');
  document.getElementById('btnMobCreateBucketExplorer').onclick = () => openModal('bucket');

  document.getElementById('btnMobileProfile').onclick = openProfileModal;
  document.getElementById('btnMobileLogout').onclick = async () => {
    await sb.auth.signOut();
    showToast('Anda telah keluar dari akun', 'info');
  };

  // Menu aksi bucket (titik tiga)
  document.getElementById('btnCloseBucketMenu').onclick = closeBucketActionMenu;
  document.getElementById('btnMenuSelectBucket').onclick = () => {
    const id = state.menuBucketId;
    closeBucketActionMenu();
    if (id) {
      selectBucket(id);
      if (window.innerWidth <= 820) {
        state.mobileExplorerLevel = 'folders';
        setMobileTab('files');
      }
    }
  };
  document.getElementById('btnMenuUploadBucket').onclick = () => {
    const id = state.menuBucketId;
    closeBucketActionMenu();
    if (id) {
      selectBucket(id);
      document.getElementById('fileInput').click();
    }
  };
  document.getElementById('btnMenuDeleteBucket').onclick = () => {
    const bucket = state.buckets.find((b) => b.id === state.menuBucketId);
    closeBucketActionMenu();
    requestDeleteBucket(bucket);
  };

  // Konfirmasi custom
  document.getElementById('btnCloseConfirm').onclick = closeConfirmModal;
  document.getElementById('btnCancelConfirm').onclick = closeConfirmModal;
  document.getElementById('btnAcceptConfirm').onclick = async () => {
    const fn = state.confirmAction;
    closeConfirmModal();
    if (typeof fn === 'function') await fn();
  };

  const { data: sessionData } = await sb.auth.getSession();
  syncAuthUI(sessionData.session ? sessionData.session.user : null);

  sb.auth.onAuthStateChange((_event, session) => {
    syncAuthUI(session ? session.user : null);
  });

  document.getElementById('btnToggleAuthMode').onclick = () => {
    state.isRegisterMode = !state.isRegisterMode;
    document.getElementById('authTitle').textContent = state.isRegisterMode
      ? 'Daftar Akun — REXTER CLOUD STORAGE'
      : 'Masuk — REXTER CLOUD STORAGE';
    document.getElementById('btnSubmitAuth').textContent = state.isRegisterMode ? 'Daftar' : 'Masuk';
    document.getElementById('btnToggleAuthMode').textContent = state.isRegisterMode
      ? 'Sudah punya akun? Masuk'
      : 'Belum punya akun? Daftar';
  };

  document.getElementById('authForm').onsubmit = async (e) => {
    e.preventDefault();
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;

    if (state.isRegisterMode) {
      const { error } = await sb.auth.signUp({ email, password });
      if (error) {
        showToast(error.message, 'danger');
      } else {
        showToast('Akun terdaftar. Silakan masuk atau cek email konfirmasi.', 'success');
      }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) {
        showToast(error.message || 'Email atau password salah', 'danger');
      } else {
        showToast('Berhasil masuk ke akun', 'success');
      }
    }
  };

  document.getElementById('btnOpenProfile').onclick = openProfileModal;
  document.getElementById('btnCloseProfile').onclick = () =>
    document.getElementById('profileOverlay').classList.add('hidden');
  document.getElementById('btnCancelProfile').onclick = () =>
    document.getElementById('profileOverlay').classList.add('hidden');

  document.getElementById('profileForm').onsubmit = async (e) => {
    e.preventDefault();
    if (!state.user) return;

    const fullName = document.getElementById('profileNameInput').value.trim();
    const { data, error } = await sb.auth.updateUser({
      data: { full_name: fullName }
    });

    if (error) {
      showToast(error.message || 'Gagal memperbarui profil', 'danger');
      return;
    }

    if (data?.user) {
      state.user = data.user;
      document.getElementById('userEmailLabel').textContent = getUserDisplayLabel(data.user);
    }

    document.getElementById('profileOverlay').classList.add('hidden');
    showToast('Profil berhasil disimpan', 'success');
  };

  document.getElementById('btnLogout').onclick = async () => {
    await sb.auth.signOut();
    showToast('Anda telah keluar dari akun', 'info');
  };

  document.getElementById('btnOpenCreateBucket').onclick = () => openModal('bucket');
  document.getElementById('btnOpenCreateFolder').onclick = () => openModal('folder');
  document.getElementById('btnCloseModal').onclick = () => document.getElementById('modalOverlay').classList.add('hidden');
  document.getElementById('btnCancelModal').onclick = () => document.getElementById('modalOverlay').classList.add('hidden');
  document.getElementById('modalForm').onsubmit = handleModalSubmit;

  document.getElementById('btnDeleteBucket').onclick = () => {
    const activeBucket = state.buckets.find((x) => x.id === state.activeBucketId);
    requestDeleteBucket(activeBucket);
  };

  document.getElementById('btnSeedDefault').onclick = () => {
    openConfirmModal({
      title: 'Reset Workspace Preset',
      message: 'Pulihkan preset bucket & struktur folder bawaan? Data bucket dan file yang ada sekarang akan dihapus.',
      confirmText: 'Reset Preset',
      onConfirm: async () => {
        await seedDefaultForUser(true);
        await refreshData();
        showToast('Preset bucket & folder berhasil dipulihkan', 'success');
      }
    });
  };

  const fileInput = document.getElementById('fileInput');
  const dropZone = document.getElementById('dropZone');

  document.getElementById('btnTriggerUpload').onclick = () => fileInput.click();
  document.getElementById('btnQuickUploadRight').onclick = () => fileInput.click();
  dropZone.onclick = () => fileInput.click();

  fileInput.onchange = (e) => {
    handleFilesUpload(e.target.files);
    fileInput.value = '';
  };

  dropZone.ondragover = (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
  };
  dropZone.ondragleave = () => dropZone.classList.remove('dragover');
  dropZone.ondrop = (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (e.dataTransfer.files.length) handleFilesUpload(e.dataTransfer.files);
  };

  const searchInput = document.getElementById('searchInput');
  const btnClear = document.getElementById('btnClearSearch');
  searchInput.oninput = (e) => {
    state.searchQuery = e.target.value;
    btnClear.classList.toggle('hidden', !state.searchQuery);
    renderBreadcrumbAndFolders();
    renderFilesList();
    renderMobileViews();
  };
  btnClear.onclick = () => {
    state.searchQuery = '';
    searchInput.value = '';
    btnClear.classList.add('hidden');
    renderBreadcrumbAndFolders();
    renderFilesList();
    renderMobileViews();
  };
});
