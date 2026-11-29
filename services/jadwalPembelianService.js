// Jam pembelian tiket (WIB, waktu server):
//   Senin–Jumat 07.00–19.30, Sabtu–Minggu 07.00–22.00.
// Pembelian (membuat pesanan & memulai pembayaran) hanya bisa di dalam
// rentang itu. Batas jam pembelian TIDAK memengaruhi masa berlaku tiket yang
// sudah dibayar (tiket berlaku sepanjang tanggal kunjungannya).
const waktu = require('../utils/waktu');

const JADWAL = {
  weekday: { buka: '07:00', tutup: '19:30' },
  weekend: { buka: '07:00', tutup: '22:00' },
};

const keDetik = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 3600 + m * 60;
};

function jadwalHari(hariKe) {
  return hariKe === 0 || hariKe === 6 ? JADWAL.weekend : JADWAL.weekday;
}

/**
 * Status pembelian saat ini. Batas akhir inklusif sampai detik ke-0
 * (19.30.00 masih boleh, 19.30.01 sudah tutup).
 */
function status(date = waktu.now()) {
  const b = waktu.bagianWib(date);
  const jadwal = jadwalHari(b.hariKe);
  const detik = b.jam * 3600 + b.menit * 60 + b.detik;
  const sebelumBuka = detik < keDetik(jadwal.buka);
  const sesudahTutup = detik > keDetik(jadwal.tutup);
  const buka = !sebelumBuka && !sesudahTutup;

  let pesan = `Pembelian dibuka sampai ${jadwal.tutup.replace(':', '.')} WIB.`;
  let dibukaLagi = null;
  if (sebelumBuka) {
    dibukaLagi = waktu.instantWib(b.tanggal, jadwal.buka);
    pesan = `Pembelian tiket belum dibuka. Dibuka pukul ${jadwal.buka.replace(':', '.')} WIB.`;
  } else if (sesudahTutup) {
    const besok = waktu.tambahHari(b.tanggal, 1);
    const jadwalBesok = jadwalHari((b.hariKe + 1) % 7);
    dibukaLagi = waktu.instantWib(besok, jadwalBesok.buka);
    pesan = `Waktu pembelian tiket hari ini sudah berakhir (${jadwal.tutup.replace(':', '.')} WIB). Pembelian dibuka kembali besok pukul ${jadwalBesok.buka.replace(':', '.')} WIB.`;
  }

  return {
    buka,
    zona_waktu: waktu.ZONA,
    waktu_server: date.toISOString(),
    tanggal_hari_ini: b.tanggal,
    hari: b.namaHari,
    jam_server: b.jamTeks,
    jam_buka: jadwal.buka,
    jam_tutup: jadwal.tutup,
    dibuka_lagi_pada: dibukaLagi ? dibukaLagi.toISOString() : null,
    // Default tanggal kunjungan: hari ini, atau besok bila pembelian hari ini sudah tutup.
    tanggal_default: sesudahTutup ? waktu.tambahHari(b.tanggal, 1) : b.tanggal,
    pesan,
    jadwal: {
      senin_jumat: { ...JADWAL.weekday },
      sabtu_minggu: { ...JADWAL.weekend },
    },
  };
}

module.exports = { status, JADWAL };
