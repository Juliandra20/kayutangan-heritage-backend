-- Token Firebase Cloud Messaging per perangkat pengguna.
CREATE TABLE IF NOT EXISTS `perangkat_fcm` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `user_id` int(11) NOT NULL,
  `token` varchar(255) NOT NULL,
  `platform` enum('android','ios','web') NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_perangkat_token` (`token`),
  KEY `idx_perangkat_user` (`user_id`),
  CONSTRAINT `perangkat_fcm_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
