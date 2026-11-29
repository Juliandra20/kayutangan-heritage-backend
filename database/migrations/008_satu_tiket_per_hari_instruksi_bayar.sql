-- 1 pengguna = 1 tiket = 1 tanggal kunjungan, dan instruksi pembayaran
-- (QRIS / nomor Virtual Account) yang ditampilkan langsung di aplikasi.
-- Tidak ada data yang dihapus.

-- 1. Kunci harian pesanan aktif: "<user_id>:<tanggal_kunjungan>".
--    Terisi selama pesanan MENUNGGU_PEMBAYARAN / GAGAL (masih bisa dibayar) /
--    DIBAYAR, dikosongkan (NULL) saat KEDALUWARSA / DIBATALKAN. UNIQUE ->
--    dua request pembelian bersamaan untuk tanggal yang sama tidak bisa
--    sama-sama berhasil (database yang menolak, bukan hanya aplikasi).
--    NULL boleh berulang, jadi pesanan yang sudah tidak aktif tidak menghalangi.
ALTER TABLE `pesanan`
  ADD COLUMN IF NOT EXISTS `kunci_harian` VARCHAR(40) NULL DEFAULT NULL AFTER `status`;

-- Isi untuk pesanan aktif yang sudah ada. Bila satu pengguna sudah memiliki
-- lebih dari satu pesanan aktif di tanggal yang sama (data sebelum aturan
-- ini), hanya pesanan terbaru yang diberi kunci; pesanan lama tetap utuh.
UPDATE `pesanan` p
  JOIN (
    SELECT MAX(id) AS id
      FROM `pesanan`
     WHERE `user_id` IS NOT NULL
       AND `status` IN ('MENUNGGU_PEMBAYARAN', 'GAGAL', 'DIBAYAR')
     GROUP BY `user_id`, `tanggal_kunjungan`
  ) terbaru ON terbaru.id = p.id
   SET p.`kunci_harian` = CONCAT(p.`user_id`, ':', DATE_FORMAT(p.`tanggal_kunjungan`, '%Y-%m-%d'))
 WHERE p.`kunci_harian` IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS `uq_pesanan_kunci_harian` ON `pesanan` (`kunci_harian`);
CREATE INDEX IF NOT EXISTS `idx_pesanan_user_tanggal` ON `pesanan` (`user_id`, `tanggal_kunjungan`);

-- 2. Instruksi pembayaran dari gateway (JSON): QR string & URL gambar QRIS,
--    atau bank + nomor Virtual Account. Bukan data rahasia.
ALTER TABLE `pembayaran`
  ADD COLUMN IF NOT EXISTS `instruksi` TEXT NULL DEFAULT NULL AFTER `payment_url`;
