const express = require('express');
const session = require('express-session');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
    secret: 'library-secret-key',
    resave: false,
    saveUninitialized: true
}));

// ==========================================
// 1. In-Memory Database
// ==========================================
let users = [
    { id: 1, username: 'admin', password: '123', name: 'บรรณารักษ์ (Admin)', role: 'admin' }
];

let categories = ['นิยาย', 'วิชาการ', 'เทคโนโลยี', 'ประวัติศาสตร์'];

let books = [
    { 
        id: 1, 
        title: 'แฮร์รี่ พอตเตอร์ กับศิลาอาถรรพ์', 
        author: 'J.K. Rowling', 
        category: 'นิยาย', 
        description: 'เรื่องราวของเด็กชายผู้รอดชีวิต แฮร์รี่ พอตเตอร์ ที่ค้นพบว่าตนเองเป็นพ่อมดและได้เข้าเรียนที่โรงเรียนคาถาพ่อมดแม่มดและเวทมนตร์ศาสตร์ฮอกวอตส์',
        status: 'available', 
        borrowedBy: null 
    },
    { 
        id: 2, 
        title: 'Node.js เบื้องต้น', 
        author: 'สมชาย ใจดี', 
        category: 'เทคโนโลยี', 
        description: 'คู่มือเรียนรู้การพัฒนา Web Application ฝั่ง Backend ด้วย Node.js และ Express ตั้งแต่พื้นฐานจนถึงการสร้าง REST API ใช้งานจริง',
        status: 'available', 
        borrowedBy: null 
    },
    { 
        id: 3, 
        title: 'ประวัติศาสตร์ไทยฉบับย่อ', 
        author: 'ดร.วิชัย รักเรียน', 
        category: 'ประวัติศาสตร์', 
        description: 'สรุปเหตุการณ์สำคัญทางประวัติศาสตร์ไทยตั้งแต่ยุคสุโขทัย อยุธยา ธนบุรี จนถึงยุคปัจจุบัน อ่านเข้าใจง่าย',
        status: 'available', 
        borrowedBy: null 
    },
    { 
        id: 4, 
        title: 'คณิตศาสตร์เพื่อการคำนวณ', 
        author: 'อ.สุดา วิชาการ', 
        category: 'วิชาการ', 
        description: 'รวมสูตรและแนวคิดทางคณิตศาสตร์ประยุกต์สำหรับนักศึกษาสายวิทยาศาสตร์และวิศวกรรมศาสตร์ พร้อมแบบฝึกหัดท้ายบท',
        status: 'available', 
        borrowedBy: null 
    },
    { 
        id: 5, 
        title: 'Clean Code เขียนโค้ดให้สะอาด', 
        author: 'Robert C. Martin', 
        category: 'เทคโนโลยี', 
        description: 'หลักการและแนวทางปฏิบัติในการเขียนโค้ดให้อ่านง่าย บำรุงรักษาง่าย และลดข้อผิดพลาดในระยะยาวสำหรับโปรแกรมเมอร์',
        status: 'available', 
        borrowedBy: null 
    }
];

let nextUserId = 2;
let nextBookId = 6;

function isAuthenticated(req, res, next) {
    if (req.session.user) return next();
    res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนทำรายการ' });
}

function isAdmin(req, res, next) {
    if (req.session.user && req.session.user.role === 'admin') return next();
    res.status(403).json({ error: 'สิทธิ์ไม่เพียงพอ (สำหรับแอดมินเท่านั้น)' });
}

// ==========================================
// 2. API ระบบสมาชิก (Auth)
// ==========================================

app.post('/api/register', (req, res) => {
    const { username, password, name } = req.body;
    if (!username || !password || !name) {
        return res.status(400).json({ error: 'กรุณากรอกข้อมูลให้ครบ' });
    }
    if (users.find(u => u.username === username)) {
        return res.status(400).json({ error: 'ชื่อผู้ใช้นี้มีคนใช้แล้ว' });
    }
    const newUser = { id: nextUserId++, username, password, name, role: 'member' };
    users.push(newUser);
    res.json({ message: 'สมัครสมาชิกสำเร็จ! กรุณาเข้าสู่ระบบ' });
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    const user = users.find(u => u.username === username && u.password === password);
    if (!user) {
        return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }
    req.session.user = { id: user.id, username: user.username, name: user.name, role: user.role };
    res.json({ message: 'เข้าสู่ระบบสำเร็จ', user: req.session.user });
});

app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ message: 'ออกจากระบบแล้ว' });
});

app.get('/api/me', (req, res) => {
    res.json({ user: req.session.user || null });
});

app.get('/api/users', isAdmin, (req, res) => {
    const safeUsers = users.map(u => ({ id: u.id, username: u.username, name: u.name, role: u.role }));
    res.json({ users: safeUsers });
});

// ==========================================
// 3. API หนังสือและหมวดหมู่
// ==========================================

app.get('/api/books', (req, res) => {
    const { category } = req.query;
    let filteredBooks = books;
    if (category && category !== 'ทั้งหมด') {
        filteredBooks = books.filter(b => b.category === category);
    }
    res.json({ books: filteredBooks, categories });
});

// API ดึงรายละเอียดหนังสือ 1 เล่ม (สำหรับหน้า book-detail.html)
app.get('/api/books/:id', (req, res) => {
    const bookId = parseInt(req.params.id);
    const book = books.find(b => b.id === bookId);
    if (!book) return res.status(404).json({ error: 'ไม่พบหนังสือเล่มนี้' });
    res.json({ book });
});

app.post('/api/categories', isAdmin, (req, res) => {
    const { category } = req.body;
    if (category && !categories.includes(category)) {
        categories.push(category);
    }
    res.json({ categories });
});

app.post('/api/books', isAdmin, (req, res) => {
    const { title, author, category, description } = req.body;
    if (!title || !author || !category) {
        return res.status(400).json({ error: 'กรุณากรอกชื่อหนังสือ ผู้แต่ง และหมวดหมู่ให้ครบ' });
    }
    const newBook = {
        id: nextBookId++,
        title,
        author,
        category,
        description: description || 'ไม่มีรายละเอียดเพิ่มเติม',
        status: 'available',
        borrowedBy: null
    };
    books.push(newBook);
    res.json({ message: 'เพิ่มหนังสือสำเร็จ', book: newBook });
});

app.put('/api/books/:id', isAdmin, (req, res) => {
    const bookId = parseInt(req.params.id);
    const { title, author, category, description } = req.body;
    const book = books.find(b => b.id === bookId);
    
    if (!book) return res.status(404).json({ error: 'ไม่พบหนังสือ' });
    
    book.title = title || book.title;
    book.author = author || book.author;
    book.category = category || book.category;
    if (description !== undefined) book.description = description;
    
    res.json({ message: 'แก้ไขข้อมูลสำเร็จ', book });
});

app.delete('/api/books/:id', isAdmin, (req, res) => {
    const bookId = parseInt(req.params.id);
    const index = books.findIndex(b => b.id === bookId);
    if (index === -1) return res.status(404).json({ error: 'ไม่พบหนังสือ' });
    
    books.splice(index, 1);
    res.json({ message: 'ลบหนังสือสำเร็จ' });
});

// ==========================================
// 4. API ระบบยืม - คืนหนังสือ
// ==========================================

app.post('/api/books/:id/borrow', isAuthenticated, (req, res) => {
    const bookId = parseInt(req.params.id);
    const book = books.find(b => b.id === bookId);
    
    if (!book) return res.status(404).json({ error: 'ไม่พบหนังสือ' });
    if (book.status === 'borrowed') return res.status(400).json({ error: 'หนังสือเล่มนี้ถูกยืมไปแล้ว' });

    book.status = 'borrowed';
    book.borrowedBy = req.session.user.name;
    res.json({ message: 'ยืมหนังสือสำเร็จ', book });
});

app.post('/api/books/:id/return', isAuthenticated, (req, res) => {
    const bookId = parseInt(req.params.id);
    const book = books.find(b => b.id === bookId);
    
    if (!book) return res.status(404).json({ error: 'ไม่พบหนังสือ' });
    if (book.status === 'available') return res.status(400).json({ error: 'หนังสือเล่มนี้อยู่ในชั้นอยู่แล้ว' });

    book.status = 'available';
    book.borrowedBy = null;
    res.json({ message: 'คืนหนังสือสำเร็จ', book });
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});