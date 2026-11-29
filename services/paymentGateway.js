// Pemilih payment gateway (satu alur pembayaran, penyedia bisa diganti lewat
// PAYMENT_PROVIDER). Antarmuka yang dipakai pesananService:
//   NAMA, isConfigured(), daftarMetode(), buatPembayaran(...), cekStatus(invoice)
// cekStatus mengembalikan { status: SUCCESS|PENDING|FAILED|EXPIRED, amount, kanal, referensi, tanggal }.
const { env } = require('../config/env');
const midtransClient = require('./midtransClient');
const dokuClient = require('./dokuClient');

const PROVIDER = { midtrans: midtransClient, doku: dokuClient };
const KODE_PROVIDER = { midtrans: 'MIDTRANS', doku: 'DOKU' };

/** Modul gateway yang aktif saat ini. */
const aktif = () => PROVIDER[env.paymentProvider] || midtransClient;
const kodeAktif = () => KODE_PROVIDER[env.paymentProvider] || 'MIDTRANS';

/** Modul gateway untuk baris pembayaran tertentu (provider yang membuatnya). */
const untuk = (kodeProvider) => (String(kodeProvider).toUpperCase() === 'DOKU' ? dokuClient : midtransClient);

/** Label metode yang mudah dibaca (kode Midtrans huruf kecil, DOKU huruf besar). */
function labelMetode(kode) {
  if (!kode) return null;
  return midtransClient.labelMetode(kode) || dokuClient.labelMetode(kode) || kode;
}

module.exports = { aktif, kodeAktif, untuk, labelMetode };
