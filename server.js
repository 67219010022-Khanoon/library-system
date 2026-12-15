import "dotenv/config";
import express from "express";
import mysql from "mysql2/promise";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "library_db",
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true
});

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.get("/api/dashboard", asyncRoute(async (req, res) => {
  const [[books]] = await pool.query("SELECT COUNT(*) totalBooks, COALESCE(SUM(quantity),0) totalCopies, COALESCE(SUM(available),0) availableCopies FROM books");
  const [[members]] = await pool.query("SELECT COUNT(*) totalMembers FROM members");
  const [[loans]] = await pool.query("SELECT COUNT(*) activeLoans, SUM(due_at < CURDATE()) overdue FROM loans WHERE status='borrowed'");
  res.json({ ...books, ...members, activeLoans: loans.activeLoans, overdue: loans.overdue || 0 });
}));

app.get("/api/books", asyncRoute(async (req, res) => {
  const [rows] = await pool.query("SELECT * FROM books ORDER BY id DESC");
  res.json(rows);
}));
app.post("/api/books", asyncRoute(async (req, res) => {
  const { isbn, title, author, category, quantity } = req.body;
  if (!title?.trim() || !author?.trim()) return res.status(400).json({ message: "กรุณากรอกชื่อหนังสือและผู้แต่ง" });
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1) return res.status(400).json({ message: "จำนวนหนังสือต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป" });
  const [r] = await pool.query("INSERT INTO books (isbn,title,author,category,quantity,available) VALUES (?,?,?,?,?,?)",
    [isbn || null, title.trim(), author.trim(), category || null, qty, qty]);
  res.status(201).json({ id: r.insertId, message: "เพิ่มหนังสือแล้ว" });
}));
app.put("/api/books/:id", asyncRoute(async (req, res) => {
  const { isbn, title, author, category, quantity } = req.body;
  const qty = Number(quantity);
  if (!title?.trim() || !author?.trim() || !Number.isInteger(qty) || qty < 1) return res.status(400).json({ message: "กรุณาตรวจสอบข้อมูลหนังสือ" });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[book]] = await conn.query("SELECT * FROM books WHERE id=? FOR UPDATE", [req.params.id]);
    if (!book) { await conn.rollback(); return res.status(404).json({ message: "ไม่พบหนังสือ" }); }
    const borrowed = book.quantity - book.available;
    if (qty < borrowed) { await conn.rollback(); return res.status(400).json({ message: `มีหนังสือถูกยืมอยู่ ${borrowed} เล่ม จึงกำหนดจำนวนต่ำกว่านี้ไม่ได้` }); }
    await conn.query("UPDATE books SET isbn=?,title=?,author=?,category=?,quantity=?,available=? WHERE id=?",
      [isbn || null, title.trim(), author.trim(), category || null, qty, qty - borrowed, req.params.id]);
    await conn.commit();
    res.json({ message: "แก้ไขหนังสือแล้ว" });
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}));
app.delete("/api/books/:id", asyncRoute(async (req, res) => {
  const [[active]] = await pool.query("SELECT COUNT(*) n FROM loans WHERE book_id=? AND status='borrowed'", [req.params.id]);
  if (active.n) return res.status(400).json({ message: "ลบไม่ได้ เนื่องจากมีรายการยืมที่ยังไม่คืน" });
  await pool.query("DELETE FROM books WHERE id=?", [req.params.id]);
  res.json({ message: "ลบหนังสือแล้ว" });
}));

app.get("/api/members", asyncRoute(async (req, res) => {
  const [rows] = await pool.query("SELECT * FROM members ORDER BY id DESC");
  res.json(rows);
}));
app.post("/api/members", asyncRoute(async (req, res) => {
  const { member_code, full_name, phone, email } = req.body;
  if (!member_code?.trim() || !full_name?.trim()) return res.status(400).json({ message: "กรุณากรอกรหัสสมาชิกและชื่อ-นามสกุล" });
  const [r] = await pool.query("INSERT INTO members (member_code,full_name,phone,email) VALUES (?,?,?,?)",
    [member_code.trim(), full_name.trim(), phone || null, email || null]);
  res.status(201).json({ id: r.insertId, message: "เพิ่มสมาชิกแล้ว" });
}));
app.put("/api/members/:id", asyncRoute(async (req, res) => {
  const { member_code, full_name, phone, email } = req.body;
  if (!member_code?.trim() || !full_name?.trim()) return res.status(400).json({ message: "กรุณากรอกรหัสสมาชิกและชื่อ-นามสกุล" });
  await pool.query("UPDATE members SET member_code=?,full_name=?,phone=?,email=? WHERE id=?",
    [member_code.trim(), full_name.trim(), phone || null, email || null, req.params.id]);
  res.json({ message: "แก้ไขสมาชิกแล้ว" });
}));
app.delete("/api/members/:id", asyncRoute(async (req, res) => {
  const [[used]] = await pool.query("SELECT COUNT(*) n FROM loans WHERE member_id=?", [req.params.id]);
  if (used.n) return res.status(400).json({ message: "ลบไม่ได้ เนื่องจากสมาชิกมีประวัติการยืม" });
  await pool.query("DELETE FROM members WHERE id=?", [req.params.id]);
  res.json({ message: "ลบสมาชิกแล้ว" });
}));

app.get("/api/loans", asyncRoute(async (req, res) => {
  const [rows] = await pool.query(`SELECT l.*, b.title book_title, b.isbn, m.member_code, m.full_name
    FROM loans l JOIN books b ON b.id=l.book_id JOIN members m ON m.id=l.member_id
    ORDER BY l.id DESC`);
  res.json(rows);
}));
app.post("/api/loans", asyncRoute(async (req, res) => {
  const { book_id, member_id, due_at } = req.body;
  if (!book_id || !member_id || !due_at) return res.status(400).json({ message: "กรุณาเลือกหนังสือ สมาชิก และวันกำหนดคืน" });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due_at) || due_at < new Date().toISOString().slice(0,10)) return res.status(400).json({ message: "วันกำหนดคืนไม่ถูกต้อง" });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[book]] = await conn.query("SELECT * FROM books WHERE id=? FOR UPDATE", [book_id]);
    const [[member]] = await conn.query("SELECT id FROM members WHERE id=?", [member_id]);
    if (!book || !member) { await conn.rollback(); return res.status(404).json({ message: "ไม่พบหนังสือหรือสมาชิก" }); }
    if (book.available < 1) { await conn.rollback(); return res.status(400).json({ message: "หนังสือเล่มนี้ถูกยืมหมดแล้ว" }); }
    await conn.query("INSERT INTO loans (book_id,member_id,borrowed_at,due_at) VALUES (?,?,CURDATE(),?)", [book_id, member_id, due_at]);
    await conn.query("UPDATE books SET available=available-1 WHERE id=?", [book_id]);
    await conn.commit();
    res.status(201).json({ message: "บันทึกการยืมหนังสือแล้ว" });
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}));
app.post("/api/loans/:id/return", asyncRoute(async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[loan]] = await conn.query("SELECT * FROM loans WHERE id=? FOR UPDATE", [req.params.id]);
    if (!loan) { await conn.rollback(); return res.status(404).json({ message: "ไม่พบรายการยืม" }); }
    if (loan.status === "returned") { await conn.rollback(); return res.status(400).json({ message: "รายการนี้คืนแล้ว" }); }
    await conn.query("UPDATE loans SET status='returned', returned_at=CURDATE() WHERE id=?", [loan.id]);
    await conn.query("UPDATE books SET available=available+1 WHERE id=?", [loan.book_id]);
    await conn.commit();
    res.json({ message: "คืนหนังสือเรียบร้อยแล้ว" });
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}));

app.get("/api/health", asyncRoute(async (req, res) => {
  await pool.query("SELECT 1");
  res.json({ ok: true, database: process.env.DB_NAME || "library_db" });
}));

app.use((err, req, res, next) => {
  console.error(err);
  if (err.code === "ER_DUP_ENTRY") return res.status(400).json({ message: "ข้อมูลซ้ำ กรุณาตรวจสอบรหัสสมาชิกหรือ ISBN" });
  if (err.code === "ER_NO_REFERENCED_ROW_2") return res.status(400).json({ message: "ไม่พบข้อมูลที่เลือก" });
  res.status(500).json({ message: "เกิดข้อผิดพลาดในระบบ กรุณาตรวจสอบการเชื่อมต่อฐานข้อมูล" });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Library system running at http://localhost:${port}`));