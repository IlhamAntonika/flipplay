-- Konfigurasi database untuk FlipPlay di Laragon MySQL 8.
-- Jalankan sebagai root:
--   C:\laragon\bin\mysql\mysql-8.0.30-winx64\bin\mysql.exe -u root < database\setup_laragon.sql

CREATE DATABASE IF NOT EXISTS `demomodul5`
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Database terpisah untuk phpunit.
CREATE DATABASE IF NOT EXISTS `demomodul5_test`
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- User root Laragon sudah memiliki akses penuh, jadi tidak perlu user/grant tambahan.
