-- ============================================================
-- PAKISTAN ELECTION MANAGEMENT SYSTEM - Complete Database Schema
-- Election Commission of Pakistan (ECP)
-- Charset: utf8mb4 (Full Urdu/Unicode support)
-- ============================================================

CREATE DATABASE IF NOT EXISTS pakistan_ems
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE pakistan_ems;

SET FOREIGN_KEY_CHECKS = 0;

-- ─────────────────────────────────────────────────────────────
-- TABLE: users
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id                      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name                    VARCHAR(150)    NOT NULL,
  name_ur                 VARCHAR(150)    CHARACTER SET utf8mb4,
  email                   VARCHAR(200)    NOT NULL UNIQUE,
  password                VARCHAR(255)    NOT NULL,
  cnic                    VARCHAR(15)     NOT NULL UNIQUE COMMENT 'Format: 00000-0000000-0',
  phone                   VARCHAR(20),
  date_of_birth           DATE            NOT NULL,
  gender                  ENUM('MALE','FEMALE','OTHER') NOT NULL,
  address                 TEXT,
  province                ENUM('Punjab','Sindh','KPK','Balochistan','Islamabad','FATA','AJK','GB') NOT NULL,
  city                    VARCHAR(100),
  role                    ENUM('ADMIN','VOTER','CANDIDATE','RETURNING_OFFICER','OBSERVER','PARTY_REPRESENTATIVE') NOT NULL DEFAULT 'VOTER',
  status                  ENUM('PENDING_VERIFICATION','ACTIVE','SUSPENDED','INACTIVE') NOT NULL DEFAULT 'PENDING_VERIFICATION',
  voter_id                VARCHAR(50)     UNIQUE COMMENT 'ECP-generated voter ID',
  constituency_id         INT UNSIGNED,
  polling_station_id      INT UNSIGNED,
  nadra_verified          TINYINT(1)      NOT NULL DEFAULT 0,
  nadra_verified_at       DATETIME,
  email_verified          TINYINT(1)      NOT NULL DEFAULT 0,
  email_verify_token      VARCHAR(100),
  two_factor_enabled      TINYINT(1)      NOT NULL DEFAULT 0,
  totp_secret             VARCHAR(100),
  failed_login_attempts   INT             NOT NULL DEFAULT 0,
  account_locked_until    DATETIME,
  last_login              DATETIME,
  password_changed_at     DATETIME,
  password_reset_token    VARCHAR(100),
  password_reset_expires  DATETIME,
  password_reset_otp      VARCHAR(255),
  is_overseas             TINYINT(1)      NOT NULL DEFAULT 0,
  overseas_country        VARCHAR(100),
  is_deleted              TINYINT(1)      NOT NULL DEFAULT 0,
  deleted_at              DATETIME,
  created_at              DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at              DATETIME        ON UPDATE CURRENT_TIMESTAMP,

  INDEX idx_cnic          (cnic),
  INDEX idx_email         (email),
  INDEX idx_voter_id      (voter_id),
  INDEX idx_role          (role),
  INDEX idx_status        (status),
  INDEX idx_province      (province),
  INDEX idx_constituency  (constituency_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─────────────────────────────────────────────────────────────
-- TABLE: provinces (Reference)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS provinces (
  id      TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name    VARCHAR(100) NOT NULL,
  name_ur VARCHAR(100) CHARACTER SET utf8mb4,
  code    VARCHAR(10)  NOT NULL UNIQUE,
  capital VARCHAR(100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─────────────────────────────────────────────────────────────
-- TABLE: constituencies
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS constituencies (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(200) NOT NULL,
  name_ur       VARCHAR(200) CHARACTER SET utf8mb4,
  code          VARCHAR(20)  NOT NULL UNIQUE COMMENT 'E.g., NA-1, PP-1, PS-1',
  province      VARCHAR(50)  NOT NULL,
  assembly_type ENUM('NATIONAL','PUNJAB','SINDH','KPK','BALOCHISTAN','AJK','GB') NOT NULL,
  total_seats   INT          NOT NULL DEFAULT 1,
  area_sq_km    DECIMAL(10,2),
  description   TEXT,
  boundary_geojson TEXT      COMMENT 'GeoJSON for delimitation',
  is_active     TINYINT(1)  NOT NULL DEFAULT 1,
  created_at    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_province      (province),
  INDEX idx_assembly_type (assembly_type),
  INDEX idx_code          (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─────────────────────────────────────────────────────────────
-- TABLE: polling_stations
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS polling_stations (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name              VARCHAR(200) NOT NULL,
  name_ur           VARCHAR(200) CHARACTER SET utf8mb4,
  code              VARCHAR(20)  NOT NULL UNIQUE,
  constituency_id   INT UNSIGNED NOT NULL,
  address           TEXT         NOT NULL,
  district          VARCHAR(100),
  latitude          DECIMAL(10,8),
  longitude         DECIMAL(11,8),
  capacity          INT          COMMENT 'Max voters',
  presiding_officer VARCHAR(150),
  gender_category   ENUM('MALE','FEMALE','COMBINED') DEFAULT 'COMBINED',
  is_active         TINYINT(1)  NOT NULL DEFAULT 1,
  created_at        DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (constituency_id) REFERENCES constituencies(id) ON DELETE CASCADE,
  INDEX idx_constituency (constituency_id),
  INDEX idx_latitude     (latitude),
  INDEX idx_longitude    (longitude)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─────────────────────────────────────────────────────────────
-- TABLE: political_parties
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS political_parties (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name            VARCHAR(200) NOT NULL,
  name_ur         VARCHAR(200) CHARACTER SET utf8mb4,
  abbreviation    VARCHAR(20)  NOT NULL UNIQUE,
  founded_date    DATE,
  chairman        VARCHAR(150),
  chairman_ur     VARCHAR(150) CHARACTER SET utf8mb4,
  color           VARCHAR(10)  COMMENT 'Hex color code',
  ecp_reg_number  VARCHAR(50)  UNIQUE COMMENT 'ECP Registration Number',
  ideology        TEXT,
  ideology_ur     TEXT         CHARACTER SET utf8mb4,
  logo_url        VARCHAR(500),
  flag_url        VARCHAR(500),
  website         VARCHAR(300),
  status          ENUM('ACTIVE','SUSPENDED','DE_REGISTERED') DEFAULT 'ACTIVE',
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     ON UPDATE CURRENT_TIMESTAMP,

  INDEX idx_abbreviation  (abbreviation),
  INDEX idx_ecp_reg       (ecp_reg_number),
  INDEX idx_status        (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─────────────────────────────────────────────────────────────
-- TABLE: elections
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS elections (
  id                    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title                 VARCHAR(300) NOT NULL,
  title_ur              VARCHAR(300) CHARACTER SET utf8mb4,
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
  description_ur        TEXT         CHARACTER SET utf8mb4,
  status                ENUM('SCHEDULED','NOMINATION_OPEN','CAMPAIGNING','VOTING_OPEN','VOTING_CLOSED','RESULTS_PUBLISHED','CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
  created_by            INT UNSIGNED,
  is_deleted            TINYINT(1)  NOT NULL DEFAULT 0,
  created_at            DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME    ON UPDATE CURRENT_TIMESTAMP,

  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_status        (status),
  INDEX idx_election_date (election_date),
  INDEX idx_type          (election_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─────────────────────────────────────────────────────────────
-- TABLE: election_constituencies (M:M)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS election_constituencies (
  election_id       INT UNSIGNED NOT NULL,
  constituency_id   INT UNSIGNED NOT NULL,
  PRIMARY KEY (election_id, constituency_id),
  FOREIGN KEY (election_id)     REFERENCES elections(id)     ON DELETE CASCADE,
  FOREIGN KEY (constituency_id) REFERENCES constituencies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────────────────────
-- TABLE: election_polling_stations (M:M)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS election_polling_stations (
  election_id   INT UNSIGNED NOT NULL,
  station_id    INT UNSIGNED NOT NULL,
  PRIMARY KEY (election_id, station_id),
  FOREIGN KEY (election_id) REFERENCES elections(id)        ON DELETE CASCADE,
  FOREIGN KEY (station_id)  REFERENCES polling_stations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────────────────────
-- TABLE: candidates
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS candidates (
  id                          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id                     INT UNSIGNED NOT NULL,
  election_id                 INT UNSIGNED NOT NULL,
  constituency_id             INT UNSIGNED NOT NULL,
  party_id                    INT UNSIGNED,
  name                        VARCHAR(150) NOT NULL,
  name_ur                     VARCHAR(150) CHARACTER SET utf8mb4,
  cnic                        VARCHAR(15)  NOT NULL,
  symbol                      VARCHAR(100) COMMENT 'Election symbol name',
  symbol_image_url            VARCHAR(500),
  photo_url                   VARCHAR(500),
  education                   VARCHAR(200),
  profession                  VARCHAR(200),
  assets_declared             DECIMAL(15,2),
  manifesto                   LONGTEXT,
  manifesto_ur                LONGTEXT     CHARACTER SET utf8mb4,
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

  FOREIGN KEY (user_id)         REFERENCES users(id)            ON DELETE CASCADE,
  FOREIGN KEY (election_id)     REFERENCES elections(id)        ON DELETE CASCADE,
  FOREIGN KEY (constituency_id) REFERENCES constituencies(id)   ON DELETE CASCADE,
  FOREIGN KEY (party_id)        REFERENCES political_parties(id) ON DELETE SET NULL,
  FOREIGN KEY (reviewed_by)     REFERENCES users(id)            ON DELETE SET NULL,
  UNIQUE KEY uq_candidate       (user_id, election_id, constituency_id),
  INDEX idx_election            (election_id),
  INDEX idx_constituency        (constituency_id),
  INDEX idx_party               (party_id),
  INDEX idx_status              (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─────────────────────────────────────────────────────────────
-- TABLE: votes (Anonymous Ballot)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS votes (
  id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  election_id         INT UNSIGNED    NOT NULL,
  constituency_id     INT UNSIGNED    NOT NULL,
  candidate_id        INT UNSIGNED    NOT NULL,
  voter_cnic_hash     VARCHAR(64)     NOT NULL COMMENT 'HMAC-SHA256 of CNIC – no direct link to voter',
  encrypted_ballot    TEXT            NOT NULL COMMENT 'AES-256-CBC encrypted vote data',
  receipt_hash        VARCHAR(64)     NOT NULL UNIQUE COMMENT 'Voter receipt for verification',
  polling_station_id  INT UNSIGNED,
  voted_at            DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (election_id)        REFERENCES elections(id)        ON DELETE CASCADE,
  FOREIGN KEY (constituency_id)    REFERENCES constituencies(id)   ON DELETE CASCADE,
  FOREIGN KEY (candidate_id)       REFERENCES candidates(id)       ON DELETE CASCADE,
  FOREIGN KEY (polling_station_id) REFERENCES polling_stations(id) ON DELETE SET NULL,
  UNIQUE KEY uq_voter_election     (voter_cnic_hash, election_id),
  INDEX idx_election               (election_id),
  INDEX idx_constituency           (constituency_id),
  INDEX idx_candidate              (candidate_id),
  INDEX idx_voted_at               (voted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─────────────────────────────────────────────────────────────
-- TABLE: vote_tallies (Aggregated – for fast results)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS vote_tallies (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  election_id     INT UNSIGNED NOT NULL,
  constituency_id INT UNSIGNED NOT NULL,
  candidate_id    INT UNSIGNED NOT NULL,
  vote_count      BIGINT       NOT NULL DEFAULT 0,
  last_updated    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  FOREIGN KEY (election_id)     REFERENCES elections(id)      ON DELETE CASCADE,
  FOREIGN KEY (constituency_id) REFERENCES constituencies(id) ON DELETE CASCADE,
  FOREIGN KEY (candidate_id)    REFERENCES candidates(id)     ON DELETE CASCADE,
  UNIQUE KEY uq_tally           (election_id, constituency_id, candidate_id),
  INDEX idx_election            (election_id),
  INDEX idx_constituency        (constituency_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─────────────────────────────────────────────────────────────
-- TABLE: voter_vote_status (Tracks if voter cast vote)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS voter_vote_status (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED NOT NULL,
  election_id   INT UNSIGNED NOT NULL,
  voted_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  receipt_hash  VARCHAR(64)  NOT NULL,

  FOREIGN KEY (user_id)     REFERENCES users(id)     ON DELETE CASCADE,
  FOREIGN KEY (election_id) REFERENCES elections(id) ON DELETE CASCADE,
  UNIQUE KEY uq_voter_election (user_id, election_id),
  INDEX idx_user_id            (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─────────────────────────────────────────────────────────────
-- TABLE: complaints
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS complaints (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tracking_id     VARCHAR(30)   NOT NULL UNIQUE,
  filed_by        INT UNSIGNED  NOT NULL,
  election_id     INT UNSIGNED,
  constituency_id INT UNSIGNED,
  against_user_id INT UNSIGNED,
  category        ENUM('RIGGING','HARASSMENT','FAKE_VOTES','PROCEDURAL','CANDIDATE_CONDUCT',
                       'POLLING_STATION','MEDIA','OTHER') NOT NULL,
  subject         VARCHAR(300)  NOT NULL,
  description     TEXT          NOT NULL,
  description_ur  TEXT          CHARACTER SET utf8mb4,
  documents       JSON,
  status          ENUM('PENDING','UNDER_REVIEW','RESOLVED','DISMISSED','ESCALATED') NOT NULL DEFAULT 'PENDING',
  resolution      TEXT,
  resolution_ur   TEXT          CHARACTER SET utf8mb4,
  assigned_to     INT UNSIGNED,
  resolved_by     INT UNSIGNED,
  resolved_at     DATETIME,
  created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      ON UPDATE CURRENT_TIMESTAMP,

  FOREIGN KEY (filed_by)        REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (election_id)     REFERENCES elections(id) ON DELETE SET NULL,
  FOREIGN KEY (constituency_id) REFERENCES constituencies(id) ON DELETE SET NULL,
  FOREIGN KEY (against_user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (assigned_to)     REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (resolved_by)     REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_tracking_id         (tracking_id),
  INDEX idx_status              (status),
  INDEX idx_category            (category),
  INDEX idx_election            (election_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─────────────────────────────────────────────────────────────
-- TABLE: election_forms (Form-45 / Form-47)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS election_forms (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  election_id     INT UNSIGNED  NOT NULL,
  constituency_id INT UNSIGNED  NOT NULL,
  form_type       ENUM('FORM_45','FORM_47','FORM_14','FORM_33','OTHER') NOT NULL,
  file_url        VARCHAR(500)  NOT NULL,
  uploaded_by     INT UNSIGNED  NOT NULL,
  remarks         TEXT,
  created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (election_id)     REFERENCES elections(id)      ON DELETE CASCADE,
  FOREIGN KEY (constituency_id) REFERENCES constituencies(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by)     REFERENCES users(id)          ON DELETE CASCADE,
  INDEX idx_election            (election_id),
  INDEX idx_form_type           (form_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─────────────────────────────────────────────────────────────
-- TABLE: notifications
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED,
  broadcast   TINYINT(1)   NOT NULL DEFAULT 0 COMMENT 'Send to all users',
  type        ENUM('INFO','WARNING','ELECTION','RESULT','COMPLAINT','SYSTEM') NOT NULL DEFAULT 'INFO',
  title       VARCHAR(300) NOT NULL,
  title_ur    VARCHAR(300) CHARACTER SET utf8mb4,
  message     TEXT         NOT NULL,
  message_ur  TEXT         CHARACTER SET utf8mb4,
  link        VARCHAR(500),
  is_read     TINYINT(1)  NOT NULL DEFAULT 0,
  read_at     DATETIME,
  created_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_id     (user_id),
  INDEX idx_is_read     (is_read),
  INDEX idx_broadcast   (broadcast)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─────────────────────────────────────────────────────────────
-- TABLE: audit_logs (HTTP Request Log)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_logs (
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

  INDEX idx_user_id     (user_id),
  INDEX idx_ip          (ip_address),
  INDEX idx_created_at  (created_at),
  INDEX idx_status_code (status_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─────────────────────────────────────────────────────────────
-- TABLE: audit_events (Business Logic Events)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_events (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED,
  action      VARCHAR(100)  NOT NULL,
  entity_type VARCHAR(100)  NOT NULL,
  entity_id   VARCHAR(100),
  details     JSON,
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_user_id     (user_id),
  INDEX idx_action      (action),
  INDEX idx_entity_type (entity_type),
  INDEX idx_created_at  (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─────────────────────────────────────────────────────────────
-- FOREIGN KEY CONSTRAINTS (deferred)
-- ─────────────────────────────────────────────────────────────
ALTER TABLE users
  ADD CONSTRAINT fk_users_constituency    FOREIGN KEY (constituency_id)   REFERENCES constituencies(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_users_polling_station FOREIGN KEY (polling_station_id) REFERENCES polling_stations(id) ON DELETE SET NULL;

SET FOREIGN_KEY_CHECKS = 1;

-- ─────────────────────────────────────────────────────────────
-- SEED: Provinces
-- ─────────────────────────────────────────────────────────────
INSERT IGNORE INTO provinces (name, name_ur, code, capital) VALUES
  ('Punjab',       'پنجاب',       'PB', 'Lahore'),
  ('Sindh',        'سندھ',        'SD', 'Karachi'),
  ('KPK',          'خیبر پختونخوا', 'KP', 'Peshawar'),
  ('Balochistan',  'بلوچستان',    'BL', 'Quetta'),
  ('Islamabad',    'اسلام آباد',  'IB', 'Islamabad'),
  ('AJK',          'آزاد کشمیر',  'AK', 'Muzaffarabad'),
  ('GB',           'گلگت بلتستان', 'GB', 'Gilgit');

-- ─────────────────────────────────────────────────────────────
-- SEED: Sample Political Parties
-- ─────────────────────────────────────────────────────────────
INSERT IGNORE INTO political_parties (name, name_ur, abbreviation, color, ecp_reg_number, status) VALUES
  ('Pakistan Tehreek-e-Insaf',    'پاکستان تحریک انصاف',   'PTI', '#E94C3D', 'ECP-PTI-001', 'ACTIVE'),
  ('Pakistan Muslim League (N)',  'پاکستان مسلم لیگ ن',    'PMLN','#006400', 'ECP-PMLN-002','ACTIVE'),
  ('Pakistan Peoples Party',      'پاکستان پیپلز پارٹی',   'PPP', '#A52A2A', 'ECP-PPP-003', 'ACTIVE'),
  ('Muttahida Qaumi Movement',    'متحدہ قومی موومنٹ',     'MQM', '#008080', 'ECP-MQM-004', 'ACTIVE'),
  ('Jamiat Ulema-e-Islam',        'جمعیت علماء اسلام',     'JUI', '#006400', 'ECP-JUI-005', 'ACTIVE'),
  ('Awami National Party',        'عوامی نیشنل پارٹی',     'ANP', '#DC143C', 'ECP-ANP-006', 'ACTIVE'),
  ('Independent',                 'آزاد',                  'IND', '#808080', 'ECP-IND-000', 'ACTIVE');

-- ─────────────────────────────────────────────────────────────
-- SEED: Admin User (Change password in production!)
-- ─────────────────────────────────────────────────────────────
-- Password: Admin@12345 (bcrypt hash)
INSERT IGNORE INTO users (name, name_ur, email, password, cnic, phone, date_of_birth, gender, province, role, status, nadra_verified, email_verified)
VALUES (
  'ECP Administrator', 'ای سی پی ایڈمن',
  'admin@ecp.gov.pk',
  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TsuDevjNCDfMOwk0tRWYVKRnkze2',  -- Admin@12345
  '35202-1234567-1', '+923001234567', '1980-01-01', 'MALE', 'Punjab',
  'ADMIN', 'ACTIVE', 1, 1
);
