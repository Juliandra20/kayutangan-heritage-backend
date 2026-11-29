-- Baseline schema database `kayutangan_heritage` (diambil dari kondisi database
-- sebelum Phase 3, MariaDB 10.4). Dipakai untuk membuat database baru / test.
-- Perubahan berikutnya ada di database/migrations/*.sql (jalankan: npm run migrate).

CREATE TABLE IF NOT EXISTS `users` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nama_lengkap` varchar(100) NOT NULL,
  `email` varchar(100) NOT NULL,
  `nomor_telepon` varchar(20) NOT NULL,
  `kata_sandi` varchar(255) NOT NULL,
  `tanggal_lahir` date DEFAULT NULL,
  `domisili` varchar(100) DEFAULT NULL,
  `foto_profil` varchar(255) DEFAULT NULL,
  `status_akun` enum('Aktif','Nonaktif') DEFAULT 'Aktif',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `kategori_tempat` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nama_kategori` varchar(50) NOT NULL,
  `icon_kategori` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `tempat_wisata` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `kategori_id` int(11) DEFAULT NULL,
  `nama_tempat` varchar(100) NOT NULL,
  `deskripsi` text NOT NULL,
  `jam_operasional` varchar(255) DEFAULT NULL,
  `latitude` decimal(10,8) DEFAULT NULL,
  `longitude` decimal(11,8) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `kategori_id` (`kategori_id`),
  CONSTRAINT `tempat_wisata_ibfk_1` FOREIGN KEY (`kategori_id`) REFERENCES `kategori_tempat` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `foto_tempat` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tempat_id` int(11) DEFAULT NULL,
  `url_foto` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `tempat_id` (`tempat_id`),
  CONSTRAINT `foto_tempat_ibfk_1` FOREIGN KEY (`tempat_id`) REFERENCES `tempat_wisata` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `tiket` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `user_id` int(11) DEFAULT NULL,
  `kode_tiket` varchar(50) NOT NULL,
  `nama_pengunjung` varchar(100) NOT NULL,
  `tanggal_kunjungan` date NOT NULL,
  `waktu_kunjungan` time NOT NULL,
  `kategori_pengunjung` enum('Lokal','Turis') NOT NULL,
  `jumlah_tiket` int(11) DEFAULT 1,
  `total_harga` decimal(10,2) NOT NULL,
  `status_pembayaran` enum('Menunggu','Menunggu Verifikasi Admin','Berhasil','Batal') DEFAULT 'Menunggu',
  `status_tiket` enum('Belum Aktif','Aktif','Sudah Dipakai','Kadaluarsa') DEFAULT 'Belum Aktif',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `kode_tiket` (`kode_tiket`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `tiket_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `ulasan` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tempat_id` int(11) DEFAULT NULL,
  `user_id` int(11) DEFAULT NULL,
  `rating` int(11) DEFAULT NULL CHECK (`rating` >= 1 and `rating` <= 5),
  `komentar` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `tempat_id` (`tempat_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `ulasan_ibfk_1` FOREIGN KEY (`tempat_id`) REFERENCES `tempat_wisata` (`id`) ON DELETE CASCADE,
  CONSTRAINT `ulasan_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `ai_prompt_templates` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `pertanyaan` varchar(255) NOT NULL,
  `jawaban_saran` text NOT NULL,
  `target_tempat_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
