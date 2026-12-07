// ชั้นเก็บข้อมูล: LocalStore (IndexedDB ในเครื่อง) หรือ CloudStore (Firebase Firestore)
// ทั้งสองแบบมีเมธอดเหมือนกัน: list / get / put / remove  (CloudStore มี watch สำหรับซิงก์แบบเรียลไทม์)
(() => {
  'use strict';
  const COLS = ['accounts', 'pnl', 'cash', 'trades', 'images', 'meta', 'reports'];
  const toastSoft = msg => { const t = document.getElementById('toast'); if (t) { t.textContent = msg; t.classList.add('show'); } };
  const DB_VERSION = 3; // v2: เพิ่ม trades · v3: เพิ่ม reports (รายงาน AI)

  class LocalStore {
    constructor() { this.mode = 'local'; }
    async init() {
      if (!window.indexedDB) throw new Error('เบราว์เซอร์นี้ไม่รองรับการเก็บข้อมูล (IndexedDB)');
      this.db = await new Promise((res, rej) => {
        const r = indexedDB.open('ma3-pnl', DB_VERSION);
        r.onupgradeneeded = () => {
          for (const c of COLS) {
            if (!r.result.objectStoreNames.contains(c)) r.result.createObjectStore(c, { keyPath: 'id' });
          }
        };
        r.onsuccess = () => {
          // ถ้ามีแท็บอื่นเปิดเวอร์ชันใหม่กว่า ให้ปล่อยฐานข้อมูลเพื่อให้อัปเกรดได้
          r.result.onversionchange = () => { r.result.close(); toastSoft('มีเวอร์ชันใหม่ กรุณารีเฟรชหน้านี้'); };
          res(r.result);
        };
        r.onerror = () => rej(r.error);
        r.onblocked = () => rej(new Error('ฐานข้อมูลถูกใช้งานอยู่ในแท็บอื่น ปิดแท็บอื่นแล้วลองใหม่'));
      });
      // ขอให้เบราว์เซอร์ไม่ลบข้อมูลอัตโนมัติ (ถ้ารองรับ)
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    }
    // รอจน transaction สำเร็จจริง (ไม่ใช่แค่ request) เพื่อให้แน่ใจว่าเขียนลงดิสก์แล้ว
    _run(col, mode, fn) {
      return new Promise((res, rej) => {
        const tx = this.db.transaction(col, mode);
        const req = fn(tx.objectStore(col));
        tx.oncomplete = () => res(req && req.result);
        tx.onerror = () => rej(tx.error);
        tx.onabort = () => rej(tx.error || new Error('บันทึกไม่สำเร็จ (พื้นที่เต็ม?)'));
      });
    }
    list(col) { return this._run(col, 'readonly', os => os.getAll()); }
    async get(col, id) { return (await this._run(col, 'readonly', os => os.get(id))) || null; }
    async put(col, obj) { await this._run(col, 'readwrite', os => os.put(obj)); return obj; }
    // เขียนเฉพาะบางฟิลด์ของเอกสาร (ฟิลด์อื่นคงเดิม)
    async patch(col, id, fields) {
      const old = (await this.get(col, id)) || {};
      return this.put(col, { ...old, ...fields, id });
    }
    remove(col, id) { return this._run(col, 'readwrite', os => os.delete(id)); }
    // บันทึกหลายรายการใน transaction เดียว (ทั้งหมดสำเร็จ หรือไม่สำเร็จเลย)
    putMany(col, list) { return this._run(col, 'readwrite', os => { let r = null; for (const o of list) r = os.put(o); return r; }); }
  }

  // รอการเขียนขึ้นเซิร์ฟเวอร์ไม่เกิน 4 วินาที (ถ้าออฟไลน์ Firestore เก็บคิวไว้และส่งเองเมื่อออนไลน์)
  // ถ้าเซิร์ฟเวอร์ปฏิเสธภายในเวลานั้น (เช่น ไม่มีสิทธิ์) จะโยน error ออกมา
  const settle = p => Promise.race([p, new Promise(r => setTimeout(r, 4000))]);

  class CloudStore {
    constructor(cfg) {
      this.mode = 'cloud';
      firebase.initializeApp(cfg);
      this.auth = firebase.auth();
      this.fs = firebase.firestore();
    }
    async init() {
      // แคชข้อมูลในเครื่อง: เปิดเร็ว + ใช้ได้ตอนออฟไลน์ (ต้องเรียกก่อนใช้งาน Firestore อย่างอื่น)
      try { await this.fs.enablePersistence({ synchronizeTabs: true }); } catch (e) { console.warn('persistence:', e.code || e); }
      // เก็บ error จากการล็อกอินแบบ redirect (ถ้ามี) ไว้แสดง
      // (จำกัดเวลา 3 วินาที กันค้างตอนออฟไลน์)
      this.redirectError = await Promise.race([
        this.auth.getRedirectResult().then(() => null, e => e),
        new Promise(r => setTimeout(() => r(null), 3000)),
      ]);
    }
    onAuth(cb) { return this.auth.onAuthStateChanged(cb); }
    async signIn() {
      const p = new firebase.auth.GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      try {
        return await this.auth.signInWithPopup(p);
      } catch (e) {
        // บางสภาพแวดล้อม (เช่น แอปที่เพิ่มลงหน้าจอโฮมบางรุ่น) เปิด popup ไม่ได้ → ใช้ redirect แทน
        if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
          return this.auth.signInWithRedirect(p);
        }
        throw e;
      }
    }
    signOut() { return this.auth.signOut(); }
    get user() { return this.auth.currentUser; }
    _col(col) {
      const u = this.auth.currentUser;
      if (!u) throw new Error('ยังไม่ได้เข้าสู่ระบบ');
      return this.fs.collection('users').doc(u.uid).collection(col);
    }
    async list(col) { const s = await this._col(col).get(); return s.docs.map(d => d.data()); }
    async get(col, id) { const d = await this._col(col).doc(id).get(); return d.exists ? d.data() : null; }
    async put(col, obj) { await settle(this._col(col).doc(obj.id).set(obj)); return obj; }
    // v2.27: เขียนเฉพาะฟิลด์ที่เปลี่ยน (mergeFields = แทนค่าทั้งฟิลด์ ไม่แตะฟิลด์อื่น) กันเครื่องที่ข้อมูลเก่าเขียนทับทั้งเอกสาร
    async patch(col, id, fields) {
      const data = { ...fields, id };
      await settle(this._col(col).doc(id).set(data, { mergeFields: Object.keys(data) }));
      return data;
    }
    remove(col, id) { return settle(this._col(col).doc(id).delete()); }
    // บันทึกหลายรายการด้วย batch (Firestore จำกัด 500 ต่อ batch → ใช้ทีละ 400)
    async putMany(col, list, onProgress) {
      const ref = this._col(col);
      for (let i = 0; i < list.length; i += 400) {
        const b = this.fs.batch();
        for (const o of list.slice(i, i + 400)) b.set(ref.doc(o.id), o);
        await settle(b.commit());
        if (onProgress) onProgress(Math.min(i + 400, list.length));
      }
    }
    // ฟังการเปลี่ยนแปลงแบบเรียลไทม์ (ข้อมูลจากอีกเครื่องจะเด้งมาเอง) คืนค่าเป็นฟังก์ชันยกเลิก
    watch(col, onData, onError) {
      return this._col(col).onSnapshot(s => onData(s.docs.map(d => d.data())), onError);
    }
    // onData(data, fromCache): fromCache = ข้อมูลจากแคชในเครื่อง (อาจเก่า) ยังไม่ยืนยันกับเซิร์ฟเวอร์
    watchDoc(col, id, onData, onError) {
      return this._col(col).doc(id).onSnapshot({ includeMetadataChanges: true },
        d => onData(d.exists ? d.data() : null, d.metadata.fromCache), onError);
    }
  }

  window.LocalStore = LocalStore;
  window.CloudStore = CloudStore;
})();
