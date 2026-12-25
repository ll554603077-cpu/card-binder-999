(() => {
  'use strict';

  const TOTAL_CARDS = 999;
  const PAGE_SIZES = [20, 50, 100];
  const STATE_NONE = 0; // 未收集
  const STATE_HALF = 1; // 收集一半（浅色）
  const STATE_FULL = 2; // 已收集（深蓝）
  const STORAGE_KEY_DATA = 'card_binder_999_bits_v1';
  const STORAGE_KEY_LAST_NONEMPTY = 'card_binder_999_last_nonempty_v1';
  const STORAGE_KEY_PREFS = 'card_binder_999_prefs_v1';
  const STORAGE_KEY_SYNC_CFG = 'card_binder_999_gist_cfg_v1';
  const STORAGE_KEY_SYNC_META = 'card_binder_999_sync_meta_v1';

  const IS_LOCAL_DEV = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  const LOCAL_MOCK_API = IS_LOCAL_DEV ? new URLSearchParams(location.search).get('mockApi') : null;
  const GIST_API_BASE = (LOCAL_MOCK_API && LOCAL_MOCK_API.startsWith('/'))
    ? LOCAL_MOCK_API
    : 'https://api.github.com/gists';
  const GIST_FILENAME = 'card-binder-999.json';
  const GIST_DESCRIPTION = '集卡册 001-999 云端存档（自动同步）';

  // 999 位三态数组：0=未收集，1=收集一半（浅色），2=已收集（深蓝）
  let collected = new Uint8Array(TOTAL_CARDS);

  const state = {
    mode: 'browse',       // 'browse' | 'edit'
    editBrush: STATE_FULL, // 2=标已有 | 1=标一半
    filter: 'all',        // 'all' | 'collected' | 'half' | 'missing'
    pageSize: 20,         // 20 | 50 | 100
    page: 1,
    sessionEdits: 0,
    locatedNum: null,
    storageAvailable: true
  };

  // GitHub Gist 云同步状态
  const sync = {
    token: '',
    gistId: '',
    htmlUrl: '',
    localUpdatedAt: 0,
    lastSyncedAt: 0,
    lastCloudUpdatedAt: 0,
    dirty: false,
    status: 'off', // 'off' | 'synced' | 'pending' | 'syncing' | 'error'
    errorText: '',
    inFlight: false,
    pushTimer: null,
    retryAfterAt: 0
  };

  let toastTimer = null;
  let undoSnapshot = null;
  let confirmCallback = null;
  let conflictState = null;

  // DOM 缓存
  const els = {
    body: document.body,
    statPill: document.getElementById('statPill'),
    miniRingFill: document.getElementById('miniRingFill'),
    miniRingHalf: document.getElementById('miniRingHalf'),
    collectedCount: document.getElementById('collectedCount'),
    collectedPct: document.getElementById('collectedPct'),
    progressRail: document.getElementById('progressRail'),
    progressFillHalf: document.getElementById('progressFillHalf'),
    progressFill: document.getElementById('progressFill'),
    // 二级进度总览仪表盘
    progressModal: document.getElementById('progressModal'),
    progressRankSub: document.getElementById('progressRankSub'),
    heroRingFull: document.getElementById('heroRingFull'),
    heroRingHalf: document.getElementById('heroRingHalf'),
    heroPctText: document.getElementById('heroPctText'),
    heroRankBadge: document.getElementById('heroRankBadge'),
    heroFullVal: document.getElementById('heroFullVal'),
    heroHalfVal: document.getElementById('heroHalfVal'),
    heroMissVal: document.getElementById('heroMissVal'),
    heroTouchRate: document.getElementById('heroTouchRate'),
    milestoneCurrentLabel: document.getElementById('milestoneCurrentLabel'),
    milestoneNextLabel: document.getElementById('milestoneNextLabel'),
    milestoneFill: document.getElementById('milestoneFill'),
    starMapCanvas: document.getElementById('starMapCanvas'),
    completedCenturiesBadge: document.getElementById('completedCenturiesBadge'),
    centuryRadarGrid: document.getElementById('centuryRadarGrid'),
    syncStatusBtn: document.getElementById('syncStatusBtn'),
    syncStatusLabel: document.getElementById('syncStatusLabel'),
    editBanner: document.getElementById('editBanner'),
    editSessionNote: document.getElementById('editSessionNote'),
    searchInput: document.getElementById('searchInput'),
    searchClearBtn: document.getElementById('searchClearBtn'),
    searchResult: document.getElementById('searchResult'),
    filterBar: document.getElementById('filterBar'),
    tabAllCount: document.getElementById('tabAllCount'),
    tabCollectedCount: document.getElementById('tabCollectedCount'),
    tabHalfCount: document.getElementById('tabHalfCount'),
    tabMissingCount: document.getElementById('tabMissingCount'),
    centuryStrip: document.getElementById('centuryStrip'),
    centuryScroll: document.getElementById('centuryScroll'),
    sheetRange: document.getElementById('sheetRange'),
    sheetPageStat: document.getElementById('sheetPageStat'),
    editPageActions: document.getElementById('editPageActions'),
    selectPageBtn: document.getElementById('selectPageBtn'),
    clearPageBtn: document.getElementById('clearPageBtn'),
    cardGrid: document.getElementById('cardGrid'),
    emptyState: document.getElementById('emptyState'),
    emptyTitle: document.getElementById('emptyTitle'),
    emptyDesc: document.getElementById('emptyDesc'),
    emptyCtaBtn: document.getElementById('emptyCtaBtn'),
    pager: document.getElementById('pager'),
    prevPageBtn: document.getElementById('prevPageBtn'),
    nextPageBtn: document.getElementById('nextPageBtn'),
    jumpTriggerBtn: document.getElementById('jumpTriggerBtn'),
    pageIndicatorText: document.getElementById('pageIndicatorText'),
    toggleEditBtn: document.getElementById('toggleEditBtn'),
    toggleEditLabel: document.getElementById('toggleEditLabel'),
    ctaIconEdit: document.getElementById('ctaIconEdit'),
    ctaIconDone: document.getElementById('ctaIconDone'),
    toast: document.getElementById('toast'),
    toastMsg: document.getElementById('toastMsg'),
    toastActionBtn: document.getElementById('toastActionBtn'),
    // 跳转弹窗
    jumpModal: document.getElementById('jumpModal'),
    jumpNumberInput: document.getElementById('jumpNumberInput'),
    jumpPageInput: document.getElementById('jumpPageInput'),
    jumpPageLabel: document.getElementById('jumpPageLabel'),
    jumpByNumberBtn: document.getElementById('jumpByNumberBtn'),
    jumpByPageBtn: document.getElementById('jumpByPageBtn'),
    // 工具弹窗
    openToolsBtn: document.getElementById('openToolsBtn'),
    toolsModal: document.getElementById('toolsModal'),
    panelSync: document.getElementById('panelSync'),
    panelBackup: document.getElementById('panelBackup'),
    panelBatch: document.getElementById('panelBatch'),
    // 云同步面板
    syncSetupView: document.getElementById('syncSetupView'),
    syncConnectedView: document.getElementById('syncConnectedView'),
    gistTokenInput: document.getElementById('gistTokenInput'),
    toggleTokenVisBtn: document.getElementById('toggleTokenVisBtn'),
    gistIdInput: document.getElementById('gistIdInput'),
    connectGistBtn: document.getElementById('connectGistBtn'),
    pairingCodeInput: document.getElementById('pairingCodeInput'),
    connectPairingBtn: document.getElementById('connectPairingBtn'),
    syncStatusCard: document.getElementById('syncStatusCard'),
    syncDetailState: document.getElementById('syncDetailState'),
    syncLastTime: document.getElementById('syncLastTime'),
    syncGistIdText: document.getElementById('syncGistIdText'),
    syncGistLink: document.getElementById('syncGistLink'),
    syncErrorMsg: document.getElementById('syncErrorMsg'),
    syncNowBtn: document.getElementById('syncNowBtn'),
    copyPairingCodeBtn: document.getElementById('copyPairingCodeBtn'),
    loadRevisionsBtn: document.getElementById('loadRevisionsBtn'),
    revisionsList: document.getElementById('revisionsList'),
    forcePullBtn: document.getElementById('forcePullBtn'),
    forcePushBtn: document.getElementById('forcePushBtn'),
    disconnectSyncBtn: document.getElementById('disconnectSyncBtn'),
    // 本地备份与批量面板
    storageStatusBanner: document.getElementById('storageStatusBanner'),
    localSnapshotBlock: document.getElementById('localSnapshotBlock'),
    localSnapshotHint: document.getElementById('localSnapshotHint'),
    restoreLocalSnapshotBtn: document.getElementById('restoreLocalSnapshotBtn'),
    backupCodePreview: document.getElementById('backupCodePreview'),
    copyBackupCodeBtn: document.getElementById('copyBackupCodeBtn'),
    downloadJsonBtn: document.getElementById('downloadJsonBtn'),
    restoreInput: document.getElementById('restoreInput'),
    restoreFromTextBtn: document.getElementById('restoreFromTextBtn'),
    importJsonFile: document.getElementById('importJsonFile'),
    resetAllBtn: document.getElementById('resetAllBtn'),
    batchInput: document.getElementById('batchInput'),
    batchPreview: document.getElementById('batchPreview'),
    batchAddBtn: document.getElementById('batchAddBtn'),
    batchHalfBtn: document.getElementById('batchHalfBtn'),
    batchRemoveBtn: document.getElementById('batchRemoveBtn'),
    mergeRangeToggle: document.getElementById('mergeRangeToggle'),
    copyMissingListBtn: document.getElementById('copyMissingListBtn'),
    copyHalfListBtn: document.getElementById('copyHalfListBtn'),
    copyCollectedListBtn: document.getElementById('copyCollectedListBtn'),
    // 冲突弹窗
    conflictModal: document.getElementById('conflictModal'),
    conflictDesc: document.getElementById('conflictDesc'),
    conflictMergeBtn: document.getElementById('conflictMergeBtn'),
    conflictCloudBtn: document.getElementById('conflictCloudBtn'),
    conflictLocalBtn: document.getElementById('conflictLocalBtn'),
    // 确认弹窗
    confirmModal: document.getElementById('confirmModal'),
    confirmTitle: document.getElementById('confirmTitle'),
    confirmDesc: document.getElementById('confirmDesc'),
    confirmCancelBtn: document.getElementById('confirmCancelBtn'),
    confirmOkBtn: document.getElementById('confirmOkBtn')
  };

  /* -------------------- 工具函数 -------------------- */

  function pad3(num) {
    return String(num).padStart(3, '0');
  }

  function getCardState(num) {
    if (num < 1 || num > TOTAL_CARDS) return STATE_NONE;
    return collected[num - 1];
  }

  function setCardState(num, nextState) {
    if (num < 1 || num > TOTAL_CARDS) return false;
    const clamped = nextState === STATE_FULL ? STATE_FULL : (nextState === STATE_HALF ? STATE_HALF : STATE_NONE);
    if (collected[num - 1] === clamped) return false;
    collected[num - 1] = clamped;
    return true;
  }

  function formatStateName(st) {
    if (st === STATE_FULL) return '已收集';
    if (st === STATE_HALF) return '收集一半';
    return '未收集';
  }

  function getStateCounts(bitArray = collected) {
    let full = 0;
    let half = 0;
    for (let i = 0; i < TOTAL_CARDS; i++) {
      if (bitArray[i] === STATE_FULL) full++;
      else if (bitArray[i] === STATE_HALF) half++;
    }
    return { full, half, marked: full + half, missing: TOTAL_CARDS - full - half };
  }

  function formatCountsSummary(counts) {
    if (counts.half > 0) return `已收集 ${counts.full}（半收 ${counts.half}）`;
    return `已收集 ${counts.full}`;
  }

  function bitsEqual(a, b) {
    for (let i = 0; i < TOTAL_CARDS; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function unionBits(a, b) {
    const out = new Uint8Array(TOTAL_CARDS);
    for (let i = 0; i < TOTAL_CARDS; i++) {
      out[i] = Math.max(a[i], b[i]);
    }
    return out;
  }

  function getCollectedCount() {
    return getStateCounts(collected).full;
  }

  function getNumbersByCardState(targetState) {
    const list = [];
    for (let i = 0; i < TOTAL_CARDS; i++) {
      if (collected[i] === targetState) list.push(i + 1);
    }
    return list;
  }

  function formatShortTime(ts) {
    if (!ts) return '尚未同步';
    const diffSec = Math.floor((Date.now() - ts) / 1000);
    if (diffSec < 15) return '刚刚';
    if (diffSec < 60) return `${diffSec} 秒前`;
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return `今天 ${hh}:${mm}`;
    }
    return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
  }

  // 解析用户输入的数字或区间（如 "7 42, 100-105"）
  function parseNumbersFromText(raw) {
    if (!raw || !raw.trim()) return [];
    const cleaned = raw.replace(/[，、;；\n\r\t]+/g, ' ').replace(/[—–~至到]/g, '-');
    const tokens = cleaned.trim().split(/\s+/);
    const seen = new Set();

    for (const token of tokens) {
      if (!token) continue;
      if (/^\d{1,4}-\d{1,4}$/.test(token)) {
        const parts = token.split('-').map((s) => parseInt(s, 10));
        const start = Math.min(parts[0], parts[1]);
        const end = Math.max(parts[0], parts[1]);
        if (end >= 1 && start <= TOTAL_CARDS) {
          const from = Math.max(1, start);
          const to = Math.min(TOTAL_CARDS, end);
          for (let n = from; n <= to; n++) seen.add(n);
        }
      } else if (/^\d{1,4}$/.test(token)) {
        const n = parseInt(token, 10);
        if (n >= 1 && n <= TOTAL_CARDS) seen.add(n);
      }
    }
    return Array.from(seen).sort((a, b) => a - b);
  }

  function formatNumberList(nums, mergeRanges) {
    if (!nums.length) return '';
    if (!mergeRanges) return nums.map(pad3).join(' ');
    const segments = [];
    let start = nums[0];
    let prev = nums[0];
    for (let i = 1; i <= nums.length; i++) {
      const cur = nums[i];
      if (cur === prev + 1) {
        prev = cur;
      } else {
        if (prev - start >= 2) {
          segments.push(`${pad3(start)}-${pad3(prev)}`);
        } else if (prev === start + 1) {
          segments.push(`${pad3(start)} ${pad3(prev)}`);
        } else {
          segments.push(pad3(start));
        }
        start = cur;
        prev = cur;
      }
    }
    return segments.join(', ');
  }

  /* -------------------- 紧凑校验备份码（JK1:）与配对码（JKP1:） -------------------- */

  function crc16(bytes) {
    let crc = 0xFFFF;
    for (let i = 0; i < bytes.length; i++) {
      crc ^= bytes[i];
      for (let b = 0; b < 8; b++) {
        crc = (crc & 1) ? ((crc >>> 1) ^ 0xA001) : (crc >>> 1);
      }
    }
    return crc & 0xFFFF;
  }

  function bytesToBase64Url(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToBytes(str) {
    const clean = str.replace(/=+$/, '');
    const padded = clean.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((clean.length + 3) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }

  function utf8BytesToString(bytes) {
    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder().decode(bytes);
    }
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(binary));
  }

  function encodeBackupCode(bitArray) {
    // JK2 格式：每张卡 2 bit（0=未收集, 1=收集一半, 2=已收集），999 张共 250 字节 + 2 字节 CRC16
    const packed = new Uint8Array(252);
    for (let i = 0; i < TOTAL_CARDS; i++) {
      const val = bitArray[i] === STATE_FULL ? 2 : (bitArray[i] === STATE_HALF ? 1 : 0);
      if (val) {
        packed[i >> 2] |= (val << ((i & 3) * 2));
      }
    }
    const checksum = crc16(packed.subarray(0, 250));
    packed[250] = checksum & 0xFF;
    packed[251] = (checksum >>> 8) & 0xFF;
    return 'JK2:' + bytesToBase64Url(packed);
  }

  function decodeBackupCode(codeStr) {
    const cleaned = String(codeStr || '')
      .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
      .replace(/：/g, ':');

    // 优先解析三态 JK2 格式
    const m2 = cleaned.match(/JK2\s*:\s*([A-Za-z0-9\-_+=]+)/i);
    if (m2) {
      try {
        const payload = base64UrlToBytes(m2[1]);
        if (payload.length !== 252) return null;
        const expected = crc16(payload.subarray(0, 250));
        const actual = payload[250] | (payload[251] << 8);
        if (expected !== actual) return null;
        const bits = new Uint8Array(TOTAL_CARDS);
        for (let i = 0; i < TOTAL_CARDS; i++) {
          const v = (payload[i >> 2] >>> ((i & 3) * 2)) & 3;
          bits[i] = v >= 2 ? STATE_FULL : (v === 1 ? STATE_HALF : STATE_NONE);
        }
        return bits;
      } catch {
        return null;
      }
    }

    // 100% 向下兼容旧版 JK1（旧版 1 自动映射为 STATE_FULL=2，绝不丢失已有记录）
    const m1 = cleaned.match(/JK1\s*:\s*([A-Za-z0-9\-_+=]+)/i);
    if (!m1) return null;
    try {
      const payload = base64UrlToBytes(m1[1]);
      if (payload.length !== 127) return null;
      const expected = crc16(payload.subarray(0, 125));
      const actual = payload[125] | (payload[126] << 8);
      if (expected !== actual) return null;
      const bits = new Uint8Array(TOTAL_CARDS);
      for (let i = 0; i < TOTAL_CARDS; i++) {
        bits[i] = (payload[i >> 3] & (1 << (i & 7))) ? STATE_FULL : STATE_NONE;
      }
      return bits;
    } catch {
      return null;
    }
  }

  function encodePairingCode(token, gistId) {
    const jsonStr = JSON.stringify({ t: token, g: gistId });
    const jsonBytes = typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(jsonStr)
      : Uint8Array.from(unescape(encodeURIComponent(jsonStr)), (c) => c.charCodeAt(0));
    return 'JKP1:' + bytesToBase64Url(jsonBytes);
  }

  function decodePairingCode(raw) {
    if (!raw) return null;
    // 清理手机微信复制常带的零宽字符、全角冒号与前后多余文字（如同时复制了网址）
    const cleaned = String(raw)
      .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
      .replace(/：/g, ':');
    const idx = cleaned.search(/JKP1\s*:/i);
    if (idx === -1) return null;
    const afterPrefix = cleaned.slice(idx).replace(/^JKP1\s*:\s*/i, '');

    const candidates = [];
    const direct = afterPrefix.match(/^[A-Za-z0-9\-_+=]+/);
    if (direct) candidates.push(direct[0]);
    const withoutUrls = afterPrefix.replace(/https?:\/\/\S+/gi, ' ');
    const noSpaces = withoutUrls.replace(/\s+/g, '').match(/^[A-Za-z0-9\-_+=]+/);
    if (noSpaces && (!direct || noSpaces[0] !== direct[0])) candidates.push(noSpaces[0]);

    for (const b64 of candidates) {
      try {
        const bytes = base64UrlToBytes(b64);
        const parsed = JSON.parse(utf8BytesToString(bytes));
        if (parsed && typeof parsed.t === 'string' && parsed.t.trim() && typeof parsed.g === 'string' && parsed.g.trim()) {
          return { token: parsed.t.trim(), gistId: parsed.g.trim() };
        }
      } catch {
        // 尝试下一候选
      }
    }
    return null;
  }

  function parseImportPayload(raw) {
    const trimmed = (raw || '').trim();
    if (!trimmed) return { ok: false, error: '请先粘贴备份码或 JSON 内容' };

    if (/JK[12]\s*[:：]/i.test(trimmed) && !trimmed.startsWith('{')) {
      const bits = decodeBackupCode(trimmed);
      if (!bits) return { ok: false, error: '备份码校验失败，请检查是否复制完整' };
      const counts = getStateCounts(bits);
      return { ok: true, bits, count: counts.full, halfCount: counts.half, source: '备份码' };
    }

    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed.code === 'string' && /JK[12]\s*:/i.test(parsed.code)) {
          const bits = decodeBackupCode(parsed.code);
          if (bits) {
            const counts = getStateCounts(bits);
            return { ok: true, bits, count: counts.full, halfCount: counts.half, source: 'JSON 备份' };
          }
        }
        const arr = Array.isArray(parsed)
          ? parsed
          : (parsed && Array.isArray(parsed.collected) ? parsed.collected : null);
        const halfArr = parsed && Array.isArray(parsed.half) ? parsed.half : [];
        if (arr || halfArr.length > 0) {
          const bits = new Uint8Array(TOTAL_CARDS);
          for (const item of halfArr) {
            const n = parseInt(item, 10);
            if (n >= 1 && n <= TOTAL_CARDS) bits[n - 1] = STATE_HALF;
          }
          for (const item of (arr || [])) {
            const n = parseInt(item, 10);
            if (n >= 1 && n <= TOTAL_CARDS) bits[n - 1] = STATE_FULL;
          }
          const counts = getStateCounts(bits);
          return { ok: true, bits, count: counts.full, halfCount: counts.half, source: 'JSON 列表' };
        }
      } catch {
        return { ok: false, error: 'JSON 格式有误，请检查文件内容' };
      }
    }

    const nums = parseNumbersFromText(trimmed);
    if (nums.length > 0) {
      const bits = new Uint8Array(TOTAL_CARDS);
      for (const n of nums) bits[n - 1] = STATE_FULL;
      return { ok: true, bits, count: nums.length, halfCount: 0, source: '编号列表' };
    }

    return { ok: false, error: '无法识别该内容，请粘贴 JK2/JK1 备份码、JSON 或编号列表' };
  }

  /* -------------------- 本地持久化 -------------------- */

  function isSyncConfigured() {
    return Boolean(sync.token && sync.gistId);
  }

  function saveSyncConfig() {
    try {
      if (isSyncConfigured()) {
        localStorage.setItem(
          STORAGE_KEY_SYNC_CFG,
          JSON.stringify({ token: sync.token, gistId: sync.gistId, htmlUrl: sync.htmlUrl || '' })
        );
      } else {
        localStorage.removeItem(STORAGE_KEY_SYNC_CFG);
      }
    } catch {
      // 忽略
    }
  }

  function saveSyncMeta() {
    try {
      localStorage.setItem(
        STORAGE_KEY_SYNC_META,
        JSON.stringify({
          localUpdatedAt: sync.localUpdatedAt,
          lastSyncedAt: sync.lastSyncedAt,
          lastCloudUpdatedAt: sync.lastCloudUpdatedAt,
          dirty: sync.dirty
        })
      );
    } catch {
      // 忽略
    }
  }

  function saveData(options = {}) {
    const { fromCloud = false, cloudUpdatedAt = 0 } = options;
    const encoded = encodeBackupCode(collected);
    const counts = getStateCounts(collected);
    try {
      localStorage.setItem(STORAGE_KEY_DATA, encoded);
      if (counts.marked > 0) {
        localStorage.setItem(
          STORAGE_KEY_LAST_NONEMPTY,
          JSON.stringify({ savedAt: Date.now(), code: encoded })
        );
      }
      state.storageAvailable = true;
    } catch {
      state.storageAvailable = false;
      showToast('当前浏览器限制本地写入，请使用「数据」备份');
    }

    if (fromCloud) {
      sync.localUpdatedAt = cloudUpdatedAt || Date.now();
      sync.lastCloudUpdatedAt = sync.localUpdatedAt;
      sync.lastSyncedAt = Date.now();
      sync.dirty = false;
      sync.status = isSyncConfigured() ? 'synced' : 'off';
      sync.errorText = '';
      saveSyncMeta();
      renderSyncUI();
      return;
    }

    sync.localUpdatedAt = Date.now();
    if (isSyncConfigured()) {
      sync.dirty = true;
      sync.status = 'pending';
      sync.errorText = '';
      saveSyncMeta();
      renderSyncUI();
      // 录入模式下合并多次点选：等点击「完成录入」或停手 15 秒后再合并成 1 次上传，防止连续录卡触发 GitHub 限流
      scheduleAutoPush(state.mode === 'edit' ? 15000 : 2500);
    } else {
      saveSyncMeta();
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        STORAGE_KEY_PREFS,
        JSON.stringify({ pageSize: state.pageSize, page: state.page })
      );
    } catch {
      // 忽略
    }
  }

  function loadInitialData() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DATA);
      if (saved) {
        const decoded = decodeBackupCode(saved);
        if (decoded) collected = decoded;
      }

      const rawPrefs = localStorage.getItem(STORAGE_KEY_PREFS);
      if (rawPrefs) {
        const prefs = JSON.parse(rawPrefs);
        if (PAGE_SIZES.includes(prefs.pageSize)) state.pageSize = prefs.pageSize;
        if (Number.isInteger(prefs.page) && prefs.page >= 1) state.page = prefs.page;
      }

      const rawSyncCfg = localStorage.getItem(STORAGE_KEY_SYNC_CFG);
      if (rawSyncCfg) {
        const cfg = JSON.parse(rawSyncCfg);
        if (cfg && cfg.token && cfg.gistId) {
          sync.token = String(cfg.token);
          sync.gistId = String(cfg.gistId);
          sync.htmlUrl = cfg.htmlUrl ? String(cfg.htmlUrl) : '';
        }
      }

      const rawSyncMeta = localStorage.getItem(STORAGE_KEY_SYNC_META);
      if (rawSyncMeta) {
        const meta = JSON.parse(rawSyncMeta);
        sync.localUpdatedAt = Number(meta.localUpdatedAt) || 0;
        sync.lastSyncedAt = Number(meta.lastSyncedAt) || 0;
        sync.lastCloudUpdatedAt = Number(meta.lastCloudUpdatedAt) || 0;
        sync.dirty = Boolean(meta.dirty);
      }

      if (isSyncConfigured()) {
        sync.status = sync.dirty ? 'pending' : 'synced';
      } else {
        sync.status = 'off';
      }

      localStorage.setItem('__binder_probe__', '1');
      localStorage.removeItem('__binder_probe__');
      state.storageAvailable = true;
    } catch {
      state.storageAvailable = false;
    }
  }

  /* -------------------- GitHub Gist 云同步核心引擎 -------------------- */

  function buildCloudContent(updatedAt) {
    const counts = getStateCounts(collected);
    return JSON.stringify(
      {
        app: 'card-binder-999',
        version: 2,
        updatedAt,
        count: counts.full,
        halfCount: counts.half,
        code: encodeBackupCode(collected)
      },
      null,
      2
    );
  }

  function parseCloudGistFile(gistObj) {
    if (!gistObj || !gistObj.files) return null;
    const file =
      gistObj.files[GIST_FILENAME] ||
      Object.values(gistObj.files).find(
        (f) => f && typeof f.content === 'string' && (f.content.includes('JK2:') || f.content.includes('JK1:'))
      );
    if (!file || typeof file.content !== 'string') return null;
    try {
      const parsed = JSON.parse(file.content);
      if (!parsed || typeof parsed.code !== 'string') return null;
      const bits = decodeBackupCode(parsed.code);
      if (!bits) return null;
      const updatedAt = Number(parsed.updatedAt) || Date.parse(gistObj.updated_at || '') || 0;
      const counts = getStateCounts(bits);
      return { bits, updatedAt, count: counts.full, halfCount: counts.half, marked: counts.marked };
    } catch {
      return null;
    }
  }

  function hasUnreadableCloudFile(gistObj) {
    if (!gistObj || !gistObj.files) return false;
    const file = gistObj.files[GIST_FILENAME];
    return Boolean(file && typeof file.content === 'string' && file.content.trim().length > 0);
  }

  async function fetchGistCommits(token, gistId) {
    return gistRequest(`${GIST_API_BASE}/${encodeURIComponent(gistId)}/commits?per_page=15`, token, { method: 'GET' });
  }

  async function fetchGistRevision(token, gistId, sha) {
    return gistRequest(`${GIST_API_BASE}/${encodeURIComponent(gistId)}/${encodeURIComponent(sha)}`, token, { method: 'GET' });
  }

  function formatFullDateTime(ts) {
    if (!ts) return '未知时间';
    const d = new Date(ts);
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const da = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${mo}-${da} ${hh}:${mm}`;
  }

  async function loadCloudRevisions() {
    if (!isSyncConfigured()) return;
    els.loadRevisionsBtn.disabled = true;
    els.loadRevisionsBtn.textContent = '正在读取 GitHub 历史版本…';
    els.revisionsList.hidden = false;
    els.revisionsList.innerHTML = '<p class="revision-empty">正在拉取历史快照，请稍候…</p>';

    try {
      const commits = await fetchGistCommits(sync.token, sync.gistId);
      if (!Array.isArray(commits) || commits.length === 0) {
        els.revisionsList.innerHTML = '<p class="revision-empty">暂未找到云端历史版本。</p>';
        return;
      }

      const slice = commits.slice(0, 12);
      const settled = await Promise.all(
        slice.map(async (c) => {
          try {
            const revGist = await fetchGistRevision(sync.token, sync.gistId, c.version);
            const parsed = parseCloudGistFile(revGist);
            if (!parsed) return null;
            return {
              sha: c.version,
              committedAt: Date.parse(c.committed_at || '') || parsed.updatedAt,
              counts: getStateCounts(parsed.bits),
              bits: parsed.bits
            };
          } catch {
            return null;
          }
        })
      );

      const valid = settled.filter(Boolean);
      if (valid.length === 0) {
        els.revisionsList.innerHTML = '<p class="revision-empty">未解析到可恢复的历史快照。</p>';
        return;
      }

      let maxMarked = 0;
      for (const r of valid) {
        if (r.counts.marked > maxMarked) maxMarked = r.counts.marked;
      }

      els.revisionsList.innerHTML = '';
      for (const rev of valid) {
        const isBest = maxMarked > 0 && rev.counts.marked === maxMarked;
        const row = document.createElement('div');
        row.className = 'revision-item' + (isBest ? ' is-best' : '');

        const meta = document.createElement('div');
        meta.className = 'revision-meta';

        const countsEl = document.createElement('span');
        countsEl.className = 'revision-counts';
        countsEl.textContent = `${formatCountsSummary(rev.counts)}${isBest ? ' · 最多记录' : ''}`;

        const timeEl = document.createElement('span');
        timeEl.className = 'revision-time';
        timeEl.textContent = `${formatFullDateTime(rev.committedAt)} · #${rev.sha.slice(0, 7)}`;

        meta.appendChild(countsEl);
        meta.appendChild(timeEl);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'revision-restore-btn';
        btn.textContent = '恢复此版';
        btn.addEventListener('click', () => {
          askConfirm(
            '确认恢复此历史版本？',
            `将恢复到 ${formatFullDateTime(rev.committedAt)} 的云端快照（${formatCountsSummary(rev.counts)}），并自动同步回云端。`,
            '确认恢复',
            async () => {
              collected = new Uint8Array(rev.bits);
              saveData();
              renderAll();
              refreshToolsModal();
              await syncPush({ silent: false, force: true });
              showToast(`已恢复到历史版本：${formatCountsSummary(rev.counts)}`);
            }
          );
        });

        row.appendChild(meta);
        row.appendChild(btn);
        els.revisionsList.appendChild(row);
      }
    } catch (err) {
      els.revisionsList.innerHTML = `<p class="revision-empty">${err && err.message ? err.message : '拉取历史版本失败，请稍后重试'}</p>`;
    } finally {
      els.loadRevisionsBtn.disabled = false;
      els.loadRevisionsBtn.textContent = '刷新云端历史版本';
    }
  }

  function friendlyGitHubError(status, fallback, retryAfterSec = 0) {
    const lower = String(fallback || '').toLowerCase();
    const isRateLimit =
      status === 429 ||
      (status === 403 && (lower.includes('rate limit') || lower.includes('abuse') || retryAfterSec > 0));
    if (isRateLimit) {
      const waitTip = retryAfterSec > 0 ? `约 ${retryAfterSec} 秒` : '1–2 分钟';
      return `短时间连续录卡触发了 GitHub 写入频率保护，本机记录安全无损，请等 ${waitTip}后再点「立即同步」`;
    }
    if (status === 401) return 'Token 无效或已过期，请在 GitHub 重新生成带 gist 权限的 Token';
    if (status === 403) return 'Token 缺少 gist 权限或暂时被限制，请稍后重试或检查权限设置';
    if (status === 404) return '找不到指定的云端 Gist 存档，请检查 Gist ID 是否正确';
    return fallback || `GitHub 同步请求失败（HTTP ${status}）`;
  }

  async function gistRequest(url, token, options = {}) {
    const res = await fetch(url, {
      ...options,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {})
      }
    });
    if (!res.ok) {
      let msg = '';
      try {
        const errJson = await res.json();
        msg = errJson && errJson.message ? errJson.message : '';
      } catch {
        // 忽略
      }
      const retryHeader = parseInt(res.headers.get('retry-after') || '0', 10);
      const remainingHeader = res.headers.get('x-ratelimit-remaining');
      const isRateLimit =
        res.status === 429 ||
        remainingHeader === '0' ||
        retryHeader > 0 ||
        (res.status === 403 && /rate limit|abuse/i.test(msg));
      const retryAfterSec = retryHeader > 0 ? retryHeader : (isRateLimit ? 65 : 0);

      const err = new Error(friendlyGitHubError(res.status, msg, retryAfterSec));
      err.status = res.status;
      err.isRateLimit = isRateLimit;
      err.retryAfterSec = retryAfterSec;
      throw err;
    }
    return res.json();
  }

  async function findExistingBinderGist(token) {
    const list = await gistRequest(`${GIST_API_BASE}?per_page=30`, token, { method: 'GET' });
    if (!Array.isArray(list)) return null;
    return list.find((g) => g && g.files && Boolean(g.files[GIST_FILENAME])) || null;
  }

  async function createBinderGist(token, updatedAt) {
    return gistRequest(GIST_API_BASE, token, {
      method: 'POST',
      body: JSON.stringify({
        description: GIST_DESCRIPTION,
        public: false,
        files: {
          [GIST_FILENAME]: { content: buildCloudContent(updatedAt) }
        }
      })
    });
  }

  async function fetchBinderGist(token, gistId) {
    return gistRequest(`${GIST_API_BASE}/${encodeURIComponent(gistId)}`, token, { method: 'GET' });
  }

  async function patchBinderGist(token, gistId, updatedAt) {
    return gistRequest(`${GIST_API_BASE}/${encodeURIComponent(gistId)}`, token, {
      method: 'PATCH',
      body: JSON.stringify({
        description: GIST_DESCRIPTION,
        files: {
          [GIST_FILENAME]: { content: buildCloudContent(updatedAt) }
        }
      })
    });
  }

  function scheduleAutoPush(delayMs = 2500) {
    if (!isSyncConfigured()) return;
    if (sync.pushTimer) clearTimeout(sync.pushTimer);
    const cooldownWait = sync.retryAfterAt > Date.now() ? (sync.retryAfterAt - Date.now() + 500) : 0;
    const finalDelay = Math.max(delayMs, cooldownWait);
    sync.pushTimer = setTimeout(() => {
      sync.pushTimer = null;
      syncPush({ silent: true });
    }, finalDelay);
  }

  async function syncPush({ silent = false, force = false } = {}) {
    if (!isSyncConfigured() || sync.inFlight) return false;
    if (silent && sync.retryAfterAt > Date.now()) {
      scheduleAutoPush(1000);
      return false;
    }
    if (!navigator.onLine) {
      sync.status = 'pending';
      sync.errorText = '当前处于离线状态，改动已保存在本地，联网后会自动上传';
      renderSyncUI();
      return false;
    }

    sync.inFlight = true;
    sync.status = 'syncing';
    sync.errorText = '';
    renderSyncUI();

    try {
      const localCounts = getStateCounts(collected);
      // 非强制覆盖时，检查远端：防止覆盖另一台设备的更新，也防止空本机误清空云端
      if (!force && (sync.lastCloudUpdatedAt > 0 || localCounts.marked === 0)) {
        const remoteGist = await fetchBinderGist(sync.token, sync.gistId);
        if (remoteGist.html_url) sync.htmlUrl = remoteGist.html_url;
        const remote = parseCloudGistFile(remoteGist);
        if (!remote && hasUnreadableCloudFile(remoteGist)) {
          throw new Error('云端存档格式较新，请刷新页面更新到最新版后再同步（已阻止覆盖）');
        }
        if (
          remote &&
          !bitsEqual(remote.bits, collected) &&
          (remote.updatedAt > sync.lastCloudUpdatedAt || (localCounts.marked === 0 && remote.marked > 0))
        ) {
          sync.inFlight = false;
          sync.status = 'pending';
          renderSyncUI();
          openConflictDialog(remote);
          return false;
        }
      }

      const ts = Math.max(Date.now(), sync.localUpdatedAt || 0);
      const updatedGist = await patchBinderGist(sync.token, sync.gistId, ts);
      if (updatedGist.html_url) sync.htmlUrl = updatedGist.html_url;
      sync.localUpdatedAt = ts;
      sync.lastCloudUpdatedAt = ts;
      sync.lastSyncedAt = Date.now();
      sync.dirty = false;
      sync.status = 'synced';
      sync.errorText = '';
      sync.retryAfterAt = 0;
      saveSyncConfig();
      saveSyncMeta();
      renderSyncUI();
      if (!silent) showToast('已同步到 GitHub 云端');
      return true;
    } catch (err) {
      sync.status = 'error';
      sync.errorText = err && err.message ? err.message : '上传云端失败，请稍后重试';
      if (err && err.isRateLimit) {
        const waitSec = err.retryAfterSec || 65;
        sync.retryAfterAt = Date.now() + waitSec * 1000;
        scheduleAutoPush(waitSec * 1000 + 500);
      }
      renderSyncUI();
      if (!silent) showToast(sync.errorText);
      return false;
    } finally {
      sync.inFlight = false;
      renderSyncUI();
    }
  }

  async function syncPull({ silent = false, forceCloud = false } = {}) {
    if (!isSyncConfigured() || sync.inFlight) return false;
    if (!navigator.onLine) {
      if (!silent) showToast('当前离线，无法连接 GitHub 云端');
      return false;
    }

    sync.inFlight = true;
    sync.status = 'syncing';
    sync.errorText = '';
    renderSyncUI();

    try {
      const remoteGist = await fetchBinderGist(sync.token, sync.gistId);
      if (remoteGist.html_url) sync.htmlUrl = remoteGist.html_url;
      saveSyncConfig();

      const remote = parseCloudGistFile(remoteGist);
      const localCounts = getStateCounts(collected);
      if (!remote) {
        // 关键保护：如果云端文件存在但当前页面解析不了（例如新版格式），严禁强制覆盖！
        if (hasUnreadableCloudFile(remoteGist)) {
          throw new Error('云端存档格式较新，请刷新页面更新到最新版后再同步（已保护云端数据不被覆盖）');
        }
        if (localCounts.marked > 0) {
          sync.inFlight = false;
          return await syncPush({ silent, force: true });
        }
        sync.status = 'synced';
        sync.lastSyncedAt = Date.now();
        saveSyncMeta();
        renderSyncUI();
        return true;
      }

      if (forceCloud) {
        collected = remote.bits;
        saveData({ fromCloud: true, cloudUpdatedAt: remote.updatedAt });
        renderAll();
        if (!silent) showToast(`已从云端恢复${formatCountsSummary(getStateCounts(remote.bits))}`);
        return true;
      }

      const sameContent = bitsEqual(remote.bits, collected);
      if (sameContent) {
        const mergedTs = Math.max(remote.updatedAt, sync.localUpdatedAt);
        sync.localUpdatedAt = mergedTs;
        sync.lastCloudUpdatedAt = remote.updatedAt;
        sync.lastSyncedAt = Date.now();
        sync.dirty = false;
        sync.status = 'synced';
        saveSyncMeta();
        renderSyncUI();
        if (!silent) showToast('已是最新云端数据');
        return true;
      }

      // 两端内容不一致：检查是否本机有未同步修改
      if (sync.dirty) {
        if (remote.updatedAt <= sync.lastCloudUpdatedAt && !(localCounts.marked === 0 && remote.marked > 0)) {
          sync.inFlight = false;
          return await syncPush({ silent, force: true });
        }
        // 真正的并发离线冲突：弹窗让用户安全选择
        sync.inFlight = false;
        sync.status = 'pending';
        renderSyncUI();
        openConflictDialog(remote);
        return false;
      }

      // 本机无未上传改动：但绝不允许云端突然把本机大量记录静默清零/大幅缩水，改弹确认框
      if (remote.updatedAt >= sync.localUpdatedAt) {
        const isSuspiciousDrop =
          localCounts.marked > 0 &&
          (remote.marked === 0 || (localCounts.marked >= 5 && remote.marked <= localCounts.marked - 5));
        if (isSuspiciousDrop) {
          sync.inFlight = false;
          sync.status = 'pending';
          renderSyncUI();
          openConflictDialog(remote);
          return false;
        }
        collected = remote.bits;
        saveData({ fromCloud: true, cloudUpdatedAt: remote.updatedAt });
        renderAll();
        if (!silent) showToast(`已同步云端最新记录（${formatCountsSummary(getStateCounts(remote.bits))}）`);
        return true;
      } else {
        sync.inFlight = false;
        return await syncPush({ silent, force: true });
      }
    } catch (err) {
      sync.status = 'error';
      sync.errorText = err && err.message ? err.message : '拉取云端失败，请稍后重试';
      renderSyncUI();
      if (!silent) showToast(sync.errorText);
      return false;
    } finally {
      sync.inFlight = false;
      renderSyncUI();
    }
  }

  async function connectGistAccount(token, optionalGistId = '') {
    let cleanToken = (token || '').trim();
    let cleanId = (optionalGistId || '').trim();

    // 如果用户把 JKP1 配对码误贴进了 Token 框，也自动识别兼容
    if (!cleanId && /JKP1\s*[:：]/i.test(cleanToken)) {
      const pair = decodePairingCode(cleanToken);
      if (pair) {
        cleanToken = pair.token;
        cleanId = pair.gistId;
      }
    }

    if (!cleanToken) {
      showToast('请先粘贴 GitHub Token');
      return;
    }

    els.connectGistBtn.disabled = true;
    els.connectPairingBtn.disabled = true;
    els.connectGistBtn.textContent = '正在连接 GitHub…';

    try {
      let targetGist = null;

      if (cleanId) {
        targetGist = await fetchBinderGist(cleanToken, cleanId);
      } else {
        const existing = await findExistingBinderGist(cleanToken);
        if (existing) {
          targetGist = await fetchBinderGist(cleanToken, existing.id);
        } else {
          const ts = sync.localUpdatedAt || Date.now();
          targetGist = await createBinderGist(cleanToken, ts);
          sync.token = cleanToken;
          sync.gistId = targetGist.id;
          sync.htmlUrl = targetGist.html_url || '';
          sync.localUpdatedAt = ts;
          sync.lastCloudUpdatedAt = ts;
          sync.lastSyncedAt = Date.now();
          sync.dirty = false;
          sync.status = 'synced';
          sync.errorText = '';
          saveSyncConfig();
          saveSyncMeta();
          els.gistTokenInput.value = '';
          els.gistIdInput.value = '';
          els.pairingCodeInput.value = '';
          renderAll();
          showToast('已自动创建私有云存档并同步');
          return;
        }
      }

      // 绑定到已有云端 Gist
      sync.token = cleanToken;
      sync.gistId = targetGist.id;
      sync.htmlUrl = targetGist.html_url || '';
      saveSyncConfig();

      const remote = parseCloudGistFile(targetGist);
      const localCounts = getStateCounts(collected);

      els.gistTokenInput.value = '';
      els.gistIdInput.value = '';
      els.pairingCodeInput.value = '';

      if (!remote) {
        if (hasUnreadableCloudFile(targetGist)) {
          showToast('云端存档格式较新，请刷新页面后再试（未覆盖云端）');
          return;
        }
        await syncPush({ silent: false, force: true });
        return;
      }

      if (bitsEqual(remote.bits, collected)) {
        saveData({ fromCloud: true, cloudUpdatedAt: remote.updatedAt });
        renderAll();
        showToast('云同步已连接，两端数据一致');
      } else if (localCounts.marked === 0) {
        collected = remote.bits;
        saveData({ fromCloud: true, cloudUpdatedAt: remote.updatedAt });
        renderAll();
        showToast(`云同步已连接，已拉取云端${formatCountsSummary(getStateCounts(remote.bits))}`);
      } else if (remote.marked === 0) {
        await syncPush({ silent: false, force: true });
      } else {
        // 本机和云端都有不同数据：让用户决定合并还是覆盖
        sync.status = 'pending';
        renderAll();
        openConflictDialog(remote);
      }
    } catch (err) {
      showToast(err && err.message ? err.message : '连接失败，请检查 Token 与网络');
    } finally {
      els.connectGistBtn.disabled = false;
      els.connectPairingBtn.disabled = false;
      els.connectGistBtn.textContent = '连接并同步云端';
    }
  }

  function openConflictDialog(remote) {
    conflictState = remote;
    const localCounts = getStateCounts(collected);
    const remoteCounts = getStateCounts(remote.bits);
    const mergedCounts = getStateCounts(unionBits(collected, remote.bits));
    els.conflictDesc.textContent =
      `云端${formatCountsSummary(remoteCounts)}，本机${formatCountsSummary(localCounts)}。选择「合并」将保留两边更高收集进度（合并后${formatCountsSummary(mergedCounts)}）。`;
    openModal(els.conflictModal);
  }

  /* -------------------- 视图数据计算 -------------------- */

  function getActiveList() {
    if (state.mode === 'edit' || state.filter === 'all') return null;
    if (state.filter === 'collected') return getNumbersByCardState(STATE_FULL);
    if (state.filter === 'half') return getNumbersByCardState(STATE_HALF);
    return getNumbersByCardState(STATE_NONE);
  }

  function getPaginationMeta() {
    const activeList = getActiveList();
    const totalItems = activeList ? activeList.length : TOTAL_CARDS;
    const totalPages = Math.max(1, Math.ceil(totalItems / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;

    const startIdx = (state.page - 1) * state.pageSize;
    const endIdx = Math.min(totalItems, startIdx + state.pageSize);
    const items = [];
    if (activeList) {
      for (let i = startIdx; i < endIdx; i++) items.push(activeList[i]);
    } else {
      for (let n = startIdx + 1; n <= endIdx; n++) items.push(n);
    }
    return { items, totalItems, totalPages, isFullSequence: !activeList };
  }

  /* -------------------- 渲染函数 -------------------- */

  function renderCenturyStrip() {
    const anchors = [1, 101, 201, 301, 401, 501, 601, 701, 801, 901];
    els.centuryScroll.innerHTML = '';
    for (const startNum of anchors) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'century-pill';
      btn.dataset.anchor = String(startNum);
      btn.textContent = pad3(startNum);
      btn.addEventListener('click', () => {
        jumpToNumber(startNum, false);
      });
      els.centuryScroll.appendChild(btn);
    }
  }

  function updateCenturyHighlight(firstNumInPage) {
    const activeAnchor = Math.floor((firstNumInPage - 1) / 100) * 100 + 1;
    const pills = els.centuryScroll.querySelectorAll('.century-pill');
    pills.forEach((pill) => {
      const match = Number(pill.dataset.anchor) === activeAnchor;
      pill.classList.toggle('is-active', match);
      if (match && typeof pill.scrollIntoView === 'function') {
        pill.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      }
    });
  }

  function renderSyncUI() {
    const configured = isSyncConfigured();
    const st = configured ? sync.status : 'off';

    const labelMap = {
      off: '云同步',
      synced: '已同步',
      pending: '待同步',
      syncing: '同步中',
      error: '同步失败'
    };
    const detailMap = {
      off: '尚未连接云同步',
      synced: '已与 GitHub 云端同步',
      pending: '有本地改动等待上传云端',
      syncing: '正在与 GitHub 云端同步…',
      error: '同步失败，本地数据安全无损'
    };

    els.syncStatusBtn.dataset.sync = st;
    els.syncStatusLabel.textContent = labelMap[st] || '云同步';

    els.syncSetupView.hidden = configured;
    els.syncConnectedView.hidden = !configured;

    if (configured) {
      els.syncStatusCard.dataset.sync = st;
      els.syncDetailState.textContent = detailMap[st] || detailMap.synced;
      els.syncLastTime.textContent = formatShortTime(sync.lastSyncedAt);
      const shortId = sync.gistId.length > 12 ? `${sync.gistId.slice(0, 6)}…${sync.gistId.slice(-4)}` : sync.gistId;
      els.syncGistIdText.textContent = shortId;

      if (sync.htmlUrl) {
        els.syncGistLink.href = sync.htmlUrl;
        els.syncGistLink.hidden = false;
      } else {
        els.syncGistLink.hidden = true;
      }

      if (sync.errorText) {
        els.syncErrorMsg.textContent = sync.errorText;
        els.syncErrorMsg.hidden = false;
      } else {
        els.syncErrorMsg.hidden = true;
      }

      els.syncNowBtn.disabled = sync.inFlight;
      els.syncNowBtn.textContent = sync.inFlight ? '同步中…' : '立即同步';
    }
  }

  function renderHeaderStats() {
    const counts = getStateCounts(collected);
    const pct = Math.round((counts.full / TOTAL_CARDS) * 1000) / 10;
    const pctText = counts.full === 0 ? '0%' : (counts.full === TOTAL_CARDS ? '100%' : `${pct.toFixed(1)}%`);

    els.collectedCount.textContent = String(counts.full);
    els.collectedPct.textContent = pctText;
    els.progressFill.style.width = `${(counts.full / TOTAL_CARDS) * 100}%`;
    if (els.progressFillHalf) {
      els.progressFillHalf.style.width = `${((counts.full + counts.half) / TOTAL_CARDS) * 100}%`;
    }
    if (els.miniRingFill && els.miniRingHalf) {
      const C = 47.12; // 2 * PI * 7.5
      const fullRatio = counts.full / TOTAL_CARDS;
      const touchRatio = (counts.full + counts.half) / TOTAL_CARDS;
      els.miniRingFill.style.strokeDashoffset = String(C * (1 - fullRatio));
      els.miniRingHalf.style.strokeDashoffset = String(C * (1 - touchRatio));
    }
    els.progressRail.setAttribute('aria-valuenow', String(counts.full));

    els.tabAllCount.textContent = String(TOTAL_CARDS);
    els.tabCollectedCount.textContent = String(counts.full);
    els.tabHalfCount.textContent = String(counts.half);
    els.tabMissingCount.textContent = String(counts.missing);

    if (state.mode === 'edit') {
      const saveHint = isSyncConfigured() ? '完成后统一云同步' : '实时保存';
      els.editSessionNote.textContent =
        state.sessionEdits > 0 ? `本次改动 ${state.sessionEdits} · ${saveHint}` : saveHint;
    }

    if (els.progressModal && !els.progressModal.hidden) {
      renderProgressDashboard(false);
    }
  }

  /* -------------------- 二级酷炫进度总览仪表盘 -------------------- */

  const COLLECTOR_RANKS = [
    { min: 0, title: '初尝小蓝杯', next: 50, nextTitle: '生椰新人' },
    { min: 50, title: '生椰新人', next: 150, nextTitle: '拿铁收藏家' },
    { min: 150, title: '拿铁收藏家', next: 300, nextTitle: '蓝杯猎手' },
    { min: 300, title: '蓝杯猎手', next: 500, nextTitle: '瑞幸鉴赏家' },
    { min: 500, title: '瑞幸鉴赏家', next: 750, nextTitle: '首席寻鹿官' },
    { min: 750, title: '首席寻鹿官', next: 999, nextTitle: '全图鉴大师' },
    { min: 999, title: '全图鉴大师', next: 999, nextTitle: '' }
  ];

  function getCollectorRank(fullCount) {
    let rank = COLLECTOR_RANKS[0];
    for (const r of COLLECTOR_RANKS) {
      if (fullCount >= r.min) rank = r;
    }
    return rank;
  }

  function drawStarMapCanvas() {
    const canvas = els.starMapCanvas;
    if (!canvas) return;
    const COLS = 37; // 37 × 27 = 999，严格满格无空缺
    const ROWS = 27;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cssW = canvas.clientWidth || 336;
    const cssH = Math.round((cssW * ROWS) / COLS);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const pad = 6;
    const cellW = (cssW - pad * 2) / COLS;
    const cellH = (cssH - pad * 2) / ROWS;
    const gap = Math.max(1.2, Math.min(2, cellW * 0.18));
    const boxW = Math.max(2, cellW - gap);
    const boxH = Math.max(2, cellH - gap);
    const radius = Math.min(2.2, boxW * 0.28);

    for (let i = 0; i < TOTAL_CARDS; i++) {
      const row = Math.floor(i / COLS);
      const col = i % COLS;
      const x = pad + col * cellW + gap * 0.5;
      const y = pad + row * cellH + gap * 0.5;
      const st = collected[i];

      if (st === STATE_FULL) {
        ctx.fillStyle = '#F7C771';
      } else if (st === STATE_HALF) {
        ctx.fillStyle = '#75B1FF';
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
      }

      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(x, y, boxW, boxH, radius);
        ctx.fill();
      } else {
        ctx.fillRect(x, y, boxW, boxH);
      }
    }
  }

  function renderProgressDashboard(animateEntry = false) {
    const counts = getStateCounts(collected);
    const fullRatio = counts.full / TOTAL_CARDS;
    const touchRatio = (counts.full + counts.half) / TOTAL_CARDS;
    const pct = Math.round(fullRatio * 1000) / 10;
    const pctText = counts.full === 0 ? '0%' : (counts.full === TOTAL_CARDS ? '100%' : `${pct.toFixed(1)}%`);
    const touchPct = (Math.round(touchRatio * 1000) / 10).toFixed(1);

    const rank = getCollectorRank(counts.full);
    els.heroPctText.textContent = pctText;
    els.heroRankBadge.textContent = rank.title;
    els.heroFullVal.textContent = String(counts.full);
    els.heroHalfVal.textContent = String(counts.half);
    els.heroMissVal.textContent = String(counts.missing);
    els.heroTouchRate.textContent = `含半收触达 ${counts.marked}/999 (${touchPct}%)`;

    els.milestoneCurrentLabel.textContent = `当前段位：${rank.title}`;
    if (counts.full >= TOTAL_CARDS) {
      els.progressRankSub.textContent = '001–999 瑞幸标签卡全图鉴大满贯！';
      els.milestoneNextLabel.textContent = '已登顶 999 / 999';
      els.milestoneFill.style.width = '100%';
    } else {
      const remain = rank.next - counts.full;
      const span = Math.max(1, rank.next - rank.min);
      const stepPct = Math.min(100, Math.max(0, ((counts.full - rank.min) / span) * 100));
      els.progressRankSub.textContent = `距「${rank.nextTitle}」还差 ${remain} 张`;
      els.milestoneNextLabel.textContent = `下一目标：${rank.next} 张`;
      els.milestoneFill.style.width = `${stepPct}%`;
    }

    // 双层发光圆环扫掠动画
    const C_FULL = 402.12; // 2 * PI * 64
    const C_HALF = 320.44; // 2 * PI * 51
    const applyArcs = () => {
      els.heroRingFull.style.strokeDashoffset = String(C_FULL * (1 - fullRatio));
      els.heroRingHalf.style.strokeDashoffset = String(C_HALF * (1 - touchRatio));
    };

    if (animateEntry) {
      els.heroRingFull.style.transition = 'none';
      els.heroRingHalf.style.transition = 'none';
      els.heroRingFull.style.strokeDashoffset = String(C_FULL);
      els.heroRingHalf.style.strokeDashoffset = String(C_HALF);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          els.heroRingFull.style.transition = '';
          els.heroRingHalf.style.transition = '';
          applyArcs();
        });
      });
    } else {
      applyArcs();
    }

    // 渲染十段百位雷达
    let completedCenturies = 0;
    const frag = document.createDocumentFragment();
    for (let idx = 0; idx < 10; idx++) {
      const start = idx * 100 + 1;
      const end = Math.min(TOTAL_CARDS, (idx + 1) * 100);
      const total = end - start + 1;
      let cFull = 0;
      let cHalf = 0;
      for (let n = start; n <= end; n++) {
        const st = collected[n - 1];
        if (st === STATE_FULL) cFull++;
        else if (st === STATE_HALF) cHalf++;
      }
      const isComplete = cFull === total;
      if (isComplete) completedCenturies++;

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'radar-tile' + (isComplete ? ' is-complete' : '');
      tile.innerHTML = `
        <div class="radar-tile-top">
          <span class="radar-range">${pad3(start)}–${pad3(end)}</span>
          <span class="radar-count">${isComplete ? '★ ' : ''}${cFull}/${total}${cHalf > 0 ? `<span class="radar-half-tag">+${cHalf}半</span>` : ''}</span>
        </div>
        <div class="radar-bar">
          <div class="radar-bar-half" style="width:${((cFull + cHalf) / total) * 100}%"></div>
          <div class="radar-bar-full" style="width:${(cFull / total) * 100}%"></div>
        </div>
      `;
      tile.addEventListener('click', () => {
        closeModal(els.progressModal);
        jumpToNumber(start, false);
        showToast(`已定位到 ${pad3(start)}–${pad3(end)} 号段`);
      });
      frag.appendChild(tile);
    }
    els.completedCenturiesBadge.textContent = `已满 ${completedCenturies}/10 段`;
    els.centuryRadarGrid.innerHTML = '';
    els.centuryRadarGrid.appendChild(frag);

    // 下一帧按真实宽度绘制 37×27 全图鉴星图
    requestAnimationFrame(drawStarMapCanvas);
  }

  function openProgressDashboard() {
    openModal(els.progressModal);
    renderProgressDashboard(true);
  }

  function renderModeChrome() {
    const isEdit = state.mode === 'edit';
    els.body.dataset.mode = state.mode;
    els.editBanner.hidden = !isEdit;
    els.filterBar.hidden = isEdit;
    els.editPageActions.hidden = !isEdit;

    els.ctaIconEdit.toggleAttribute('hidden', isEdit);
    els.ctaIconDone.toggleAttribute('hidden', !isEdit);
    els.toggleEditLabel.textContent = isEdit ? '完成录入' : '录入';

    document.querySelectorAll('.seg-btn').forEach((btn) => {
      const active = btn.dataset.filter === state.filter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    document.querySelectorAll('.size-btn').forEach((btn) => {
      const active = Number(btn.dataset.size) === state.pageSize;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    document.querySelectorAll('.brush-btn').forEach((btn) => {
      const active = Number(btn.dataset.brush) === state.editBrush;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function renderGrid() {
    const meta = getPaginationMeta();
    const { items, totalItems, totalPages, isFullSequence } = meta;

    els.centuryStrip.hidden = !isFullSequence;
    els.cardGrid.className = `card-grid size-${state.pageSize}`;

    if (items.length === 0) {
      els.cardGrid.hidden = true;
      els.pager.hidden = true;
      els.emptyState.hidden = false;
      const filterTitleMap = { collected: '已有清单', half: '收集一半清单', missing: '缺卡清单' };
      els.sheetRange.textContent = filterTitleMap[state.filter] || '清单';
      els.sheetPageStat.textContent = '0 张';

      if (state.filter === 'collected') {
        els.emptyTitle.textContent = '还没有记录已收集的标签卡';
        els.emptyDesc.textContent = '点击下方「录入」按钮，可在每页 20 / 50 / 100 个中直接勾选。';
        els.emptyCtaBtn.textContent = '去录入';
        els.emptyCtaBtn.hidden = false;
      } else if (state.filter === 'half') {
        els.emptyTitle.textContent = '还没有标记「收集一半」的标签卡';
        els.emptyDesc.textContent = '点下方「录入」后切到「标一半」，即可用浅蓝标注半收卡片。';
        els.emptyCtaBtn.textContent = '去标一半';
        els.emptyCtaBtn.hidden = false;
      } else {
        els.emptyTitle.textContent = '001–999 瑞幸标签卡已无空白缺卡';
        els.emptyDesc.textContent = '所有编号均已标记收集或半收集进度。';
        els.emptyCtaBtn.hidden = true;
      }
      return;
    }

    els.cardGrid.hidden = false;
    els.pager.hidden = false;
    els.emptyState.hidden = true;

    const firstNum = items[0];
    const lastNum = items[items.length - 1];
    if (isFullSequence) {
      els.sheetRange.textContent = `${pad3(firstNum)} – ${pad3(lastNum)}`;
      let pageFull = 0;
      let pageHalf = 0;
      for (const n of items) {
        const st = getCardState(n);
        if (st === STATE_FULL) pageFull++;
        else if (st === STATE_HALF) pageHalf++;
      }
      els.sheetPageStat.textContent = pageHalf > 0
        ? `已有 ${pageFull} · 半 ${pageHalf}`
        : `已有 ${pageFull}/${items.length}`;
      updateCenturyHighlight(firstNum);
    } else {
      const labelMap = { collected: '已有', half: '一半', missing: '缺卡' };
      els.sheetRange.textContent = `${labelMap[state.filter] || ''} · ${pad3(firstNum)} – ${pad3(lastNum)}`;
      els.sheetPageStat.textContent = `共 ${totalItems} 张`;
    }

    const frag = document.createDocumentFragment();
    for (const num of items) {
      const st = getCardState(num);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card-slot' + (st === STATE_FULL ? ' is-collected' : (st === STATE_HALF ? ' is-half' : ''));
      if (state.locatedNum === num) btn.classList.add('is-located');
      btn.dataset.num = String(num);
      btn.setAttribute('role', 'listitem');
      btn.setAttribute('aria-pressed', st === STATE_FULL ? 'true' : (st === STATE_HALF ? 'mixed' : 'false'));
      btn.setAttribute('aria-label', `编号 ${pad3(num)}，${formatStateName(st)}`);

      const numSpan = document.createElement('span');
      numSpan.className = 'slot-num';
      numSpan.textContent = pad3(num);

      btn.appendChild(numSpan);
      frag.appendChild(btn);
    }

    els.cardGrid.innerHTML = '';
    els.cardGrid.appendChild(frag);
    state.locatedNum = null;

    els.pageIndicatorText.textContent = `${state.page} / ${totalPages} 页`;
    els.prevPageBtn.disabled = state.page <= 1;
    els.nextPageBtn.disabled = state.page >= totalPages;
  }

  function renderSearchResult() {
    const raw = els.searchInput.value;
    els.searchClearBtn.hidden = raw.length === 0;

    if (!raw.trim()) {
      els.searchResult.hidden = true;
      els.searchResult.innerHTML = '';
      return;
    }

    els.searchResult.hidden = false;
    const nums = parseNumbersFromText(raw);

    if (nums.length === 0) {
      els.searchResult.innerHTML =
        '<p class="search-invalid">请输入 001 到 999 之间的有效数字编号（例如 7、042 或 10-15）。</p>';
      return;
    }

    if (nums.length === 1) {
      const num = nums[0];
      const st = getCardState(num);
      const targetPage = Math.ceil(num / state.pageSize);
      const badgeCls = st === STATE_FULL ? 'is-collected' : (st === STATE_HALF ? 'is-half' : '');
      const textCls = st === STATE_FULL ? 'is-collected' : (st === STATE_HALF ? 'is-half' : 'is-missing');

      let actionButtons = '';
      if (st === STATE_NONE) {
        actionButtons = `
          <button type="button" class="result-btn result-btn-collect" data-search-set="${num}" data-state="${STATE_FULL}">标已有</button>
          <button type="button" class="result-btn result-btn-half" data-search-set="${num}" data-state="${STATE_HALF}">标一半</button>
        `;
      } else if (st === STATE_HALF) {
        actionButtons = `
          <button type="button" class="result-btn result-btn-collect" data-search-set="${num}" data-state="${STATE_FULL}">标已有</button>
          <button type="button" class="result-btn result-btn-uncollect" data-search-set="${num}" data-state="${STATE_NONE}">取消</button>
        `;
      } else {
        actionButtons = `
          <button type="button" class="result-btn result-btn-half" data-search-set="${num}" data-state="${STATE_HALF}">改一半</button>
          <button type="button" class="result-btn result-btn-uncollect" data-search-set="${num}" data-state="${STATE_NONE}">取消</button>
        `;
      }

      els.searchResult.innerHTML = `
        <div class="single-result">
          <div class="single-result-info">
            <span class="result-code-badge ${badgeCls}">${pad3(num)}</span>
            <div class="result-status-wrap">
              <span class="result-status-text ${textCls}">${formatStateName(st)}</span>
              <span class="result-sub">第 ${targetPage} 页（${state.pageSize}/页）</span>
            </div>
          </div>
          <div class="single-result-actions">
            ${actionButtons}
            <button type="button" class="result-btn result-btn-locate" data-search-locate="${num}">定位</button>
          </div>
        </div>
      `;
      return;
    }

    const fullCount = nums.filter((n) => getCardState(n) === STATE_FULL).length;
    const halfCount = nums.filter((n) => getCardState(n) === STATE_HALF).length;
    const missingNums = nums.filter((n) => getCardState(n) === STATE_NONE);
    const displayNums = nums.slice(0, 40);
    const overflow = nums.length - displayNums.length;

    const chipsHtml = displayNums
      .map((n) => {
        const st = getCardState(n);
        const cls = st === STATE_FULL ? 'is-collected' : (st === STATE_HALF ? 'is-half' : '');
        const prefix = st === STATE_FULL ? '✓ ' : (st === STATE_HALF ? '◐ ' : '');
        return `<button type="button" class="num-chip ${cls}" data-search-cycle="${n}" aria-label="编号 ${pad3(n)} ${formatStateName(st)}">${prefix}${pad3(n)}</button>`;
      })
      .join('');

    els.searchResult.innerHTML = `
      <div class="multi-result-head">
        <span>共查 ${nums.length} 个：已有 ${fullCount}${halfCount > 0 ? `，一半 ${halfCount}` : ''}，缺 ${missingNums.length}</span>
        ${
          missingNums.length > 0
            ? `<button type="button" class="mini-btn" id="searchMarkMissingBtn">补录未收集(${missingNums.length})</button>`
            : ''
        }
      </div>
      <div class="multi-chips">
        ${chipsHtml}
        ${overflow > 0 ? `<span class="result-sub" style="align-self:center;">…其余 ${overflow} 个</span>` : ''}
      </div>
    `;

    const markMissingBtn = document.getElementById('searchMarkMissingBtn');
    if (markMissingBtn) {
      markMissingBtn.addEventListener('click', () => {
        for (const n of missingNums) setCardState(n, STATE_FULL);
        if (state.mode === 'edit') state.sessionEdits += missingNums.length;
        saveData();
        renderAll();
        showToast(`已标记 ${missingNums.length} 个编号为已收集`);
      });
    }
  }

  function renderAll() {
    renderHeaderStats();
    renderSyncUI();
    renderModeChrome();
    renderGrid();
    renderSearchResult();
  }

  /* -------------------- 核心交互动作 -------------------- */

  function jumpToNumber(num, highlight = true) {
    if (num < 1 || num > TOTAL_CARDS) return;
    if (state.mode === 'browse' && state.filter !== 'all') state.filter = 'all';
    state.page = Math.ceil(num / state.pageSize);
    state.locatedNum = highlight ? num : null;
    savePrefs();
    renderAll();
  }

  function changePageSize(newSize) {
    if (!PAGE_SIZES.includes(newSize)) return;
    if (state.pageSize === newSize) return;
    const firstIndex = (state.page - 1) * state.pageSize;
    state.pageSize = newSize;
    state.page = Math.floor(firstIndex / newSize) + 1;
    savePrefs();
    renderAll();
  }

  function enterEditMode(defaultBrush = null) {
    if (defaultBrush === STATE_HALF || defaultBrush === STATE_FULL) {
      state.editBrush = defaultBrush;
    }
    if (state.filter !== 'all') {
      state.filter = 'all';
      state.page = 1;
    }
    state.mode = 'edit';
    state.sessionEdits = 0;
    renderAll();
  }

  function exitEditMode() {
    state.mode = 'browse';
    const edits = state.sessionEdits;
    state.sessionEdits = 0;
    renderAll();
    const counts = getStateCounts(collected);
    if (isSyncConfigured() && sync.dirty) {
      if (sync.pushTimer) {
        clearTimeout(sync.pushTimer);
        sync.pushTimer = null;
      }
      syncPush({ silent: true });
    }
    const summary = formatCountsSummary(counts);
    showToast(edits > 0 ? `录入已保存，当前${summary}` : `已退出录入，当前${summary}`);
  }

  function toggleCardInEdit(num) {
    const cur = getCardState(num);
    const nextState = cur === state.editBrush ? STATE_NONE : state.editBrush;
    setCardState(num, nextState);
    state.sessionEdits += 1;
    saveData();
    renderAll();
  }

  function batchCurrentPage(targetState) {
    const meta = getPaginationMeta();
    const snapshot = new Uint8Array(collected);
    let changed = 0;
    for (const num of meta.items) {
      if (setCardState(num, targetState)) changed++;
    }
    if (changed === 0) {
      showToast(
        targetState === STATE_NONE
          ? '本页已是空的'
          : `本页已全部标为「${formatStateName(targetState)}」`
      );
      return;
    }
    undoSnapshot = snapshot;
    state.sessionEdits += changed;
    saveData();
    renderAll();
    const msg =
      targetState === STATE_NONE
        ? `本页已清空 ${changed} 个编号`
        : `本页已将 ${changed} 个编号标为「${formatStateName(targetState)}」`;
    showToast(msg, '撤销', () => {
      if (!undoSnapshot) return;
      collected = undoSnapshot;
      undoSnapshot = null;
      saveData();
      renderAll();
      showToast('已撤销上次本页批量操作');
    });
  }

  /* -------------------- Toast 与弹窗控制 -------------------- */

  function showToast(message, actionLabel = '', actionFn = null) {
    if (toastTimer) clearTimeout(toastTimer);
    els.toastMsg.textContent = message;
    if (actionLabel && actionFn) {
      els.toastActionBtn.textContent = actionLabel;
      els.toastActionBtn.hidden = false;
      els.toastActionBtn.onclick = () => {
        hideToast();
        actionFn();
      };
    } else {
      els.toastActionBtn.hidden = true;
      els.toastActionBtn.onclick = null;
    }
    els.toast.hidden = false;
    toastTimer = setTimeout(hideToast, actionLabel ? 4200 : 2500);
  }

  function hideToast() {
    if (toastTimer) clearTimeout(toastTimer);
    els.toast.hidden = true;
  }

  function openModal(modalEl) {
    modalEl.hidden = false;
  }

  function closeModal(modalEl) {
    modalEl.hidden = true;
  }

  function switchToolsTab(targetTab) {
    document.querySelectorAll('.modal-tab').forEach((t) => {
      const active = t.dataset.toolTab === targetTab;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', String(active));
    });
    els.panelSync.hidden = targetTab !== 'sync';
    els.panelBackup.hidden = targetTab !== 'backup';
    els.panelBatch.hidden = targetTab !== 'batch';
  }

  function openToolsModal(defaultTab = 'sync') {
    refreshToolsModal();
    switchToolsTab(defaultTab);
    openModal(els.toolsModal);
  }

  function askConfirm(title, desc, okText, onConfirm) {
    els.confirmTitle.textContent = title;
    els.confirmDesc.textContent = desc;
    els.confirmOkBtn.textContent = okText;
    confirmCallback = onConfirm;
    openModal(els.confirmModal);
  }

  async function copyTextToClipboard(text, successMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(successMsg);
        return;
      }
    } catch {
      // 降级
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand('copy');
      showToast(successMsg);
    } catch {
      showToast('复制失败，请手动选中文本复制');
    }
    document.body.removeChild(ta);
  }

  function refreshToolsModal() {
    renderSyncUI();
    els.backupCodePreview.textContent = encodeBackupCode(collected);
    if (!state.storageAvailable) {
      els.storageStatusBanner.textContent =
        '注意：当前浏览器处于隐私模式或限制了本地存储，建议开启云同步或在离开前复制备份码。';
    }
    // 如果当前为空但本机留有非空历史快照，显示一键找回入口
    try {
      const snapRaw = localStorage.getItem(STORAGE_KEY_LAST_NONEMPTY);
      const curCounts = getStateCounts(collected);
      if (snapRaw && curCounts.marked === 0) {
        const snap = JSON.parse(snapRaw);
        const snapBits = snap && snap.code ? decodeBackupCode(snap.code) : null;
        if (snapBits && getStateCounts(snapBits).marked > 0) {
          els.localSnapshotBlock.hidden = false;
          els.localSnapshotHint.textContent = `保留有 ${formatFullDateTime(snap.savedAt)} 的记录（${formatCountsSummary(getStateCounts(snapBits))}）`;
        } else {
          els.localSnapshotBlock.hidden = true;
        }
      } else {
        els.localSnapshotBlock.hidden = true;
      }
    } catch {
      els.localSnapshotBlock.hidden = true;
    }
    updateBatchPreview();
  }

  function updateBatchPreview() {
    const nums = parseNumbersFromText(els.batchInput.value);
    if (!els.batchInput.value.trim()) {
      els.batchPreview.textContent = '输入编号后自动识别数量';
    } else if (nums.length === 0) {
      els.batchPreview.textContent = '未识别到 001–999 范围内的有效编号';
    } else {
      const sample = nums.slice(0, 6).map(pad3).join('、');
      els.batchPreview.textContent = `已识别 ${nums.length} 个有效编号（${sample}${nums.length > 6 ? '…' : ''}）`;
    }
  }

  /* -------------------- 事件绑定 -------------------- */

  function bindEvents() {
    // 顶部查询输入
    els.searchInput.addEventListener('input', renderSearchResult);
    els.searchClearBtn.addEventListener('click', () => {
      els.searchInput.value = '';
      renderSearchResult();
      els.searchInput.focus();
    });

    // 查询结果事件委托
    els.searchResult.addEventListener('click', (e) => {
      const setBtn = e.target.closest('[data-search-set]');
      if (setBtn) {
        const num = Number(setBtn.dataset.searchSet);
        const nextSt = Number(setBtn.dataset.state);
        setCardState(num, nextSt);
        if (state.mode === 'edit') state.sessionEdits += 1;
        saveData();
        renderAll();
        showToast(`${pad3(num)} 已标记为「${formatStateName(nextSt)}」`);
        return;
      }
      const cycleBtn = e.target.closest('[data-search-cycle]');
      if (cycleBtn) {
        const num = Number(cycleBtn.dataset.searchCycle);
        const cur = getCardState(num);
        const nextSt = cur === STATE_NONE ? STATE_FULL : (cur === STATE_FULL ? STATE_HALF : STATE_NONE);
        setCardState(num, nextSt);
        if (state.mode === 'edit') state.sessionEdits += 1;
        saveData();
        renderAll();
        showToast(`${pad3(num)} 已标记为「${formatStateName(nextSt)}」`);
        return;
      }
      const locateBtn = e.target.closest('[data-search-locate]');
      if (locateBtn) {
        jumpToNumber(Number(locateBtn.dataset.searchLocate), true);
      }
    });

    // 浏览筛选
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextFilter = btn.dataset.filter;
        if (state.filter === nextFilter) return;
        state.filter = nextFilter;
        state.page = 1;
        renderAll();
      });
    });

    // 每页 20 / 50 / 100 切换
    document.querySelectorAll('.size-btn').forEach((btn) => {
      btn.addEventListener('click', () => changePageSize(Number(btn.dataset.size)));
    });

    // 录入画笔切换（标已有 / 标一半）
    document.querySelectorAll('.brush-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextBrush = Number(btn.dataset.brush);
        if (nextBrush !== STATE_FULL && nextBrush !== STATE_HALF) return;
        state.editBrush = nextBrush;
        renderModeChrome();
      });
    });

    // 卡槽点击
    els.cardGrid.addEventListener('click', (e) => {
      const slot = e.target.closest('.card-slot');
      if (!slot) return;
      const num = Number(slot.dataset.num);
      if (state.mode === 'edit') {
        toggleCardInEdit(num);
      } else {
        const st = getCardState(num);
        showToast(
          `编号 ${pad3(num)}：${formatStateName(st)}，点击下方「录入」可修改`,
          '去录入',
          () => enterEditMode()
        );
      }
    });

    // 左右滑翻页
    let touchStartX = 0;
    let touchStartY = 0;
    els.cardGrid.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      },
      { passive: true }
    );
    els.cardGrid.addEventListener(
      'touchend',
      (e) => {
        if (!e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          const meta = getPaginationMeta();
          if (dx < 0 && state.page < meta.totalPages) {
            state.page += 1;
            savePrefs();
            renderAll();
          } else if (dx > 0 && state.page > 1) {
            state.page -= 1;
            savePrefs();
            renderAll();
          }
        }
      },
      { passive: true }
    );

    // 本页全选 / 清空
    els.selectPageBtn.addEventListener('click', () => batchCurrentPage(state.editBrush));
    els.clearPageBtn.addEventListener('click', () => batchCurrentPage(STATE_NONE));
    els.emptyCtaBtn.addEventListener('click', () => {
      enterEditMode(state.filter === 'half' ? STATE_HALF : STATE_FULL);
    });

    // 翻页按钮
    els.prevPageBtn.addEventListener('click', () => {
      if (state.page > 1) {
        state.page -= 1;
        savePrefs();
        renderAll();
      }
    });
    els.nextPageBtn.addEventListener('click', () => {
      const meta = getPaginationMeta();
      if (state.page < meta.totalPages) {
        state.page += 1;
        savePrefs();
        renderAll();
      }
    });

    // 底部录入按钮
    els.toggleEditBtn.addEventListener('click', () => {
      if (state.mode === 'browse') enterEditMode();
      else exitEditMode();
    });

    // 快速跳转弹窗
    els.jumpTriggerBtn.addEventListener('click', () => {
      const meta = getPaginationMeta();
      els.jumpPageLabel.textContent = `跳转到指定页码（1–${meta.totalPages}）`;
      els.jumpPageInput.value = '';
      els.jumpNumberInput.value = '';
      openModal(els.jumpModal);
      setTimeout(() => els.jumpNumberInput.focus(), 60);
    });

    els.jumpByNumberBtn.addEventListener('click', () => {
      const n = parseInt(els.jumpNumberInput.value.trim(), 10);
      if (!Number.isInteger(n) || n < 1 || n > TOTAL_CARDS) {
        showToast('请输入 1 到 999 之间的编号');
        return;
      }
      closeModal(els.jumpModal);
      jumpToNumber(n, true);
    });

    els.jumpByPageBtn.addEventListener('click', () => {
      const meta = getPaginationMeta();
      const p = parseInt(els.jumpPageInput.value.trim(), 10);
      if (!Number.isInteger(p) || p < 1 || p > meta.totalPages) {
        showToast(`请输入 1 到 ${meta.totalPages} 之间的页码`);
        return;
      }
      state.page = p;
      savePrefs();
      closeModal(els.jumpModal);
      renderAll();
    });

    els.jumpNumberInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') els.jumpByNumberBtn.click();
    });
    els.jumpPageInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') els.jumpByPageBtn.click();
    });

    // 顶部进度入口 -> 打开二级酷炫收集总览
    els.statPill.addEventListener('click', openProgressDashboard);

    // 999 格全景星图点击直达对应编号
    els.starMapCanvas.addEventListener('click', (e) => {
      const rect = els.starMapCanvas.getBoundingClientRect();
      const pad = 6;
      const x = e.clientX - rect.left - pad;
      const y = e.clientY - rect.top - pad;
      const innerW = rect.width - pad * 2;
      const innerH = rect.height - pad * 2;
      if (x < 0 || y < 0 || x > innerW || y > innerH) return;
      const col = Math.min(36, Math.max(0, Math.floor((x / innerW) * 37)));
      const row = Math.min(26, Math.max(0, Math.floor((y / innerH) * 27)));
      const num = row * 37 + col + 1;
      if (num >= 1 && num <= TOTAL_CARDS) {
        closeModal(els.progressModal);
        jumpToNumber(num, true);
        showToast(`已定位到编号 ${pad3(num)}（${formatStateName(getCardState(num))}）`);
      }
    });

    // 顶部云同步胶囊 & 数据按钮
    els.syncStatusBtn.addEventListener('click', () => openToolsModal('sync'));
    els.openToolsBtn.addEventListener('click', () => openToolsModal('backup'));

    document.querySelectorAll('.modal-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchToolsTab(tab.dataset.toolTab));
    });

    // 云同步配置操作
    els.toggleTokenVisBtn.addEventListener('click', () => {
      const isPwd = els.gistTokenInput.type === 'password';
      els.gistTokenInput.type = isPwd ? 'text' : 'password';
      els.toggleTokenVisBtn.textContent = isPwd ? '隐藏' : '显示';
    });

    els.connectGistBtn.addEventListener('click', () => {
      connectGistAccount(els.gistTokenInput.value, els.gistIdInput.value);
    });

    els.connectPairingBtn.addEventListener('click', () => {
      const rawInput = els.pairingCodeInput.value;
      const decoded = decodePairingCode(rawInput);
      if (decoded) {
        connectGistAccount(decoded.token, decoded.gistId);
        return;
      }
      // 兼容用户把纯 ghp_ / github_pat_ Token 贴进配对码框的情况
      const tokenMatch = rawInput.match(/(ghp_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+)/);
      if (tokenMatch) {
        connectGistAccount(tokenMatch[1], '');
        return;
      }
      showToast('配对码格式无效，请确认已完整复制 JKP1:... 或 ghp_... 内容');
    });

    els.syncNowBtn.addEventListener('click', () => {
      if (sync.dirty) syncPush({ silent: false });
      else syncPull({ silent: false });
    });

    els.copyPairingCodeBtn.addEventListener('click', () => {
      if (!isSyncConfigured()) return;
      const code = encodePairingCode(sync.token, sync.gistId);
      copyTextToClipboard(code, '配对码已复制，发到手机微信文件传输助手粘贴即可连接');
    });

    els.loadRevisionsBtn.addEventListener('click', () => {
      loadCloudRevisions();
    });

    els.restoreLocalSnapshotBtn.addEventListener('click', () => {
      try {
        const snapRaw = localStorage.getItem(STORAGE_KEY_LAST_NONEMPTY);
        const snap = snapRaw ? JSON.parse(snapRaw) : null;
        const snapBits = snap && snap.code ? decodeBackupCode(snap.code) : null;
        if (!snapBits) {
          showToast('未找到可用的本机快照');
          return;
        }
        collected = snapBits;
        saveData();
        renderAll();
        refreshToolsModal();
        showToast(`已恢复本机快照（${formatCountsSummary(getStateCounts(collected))}）`);
      } catch {
        showToast('恢复本机快照失败');
      }
    });

    els.forcePullBtn.addEventListener('click', () => {
      askConfirm(
        '以云端覆盖本机？',
        '将拉取 GitHub 云端存档并替换当前设备上的记录。',
        '以云端为准',
        () => syncPull({ silent: false, forceCloud: true })
      );
    });

    els.forcePushBtn.addEventListener('click', () => {
      askConfirm(
        '以本机覆盖云端？',
        `将用本机当前的 ${getCollectedCount()} 个编号强制覆盖 GitHub 云端存档。`,
        '覆盖云端',
        () => syncPush({ silent: false, force: true })
      );
    });

    els.disconnectSyncBtn.addEventListener('click', () => {
      askConfirm(
        '断开本机云同步？',
        '仅会清除本机保存的 GitHub Token，不会删除你的本地记录或 GitHub 里的云端存档。',
        '断开连接',
        () => {
          if (sync.pushTimer) {
            clearTimeout(sync.pushTimer);
            sync.pushTimer = null;
          }
          sync.token = '';
          sync.gistId = '';
          sync.htmlUrl = '';
          sync.dirty = false;
          sync.status = 'off';
          sync.errorText = '';
          saveSyncConfig();
          saveSyncMeta();
          renderSyncUI();
          showToast('已断开本机云同步，本地数据保留');
        }
      );
    });

    // 同步冲突处理按钮
    els.conflictMergeBtn.addEventListener('click', async () => {
      if (!conflictState) return;
      const merged = unionBits(collected, conflictState.bits);
      conflictState = null;
      closeModal(els.conflictModal);
      collected = merged;
      saveData();
      renderAll();
      await syncPush({ silent: false, force: true });
    });

    els.conflictCloudBtn.addEventListener('click', () => {
      if (!conflictState) return;
      const remote = conflictState;
      conflictState = null;
      closeModal(els.conflictModal);
      collected = remote.bits;
      saveData({ fromCloud: true, cloudUpdatedAt: remote.updatedAt });
      renderAll();
      showToast(`已采用云端数据（${remote.count} / 999）`);
    });

    els.conflictLocalBtn.addEventListener('click', async () => {
      conflictState = null;
      closeModal(els.conflictModal);
      await syncPush({ silent: false, force: true });
    });

    // 本地备份码与 JSON 导入导出
    els.copyBackupCodeBtn.addEventListener('click', () => {
      copyTextToClipboard(encodeBackupCode(collected), '备份码已复制，可粘贴到微信收藏保存');
    });

    els.downloadJsonBtn.addEventListener('click', () => {
      const counts = getStateCounts(collected);
      const payload = {
        app: '瑞幸集卡册 001-999',
        exportedAt: new Date().toISOString(),
        count: counts.full,
        halfCount: counts.half,
        code: encodeBackupCode(collected),
        collected: getNumbersByCardState(STATE_FULL).map(pad3),
        half: getNumbersByCardState(STATE_HALF).map(pad3)
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `瑞幸集卡册备份_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('已开始下载 JSON 备份文件');
    });

    els.restoreFromTextBtn.addEventListener('click', () => {
      const rawText = els.restoreInput.value;
      const maybePair = decodePairingCode(rawText);
      if (maybePair) {
        els.restoreInput.value = '';
        switchToolsTab('sync');
        connectGistAccount(maybePair.token, maybePair.gistId);
        return;
      }
      const parsed = parseImportPayload(rawText);
      if (!parsed.ok) {
        showToast(parsed.error);
        return;
      }
      askConfirm(
        '确认覆盖恢复数据？',
        `将从${parsed.source}恢复 ${parsed.count} 个已收集编号，当前记录会被替换。`,
        '确认恢复',
        () => {
          collected = parsed.bits;
          saveData();
          els.restoreInput.value = '';
          refreshToolsModal();
          renderAll();
          showToast(`恢复成功，当前已收集 ${parsed.count} / 999`);
        }
      );
    });

    els.importJsonFile.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const parsed = parseImportPayload(String(reader.result || ''));
        els.importJsonFile.value = '';
        if (!parsed.ok) {
          showToast(parsed.error);
          return;
        }
        askConfirm(
          '确认导入文件并覆盖？',
          `文件包含 ${parsed.count} 个已收集编号，确认后将替换当前记录。`,
          '确认导入',
          () => {
            collected = parsed.bits;
            saveData();
            refreshToolsModal();
            renderAll();
            showToast(`导入成功，当前已收集 ${parsed.count} / 999`);
          }
        );
      };
      reader.readAsText(file);
    });

    els.resetAllBtn.addEventListener('click', () => {
      const counts = getStateCounts(collected);
      if (counts.marked === 0) {
        showToast('当前已经是空的，无需清空');
        return;
      }
      askConfirm(
        '清空全部记录？',
        `即将清除${formatCountsSummary(counts)}，建议先复制备份码再清空。`,
        '确认清空',
        () => {
          collected = new Uint8Array(TOTAL_CARDS);
          saveData();
          refreshToolsModal();
          renderAll();
          showToast('已清空所有收集记录');
        }
      );
    });

    // 批量录入与清单
    els.batchInput.addEventListener('input', updateBatchPreview);
    els.batchAddBtn.addEventListener('click', () => {
      const nums = parseNumbersFromText(els.batchInput.value);
      if (nums.length === 0) {
        showToast('请输入有效编号（001–999）');
        return;
      }
      let changed = 0;
      for (const n of nums) {
        if (setCardState(n, STATE_FULL)) changed++;
      }
      saveData();
      els.batchInput.value = '';
      refreshToolsModal();
      renderAll();
      showToast(`已将 ${changed} 个编号标为「已收集」（识别 ${nums.length} 个）`);
    });

    els.batchHalfBtn.addEventListener('click', () => {
      const nums = parseNumbersFromText(els.batchInput.value);
      if (nums.length === 0) {
        showToast('请输入有效编号（001–999）');
        return;
      }
      let changed = 0;
      for (const n of nums) {
        if (setCardState(n, STATE_HALF)) changed++;
      }
      saveData();
      els.batchInput.value = '';
      refreshToolsModal();
      renderAll();
      showToast(`已将 ${changed} 个编号标为「收集一半」（识别 ${nums.length} 个）`);
    });

    els.batchRemoveBtn.addEventListener('click', () => {
      const nums = parseNumbersFromText(els.batchInput.value);
      if (nums.length === 0) {
        showToast('请输入有效编号（001–999）');
        return;
      }
      let removed = 0;
      for (const n of nums) {
        if (setCardState(n, STATE_NONE)) removed++;
      }
      saveData();
      els.batchInput.value = '';
      refreshToolsModal();
      renderAll();
      showToast(`已取消 ${removed} 个编号的收集标记`);
    });

    els.copyMissingListBtn.addEventListener('click', () => {
      const missing = getNumbersByCardState(STATE_NONE);
      if (missing.length === 0) {
        showToast('太棒了！所有编号均已有收集或半收集记录');
        return;
      }
      const text = `【缺卡清单 共${missing.length}个】\n` + formatNumberList(missing, els.mergeRangeToggle.checked);
      copyTextToClipboard(text, `已复制 ${missing.length} 个缺卡编号`);
    });

    els.copyHalfListBtn.addEventListener('click', () => {
      const halfList = getNumbersByCardState(STATE_HALF);
      if (halfList.length === 0) {
        showToast('当前还没有标记为「收集一半」的编号');
        return;
      }
      const text = `【收集一半清单 共${halfList.length}个】\n` + formatNumberList(halfList, els.mergeRangeToggle.checked);
      copyTextToClipboard(text, `已复制 ${halfList.length} 个半收集编号`);
    });

    els.copyCollectedListBtn.addEventListener('click', () => {
      const owned = getNumbersByCardState(STATE_FULL);
      if (owned.length === 0) {
        showToast('当前还没有已收集的编号');
        return;
      }
      const text = `【已有清单 共${owned.length}个】\n` + formatNumberList(owned, els.mergeRangeToggle.checked);
      copyTextToClipboard(text, `已复制 ${owned.length} 个已有编号`);
    });

    // 弹窗关闭
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.dataset.close);
        if (target) closeModal(target);
      });
    });
    [els.jumpModal, els.toolsModal, els.progressModal].forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal(backdrop);
      });
    });

    els.confirmCancelBtn.addEventListener('click', () => {
      confirmCallback = null;
      closeModal(els.confirmModal);
    });
    els.confirmOkBtn.addEventListener('click', () => {
      const fn = confirmCallback;
      confirmCallback = null;
      closeModal(els.confirmModal);
      if (fn) fn();
    });
    els.confirmModal.addEventListener('click', (e) => {
      if (e.target === els.confirmModal) {
        confirmCallback = null;
        closeModal(els.confirmModal);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal(els.confirmModal);
        closeModal(els.jumpModal);
        closeModal(els.toolsModal);
        closeModal(els.progressModal);
      }
    });

    // 联网恢复 & 切回页面自动拉取/推送云端
    window.addEventListener('online', () => {
      if (!isSyncConfigured()) return;
      if (sync.dirty) syncPush({ silent: true });
      else syncPull({ silent: true });
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && isSyncConfigured() && !sync.inFlight) {
        if (sync.dirty) syncPush({ silent: true });
        else syncPull({ silent: true });
      }
    });
  }

  /* -------------------- 初始化 -------------------- */

  function registerServiceWorker() {
    if (
      'serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    ) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  function init() {
    loadInitialData();
    renderCenturyStrip();
    bindEvents();
    renderAll();
    registerServiceWorker();

    // 已配置云同步时，启动即静默检查云端最新记录
    if (isSyncConfigured()) {
      if (sync.dirty) syncPush({ silent: true });
      else syncPull({ silent: true });
    }
  }

  init();
})();
