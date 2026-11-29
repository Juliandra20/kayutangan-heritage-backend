-- Jejak verifikasi pembayaran oleh admin + waktu konfirmasi & pemakaian tiket.
-- Semua kolom baru nullable sehingga data lama tidak terpengaruh.
ALTER TABLE `tiket`
  ADD COLUMN IF NOT EXISTS `dikonfirmasi_pada` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `diverifikasi_oleh` INT(11) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `diverifikasi_pada` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `dipakai_pada` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `catatan_admin` VARCHAR(255) NULL DEFAULT NULL;

ALTER TABLE `tiket`
  ADD CONSTRAINT `tiket_diverifikasi_oleh_fk`
  FOREIGN KEY IF NOT EXISTS (`diverifikasi_oleh`) REFERENCES `users` (`id`) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS `idx_tiket_status_created` ON `tiket` (`status_pembayaran`, `created_at`);
CREATE INDEX IF NOT EXISTS `idx_tiket_tanggal_kunjungan` ON `tiket` (`tanggal_kunjungan`);

-- Kelola Kategori (web) menyimpan deskripsi.
ALTER TABLE `kategori_tempat`
  ADD COLUMN IF NOT EXISTS `deskripsi` TEXT NULL DEFAULT NULL;

-- Kelola Tempat (web) memiliki status Aktif/Nonaktif. Tempat lama = Aktif.
ALTER TABLE `tempat_wisata`
  ADD COLUMN IF NOT EXISTS `status` ENUM('Aktif','Nonaktif') NOT NULL DEFAULT 'Aktif';
