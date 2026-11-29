-- Jam operasional terjadwal, galeri foto tempat berurutan, dan foto ulasan.
-- Hanya MENAMBAH tabel/kolom (idempoten). Data lama tidak diubah/dihapus:
-- kolom teks `tempat_wisata.jam_operasional` tetap ada sebagai catatan/fallback.

-- Jadwal mingguan: satu baris per hari (1 = Senin ... 7 = Minggu, ISO-8601).
-- jam_tutup < jam_buka berarti tutup melewati tengah malam (mis. 18:00-02:00).
CREATE TABLE IF NOT EXISTS `jam_operasional_tempat` (
  `tempat_id` int(11) NOT NULL,
  `hari` tinyint(1) NOT NULL,
  `tutup` tinyint(1) NOT NULL DEFAULT 0,
  `buka_24_jam` tinyint(1) NOT NULL DEFAULT 0,
  `jam_buka` time DEFAULT NULL,
  `jam_tutup` time DEFAULT NULL,
  PRIMARY KEY (`tempat_id`, `hari`),
  CONSTRAINT `jam_operasional_tempat_fk` FOREIGN KEY (`tempat_id`) REFERENCES `tempat_wisata` (`id`) ON DELETE CASCADE,
  CONSTRAINT `jam_operasional_hari_chk` CHECK (`hari` BETWEEN 1 AND 7)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Jadwal khusus per tanggal (libur nasional, event) mengalahkan jadwal mingguan.
CREATE TABLE IF NOT EXISTS `jadwal_khusus_tempat` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tempat_id` int(11) NOT NULL,
  `tanggal` date NOT NULL,
  `tutup` tinyint(1) NOT NULL DEFAULT 0,
  `buka_24_jam` tinyint(1) NOT NULL DEFAULT 0,
  `jam_buka` time DEFAULT NULL,
  `jam_tutup` time DEFAULT NULL,
  `keterangan` varchar(150) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_jadwal_khusus_tanggal` (`tempat_id`, `tanggal`),
  CONSTRAINT `jadwal_khusus_tempat_fk` FOREIGN KEY (`tempat_id`) REFERENCES `tempat_wisata` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Galeri: urutan tampil + penanda foto utama (thumbnail).
ALTER TABLE `foto_tempat`
  ADD COLUMN IF NOT EXISTS `urutan` int(11) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS `is_utama` tinyint(1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS `created_at` timestamp NOT NULL DEFAULT current_timestamp();

-- Foto lama: urutan mengikuti id; foto pertama tiap tempat menjadi foto utama.
UPDATE `foto_tempat` SET `urutan` = `id` WHERE `urutan` = 0;
UPDATE `foto_tempat` f
  JOIN (SELECT `tempat_id`, MIN(`id`) AS `pertama` FROM `foto_tempat` GROUP BY `tempat_id`) p
    ON p.`tempat_id` = f.`tempat_id` AND p.`pertama` = f.`id`
   SET f.`is_utama` = 1
 WHERE NOT EXISTS (SELECT 1 FROM (SELECT `tempat_id` FROM `foto_tempat` WHERE `is_utama` = 1) u WHERE u.`tempat_id` = f.`tempat_id`);

CREATE INDEX IF NOT EXISTS `idx_foto_tempat_urutan` ON `foto_tempat` (`tempat_id`, `urutan`);

-- Foto lampiran ulasan (file disimpan di storage; DB hanya menyimpan referensi).
CREATE TABLE IF NOT EXISTS `foto_ulasan` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `ulasan_id` int(11) NOT NULL,
  `url_foto` varchar(255) NOT NULL,
  `urutan` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_foto_ulasan_ulasan` (`ulasan_id`, `urutan`),
  CONSTRAINT `foto_ulasan_ulasan_fk` FOREIGN KEY (`ulasan_id`) REFERENCES `ulasan` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Ulasan yang diedit pemiliknya.
ALTER TABLE `ulasan`
  ADD COLUMN IF NOT EXISTS `updated_at` timestamp NULL DEFAULT NULL;
