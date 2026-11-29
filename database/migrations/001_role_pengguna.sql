-- Role pengguna untuk otorisasi (admin vs pengunjung).
-- Aman untuk data lama: semua akun yang sudah ada otomatis menjadi 'pengunjung'.
-- Admin pertama dibuat dengan: npm run seed:admin
ALTER TABLE `users`
  ADD COLUMN IF NOT EXISTS `role` ENUM('pengunjung','admin') NOT NULL DEFAULT 'pengunjung' AFTER `kata_sandi`;

CREATE INDEX IF NOT EXISTS `idx_users_role` ON `users` (`role`);
CREATE INDEX IF NOT EXISTS `idx_users_nomor_telepon` ON `users` (`nomor_telepon`);
