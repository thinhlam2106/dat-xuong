// Diễn đàn Tâm sự: nhận bài, bình luận, lượt "đặt xuống cùng"; bài và bình luận chỉ hiện sau khi nhóm duyệt.
// Mã duyệt đặt trong Netlify: biến môi trường MA_DUYET (ít nhất 10 ký tự). Không lưu địa chỉ mạng của người viết.
import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual } from 'node:crypto';

const CHU_DE = ['Mất việc', 'Kiệt sức', 'Tiền bạc', 'Gia đình', 'Nghề giáo', 'Chuyển hướng', 'Chuyện khác'];
const MA = /^[a-z0-9]{12,24}$/, ID = /^[a-z0-9]{2,24}$/;
const CHO_TOI_DA = 300;
const GAP = /tự tử|tự sát|tự vẫn|quyên sinh|kết liễu|muốn chết|(không|ko|k|kh|hông|hổng) (còn )?(muốn|thiết) sống|chết đi cho|chết quách|tự hại|tự làm đau|rạch tay|nhảy (lầu|cầu)|biến mất (mãi|luôn)/iu;
const LO = /https?:\/\/|www\.|[\w.+-]+@[\w-]+\.\w|(?:\+?84|0)(?:[\s.-]?\d){9}(?!\d)/iu;

const tra = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const bam = s => createHash('sha256').update(String(s)).digest('hex');
const chuoi = (v, max) => typeof v === 'string' ? v.normalize('NFC').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, max) : '';
const kho = (manh = true) => getStore({ name: 'tam-su', ...(manh && { consistency: 'strong' }) });
const thu = async f => { try { return await f(kho()); } catch { return f(kho(false)); } };

// Mỗi bài, mỗi bình luận là một ô riêng (hien/bai/<mã>, hien/bl/<mã>) nên nhiều người duyệt cùng lúc không ghi đè nhau.
const nhoTam = new Map();   // khóa -> [etag, nội dung], để lần sau khỏi đọc lại
const docNhom = async dau => {
  const l = await thu(k => k.list({ prefix: dau }));
  const ds = await Promise.all(l.blobs.map(async ({ key, etag }) => {
    const c = nhoTam.get(key); if (c && etag && c[0] === etag) return c[1];
    const v = await thu(k => k.get(key, { type: 'json' })); if (v && etag) nhoTam.set(key, [etag, v]); return v;
  }));
  return ds.filter(Boolean);
};
const docChung = async () => {
  const [bai, bl] = await Promise.all([docNhom('hien/bai/'), docNhom('hien/bl/')]);
  const co = new Set(bai.map(b => b.ma));
  return { bai: bai.sort((a, b) => a.luc - b.luc), bl: bl.filter(b => /^s[1-9]$/.test(b.bai) || co.has(b.bai)).sort((a, b) => a.luc - b.luc) };
};
const coBai = async ma => /^s[1-9]$/.test(ma) || !!(MA.test(ma) && await thu(k => k.get('hien/bai/' + ma)));
const boKhoa = ({ khoa, gap, ...x }) => x;

const laDuyet = req => {
  const dung = process.env.MA_DUYET || '';
  if (dung.length < 10) return 'chua-dat';
  let gui = ''; try { gui = decodeURIComponent(req.headers.get('x-ma-duyet') || ''); } catch {}
  return timingSafeEqual(Buffer.from(bam(gui)), Buffer.from(bam(dung))) ? 'dung' : 'sai';
};

export default async req => {
  try {
    if (req.method === 'GET') {
      const [d, l] = await Promise.all([docChung(), thu(k => k.list({ prefix: 'ly/' }))]);
      const ly = {};
      for (const { key } of l.blobs) { const [, bai, duoi] = key.split('/'); const lau = +(duoi || '').split('_')[1]; const o = ly[bai] ||= [0, 0, 0, 0, 0]; o[0]++; if (lau >= 1 && lau <= 4) o[lau]++; }
      return tra({ bai: d.bai.map(boKhoa), bl: d.bl.map(boKhoa), ly });
    }
    if (req.method !== 'POST') return tra({ loi: 'cach-goi' }, 405);
    const th = await req.text();
    if (th.length > 30000) return tra({ loi: 'dai' }, 413);
    let b; try { b = JSON.parse(th); } catch { return tra({ loi: 'json' }, 400); }
    if (!b || typeof b !== 'object') return tra({ loi: 'json' }, 400);

    if (b.viec === 'ly') {
      if (!ID.test(b.bai) || !MA.test(b.ma)) return tra({ loi: 'du-lieu' }, 400);
      const lau = [1, 2, 3, 4].includes(b.lau) ? b.lau : 0;
      const co = await thu(k => k.list({ prefix: `ly/${b.bai}/` }));
      if (co.blobs.length >= 5000 || co.blobs.some(x => x.key.includes(`/${b.ma}_`))) return tra({ ok: true });
      if (!(await coBai(b.bai))) return tra({ loi: 'khong-co' }, 404);
      await kho(false).set(`ly/${b.bai}/${b.ma}_${lau}`, '1');
      return tra({ ok: true });
    }

    // bấm lần nữa để bỏ
    if (b.viec === 'bo-ly') {
      if (!ID.test(b.bai) || !MA.test(b.ma)) return tra({ loi: 'du-lieu' }, 400);
      await Promise.all([0, 1, 2, 3, 4].map(l => kho(false).delete(`ly/${b.bai}/${b.ma}_${l}`)));
      return tra({ ok: true });
    }

    if (b.viec === 'bai' || b.viec === 'bl') {
      if (b.web) return tra({ ok: true });                       // ô bẫy: máy tự động hay điền
      if (!MA.test(b.ma) || !MA.test(b.khoa)) return tra({ loi: 'du-lieu' }, 400);
      const la = b.viec === 'bai';
      const x = { ma: b.ma, khoa: bam(b.khoa), ten: chuoi(b.ten, 40).replace(/\s+/g, ' ') || null, chu: chuoi(b.chu, la ? 5000 : 800), luc: Date.now(), mat: Number.isInteger(b.mat) && b.mat >= 0 && b.mat < 100 ? b.mat : 0 };
      if (la) {
        x.tieude = chuoi(b.tieude, 120).replace(/\s+/g, ' ');
        x.chude = CHU_DE.includes(b.chude) ? b.chude : 'Chuyện khác';
        
        if (x.chu.length < 20) return tra({ loi: 'ngan' }, 400);
      } else {
        if (!ID.test(b.bai)) return tra({ loi: 'du-lieu' }, 400);
        if (x.chu.length < 2) return tra({ loi: 'ngan' }, 400);
        x.bai = b.bai;
        if (!(await coBai(b.bai))) return tra({ loi: 'khong-co' }, 404);
      }
      const het = [x.ten, x.tieude, x.chu].filter(Boolean).join('\n');
      if (LO.test(het)) return tra({ loi: 'lien-lac' }, 400);
      if (x.ten && /đặt xuống|nhóm|admin|quản trị/iu.test(x.ten)) return tra({ loi: 'ten' }, 400);
      if (GAP.test(het)) x.gap = true;
      const cho = await thu(k => k.list({ prefix: 'cho/' }));
      if (cho.blobs.length >= CHO_TOI_DA) return tra({ loi: 'day' }, 409);
      await kho(false).setJSON('cho/' + x.ma, { loai: b.viec, ...x }, { onlyIfNew: true });
      return tra({ ok: true, gap: !!x.gap });
    }

    // người viết hỏi bài của mình tới đâu rồi
    if (b.viec === 'hoi') {
      const ds = (Array.isArray(b.ma) ? b.ma : []).filter(m => MA.test(m)).slice(0, 20);
      const kq = {}, co = khoa => thu(k => k.get(khoa));
      await Promise.all(ds.map(async m => { kq[m] = (await co('hien/bai/' + m)) || (await co('hien/bl/' + m)) ? 'hien' : (await co('cho/' + m)) ? 'cho' : 'khong'; }));
      return tra({ kq });
    }
    // người viết tự gỡ
    if (b.viec === 'go') {
      if (!MA.test(b.ma) || !MA.test(b.khoa)) return tra({ loi: 'du-lieu' }, 400);
      let da = false;
      for (const o of ['cho/', 'hien/bai/', 'hien/bl/']) {
        const c = await thu(k => k.get(o + b.ma, { type: 'json' })); if (!c) continue;
        if (c.khoa !== bam(b.khoa)) return tra({ loi: 'khoa' }, 403);
        await kho(false).delete(o + b.ma); da = true;
      }
      return tra({ ok: true, da });
    }

    // ---- phần của nhóm ----
    if (['xem', 'duyet', 'xoa', 'tra-loi'].includes(b.viec)) {
      const q = laDuyet(req);
      if (q === 'chua-dat') return tra({ loi: 'chua-dat' }, 503);
      if (q !== 'dung') { await new Promise(r => setTimeout(r, 900)); return tra({ loi: 'sai-ma' }, 403); }
      if (b.viec === 'xem') {
        const l = await thu(k => k.list({ prefix: 'cho/' }));
        const cho = (await Promise.all(l.blobs.map(x => thu(k => k.get(x.key, { type: 'json' }))))).filter(Boolean).map(({ khoa, ...x }) => x).sort((a, c) => (c.gap ? 1 : 0) - (a.gap ? 1 : 0) || a.luc - c.luc);
        const d = await docChung();
        return tra({ cho, bai: d.bai.map(boKhoa), bl: d.bl.map(boKhoa) });
      }
      if (b.viec === 'tra-loi') {
        const chu = chuoi(b.chu, 1500); if (!ID.test(b.bai) || !MA.test(b.ma) || chu.length < 2) return tra({ loi: 'du-lieu' }, 400);
        if (!(await coBai(b.bai))) return tra({ loi: 'khong-co' }, 404);
        await kho(false).setJSON('hien/bl/' + b.ma, { ma: b.ma, bai: b.bai, nhom: true, ten: null, chu, luc: Date.now() });
        return tra({ ok: true });
      }
      if (!MA.test(b.ma)) return tra({ loi: 'du-lieu' }, 400);
      if (b.viec === 'duyet') {
        const c = await thu(k => k.get('cho/' + b.ma, { type: 'json' })); if (!c) return tra({ loi: 'khong-co' }, 404);
        const { loai, gap, ...x } = c;
        await kho(false).setJSON(`hien/${loai === 'bai' ? 'bai' : 'bl'}/${x.ma}`, x);
        await kho(false).delete('cho/' + b.ma);
        return tra({ ok: true });
      }
      await Promise.all(['cho/', 'hien/bai/', 'hien/bl/'].map(o => kho(false).delete(o + b.ma)));
      return tra({ ok: true });
    }
    return tra({ loi: 'viec' }, 400);
  } catch (e) { console.error(e); return tra({ loi: 'may-chu' }, 500); }
};

export const config = { path: '/api/tam-su' };
