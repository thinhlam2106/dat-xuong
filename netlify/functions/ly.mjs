// Kệ ly chung: lưu và trả danh sách ly theo từng kệ (Netlify Blobs).
// Không lưu tên, địa chỉ mạng hay chữ người dùng gõ. Mỗi ly chỉ có: mã ngẫu nhiên, số thứ tự lựa chọn, số thứ tự màu.
import { getStore } from '@netlify/blobs';

const SO_LUA_CHON = 12, SO_MAU = 5, TOI_DA = 300;
const KE = /^[a-z0-9-]{1,24}$/, MA = /^[a-z0-9]{8,24}$/;
const tra = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const trong = (v, n) => Number.isInteger(v) && v >= 0 && v < n;

async function doc(ke) {
  const lay = kieu => getStore({ name: 'ke-ly', ...(kieu && { consistency: kieu }) }).list({ prefix: ke + '/' });
  let r;
  try { r = await lay('strong'); } catch { r = await lay(); }
  // khóa có dạng  ke/ma_luachon_mau
  return r.blobs.map(b => b.key.slice(ke.length + 1).split('_')).filter(k => k.length === 3).map(([m, l, c]) => [m, +l, +c]);
}

export default async req => {
  try {
    if (req.method === 'GET') {
      const ke = new URL(req.url).searchParams.get('ke') || 'chung';
      if (!KE.test(ke)) return tra({ loi: 'ke' }, 400);
      return tra({ ly: await doc(ke) });
    }
    if (req.method === 'POST') {
      const chu = await req.text();
      if (chu.length > 300) return tra({ loi: 'dai' }, 413);
      let b; try { b = JSON.parse(chu); } catch { return tra({ loi: 'json' }, 400); }
      if (!b || !KE.test(b.ke) || !MA.test(b.ma) || !trong(b.chon, SO_LUA_CHON) || !trong(b.mau, SO_MAU)) return tra({ loi: 'du-lieu' }, 400);
      const co = await doc(b.ke);
      if (co.some(l => l[0] === b.ma)) return tra({ ok: true });      // gửi lại do mạng chập chờn
      if (co.length >= TOI_DA) return tra({ loi: 'day' }, 409);
      await getStore('ke-ly').set(`${b.ke}/${b.ma}_${b.chon}_${b.mau}`, '1');
      return tra({ ok: true });
    }
    return tra({ loi: 'cach-goi' }, 405);
  } catch (e) {
    console.error(e);
    return tra({ loi: 'may-chu' }, 500);
  }
};

export const config = { path: '/api/ly' };
