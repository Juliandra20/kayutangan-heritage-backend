-- Rute wisata (menu "Kelola Rute" di web). Titik awal disimpan sebagai
-- koordinat (form web: "Pilih lokasi di peta"); daftar tempat berurutan di
-- tabel rute_tempat.
CREATE TABLE IF NOT EXISTS `rute` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nama_rute` varchar(100) NOT NULL,
  `kategori_id` int(11) DEFAULT NULL,
  `deskripsi` text DEFAULT NULL,
  `gambar` varchar(255) DEFAULT NULL,
  `latitude` decimal(10,8) DEFAULT NULL,
  `longitude` decimal(11,8) DEFAULT NULL,
  `status` enum('Aktif','Nonaktif') NOT NULL DEFAULT 'Aktif',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_rute_kategori` (`kategori_id`),
  CONSTRAINT `rute_kategori_fk` FOREIGN KEY (`kategori_id`) REFERENCES `kategori_tempat` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `rute_tempat` (
  `rute_id` int(11) NOT NULL,
  `tempat_id` int(11) NOT NULL,
  `urutan` int(11) NOT NULL,
  PRIMARY KEY (`rute_id`, `tempat_id`),
  UNIQUE KEY `uniq_rute_urutan` (`rute_id`, `urutan`),
  KEY `idx_rute_tempat_tempat` (`tempat_id`),
  CONSTRAINT `rute_tempat_rute_fk` FOREIGN KEY (`rute_id`) REFERENCES `rute` (`id`) ON DELETE CASCADE,
  CONSTRAINT `rute_tempat_tempat_fk` FOREIGN KEY (`tempat_id`) REFERENCES `tempat_wisata` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
