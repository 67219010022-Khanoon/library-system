CREATE DATABASE IF NOT EXISTS library_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE library_db;

CREATE TABLE IF NOT EXISTS books (
  id INT AUTO_INCREMENT PRIMARY KEY,
  isbn VARCHAR(30) UNIQUE,
  title VARCHAR(200) NOT NULL,
  author VARCHAR(150) NOT NULL,
  category VARCHAR(100),
  quantity INT NOT NULL DEFAULT 1,
  available INT NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CHECK (quantity >= 0),
  CHECK (available >= 0 AND available <= quantity)
);

CREATE TABLE IF NOT EXISTS members (
  id INT AUTO_INCREMENT PRIMARY KEY,
  member_code VARCHAR(30) NOT NULL UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(30),
  email VARCHAR(150),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS loans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  book_id INT NOT NULL,
  member_id INT NOT NULL,
  borrowed_at DATE NOT NULL,
  due_at DATE NOT NULL,
  returned_at DATE NULL,
  status ENUM('borrowed','returned') NOT NULL DEFAULT 'borrowed',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_loans_book FOREIGN KEY (book_id) REFERENCES books(id),
  CONSTRAINT fk_loans_member FOREIGN KEY (member_id) REFERENCES members(id),
  INDEX idx_loans_status (status),
  INDEX idx_loans_due (due_at)
);

INSERT IGNORE INTO books (isbn,title,author,category,quantity,available) VALUES
('9786162871234','เจ้าชายน้อย','อ็องตวน เดอ แซ็งเตกซูว์เปรี','วรรณกรรมเยาวชน',3,3),
('9786160456789','ความสุขของกะทิ','งามพรรณ เวชชาชีวะ','วรรณกรรมไทย',2,2),
('9789740201234','วิทยาศาสตร์รอบตัว','กองบรรณาธิการ','ความรู้ทั่วไป',4,4);

INSERT IGNORE INTO members (member_code,full_name,phone,email) VALUES
('M001','สมชาย ใจดี','0812345678','somchai@example.com'),
('M002','สมหญิง รักเรียน','0898765432','somying@example.com');