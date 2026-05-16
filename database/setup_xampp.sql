-- ================================================================
-- PAKISTAN ELECTION MANAGEMENT SYSTEM
-- Complete Database Setup — Run this ONCE in phpMyAdmin
-- Copy ALL of this, paste in phpMyAdmin SQL tab, click GO
-- ================================================================

SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET time_zone = "+05:00";

-- Step 1: Create Database
DROP DATABASE IF EXISTS pakistan_ems;
CREATE DATABASE pakistan_ems
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE pakistan_ems;

-- ================================================================
-- TABLE 1: provinces
-- ================================================================
CREATE TABLE provinces (
  id      TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name    VARCHAR(100) NOT NULL,
  name_ur VARCHAR(100),
  code    VARCHAR(10)  NOT NULL UNIQUE,
  capital VARCHAR(100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 2: constituencies
-- ================================================================
CREATE TABLE constituencies (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(200) NOT NULL,
  name_ur       VARCHAR(200),
  code          VARCHAR(20)  NOT NULL UNIQUE,
  province      VARCHAR(50)  NOT NULL,
  assembly_type ENUM('NATIONAL','PUNJAB','SINDH','KPK','BALOCHISTAN','AJK','GB') NOT NULL,
  total_seats   INT          NOT NULL DEFAULT 1,
  area_sq_km    DECIMAL(10,2),
  description   TEXT,
  is_active     TINYINT(1)  NOT NULL DEFAULT 1,
  created_at    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_province      (province),
  INDEX idx_assembly_type (assembly_type),
  INDEX idx_code          (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 3: polling_stations
-- ================================================================
CREATE TABLE polling_stations (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name              VARCHAR(200) NOT NULL,
  name_ur           VARCHAR(200),
  code              VARCHAR(20)  NOT NULL UNIQUE,
  constituency_id   INT UNSIGNED NOT NULL,
  address           TEXT         NOT NULL,
  district          VARCHAR(100),
  latitude          DECIMAL(10,8),
  longitude         DECIMAL(11,8),
  capacity          INT,
  presiding_officer VARCHAR(150),
  gender_category   ENUM('MALE','FEMALE','COMBINED') DEFAULT 'COMBINED',
  is_active         TINYINT(1)  NOT NULL DEFAULT 1,
  created_at        DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (constituency_id) REFERENCES constituencies(id) ON DELETE CASCADE,
  INDEX idx_constituency (constituency_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 4: political_parties
-- ================================================================
CREATE TABLE political_parties (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name            VARCHAR(200) NOT NULL,
  name_ur         VARCHAR(200),
  abbreviation    VARCHAR(20)  NOT NULL UNIQUE,
  founded_date    DATE,
  chairman        VARCHAR(150),
  chairman_ur     VARCHAR(150),
  color           VARCHAR(10),
  ecp_reg_number  VARCHAR(50)  UNIQUE,
  ideology        TEXT,
  logo_url        VARCHAR(500),
  website         VARCHAR(300),
  status          ENUM('ACTIVE','SUSPENDED','DE_REGISTERED') DEFAULT 'ACTIVE',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_abbreviation (abbreviation),
  INDEX idx_status       (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 5: users
-- ================================================================
CREATE TABLE users (
  id                      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name                    VARCHAR(150)  NOT NULL,
  name_ur                 VARCHAR(150),
  email                   VARCHAR(200)  NOT NULL UNIQUE,
  password                VARCHAR(255)  NOT NULL,
  cnic                    VARCHAR(15)   NOT NULL UNIQUE COMMENT 'Format: 00000-0000000-0',
  phone                   VARCHAR(20),
  date_of_birth           DATE          NOT NULL,
  gender                  ENUM('MALE','FEMALE','OTHER') NOT NULL,
  address                 TEXT,
  province                ENUM('Punjab','Sindh','KPK','Balochistan','Islamabad','FATA','AJK','GB') NOT NULL,
  city                    VARCHAR(100),
  role                    ENUM('ADMIN','VOTER','CANDIDATE','RETURNING_OFFICER','OBSERVER','PARTY_REPRESENTATIVE') NOT NULL DEFAULT 'VOTER',
  status                  ENUM('PENDING_VERIFICATION','ACTIVE','SUSPENDED','INACTIVE') NOT NULL DEFAULT 'PENDING_VERIFICATION',
  voter_id                VARCHAR(50)   UNIQUE,
  constituency_id         INT UNSIGNED,
  polling_station_id      INT UNSIGNED,
  nadra_verified          TINYINT(1)   NOT NULL DEFAULT 0,
  nadra_verified_at       DATETIME,
  email_verified          TINYINT(1)   NOT NULL DEFAULT 0,
  email_verify_token      VARCHAR(100),
  two_factor_enabled      TINYINT(1)   NOT NULL DEFAULT 0,
  totp_secret             VARCHAR(100),
  failed_login_attempts   INT          NOT NULL DEFAULT 0,
  account_locked_until    DATETIME,
  last_login              DATETIME,
  password_reset_token    VARCHAR(100),
  password_reset_expires  DATETIME,
  password_reset_otp      VARCHAR(255),
  is_overseas             TINYINT(1)   NOT NULL DEFAULT 0,
  overseas_country        VARCHAR(100),
  is_deleted              TINYINT(1)   NOT NULL DEFAULT 0,
  deleted_at              DATETIME,
  created_at              DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at              DATETIME     ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_cnic         (cnic),
  INDEX idx_role         (role),
  INDEX idx_status       (status),
  INDEX idx_province     (province),
  INDEX idx_constituency (constituency_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 6: elections
-- ================================================================
CREATE TABLE elections (
  id                    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title                 VARCHAR(300) NOT NULL,
  title_ur              VARCHAR(300),
  election_type         ENUM('GENERAL','BY_ELECTION','LOCAL_BODY','SENATE','REFERENDUM') NOT NULL,
  election_date         DATE         NOT NULL,
  nomination_start      DATETIME,
  nomination_end        DATETIME,
  campaigning_start     DATETIME,
  campaigning_end       DATETIME,
  voting_start          DATETIME     NOT NULL,
  voting_end            DATETIME     NOT NULL,
  result_announcement   DATETIME,
  results_published_at  DATETIME,
  province              VARCHAR(50),
  description           TEXT,
  description_ur        TEXT,
  status                ENUM('SCHEDULED','NOMINATION_OPEN','CAMPAIGNING','VOTING_OPEN','VOTING_CLOSED','RESULTS_PUBLISHED','CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
  created_by            INT UNSIGNED,
  is_deleted            TINYINT(1)  NOT NULL DEFAULT 0,
  created_at            DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME    ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_status       (status),
  INDEX idx_election_date (election_date),
  INDEX idx_type         (election_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 7: election_constituencies (Links elections to constituencies)
-- ================================================================
CREATE TABLE election_constituencies (
  election_id       INT UNSIGNED NOT NULL,
  constituency_id   INT UNSIGNED NOT NULL,
  PRIMARY KEY (election_id, constituency_id),
  FOREIGN KEY (election_id)     REFERENCES elections(id)     ON DELETE CASCADE,
  FOREIGN KEY (constituency_id) REFERENCES constituencies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ================================================================
-- TABLE 8: election_polling_stations
-- ================================================================
CREATE TABLE election_polling_stations (
  election_id INT UNSIGNED NOT NULL,
  station_id  INT UNSIGNED NOT NULL,
  PRIMARY KEY (election_id, station_id),
  FOREIGN KEY (election_id) REFERENCES elections(id)        ON DELETE CASCADE,
  FOREIGN KEY (station_id)  REFERENCES polling_stations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ================================================================
-- TABLE 9: candidates
-- ================================================================
CREATE TABLE candidates (
  id                          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id                     INT UNSIGNED NOT NULL,
  election_id                 INT UNSIGNED NOT NULL,
  constituency_id             INT UNSIGNED NOT NULL,
  party_id                    INT UNSIGNED,
  name                        VARCHAR(150) NOT NULL,
  name_ur                     VARCHAR(150),
  cnic                        VARCHAR(15)  NOT NULL,
  symbol                      VARCHAR(100),
  symbol_image_url            VARCHAR(500),
  photo_url                   VARCHAR(500),
  education                   VARCHAR(200),
  profession                  VARCHAR(200),
  assets_declared             DECIMAL(15,2),
  manifesto                   LONGTEXT,
  criminal_record_declaration TINYINT(1)  DEFAULT 0,
  tax_filer_declaration       TINYINT(1)  DEFAULT 0,
  nomination_number           VARCHAR(50),
  status                      ENUM('PENDING','APPROVED','REJECTED','DISQUALIFIED','WITHDRAWN') NOT NULL DEFAULT 'PENDING',
  rejection_reason            TEXT,
  documents                   JSON,
  reviewed_by                 INT UNSIGNED,
  reviewed_at                 DATETIME,
  is_deleted                  TINYINT(1)  NOT NULL DEFAULT 0,
  created_at                  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at                  DATETIME    ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id)         REFERENCES users(id)             ON DELETE CASCADE,
  FOREIGN KEY (election_id)     REFERENCES elections(id)         ON DELETE CASCADE,
  FOREIGN KEY (constituency_id) REFERENCES constituencies(id)    ON DELETE CASCADE,
  FOREIGN KEY (party_id)        REFERENCES political_parties(id) ON DELETE SET NULL,
  FOREIGN KEY (reviewed_by)     REFERENCES users(id)             ON DELETE SET NULL,
  UNIQUE KEY uq_candidate (user_id, election_id, constituency_id),
  INDEX idx_election      (election_id),
  INDEX idx_constituency  (constituency_id),
  INDEX idx_party         (party_id),
  INDEX idx_status        (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 10: votes  (Anonymous — no voter-to-ballot link)
-- ================================================================
CREATE TABLE votes (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  election_id         INT UNSIGNED    NOT NULL,
  constituency_id     INT UNSIGNED    NOT NULL,
  candidate_id        INT UNSIGNED    NOT NULL,
  voter_cnic_hash     VARCHAR(64)     NOT NULL COMMENT 'HMAC-SHA256 of CNIC',
  encrypted_ballot    TEXT            NOT NULL COMMENT 'AES-256 encrypted vote',
  receipt_hash        VARCHAR(64)     NOT NULL UNIQUE,
  polling_station_id  INT UNSIGNED,
  voted_at            DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (election_id)        REFERENCES elections(id)        ON DELETE CASCADE,
  FOREIGN KEY (constituency_id)    REFERENCES constituencies(id)   ON DELETE CASCADE,
  FOREIGN KEY (candidate_id)       REFERENCES candidates(id)       ON DELETE CASCADE,
  FOREIGN KEY (polling_station_id) REFERENCES polling_stations(id) ON DELETE SET NULL,
  UNIQUE KEY uq_voter_election (voter_cnic_hash, election_id),
  INDEX idx_election     (election_id),
  INDEX idx_constituency (constituency_id),
  INDEX idx_candidate    (candidate_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 11: vote_tallies  (Aggregated counts for fast results)
-- ================================================================
CREATE TABLE vote_tallies (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  election_id     INT UNSIGNED NOT NULL,
  constituency_id INT UNSIGNED NOT NULL,
  candidate_id    INT UNSIGNED NOT NULL,
  vote_count      BIGINT       NOT NULL DEFAULT 0,
  last_updated    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (election_id)     REFERENCES elections(id)      ON DELETE CASCADE,
  FOREIGN KEY (constituency_id) REFERENCES constituencies(id) ON DELETE CASCADE,
  FOREIGN KEY (candidate_id)    REFERENCES candidates(id)     ON DELETE CASCADE,
  UNIQUE KEY uq_tally (election_id, constituency_id, candidate_id),
  INDEX idx_election     (election_id),
  INDEX idx_constituency (constituency_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 12: voter_vote_status  (Prevents double voting)
-- ================================================================
CREATE TABLE voter_vote_status (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED NOT NULL,
  election_id   INT UNSIGNED NOT NULL,
  voted_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  receipt_hash  VARCHAR(64)  NOT NULL,
  FOREIGN KEY (user_id)     REFERENCES users(id)     ON DELETE CASCADE,
  FOREIGN KEY (election_id) REFERENCES elections(id) ON DELETE CASCADE,
  UNIQUE KEY uq_voter_election (user_id, election_id),
  INDEX idx_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 13: complaints
-- ================================================================
CREATE TABLE complaints (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tracking_id     VARCHAR(30)  NOT NULL UNIQUE,
  filed_by        INT UNSIGNED NOT NULL,
  election_id     INT UNSIGNED,
  constituency_id INT UNSIGNED,
  against_user_id INT UNSIGNED,
  category        ENUM('RIGGING','HARASSMENT','FAKE_VOTES','PROCEDURAL',
                       'CANDIDATE_CONDUCT','POLLING_STATION','MEDIA','OTHER') NOT NULL,
  subject         VARCHAR(300) NOT NULL,
  description     TEXT         NOT NULL,
  description_ur  TEXT,
  documents       JSON,
  status          ENUM('PENDING','UNDER_REVIEW','RESOLVED','DISMISSED','ESCALATED') NOT NULL DEFAULT 'PENDING',
  resolution      TEXT,
  assigned_to     INT UNSIGNED,
  resolved_by     INT UNSIGNED,
  resolved_at     DATETIME,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (filed_by)        REFERENCES users(id)         ON DELETE CASCADE,
  FOREIGN KEY (election_id)     REFERENCES elections(id)     ON DELETE SET NULL,
  FOREIGN KEY (constituency_id) REFERENCES constituencies(id) ON DELETE SET NULL,
  FOREIGN KEY (against_user_id) REFERENCES users(id)         ON DELETE SET NULL,
  FOREIGN KEY (assigned_to)     REFERENCES users(id)         ON DELETE SET NULL,
  FOREIGN KEY (resolved_by)     REFERENCES users(id)         ON DELETE SET NULL,
  INDEX idx_tracking_id (tracking_id),
  INDEX idx_status      (status),
  INDEX idx_election    (election_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 14: election_forms  (Form-45, Form-47 uploads)
-- ================================================================
CREATE TABLE election_forms (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  election_id     INT UNSIGNED NOT NULL,
  constituency_id INT UNSIGNED NOT NULL,
  form_type       ENUM('FORM_45','FORM_47','FORM_14','FORM_33','OTHER') NOT NULL,
  file_url        VARCHAR(500) NOT NULL,
  uploaded_by     INT UNSIGNED NOT NULL,
  remarks         TEXT,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (election_id)     REFERENCES elections(id)      ON DELETE CASCADE,
  FOREIGN KEY (constituency_id) REFERENCES constituencies(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by)     REFERENCES users(id)          ON DELETE CASCADE,
  INDEX idx_election  (election_id),
  INDEX idx_form_type (form_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 15: notifications
-- ================================================================
CREATE TABLE notifications (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED,
  broadcast   TINYINT(1)   NOT NULL DEFAULT 0,
  type        ENUM('INFO','WARNING','ELECTION','RESULT','COMPLAINT','SYSTEM') NOT NULL DEFAULT 'INFO',
  title       VARCHAR(300) NOT NULL,
  title_ur    VARCHAR(300),
  message     TEXT         NOT NULL,
  message_ur  TEXT,
  link        VARCHAR(500),
  is_read     TINYINT(1)  NOT NULL DEFAULT 0,
  read_at     DATETIME,
  created_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_id   (user_id),
  INDEX idx_is_read   (is_read),
  INDEX idx_broadcast (broadcast)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 16: audit_logs  (Every API request logged)
-- ================================================================
CREATE TABLE audit_logs (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED,
  ip_address    VARCHAR(45),
  method        VARCHAR(10),
  endpoint      VARCHAR(500),
  status_code   SMALLINT,
  user_agent    TEXT,
  duration_ms   INT,
  request_body  JSON,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id    (user_id),
  INDEX idx_ip         (ip_address),
  INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- TABLE 17: audit_events  (Business events: VOTE_CAST, LOGIN, etc.)
-- ================================================================
CREATE TABLE audit_events (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED,
  action      VARCHAR(100) NOT NULL,
  entity_type VARCHAR(100) NOT NULL,
  entity_id   VARCHAR(100),
  details     JSON,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id     (user_id),
  INDEX idx_action      (action),
  INDEX idx_entity_type (entity_type),
  INDEX idx_created_at  (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ================================================================
-- ADD FOREIGN KEYS TO USERS (after all tables created)
-- ================================================================
ALTER TABLE users
  ADD CONSTRAINT fk_users_constituency
    FOREIGN KEY (constituency_id)   REFERENCES constituencies(id)    ON DELETE SET NULL,
  ADD CONSTRAINT fk_users_polling
    FOREIGN KEY (polling_station_id) REFERENCES polling_stations(id) ON DELETE SET NULL;

SET FOREIGN_KEY_CHECKS = 1;

-- ================================================================
-- SEED DATA: Provinces
-- ================================================================
INSERT INTO provinces (name, name_ur, code, capital) VALUES
  ('Punjab',      'پنجاب',          'PB', 'Lahore'),
  ('Sindh',       'سندھ',           'SD', 'Karachi'),
  ('KPK',         'خیبر پختونخوا',  'KP', 'Peshawar'),
  ('Balochistan', 'بلوچستان',       'BL', 'Quetta'),
  ('Islamabad',   'اسلام آباد',     'IB', 'Islamabad'),
  ('AJK',         'آزاد کشمیر',    'AK', 'Muzaffarabad'),
  ('GB',          'گلگت بلتستان',   'GB', 'Gilgit');

-- ================================================================
-- SEED DATA: Political Parties
-- ================================================================
INSERT INTO political_parties
  (name, name_ur, abbreviation, color, ecp_reg_number, founded_date, chairman, status)
VALUES
  ('Pakistan Tehreek-e-Insaf',   'پاکستان تحریک انصاف',  'PTI',  '#E94C3D', 'ECP-PTI-001',  '1996-04-25', 'Imran Khan',              'ACTIVE'),
  ('Pakistan Muslim League (N)', 'پاکستان مسلم لیگ ن',   'PMLN', '#006400', 'ECP-PMLN-002', '1988-11-01', 'Nawaz Sharif',            'ACTIVE'),
  ('Pakistan Peoples Party',     'پاکستان پیپلز پارٹی',  'PPP',  '#A52A2A', 'ECP-PPP-003',  '1967-11-30', 'Bilawal Bhutto Zardari',  'ACTIVE'),
  ('Muttahida Qaumi Movement',   'متحدہ قومی موومنٹ',    'MQM',  '#008080', 'ECP-MQM-004',  '1984-03-18', 'Khalid Maqbool Siddiqui', 'ACTIVE'),
  ('Jamiat Ulema-e-Islam (F)',   'جمعیت علماء اسلام',    'JUI',  '#2E8B57', 'ECP-JUI-005',  '1945-01-01', 'Fazlur Rehman',           'ACTIVE'),
  ('Awami National Party',       'عوامی نیشنل پارٹی',    'ANP',  '#DC143C', 'ECP-ANP-006',  '1986-07-26', 'Asfandyar Wali Khan',     'ACTIVE'),
  ('Independent',                'آزاد',                  'IND',  '#808080', 'ECP-IND-000',  '1947-08-14', 'N/A',                     'ACTIVE');

-- ================================================================
-- SEED DATA: Sample Constituencies
-- ================================================================
INSERT INTO constituencies (name, name_ur, code, province, assembly_type) VALUES
  ('Islamabad-I',         'اسلام آباد-اول',     'NA-53',  'Islamabad', 'NATIONAL'),
  ('Islamabad-II',        'اسلام آباد-دوم',     'NA-54',  'Islamabad', 'NATIONAL'),
  ('Lahore-I',            'لاہور-اول',          'NA-118', 'Punjab',    'NATIONAL'),
  ('Lahore-II',           'لاہور-دوم',          'NA-119', 'Punjab',    'NATIONAL'),
  ('Karachi Central-I',   'کراچی سینٹرل-اول',   'NA-236', 'Sindh',     'NATIONAL'),
  ('Peshawar-I',          'پشاور-اول',          'NA-7',   'KPK',       'NATIONAL'),
  ('Quetta-I',            'کوئٹہ-اول',          'NA-260', 'Balochistan','NATIONAL'),
  ('Turbat',              'تربت',               'NA-266', 'Balochistan','NATIONAL');

-- ================================================================
-- SEED DATA: Sample Polling Stations
-- ================================================================
INSERT INTO polling_stations (name, code, constituency_id, address, district, gender_category) VALUES
  ('Govt Boys High School Model Town', 'PS-ISL-001', 1, 'Model Town, Islamabad', 'Islamabad', 'MALE'),
  ('Govt Girls High School F-8',       'PS-ISL-002', 1, 'F-8 Markaz, Islamabad', 'Islamabad', 'FEMALE'),
  ('Govt Comprehensive High School',   'PS-ISL-003', 2, 'G-10/1, Islamabad',     'Islamabad', 'COMBINED'),
  ('Punjab Public School Lahore',      'PS-LHR-001', 3, 'Gulberg III, Lahore',   'Lahore',    'MALE'),
  ('Govt Girls College Lahore',        'PS-LHR-002', 4, 'Model Town, Lahore',    'Lahore',    'FEMALE');

-- ================================================================
-- SEED DATA: Sample Election (General 2024)
-- ================================================================
INSERT INTO elections
  (title, title_ur, election_type, election_date, voting_start, voting_end, status)
VALUES
  ('General Elections 2024',
   'عام انتخابات 2024',
   'GENERAL',
   '2024-02-08',
   '2024-02-08 08:00:00',
   '2024-02-08 17:00:00',
   'RESULTS_PUBLISHED');

-- ================================================================
-- SEED DATA: Admin User
-- Password is: Admin@12345
-- bcrypt hash (12 rounds) — DO NOT CHANGE this hash
-- ================================================================
INSERT INTO users (
  name, name_ur, email, password, cnic,
  phone, date_of_birth, gender, province,
  role, status, nadra_verified, email_verified,
  voter_id
) VALUES (
  'ECP Administrator',
  'ای سی پی ایڈمن',
  'admin@ecp.gov.pk',
  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TsuDevjNCDfMOwk0tRWYVKRnkze2',
  '35202-1234567-1',
  '+923001234567',
  '1980-01-01',
  'MALE',
  'Punjab',
  'ADMIN',
  'ACTIVE',
  1,
  1,
  'ECP-ADMIN-001'
);

-- ================================================================
-- SEED DATA: Sample Voter Account
-- Password is: Voter@12345
-- ================================================================
INSERT INTO users (
  name, name_ur, email, password, cnic,
  phone, date_of_birth, gender, province,
  role, status, nadra_verified, email_verified,
  constituency_id, polling_station_id, voter_id
) VALUES (
  'Ali Khan',
  'علی خان',
  'voter@test.com',
  '$2b$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.ucrm3ZZLm',
  '35202-7654321-2',
  '+923001234568',
  '1995-06-15',
  'MALE',
  'Punjab',
  'VOTER',
  'ACTIVE',
  1,
  1,
  3,
  1,
  'ECP-VOTER-001'
);

-- ================================================================
-- VERIFY: Show all tables and row counts
-- ================================================================
SELECT
  TABLE_NAME          AS `Table`,
  TABLE_ROWS          AS `Approx Rows`,
  ROUND(DATA_LENGTH/1024,1) AS `Data KB`
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'pakistan_ems'
ORDER BY TABLE_NAME;

-- ================================================================
-- DONE! Database pakistan_ems is ready.
-- Tables: 17 | Admin: admin@ecp.gov.pk / Admin@12345
-- Voter:  voter@test.com / Voter@12345
-- ================================================================
