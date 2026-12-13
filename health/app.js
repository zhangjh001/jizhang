'use strict';

(function () {
  // ========== 本地存储 ==========
  const KEY_MEMBERS = 'fh_members';
  const KEY_VISITS = 'fh_visits';
  const KEY_PIN = 'fh_pin';
  const KEY_LOCKED = 'fh_locked';

  let members = load(KEY_MEMBERS, []);
  let visits = load(KEY_VISITS, []);

  function load(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function save(key, data) { localStorage.setItem(key, JSON.stringify(data)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  const $ = (id) => document.getElementById(id);
  const ICON = {
    users: '<svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    doc: '<svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/></svg>',
    alert: '<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
  };
  function toast(msg) {
    const el = $('toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2200);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function memberName(id) { const m = members.find((x) => x.id === id); return m ? m.name : '未知成员'; }
  function today() { return new Date().toISOString().slice(0, 10); }

  // ========== IndexedDB 照片存储 ==========
  // 记录结构: { id, visitId, blob, name, createdAt }
  const DB_NAME = 'fh_photos';
  const DB_VER = 1;
  const STORE = 'photos';
  let _dbPromise = null;

  function openPhotoDB() {
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('浏览器不支持 IndexedDB')); return; }
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const os = db.createObjectStore(STORE, { keyPath: 'id' });
          os.createIndex('visitId', 'visitId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('打开照片库失败'));
    });
    return _dbPromise;
  }
  function txDone(tx) {
    return new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
  }
  function reqDone(req) {
    return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
  }
  async function addPhoto(rec) {
    const db = await openPhotoDB();
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(rec);
    await txDone(tx);
  }
  async function getPhotos(visitId) {
    const db = await openPhotoDB();
    const tx = db.transaction(STORE, 'readonly');
    return await reqDone(tx.objectStore(STORE).index('visitId').getAll(visitId));
  }
  async function getAllPhotos() {
    const db = await openPhotoDB();
    const tx = db.transaction(STORE, 'readonly');
    return await reqDone(tx.objectStore(STORE).getAll());
  }
  async function deletePhoto(id) {
    const db = await openPhotoDB();
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    await txDone(tx);
  }
  async function deletePhotosByVisit(visitId) {
    const list = await getPhotos(visitId);
    for (const p of list) await deletePhoto(p.id);
  }
  async function clearPhotos() {
    const db = await openPhotoDB();
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).clear();
    await txDone(tx);
  }

  // 图片压缩：最长边 1280，JPEG 0.7，透明 PNG 填白底
  function compressImage(file, maxSide = 1280, quality = 0.7) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取照片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('照片格式不支持'));
        img.onload = () => {
          let w = img.width, h = img.height;
          const scale = Math.min(1, maxSide / Math.max(w, h));
          w = Math.max(1, Math.round(w * scale)); h = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve({ dataUrl: canvas.toDataURL('image/jpeg', quality), name: file.name || '照片.jpg' });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  function dataUrlToBlob(dataUrl) {
    const [head, b64] = dataUrl.split(',');
    const mime = (head.match(/:(.*?);/) || [, 'image/jpeg'])[1];
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }
  function blobToDataUrl(blob) {
    return new Promise((res, rej) => {
      const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob);
    });
  }

  // 就诊表单照片编辑状态
  let editingVisitId = null;
  let pendingPhotos = [];    // 新增: { id, dataUrl, blob, name }
  let removedPhotoIds = [];  // 本次移除的已有照片 id

  // ========== Tab 切换 ==========
  function setupTabs() {
    document.querySelectorAll('.tab').forEach((tab) => {
      tab.onclick = () => switchTabByClick(tab.dataset.tab);
    });
  }
  function switchTabByClick(name) {
    if (isLocked() && (name === 'emergency' || name === 'visits')) {
      requestUnlock(() => switchTab(name));
      return;
    }
    switchTab(name);
  }
  function switchTab(name) {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
    document.querySelectorAll('.page').forEach((p) => p.classList.remove('active'));
    $('page-' + name).classList.add('active');
    if (name === 'members') renderMembers();
    if (name === 'visits') { fillMemberSelect($('visitMemberFilter'), true); renderVisits(); }
    if (name === 'emergency') { fillMemberSelect($('emergencyMemberFilter'), false); renderEmergency(); }
  }

  // ========== 成员管理 ==========
  function renderMembers() {
    const grid = $('memberGrid');
    if (!members.length) {
      grid.innerHTML = '<div class="empty" style="grid-column:1/-1"><div class="empty-icon">' + ICON.users + '</div>还没有家庭成员，点右上角添加</div>';
      return;
    }
    grid.innerHTML = members.map((m) => {
      const tags = [];
      if (m.blood) tags.push(`<span class="tag ok">${esc(m.blood)}</span>`);
      if (m.allergy) tags.push(`<span class="tag warn">过敏：${esc(m.allergy)}</span>`);
      if (m.chronic) tags.push(`<span class="tag">${esc(m.chronic)}</span>`);
      return `<div class="member-card">
        <div class="member-head">
          <div class="avatar">${esc(m.name ? m.name.slice(0, 1) : '?')}</div>
          <div><div class="member-name">${esc(m.name)}</div><div class="member-meta">${esc([m.gender, m.age ? m.age + '岁' : ''].filter(Boolean).join(' · '))}</div></div>
        </div>
        <div class="tag-row">${tags.join('') || '<span class="tag">暂无标签</span>'}</div>
        <div class="member-actions">
          <button data-edit="${m.id}">编辑</button>
          <button data-emergency="${m.id}">紧急卡</button>
          <button class="del" data-del="${m.id}">删除</button>
        </div>
      </div>`;
    }).join('');
    grid.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => openMemberForm(b.dataset.edit));
    grid.querySelectorAll('[data-emergency]').forEach((b) => b.onclick = () => {
      $('emergencyMemberFilter').value = b.dataset.emergency;
      switchTab('emergency');
    });
    grid.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => deleteMember(b.dataset.del));
  }

  function openMemberForm(id) {
    const m = id ? members.find((x) => x.id === id) : null;
    $('memberModalTitle').textContent = m ? '编辑成员' : '添加成员';
    $('memberId').value = m ? m.id : '';
    $('mName').value = m ? m.name : '';
    $('mGender').value = m && m.gender ? m.gender : '男';
    $('mBirth').value = m ? (m.birth || '') : '';
    $('mBlood').value = m ? (m.blood || '') : '';
    $('mAge').value = m ? (m.age || '') : '';
    $('mAllergy').value = m ? (m.allergy || '') : '';
    $('mChronic').value = m ? (m.chronic || '') : '';
    $('mMeds').value = m ? (m.meds || '') : '';
    $('mNote').value = m ? (m.note || '') : '';
    showModal('memberModal');
  }

  function saveMember(e) {
    e.preventDefault();
    const id = $('memberId').value;
    const data = {
      name: $('mName').value.trim(),
      gender: $('mGender').value,
      birth: $('mBirth').value,
      blood: $('mBlood').value,
      age: $('mAge').value,
      allergy: $('mAllergy').value.trim(),
      chronic: $('mChronic').value.trim(),
      meds: $('mMeds').value.trim(),
      note: $('mNote').value.trim()
    };
    if (!data.name) { toast('请填写姓名'); return; }
    if (id) {
      const i = members.findIndex((x) => x.id === id);
      members[i] = { ...members[i], ...data };
    } else {
      members.push({ id: uid(), ...data });
    }
    save(KEY_MEMBERS, members);
    closeModal('memberModal');
    renderMembers(); toast('已保存');
  }

  function deleteMember(id) {
    const m = members.find((x) => x.id === id);
    if (!confirm(`确定删除成员「${m ? m.name : ''}」？该成员的就诊记录和照片也会一并删除。`)) return;
    members = members.filter((x) => x.id !== id);
    const delVisits = visits.filter((v) => v.memberId === id).map((v) => v.id);
    visits = visits.filter((v) => v.memberId !== id);
    save(KEY_MEMBERS, members); save(KEY_VISITS, visits);
    delVisits.forEach((vid) => deletePhotosByVisit(vid).catch(() => {}));
    renderMembers(); toast('已删除');
  }

  // ========== 就诊记录 ==========
  function fillMemberSelect(sel, includeAll) {
    const prev = sel.value;
    sel.innerHTML = (includeAll ? '<option value="">全部成员</option>' : '') +
      members.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('');
    if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
  }

  function renderVisits() {
    const filter = $('visitMemberFilter').value;
    const list = $('visitList');
    const data = visits.filter((v) => !filter || v.memberId === filter)
      .slice().sort((a, b) => b.date.localeCompare(a.date));
    if (!data.length) {
      list.innerHTML = '<div class="empty"><div class="empty-icon">' + ICON.doc + '</div>还没有就诊记录</div>';
      return;
    }
    list.innerHTML = data.map((v) => {
      const info = [v.hospital, v.dept, v.doctor].filter(Boolean).join(' · ');
      const cost = v.cost ? `¥${Number(v.cost).toFixed(2)}` : '';
      return `<div class="visit-card" data-vid="${v.id}">
        <div class="visit-top">
          <span class="visit-date">${esc(v.date)}</span>
          <span class="visit-member">${esc(memberName(v.memberId))}</span>
        </div>
        <div class="visit-diag">${esc(v.diagnosis) || '未填写诊断'}</div>
        <div class="visit-info">${esc(info) || '未填写就诊信息'}${cost ? ' · ' + cost : ''}</div>
        ${v.note ? `<div class="visit-note">${esc(v.note)}</div>` : ''}
        <div class="visit-photos"></div>
        <div class="visit-actions">
          <button data-edit="${v.id}">编辑</button>
          <button class="del" data-del="${v.id}">删除</button>
        </div>
      </div>`;
    }).join('');
    list.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => openVisitForm(b.dataset.edit));
    list.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => {
      if (!confirm('确定删除这条就诊记录？附件照片也会一并删除。')) return;
      const vid = b.dataset.del;
      visits = visits.filter((v) => v.id !== vid);
      save(KEY_VISITS, visits);
      deletePhotosByVisit(vid).catch(() => {});
      renderVisits(); toast('已删除');
    });
    fillVisitPhotoStrips();
  }

  async function fillVisitPhotoStrips() {
    const cards = document.querySelectorAll('.visit-card[data-vid]');
    for (const card of cards) {
      const vid = card.dataset.vid;
      const box = card.querySelector('.visit-photos');
      if (!box) continue;
      try {
        const list = await getPhotos(vid);
        if (!list.length) { box.innerHTML = ''; continue; }
        const thumbs = list.slice(0, 4).map((p) => {
          const url = URL.createObjectURL(p.blob);
          return `<img class="visit-photo-thumb" src="${url}" data-view="${esc(p.id)}" alt="附件照片">`;
        }).join('');
        box.innerHTML = `<div class="visit-photo-strip">${thumbs}` +
          (list.length > 4 ? `<span class="photo-more">+${list.length - 4}</span>` : '') +
          `<span class="photo-badge">📎 ${list.length} 张</span></div>`;
        box.querySelectorAll('[data-view]').forEach((img) => img.onclick = () => openViewer(vid));
      } catch (e) { box.innerHTML = ''; }
    }
  }

  function openVisitForm(id) {
    if (!members.length) { toast('请先添加家庭成员'); return; }
    fillMemberSelect($('vMember'), false);
    const v = id ? visits.find((x) => x.id === id) : null;
    $('visitModalTitle').textContent = v ? '编辑就诊记录' : '记一笔就诊';
    $('visitId').value = v ? v.id : '';
    $('vMember').value = v ? v.memberId : ($('visitMemberFilter').value || members[0].id);
    $('vDate').value = v ? v.date : today();
    $('vHospital').value = v ? (v.hospital || '') : '';
    $('vDept').value = v ? (v.dept || '') : '';
    $('vDiagnosis').value = v ? (v.diagnosis || '') : '';
    $('vDoctor').value = v ? (v.doctor || '') : '';
    $('vCost').value = v ? (v.cost || '') : '';
    $('vNote').value = v ? (v.note || '') : '';
    editingVisitId = v ? v.id : null;
    pendingPhotos = [];
    removedPhotoIds = [];
    renderPhotoEditor();
    showModal('visitModal');
  }

  async function renderPhotoEditor() {
    const box = $('photoEditor');
    if (!box) return;
    let existing = [];
    if (editingVisitId) {
      try { existing = (await getPhotos(editingVisitId)).filter((p) => !removedPhotoIds.includes(p.id)); }
      catch (e) {}
    }
    const items = [
      ...existing.map((p) => ({ id: p.id, url: URL.createObjectURL(p.blob), name: p.name })),
      ...pendingPhotos.map((p) => ({ id: p.id, url: p.dataUrl, name: p.name }))
    ];
    if (!items.length) {
      box.innerHTML = '<p class="hint">暂无照片，点下方按钮添加检查报告 / 处方照片（自动压缩后仅存本机）</p>';
      return;
    }
    box.innerHTML = '<div class="photo-grid">' + items.map((p) => `
      <div class="photo-item">
        <img src="${p.url}" alt="${esc(p.name)}">
        <button type="button" class="photo-del" data-pid="${p.id}" title="移除">×</button>
      </div>`).join('') + '</div>';
    box.querySelectorAll('[data-pid]').forEach((b) => b.onclick = () => {
      const pid = b.dataset.pid;
      if (existing.some((p) => p.id === pid)) removedPhotoIds.push(pid);
      else pendingPhotos = pendingPhotos.filter((p) => p.id !== pid);
      renderPhotoEditor();
    });
  }

  async function onPhotosChosen(e) {
    const files = [...e.target.files].filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    if (!files.length) return;
    toast(`正在处理 ${files.length} 张照片…`);
    for (const f of files) {
      try {
        const r = await compressImage(f);
        pendingPhotos.push({ id: uid(), dataUrl: r.dataUrl, blob: dataUrlToBlob(r.dataUrl), name: r.name });
      } catch (err) { toast('有照片处理失败：' + err.message); }
    }
    await renderPhotoEditor();
    toast(`已添加 ${pendingPhotos.length} 张照片`);
  }

  async function saveVisit(e) {
    e.preventDefault();
    const id = $('visitId').value;
    const data = {
      memberId: $('vMember').value,
      date: $('vDate').value,
      hospital: $('vHospital').value.trim(),
      dept: $('vDept').value.trim(),
      diagnosis: $('vDiagnosis').value.trim(),
      doctor: $('vDoctor').value.trim(),
      cost: $('vCost').value,
      note: $('vNote').value.trim()
    };
    if (!data.memberId || !data.date) { toast('请选择成员和日期'); return; }
    let visitId = id;
    if (id) {
      const i = visits.findIndex((x) => x.id === id);
      visits[i] = { ...visits[i], ...data };
    } else {
      visitId = uid();
      visits.push({ id: visitId, ...data });
    }
    // 照片落库（失败不阻断文字记录保存）
    try {
      for (const pid of removedPhotoIds) await deletePhoto(pid);
      for (const p of pendingPhotos) {
        await addPhoto({ id: p.id, visitId: visitId, blob: p.blob, name: p.name, createdAt: new Date().toISOString() });
      }
    } catch (err) { toast('照片保存失败：' + err.message); }
    save(KEY_VISITS, visits);
    closeModal('visitModal');
    renderVisits();
    toast('已保存');
  }

  // 大图查看器
  let viewerVisitId = null;
  let viewerList = [];
  let viewerIdx = 0;
  async function openViewer(visitId) {
    try { viewerList = await getPhotos(visitId); } catch (e) { viewerList = []; }
    if (!viewerList.length) { toast('没有可查看的照片'); return; }
    viewerVisitId = visitId; viewerIdx = 0;
    renderViewer(); showModal('viewerModal');
  }
  function renderViewer() {
    const p = viewerList[viewerIdx];
    if (!p) return;
    $('viewerImg').src = URL.createObjectURL(p.blob);
    $('viewerName').textContent = p.name || '附件照片';
    $('viewerCount').textContent = `${viewerIdx + 1} / ${viewerList.length}`;
    const multi = viewerList.length > 1;
    $('viewerPrev').style.display = multi ? '' : 'none';
    $('viewerNext').style.display = multi ? '' : 'none';
  }
  function viewerMove(step) {
    viewerIdx = (viewerIdx + step + viewerList.length) % viewerList.length;
    renderViewer();
  }

  // ========== 紧急卡片 ==========
  function renderEmergency() {
    const id = $('emergencyMemberFilter').value;
    const box = $('emergencyCard');
    const m = members.find((x) => x.id === id);
    if (!m) { box.innerHTML = '<div class="empty"><div class="empty-icon">' + ICON.alert + '</div>请先选择家庭成员</div>'; return; }
    const lastVisit = visits.filter((v) => v.memberId === id).sort((a, b) => b.date.localeCompare(a.date))[0];
    const val = (v, large) => v ? `<div class="ec-value${large ? ' large' : ''}">${esc(v)}</div>` : '<div class="ec-value ec-empty">未填写</div>';
    box.innerHTML = `<div class="emergency-card">
      <div class="ec-head">
        <div class="ec-icon">${ICON.alert}</div>
        <div><div class="ec-name">${esc(m.name)} 的紧急信息</div><div class="ec-sub">${esc([m.gender, m.age ? m.age + '岁' : ''].filter(Boolean).join(' · '))}</div></div>
      </div>
      <div class="ec-grid">
        <div class="ec-section"><div class="ec-label">血型</div>${val(m.blood, true)}</div>
        <div class="ec-section"><div class="ec-label">过敏史</div>${val(m.allergy, true)}</div>
      </div>
      <div class="ec-section"><div class="ec-label">慢性病</div>${val(m.chronic)}</div>
      <div class="ec-section"><div class="ec-label">常用药</div>${val(m.meds)}</div>
      ${m.note ? `<div class="ec-section"><div class="ec-label">其他重要信息</div><div class="ec-value" style="font-size:15px">${esc(m.note)}</div></div>` : ''}
      <div class="ec-section" style="margin-bottom:0;border-top:1px solid rgba(255,255,255,.3);padding-top:14px">
        <div class="ec-label">最近就诊</div>
        ${lastVisit ? `<div class="ec-value" style="font-size:15px">${esc(lastVisit.date)} · ${esc(lastVisit.diagnosis) || '诊断未填'}${lastVisit.hospital ? ' · ' + esc(lastVisit.hospital) : ''}</div>` : '<div class="ec-value ec-empty">暂无就诊记录</div>'}
      </div>
    </div>`;
  }

  // ========== 备份导入导出（含照片） ==========
  async function exportData() {
    toast('正在整理备份（含照片）…');
    let photos = [];
    try {
      const list = await getAllPhotos();
      for (const p of list) {
        photos.push({
          id: p.id, visitId: p.visitId, name: p.name, createdAt: p.createdAt,
          dataUrl: await blobToDataUrl(p.blob)
        });
      }
    } catch (e) { toast('照片导出失败，将只导出文字：' + e.message); }
    const data = { version: 2, exportedAt: new Date().toISOString(), members, visits, photos };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `家庭病例本_${today()}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`备份已导出（含 ${photos.length} 张照片）`);
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(reader.result);
        if (!Array.isArray(data.members) || !Array.isArray(data.visits)) throw new Error('格式不正确');
        const photoCount = Array.isArray(data.photos) ? data.photos.length : 0;
        if (!confirm(`将导入 ${data.members.length} 位成员、${data.visits.length} 条就诊记录、${photoCount} 张照片，覆盖当前数据。确定继续？`)) return;
        members = data.members; visits = data.visits;
        save(KEY_MEMBERS, members); save(KEY_VISITS, visits);
        try {
          await clearPhotos();
          for (const p of (data.photos || [])) {
            await addPhoto({ id: p.id, visitId: p.visitId, name: p.name, createdAt: p.createdAt, blob: dataUrlToBlob(p.dataUrl) });
          }
        } catch (e) { toast('照片恢复失败：' + e.message); }
        renderMembers(); toast('导入成功');
      } catch (e) { toast('导入失败：' + e.message); }
    };
    reader.readAsText(file);
  }

  // ========== 应用锁 ==========
  function getPin() { return localStorage.getItem(KEY_PIN) || ''; }
  function isLocked() { return getPin() && localStorage.getItem(KEY_LOCKED) === '1'; }

  function requestUnlock(onSuccess) {
    if (!getPin()) { onSuccess(); return; }
    $('pinModalTitle').textContent = '输入 PIN';
    $('pinHint').textContent = '请输入 4 位 PIN 解锁';
    $('pinInput').value = ''; $('pinError').textContent = '';
    $('pinConfirm').onclick = () => {
      if ($('pinInput').value === getPin()) {
        localStorage.removeItem(KEY_LOCKED);
        closeModal('pinModal'); onSuccess();
      } else { $('pinError').textContent = 'PIN 错误'; }
    };
    showModal('pinModal');
  }

  function setupLock() {
    $('lockBtn').onclick = () => {
      if (!getPin()) { toast('请先在设置里设置 PIN'); return; }
      localStorage.setItem(KEY_LOCKED, '1');
      toast('已锁定');
    };
    $('setPinBtn').onclick = () => {
      $('pinModalTitle').textContent = '设置 PIN';
      $('pinHint').textContent = '输入 4 位数字 PIN';
      $('pinInput').value = ''; $('pinError').textContent = '';
      $('pinConfirm').onclick = () => {
        const v = $('pinInput').value;
        if (!/^\d{4}$/.test(v)) { $('pinError').textContent = '请输入 4 位数字'; return; }
        localStorage.setItem(KEY_PIN, v);
        closeModal('pinModal'); toast('PIN 已设置');
      };
      showModal('pinModal');
    };
    $('clearPinBtn').onclick = () => {
      localStorage.removeItem(KEY_PIN); localStorage.removeItem(KEY_LOCKED);
      toast('应用锁已关闭');
    };
  }

  // ========== 弹窗通用 ==========
  function showModal(id) { $(id).classList.add('show'); }
  function closeModal(id) { $(id).classList.remove('show'); }
  function setupModals() {
    document.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => closeModal(b.dataset.close));
    document.querySelectorAll('.modal').forEach((m) => m.onclick = (e) => { if (e.target === m) m.classList.remove('show'); });
  }

  // ========== 初始化 ==========
  function init() {
    setupTabs(); setupModals(); setupLock();
    $('addMemberBtn').onclick = () => openMemberForm('');
    $('addVisitBtn').onclick = () => openVisitForm('');
    $('memberForm').onsubmit = saveMember;
    $('visitForm').onsubmit = saveVisit;
    $('visitMemberFilter').onchange = renderVisits;
    $('emergencyMemberFilter').onchange = renderEmergency;
    $('exportBtn').onclick = exportData;
    $('importBtn').onclick = () => $('importFile').click();
    $('importFile').onchange = (e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; };
    $('addPhotoBtn').onclick = () => $('photoInput').click();
    $('photoInput').onchange = onPhotosChosen;
    $('viewerPrev').onclick = () => viewerMove(-1);
    $('viewerNext').onclick = () => viewerMove(1);
    $('clearDataBtn').onclick = () => {
      if (!confirm('确定清空全部数据（含照片）？此操作不可恢复，请先导出备份！')) return;
      members = []; visits = [];
      save(KEY_MEMBERS, members); save(KEY_VISITS, visits);
      clearPhotos().catch(() => {});
      renderMembers(); toast('数据已清空');
    };
    $('pinInput').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, ''); });
    $('pinInput').addEventListener('keydown', (e) => { if (e.key === 'Enter' && $('pinConfirm').onclick) $('pinConfirm').onclick(); });
    renderMembers();

    // URL hash 路由
    function routeFromHash() {
      const name = location.hash.slice(1);
      if (['members', 'visits', 'emergency', 'settings'].includes(name)) switchTabByClick(name);
    }
    window.addEventListener('hashchange', routeFromHash);
    routeFromHash();
    if (isLocked()) requestUnlock(() => switchTab('members'));

    // 注册 Service Worker（相对路径，兼容子目录部署）
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  init();
})();
