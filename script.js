/* ===== Sistem Absensi =====
   Database: data.json  { "logo": null | dataURL, "absensi": [ ... ] }
   - Saat halaman dibuka: data dibaca dari localStorage (cache browser),
     jika kosong akan memuat data.json (butuh server lokal, mis. Live Server).
   - Tombol "Simpan data.json" mengunduh database terbaru untuk menggantikan file data.json.
*/
const KEY = 'absensi-db';
const LOGO_DEFAULT = 'logo.svg';
let db = { logo: null, absensi: [] };

const $ = id => document.getElementById(id);
const tbody = $('tbody');

/* ---------- Database JSON ---------- */
async function muatDatabase() {
  try {
    const tersimpan = localStorage.getItem(KEY);
    if (tersimpan) { db = JSON.parse(tersimpan); return; }
  } catch (e) { /* abaikan */ }
  try {
    const res = await fetch('data.json', { cache: 'no-store' });
    if (res.ok) db = await res.json();
  } catch (e) { /* dibuka via file:// -> mulai dari kosong */ }
}
function simpanDatabase() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
}
function unduhJson() {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'data.json';
  a.click();
  URL.revokeObjectURL(a.href);
  toast('data.json diunduh. Timpa file lama di folder proyek.');
}

/* ---------- Tampilan ---------- */
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function waktu(iso) {
  return new Date(iso).toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });
}
function dataTersaring() {
  const q = $('cari').value.trim().toLowerCase();
  const st = $('filterStatus').value;
  return db.absensi.filter(r =>
    (!st || r.status === st) &&
    (!q || [r.nama, r.panggilan, r.jurusan].some(v => v.toLowerCase().includes(q)))
  );
}
function render() {
  const rows = dataTersaring();
  tbody.innerHTML = rows.map((r, i) => `
    <tr>
      <td>${i + 1}</td>
      <td><b>${esc(r.nama)}</b></td>
      <td>${esc(r.panggilan)}</td>
      <td>${esc(r.jurusan)}</td>
      <td><span class="badge ${r.status.toLowerCase()}">${r.status}</span></td>
      <td>${esc(r.keterangan) || '-'}</td>
      <td>${waktu(r.waktu)}</td>
      <td><button class="del" data-id="${r.id}" aria-label="Hapus ${esc(r.nama)}">&times;</button></td>
    </tr>`).join('');
  $('kosong').style.display = rows.length ? 'none' : 'block';
  $('statHadir').textContent = db.absensi.filter(r => r.status === 'Hadir').length;
  $('statIzin').textContent = db.absensi.filter(r => r.status === 'Izin').length;
  $('statTotal').textContent = db.absensi.length;
  $('logo').src = db.logo || LOGO_DEFAULT;
}
function toast(pesan) {
  const t = $('toast');
  t.textContent = pesan;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ---------- Form ---------- */
$('formAbsen').addEventListener('submit', e => {
  e.preventDefault();
  const status = document.querySelector('input[name=status]:checked').value;
  const keterangan = $('keterangan').value.trim();
  if (status === 'Izin' && !keterangan) {
    toast('Keterangan wajib diisi untuk izin.');
    $('keterangan').focus();
    return;
  }
  db.absensi.push({
    id: Date.now(),
    nama: $('nama').value.trim(),
    panggilan: $('panggilan').value.trim(),
    jurusan: $('jurusan').value.trim(),
    status,
    keterangan,
    waktu: new Date().toISOString()
  });
  simpanDatabase();
  e.target.reset();
  render();
  toast('Absen tersimpan.');
  $('nama').focus();
});

tbody.addEventListener('click', e => {
  const btn = e.target.closest('.del');
  if (!btn) return;
  if (!confirm('Hapus data absen ini?')) return;
  db.absensi = db.absensi.filter(r => r.id !== Number(btn.dataset.id));
  simpanDatabase(); render(); toast('Data dihapus.');
});
$('btnHapusSemua').addEventListener('click', () => {
  if (!db.absensi.length) return;
  if (!confirm('Hapus SEMUA data absen?')) return;
  db.absensi = []; simpanDatabase(); render(); toast('Semua data dihapus.');
});
$('cari').addEventListener('input', render);
$('filterStatus').addEventListener('change', render);
$('btnExport').addEventListener('click', unduhJson);

$('importInput').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const data = JSON.parse(fr.result);
      if (!Array.isArray(data.absensi)) throw new Error();
      db = { logo: data.logo || null, absensi: data.absensi };
      simpanDatabase(); render(); toast('data.json berhasil dimuat.');
    } catch { toast('File tidak valid. Gunakan format data.json sistem ini.'); }
  };
  fr.readAsText(file);
  e.target.value = '';
});

/* ---------- Logo (klik logo untuk mengganti) ---------- */
$('logoInput').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const fr = new FileReader();
  fr.onload = () => { db.logo = fr.result; simpanDatabase(); render(); toast('Logo diganti.'); };
  fr.readAsDataURL(file);
});

/* ---------- PDF ---------- */
function logoKePng() {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 240;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 240, 240);
        resolve(c.toDataURL('image/png'));
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = db.logo || LOGO_DEFAULT;
  });
}
$('btnPdf').addEventListener('click', async () => {
  const rows = dataTersaring();
  if (!rows.length) { toast('Belum ada data untuk dicetak.'); return; }
  if (!window.jspdf) { toast('Library PDF gagal dimuat. Periksa koneksi internet.'); return; }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const lebar = doc.internal.pageSize.getWidth();

  doc.setFillColor(179, 32, 42);
  doc.rect(0, 0, lebar, 32, 'F');
  const png = await logoKePng();
  if (png) doc.addImage(png, 'PNG', 14, 6, 20, 20);
  doc.setTextColor(251, 243, 228);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(20);
  doc.text('Laporan Absensi', 40, 16);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text('Dicetak: ' + new Date().toLocaleString('id-ID'), 40, 23);

  const hadir = rows.filter(r => r.status === 'Hadir').length;
  const izin = rows.length - hadir;
  doc.setTextColor(43, 26, 23); doc.setFontSize(11);
  doc.text(`Total: ${rows.length}    Hadir: ${hadir}    Izin: ${izin}`, 14, 42);

  doc.autoTable({
    startY: 47,
    head: [['No', 'Nama', 'Panggilan', 'Jurusan', 'Status', 'Keterangan', 'Waktu']],
    body: rows.map((r, i) => [i + 1, r.nama, r.panggilan, r.jurusan, r.status, r.keterangan || '-', waktu(r.waktu)]),
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3, textColor: [43, 26, 23], lineColor: [230, 215, 188] },
    headStyles: { fillColor: [179, 32, 42], textColor: [251, 243, 228] },
    alternateRowStyles: { fillColor: [251, 243, 228] },
    columnStyles: { 0: { cellWidth: 12 }, 4: { cellWidth: 22 } },
    didDrawPage: d => {
      doc.setFontSize(8); doc.setTextColor(122, 98, 92);
      doc.text('Halaman ' + d.pageNumber, lebar - 14, doc.internal.pageSize.getHeight() - 8, { align: 'right' });
    }
  });
  doc.save('laporan-absensi-' + new Date().toISOString().slice(0, 10) + '.pdf');
  toast('PDF berhasil dibuat.');
});

/* ---------- Mulai ---------- */
(async function init() {
  $('tanggalHariIni').textContent = new Date().toLocaleDateString('id-ID', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
  await muatDatabase();
  render();
})();
