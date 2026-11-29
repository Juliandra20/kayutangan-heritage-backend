-- Titik-titik rute berkoordinat (diatur admin lewat peta draggable di web).
-- Rute sudah memiliki kategori_id, sehingga titik rute dapat difilter per
-- kategori lewat JOIN. Migrasi ini HANYA menambah tabel baru: tabel rute,
-- rute_tempat, dan data lama tidak diubah.
CREATE TABLE IF NOT EXISTS `titik_rute` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `rute_id` int(11) NOT NULL,
  `nama_titik` varchar(100) NOT NULL,
  `keterangan` varchar(500) DEFAULT NULL,
  `latitude` decimal(10,8) NOT NULL,
  `longitude` decimal(11,8) NOT NULL,
  `urutan` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_titik_rute_rute_urutan` (`rute_id`, `urutan`),
  CONSTRAINT `titik_rute_rute_fk` FOREIGN KEY (`rute_id`) REFERENCES `rute` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
