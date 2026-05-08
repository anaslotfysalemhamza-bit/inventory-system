const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const WebSocket = require('ws');
require('dotenv').config();

const app = express();

const mysql = require('mysql2');
const db = mysql.createPool({
    host: 'inventory-db-anas-5e9b.k.aivencloud.com',
    port: 24706,
    user: 'avnadmin',
    password: 'AVNS_bPvskC49QtvMtVX01e9',
    database: 'defaultdb',
    ssl: { rejectUnauthorized: true }
}).promise();

app.listen(PORT, async () => {
    console.log(`🚀 السيرفر شغال على http://localhost:${PORT}`);
    await testConnection();
});


// Middleware
app.use(cors());
app.use(express.json());
const path = require('path');
app.use(express.static(path.join(__dirname, '../front end')));

// ========== WebSocket Server للإشعارات الفورية ==========
const wss = new WebSocket.Server({ port: 8080 });
let clients = [];

wss.on('connection', (ws) => {
    console.log('✅ عميل جديد متصل بـ WebSocket');
    clients.push(ws);
    
    ws.on('close', () => {
        clients = clients.filter(client => client !== ws);
        console.log('❌ عميل disconnected من WebSocket');
    });
    
    ws.on('error', (error) => {
        console.error('WebSocket error:', error);
    });
});

// دالة لإرسال إشعار لجميع العملاء
function broadcastNotification(title, message, type, data = {}) {
    const notification = {
        id: Date.now(),
        title: title,
        message: message,
        type: type,
        data: data,
        timestamp: new Date().toISOString(),
        read: false
    };
    
    clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(notification));
        }
    });
    
    console.log(`📢 إشعار فوري: ${title} - ${message}`);
}

// دالة لفحص المنتجات منخفضة المخزون وإرسال إشعار
async function checkLowStockAndNotify(db) {
    try {
        const [rows] = await db.query(`
            SELECT p.id, p.code, p.name, p.minStock, COALESCE(SUM(s.quantity), 0) as currentStock
            FROM products p
            LEFT JOIN stock s ON p.id = s.productId
            GROUP BY p.id
            HAVING currentStock <= minStock
        `);
        
        for (const product of rows) {
            broadcastNotification(
                '⚠️ تنبيه مخزون منخفض',
                `المنتج "${product.name}" (${product.code}) وصل إلى ${product.currentStock} قطعة فقط (الحد الأدنى: ${product.minStock})`,
                'warning',
                { 
                    productId: product.id, 
                    productCode: product.code, 
                    productName: product.name,
                    currentStock: product.currentStock, 
                    minStock: product.minStock 
                }
            );
        }
    } catch (error) {
        console.error('Error checking low stock:', error);
    }
}

// دالة لإرسال إشعار عند إضافة فاتورة جديدة
async function notifyNewInvoice(invoiceType, invoiceNumber, partyName, total) {
    broadcastNotification(
        `🧾 فاتورة ${invoiceType === 'sale' ? 'بيع' : 'شراء'} جديدة`,
        `تم إضافة فاتورة ${invoiceType === 'sale' ? 'بيع' : 'شراء'} رقم ${invoiceNumber} للـ ${partyName} بقيمة ${parseFloat(total).toLocaleString()} ج.م`,
        'success',
        { invoiceType, invoiceNumber, partyName, total }
    );
}

// ========== تهيئة قاعدة البيانات وإنشاء الجداول ==========
// const db = require('./src/config/database');

async function initDatabase() {
    try {
        // إنشاء جدول المستخدمين
        await db.query(`
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                email VARCHAR(255) NOT NULL UNIQUE,
                password VARCHAR(255),
                name VARCHAR(255) NOT NULL,
                role ENUM('admin', 'storekeeper', 'cashier') DEFAULT 'cashier',
                googleId VARCHAR(255),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✅ Table users ready');

        // إنشاء جدول المنتجات
        await db.query(`
            CREATE TABLE IF NOT EXISTS products (
                id BIGINT PRIMARY KEY,
                code VARCHAR(50) NOT NULL UNIQUE,
                name VARCHAR(255) NOT NULL,
                category VARCHAR(100),
                purchasePriceBefore DECIMAL(10,2) DEFAULT 0,
                purchasePriceAfter DECIMAL(10,2) DEFAULT 0,
                sellingPriceBefore DECIMAL(10,2) DEFAULT 0,
                sellingPriceAfter DECIMAL(10,2) DEFAULT 0,
                minStock INT DEFAULT 5,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            )
        `);
        console.log('✅ Table products ready');

        // إنشاء جدول المخزون
        await db.query(`
            CREATE TABLE IF NOT EXISTS stock (
                id INT AUTO_INCREMENT PRIMARY KEY,
                productId BIGINT NOT NULL,
                quantity INT DEFAULT 0,
                locationId INT DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (productId) REFERENCES products(id) ON DELETE CASCADE
            )
        `);
        console.log('✅ Table stock ready');

        // إنشاء جدول فواتير البيع
        await db.query(`
            CREATE TABLE IF NOT EXISTS sale_invoices (
                id BIGINT PRIMARY KEY,
                invoiceNumber VARCHAR(50) NOT NULL UNIQUE,
                date DATE NOT NULL,
                time VARCHAR(20),
                customer VARCHAR(255),
                seller VARCHAR(255),
                subtotal DECIMAL(10,2) DEFAULT 0,
                wholesaleDiscount DECIMAL(10,2) DEFAULT 0,
                extraDiscount DECIMAL(10,2) DEFAULT 0,
                total DECIMAL(10,2) DEFAULT 0,
                paid DECIMAL(10,2) DEFAULT 0,
                \`change\` DECIMAL(10,2) DEFAULT 0,
                paymentMethod VARCHAR(50),
                transactionNumber VARCHAR(100),
                deliveryMethod VARCHAR(50),
                deliveryAddress TEXT,
                createdBy VARCHAR(255),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✅ Table sale_invoices ready');

        // إنشاء جدول أصناف فواتير البيع
        await db.query(`
            CREATE TABLE IF NOT EXISTS sale_invoice_items (
                id INT AUTO_INCREMENT PRIMARY KEY,
                invoiceId BIGINT NOT NULL,
                productId BIGINT NOT NULL,
                productName VARCHAR(255),
                quantity INT DEFAULT 0,
                price DECIMAL(10,2) DEFAULT 0,
                originalPrice DECIMAL(10,2) DEFAULT 0,
                FOREIGN KEY (invoiceId) REFERENCES sale_invoices(id) ON DELETE CASCADE
            )
        `);
        console.log('✅ Table sale_invoice_items ready');

        // إنشاء جدول فواتير الشراء
        await db.query(`
            CREATE TABLE IF NOT EXISTS purchase_invoices (
                id BIGINT PRIMARY KEY,
                invoiceNumber VARCHAR(50) NOT NULL UNIQUE,
                date DATE NOT NULL,
                supplier VARCHAR(255),
                total DECIMAL(10,2) DEFAULT 0,
                createdBy VARCHAR(255),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✅ Table purchase_invoices ready');

        // إنشاء جدول أصناف فواتير الشراء
        await db.query(`
            CREATE TABLE IF NOT EXISTS purchase_invoice_items (
                id INT AUTO_INCREMENT PRIMARY KEY,
                invoiceId BIGINT NOT NULL,
                productId BIGINT NOT NULL,
                productName VARCHAR(255),
                quantity INT DEFAULT 0,
                price DECIMAL(10,2) DEFAULT 0,
                locationId INT DEFAULT 1,
                FOREIGN KEY (invoiceId) REFERENCES purchase_invoices(id) ON DELETE CASCADE
            )
        `);
        console.log('✅ Table purchase_invoice_items ready');

        // إنشاء جدول العملاء
        await db.query(`
            CREATE TABLE IF NOT EXISTS customers (
                id BIGINT PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                phone VARCHAR(50),
                address TEXT,
                balance DECIMAL(10,2) DEFAULT 0,
                totalPurchases DECIMAL(10,2) DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✅ Table customers ready');

        // إنشاء جدول الموردين
        await db.query(`
            CREATE TABLE IF NOT EXISTS suppliers (
                id BIGINT PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                phone VARCHAR(50),
                address TEXT,
                balance DECIMAL(10,2) DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✅ Table suppliers ready');

        // إنشاء جدول الأماكن
        await db.query(`
            CREATE TABLE IF NOT EXISTS locations (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✅ Table locations ready');

        // إنشاء جدول سجل الحركات (Audit Log)
        await db.query(`
            CREATE TABLE IF NOT EXISTS audit_log (
                id BIGINT PRIMARY KEY,
                date DATETIME NOT NULL,
                user VARCHAR(255),
                action TEXT,
                device VARCHAR(255),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_date (date),
                INDEX idx_user (user)
            )
        `);
        console.log('✅ Table audit_log ready');

        // إضافة مكان افتراضي
        const [existingLocation] = await db.query(`SELECT * FROM locations WHERE id = 1`);
        if (existingLocation.length === 0) {
            await db.query(`INSERT INTO locations (id, name) VALUES (1, 'المستودع الرئيسي')`);
            console.log('✅ Default location created');
        }

        // إضافة مستخدم افتراضي (admin) إذا لم يكن موجود
        const [existingAdmin] = await db.query(`SELECT * FROM users WHERE email = 'admin@inventory.com'`);
        if (existingAdmin.length === 0) {
            const hashedPassword = await bcrypt.hash('admin123', 10);
            await db.query(
                `INSERT INTO users (email, password, name, role) VALUES (?, ?, ?, ?)`,
                ['admin@inventory.com', hashedPassword, 'مدير النظام', 'admin']
            );
            console.log('✅ Default admin user created: admin@inventory.com / admin123');
        }

        // إضافة مستخدم كاشير افتراضي
        const [existingCashier] = await db.query(`SELECT * FROM users WHERE email = 'cashier@inventory.com'`);
        if (existingCashier.length === 0) {
            const hashedPassword = await bcrypt.hash('cash123', 10);
            await db.query(
                `INSERT INTO users (email, password, name, role) VALUES (?, ?, ?, ?)`,
                ['cashier@inventory.com', hashedPassword, 'أمين الصندوق', 'cashier']
            );
            console.log('✅ Default cashier user created: cashier@inventory.com / cash123');
        }

        // إضافة مستخدم أمين مخزن افتراضي
        const [existingStorekeeper] = await db.query(`SELECT * FROM users WHERE email = 'storekeeper@inventory.com'`);
        if (existingStorekeeper.length === 0) {
            const hashedPassword = await bcrypt.hash('store123', 10);
            await db.query(
                `INSERT INTO users (email, password, name, role) VALUES (?, ?, ?, ?)`,
                ['storekeeper@inventory.com', hashedPassword, 'أمين المخزن', 'storekeeper']
            );
            console.log('✅ Default storekeeper user created: storekeeper@inventory.com / store123');
        }

        // إضافة مورد افتراضي
        const [existingSupplier] = await db.query(`SELECT * FROM suppliers WHERE id = 1`);
        if (existingSupplier.length === 0) {
            await db.query(
                `INSERT INTO suppliers (id, name, phone, address, balance) VALUES (1, 'مورد عام', '', '', 0)`
            );
            console.log('✅ Default supplier created');
        }

        // إضافة عميل افتراضي
        const [existingCustomer] = await db.query(`SELECT * FROM customers WHERE id = 1`);
        if (existingCustomer.length === 0) {
            await db.query(
                `INSERT INTO customers (id, name, phone, address, balance, totalPurchases) VALUES (1, 'عميل نقدي', '', '', 0, 0)`
            );
            console.log('✅ Default customer created');
        }

        // بدء فحص المخزون الدوري (كل 30 ثانية)
        setInterval(() => {
            checkLowStockAndNotify(db);
        }, 30000);
        
        // فحص أولي بعد 5 ثواني
        setTimeout(() => {
            checkLowStockAndNotify(db);
        }, 5000);

    } catch (error) {
        console.error('Database initialization error:', error);
    }
}

// تشغيل تهيئة قاعدة البيانات
initDatabase();

// ========== API المصادقة (Authentication) ==========

// POST - تسجيل مستخدم جديد
app.post('/api/auth/register', async (req, res) => {
    const { email, password, name, role } = req.body;

    if (!email || !password || !name) {
        return res.status(400).json({ success: false, message: 'البريد الإلكتروني وكلمة المرور والاسم مطلوبين' });
    }

    try {
        const [existing] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
        if (existing.length > 0) {
            return res.status(400).json({ success: false, message: 'البريد الإلكتروني مستخدم بالفعل' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const userRole = role || 'cashier';

        const [result] = await db.query(
            `INSERT INTO users (email, password, name, role) VALUES (?, ?, ?, ?)`,
            [email, hashedPassword, name, userRole]
        );

        res.json({
            success: true,
            message: 'تم إنشاء الحساب بنجاح',
            user: { id: result.insertId, email, name, role: userRole }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في إنشاء الحساب', error: error.message });
    }
});

// POST - تسجيل الدخول
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ success: false, message: 'البريد الإلكتروني وكلمة المرور مطلوبين' });
    }

    try {
        const [users] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
        if (users.length === 0) {
            return res.status(401).json({ success: false, message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
        }

        const user = users[0];
        const isValid = await bcrypt.compare(password, user.password);
        if (!isValid) {
            return res.status(401).json({ success: false, message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
        }

        res.json({
            success: true,
            message: 'تم تسجيل الدخول بنجاح',
            user: { id: user.id, email: user.email, name: user.name, role: user.role }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في تسجيل الدخول', error: error.message });
    }
});

// POST - تسجيل الدخول بـ Google
app.post('/api/auth/google', async (req, res) => {
    const { email, name, googleId } = req.body;

    if (!email) {
        return res.status(400).json({ success: false, message: 'البريد الإلكتروني مطلوب' });
    }

    try {
        let [users] = await db.query('SELECT * FROM users WHERE email = ?', [email]);

        if (users.length === 0) {
            const [result] = await db.query(
                `INSERT INTO users (email, name, googleId, role) VALUES (?, ?, ?, ?)`,
                [email, name || email.split('@')[0], googleId, 'cashier']
            );
            users = [{ id: result.insertId, email, name: name || email.split('@')[0], role: 'cashier' }];
        }

        const user = users[0];
        res.json({
            success: true,
            message: 'تم تسجيل الدخول بنجاح',
            user: { id: user.id, email: user.email, name: user.name, role: user.role }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في تسجيل الدخول بـ Google', error: error.message });
    }
});

// POST - تهيئة المستخدمين الافتراضيين
app.post('/api/auth/init-defaults', async (req, res) => {
    try {
        const [admin] = await db.query(`SELECT * FROM users WHERE email = 'admin@inventory.com'`);
        if (admin.length === 0) {
            const hashedPassword = await bcrypt.hash('admin123', 10);
            await db.query(`INSERT INTO users (email, password, name, role) VALUES (?, ?, ?, ?)`,
                ['admin@inventory.com', hashedPassword, 'مدير النظام', 'admin']);
        }
        res.json({ success: true, message: 'تم تهيئة المستخدمين الافتراضيين' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ========== Route تجريبي ==========
app.get('/api/test', (req, res) => {
    res.json({
        message: '✅ السيرفر شغال تمام يا معلم!',
        time: new Date().toLocaleString('ar-EG'),
        status: 'success',
        websocket: 'ws://localhost:8080'
    });
});

// ========== API المنتجات (Products) ==========

// GET - جلب جميع المنتجات
app.get('/api/products', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM products ORDER BY id DESC');
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error('Error in /api/products:', error);
        res.status(500).json({ success: false, message: 'خطأ في جلب المنتجات', error: error.message });
    }
});

// GET - جلب منتج بالكود
app.get('/api/products/code/:code', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM products WHERE code = ?', [req.params.code]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'المنتج غير موجود' });
        }
        res.json({ success: true, data: rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في جلب المنتج', error: error.message });
    }
});

// POST - إضافة منتج جديد
app.post('/api/products', async (req, res) => {
    const { code, name, category, sellingPriceBefore, purchasePriceBefore, minStock } = req.body;
    
    if (!code || !name) {
        return res.status(400).json({ success: false, message: 'الكود واسم المنتج مطلوبين' });
    }
    
    try {
        const [existing] = await db.query('SELECT id FROM products WHERE code = ?', [code]);
        if (existing.length > 0) {
            return res.status(400).json({ success: false, message: 'الكود موجود مسبقاً' });
        }
        
        const productId = Date.now();
        await db.query(
            `INSERT INTO products (id, code, name, category, sellingPriceBefore, purchasePriceBefore, minStock) 
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [productId, code, name, category || '', sellingPriceBefore || 0, purchasePriceBefore || 0, minStock || 5]
        );
        
        // إشعار فوري عند إضافة منتج جديد
        broadcastNotification(
            '📦 منتج جديد',
            `تم إضافة منتج جديد: ${name} (${code})`,
            'info',
            { productId, code, name }
        );
        
        res.json({ success: true, message: 'تم إضافة المنتج بنجاح', data: { id: productId } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في إضافة المنتج', error: error.message });
    }
});

// DELETE - حذف منتج
app.delete('/api/products/:id', async (req, res) => {
    try {
        const [product] = await db.query('SELECT name, code FROM products WHERE id = ?', [req.params.id]);
        await db.query('DELETE FROM products WHERE id = ?', [req.params.id]);
        
        if (product.length > 0) {
            broadcastNotification(
                '🗑️ حذف منتج',
                `تم حذف المنتج: ${product[0].name} (${product[0].code})`,
                'warning',
                { productId: req.params.id }
            );
        }
        
        res.json({ success: true, message: 'تم حذف المنتج بنجاح' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في حذف المنتج', error: error.message });
    }
});

// ========== API الموردين (Suppliers) ==========

// GET - جلب جميع الموردين
app.get('/api/suppliers', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM suppliers ORDER BY id DESC');
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في جلب الموردين', error: error.message });
    }
});

// POST - إضافة مورد جديد
app.post('/api/suppliers', async (req, res) => {
    const { name, phone, address, balance } = req.body;
    
    if (!name) {
        return res.status(400).json({ success: false, message: 'اسم المورد مطلوب' });
    }
    
    try {
        const id = Date.now();
        await db.query(
            `INSERT INTO suppliers (id, name, phone, address, balance) VALUES (?, ?, ?, ?, ?)`,
            [id, name, phone || '', address || '', balance || 0]
        );
        
        broadcastNotification(
            '🏢 مورد جديد',
            `تم إضافة مورد جديد: ${name}`,
            'info',
            { supplierId: id, name }
        );
        
        res.json({ success: true, message: 'تم إضافة المورد بنجاح', data: { id } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في إضافة المورد', error: error.message });
    }
});

// DELETE - حذف مورد
app.delete('/api/suppliers/:id', async (req, res) => {
    try {
        const [supplier] = await db.query('SELECT name FROM suppliers WHERE id = ?', [req.params.id]);
        await db.query('DELETE FROM suppliers WHERE id = ?', [req.params.id]);
        
        if (supplier.length > 0) {
            broadcastNotification(
                '🗑️ حذف مورد',
                `تم حذف المورد: ${supplier[0].name}`,
                'warning',
                { supplierId: req.params.id }
            );
        }
        
        res.json({ success: true, message: 'تم حذف المورد بنجاح' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في حذف المورد', error: error.message });
    }
});

// ========== API الأماكن (Locations) ==========

// GET - جلب جميع الأماكن
app.get('/api/locations', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM locations ORDER BY id DESC');
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في جلب الأماكن', error: error.message });
    }
});

// POST - إضافة مكان جديد
app.post('/api/locations', async (req, res) => {
    const { name } = req.body;
    
    if (!name) {
        return res.status(400).json({ success: false, message: 'اسم المكان مطلوب' });
    }
    
    try {
        const [result] = await db.query(`INSERT INTO locations (name) VALUES (?)`, [name]);
        
        broadcastNotification(
            '📍 مكان جديد',
            `تم إضافة مكان تخزين جديد: ${name}`,
            'info',
            { locationId: result.insertId, name }
        );
        
        res.json({ success: true, message: 'تم إضافة المكان بنجاح', data: { id: result.insertId } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في إضافة المكان', error: error.message });
    }
});

// PUT - تحديث مكان (للأسماء فقط)
app.put('/api/locations/:id', async (req, res) => {
    const { name } = req.body;
    const id = req.params.id;
    
    if (!name) {
        return res.status(400).json({ success: false, message: 'اسم المكان مطلوب' });
    }
    
    try {
        const [oldLocation] = await db.query('SELECT name FROM locations WHERE id = ?', [id]);
        await db.query('UPDATE locations SET name = ? WHERE id = ?', [name, id]);
        
        if (oldLocation.length > 0) {
            broadcastNotification(
                '✏️ تعديل مكان',
                `تم تغيير اسم المكان من "${oldLocation[0].name}" إلى "${name}"`,
                'info',
                { locationId: id, oldName: oldLocation[0].name, newName: name }
            );
        }
        
        res.json({ success: true, message: 'تم تحديث المكان بنجاح' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في تحديث المكان', error: error.message });
    }
});

// DELETE - حذف مكان
app.delete('/api/locations/:id', async (req, res) => {
    try {
        const [location] = await db.query('SELECT name FROM locations WHERE id = ?', [req.params.id]);
        await db.query('DELETE FROM locations WHERE id = ?', [req.params.id]);
        
        if (location.length > 0) {
            broadcastNotification(
                '🗑️ حذف مكان',
                `تم حذف مكان التخزين: ${location[0].name}`,
                'warning',
                { locationId: req.params.id }
            );
        }
        
        res.json({ success: true, message: 'تم حذف المكان بنجاح' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في حذف المكان', error: error.message });
    }
});

// ========== API العملاء (Customers) ==========

// GET - جلب جميع العملاء
app.get('/api/customers', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM customers ORDER BY id DESC');
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في جلب العملاء', error: error.message });
    }
});

// POST - إضافة عميل جديد
app.post('/api/customers', async (req, res) => {
    const { name, phone, address, balance } = req.body;
    
    if (!name) {
        return res.status(400).json({ success: false, message: 'اسم العميل مطلوب' });
    }
    
    try {
        const id = Date.now();
        await db.query(
            `INSERT INTO customers (id, name, phone, address, balance) VALUES (?, ?, ?, ?, ?)`,
            [id, name, phone || '', address || '', balance || 0]
        );
        
        broadcastNotification(
            '👤 عميل جديد',
            `تم إضافة عميل جديد: ${name}`,
            'info',
            { customerId: id, name }
        );
        
        res.json({ success: true, message: 'تم إضافة العميل بنجاح', data: { id } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في إضافة العميل', error: error.message });
    }
});

// DELETE - حذف عميل
app.delete('/api/customers/:id', async (req, res) => {
    try {
        const [customer] = await db.query('SELECT name FROM customers WHERE id = ?', [req.params.id]);
        await db.query('DELETE FROM customers WHERE id = ?', [req.params.id]);
        
        if (customer.length > 0) {
            broadcastNotification(
                '🗑️ حذف عميل',
                `تم حذف العميل: ${customer[0].name}`,
                'warning',
                { customerId: req.params.id }
            );
        }
        
        res.json({ success: true, message: 'تم حذف العميل بنجاح' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في حذف العميل', error: error.message });
    }
});

// ========== API المخزون (Stock) ==========

// GET - جلب المخزون
app.get('/api/stock', async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT s.*, p.name as productName, p.code, p.sellingPriceBefore 
            FROM stock s 
            JOIN products p ON s.productId = p.id
        `);
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في جلب المخزون', error: error.message });
    }
});

// GET - جلب مخزون منتج بالكود
app.get('/api/stock/code/:code', async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT s.*, p.name as productName, p.code, p.sellingPriceBefore 
            FROM stock s 
            JOIN products p ON s.productId = p.id 
            WHERE p.code = ?
        `, [req.params.code]);
        
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'المنتج غير موجود في المخزون' });
        }
        
        res.json({ success: true, data: rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في جلب المخزون', error: error.message });
    }
});

// PUT - تحديث المخزون
app.put('/api/stock/update', async (req, res) => {
    const { productId, quantity, type } = req.body;
    
    if (!productId || quantity === undefined) {
        return res.status(400).json({ success: false, message: 'بيانات غير مكتملة' });
    }
    
    try {
        const [product] = await db.query('SELECT name, code FROM products WHERE id = ?', [productId]);
        const [existing] = await db.query('SELECT * FROM stock WHERE productId = ?', [productId]);
        
        if (type === 'remove') {
            if (existing.length === 0 || existing[0].quantity < quantity) {
                return res.status(400).json({ success: false, message: 'الكمية غير متوفرة في المخزون' });
            }
            await db.query('UPDATE stock SET quantity = quantity - ? WHERE productId = ?', [quantity, productId]);
            
            broadcastNotification(
                '📤 خصم من المخزون',
                `تم خصم ${quantity} قطعة من المنتج "${product[0]?.name || 'غير معروف'}"`,
                'info',
                { productId, quantity, type: 'remove', productName: product[0]?.name }
            );
        } else {
            if (existing.length === 0) {
                await db.query('INSERT INTO stock (productId, quantity, locationId) VALUES (?, ?, 1)', [productId, quantity]);
            } else {
                await db.query('UPDATE stock SET quantity = quantity + ? WHERE productId = ?', [quantity, productId]);
            }
            
            broadcastNotification(
                '📦 إضافة للمخزون',
                `تم إضافة ${quantity} قطعة إلى المنتج "${product[0]?.name || 'غير معروف'}"`,
                'success',
                { productId, quantity, type: 'add', productName: product[0]?.name }
            );
        }
        
        // فحص المخزون المنخفض بعد التحديث
        setTimeout(() => {
            checkLowStockAndNotify(db);
        }, 1000);
        
        res.json({ success: true, message: 'تم تحديث المخزون بنجاح' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في تحديث المخزون', error: error.message });
    }
});

// POST - تفريغ المخزون بالكامل (لزر مسح البيانات)
app.post('/api/stock/clear', async (req, res) => {
    try {
        await db.query('DELETE FROM stock');
        
        broadcastNotification(
            '🗑️ تفريغ المخزون',
            'تم تفريغ المخزون بالكامل',
            'warning',
            {}
        );
        
        res.json({ success: true, message: 'تم تفريغ المخزون بنجاح' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في تفريغ المخزون', error: error.message });
    }
});

// ========== API فواتير البيع (Sales Invoices) ==========

// POST - إضافة فاتورة بيع جديدة
app.post('/api/sales', async (req, res) => {
    const { 
        invoiceNumber, date, customer, seller, 
        items, subtotal, wholesaleDiscount, extraDiscount, 
        total, paid, paymentMethod, transactionNumber, 
        deliveryMethod, deliveryAddress 
    } = req.body;
    
    if (!items || items.length === 0) {
        return res.status(400).json({ success: false, message: 'الفاتورة فارغة' });
    }
    
    try {
        const invoiceId = Date.now();
        const finalInvoiceNumber = invoiceNumber || `INV-${invoiceId.toString().slice(-8)}`;
        
        await db.query('START TRANSACTION');
        
        await db.query(
            `INSERT INTO sale_invoices (
                id, invoiceNumber, date, time, customer, seller, 
                subtotal, wholesaleDiscount, extraDiscount, total, 
                paid, \`change\`, paymentMethod, transactionNumber, 
                deliveryMethod, deliveryAddress, createdBy
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                invoiceId, finalInvoiceNumber, date || new Date().toISOString().slice(0, 10),
                new Date().toLocaleTimeString('ar-EG'), customer || 'عميل نقدي', seller || 'system',
                subtotal || 0, wholesaleDiscount || 0, extraDiscount || 0, total || 0,
                paid || 0, (paid || 0) - (total || 0), paymentMethod || 'cash', transactionNumber || '',
                deliveryMethod || 'pickup', deliveryAddress || '', 'system'
            ]
        );
        
        for (const item of items) {
            await db.query(
                `INSERT INTO sale_invoice_items (invoiceId, productId, productName, quantity, price, originalPrice) 
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [invoiceId, item.productId, item.productName, item.quantity, item.price, item.originalPrice || item.price]
            );
            
            await db.query('UPDATE stock SET quantity = quantity - ? WHERE productId = ?', [item.quantity, item.productId]);
        }
        
        await db.query('COMMIT');
        
        // إرسال إشعار فوري عند إضافة فاتورة بيع
        await notifyNewInvoice('sale', finalInvoiceNumber, customer || 'عميل نقدي', total);
        
        // فحص المخزون المنخفض بعد البيع
        setTimeout(() => {
            checkLowStockAndNotify(db);
        }, 1000);
        
        res.json({ success: true, message: 'تم إضافة الفاتورة بنجاح', data: { id: invoiceId, invoiceNumber: finalInvoiceNumber } });
    } catch (error) {
        await db.query('ROLLBACK');
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في إضافة الفاتورة', error: error.message });
    }
});

// GET - جلب جميع فواتير البيع
app.get('/api/sales', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM sale_invoices ORDER BY date DESC, id DESC');
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في جلب الفواتير', error: error.message });
    }
});

// GET - جلب فاتورة معينة
app.get('/api/sales/:invoiceNumber', async (req, res) => {
    try {
        const [invoice] = await db.query('SELECT * FROM sale_invoices WHERE invoiceNumber = ?', [req.params.invoiceNumber]);
        
        if (invoice.length === 0) {
            return res.status(404).json({ success: false, message: 'الفاتورة غير موجودة' });
        }
        
        const [items] = await db.query('SELECT * FROM sale_invoice_items WHERE invoiceId = ?', [invoice[0].id]);
        
        res.json({ success: true, data: { ...invoice[0], items } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في جلب الفاتورة', error: error.message });
    }
});

// DELETE - حذف فاتورة بيع (لزر مسح البيانات)
app.delete('/api/sales/:id', async (req, res) => {
    try {
        await db.query('DELETE FROM sale_invoices WHERE id = ?', [req.params.id]);
        res.json({ success: true, message: 'تم حذف الفاتورة بنجاح' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في حذف الفاتورة', error: error.message });
    }
});

// ========== API فواتير الشراء (Purchases) ==========

// GET - جلب جميع فواتير الشراء
app.get('/api/purchases', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM purchase_invoices ORDER BY date DESC, id DESC');
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error('Error in /api/purchases:', error);
        res.status(500).json({ success: false, message: 'خطأ في جلب فواتير الشراء', error: error.message });
    }
});

// GET - جلب فاتورة شراء معينة
app.get('/api/purchases/:invoiceNumber', async (req, res) => {
    try {
        const [invoice] = await db.query('SELECT * FROM purchase_invoices WHERE invoiceNumber = ?', [req.params.invoiceNumber]);
        
        if (invoice.length === 0) {
            return res.status(404).json({ success: false, message: 'الفاتورة غير موجودة' });
        }
        
        const [items] = await db.query('SELECT * FROM purchase_invoice_items WHERE invoiceId = ?', [invoice[0].id]);
        
        res.json({ success: true, data: { ...invoice[0], items } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في جلب الفاتورة', error: error.message });
    }
});

// POST - إضافة فاتورة شراء جديدة
app.post('/api/purchases', async (req, res) => {
    const { invoiceNumber, date, supplier, items, total } = req.body;
    
    if (!items || items.length === 0) {
        return res.status(400).json({ success: false, message: 'الفاتورة فارغة' });
    }
    
    if (!supplier) {
        return res.status(400).json({ success: false, message: 'اسم المورد مطلوب' });
    }
    
    try {
        const invoiceId = Date.now();
        const finalInvoiceNumber = invoiceNumber || `PUR-${invoiceId.toString().slice(-8)}`;
        
        await db.query('START TRANSACTION');
        
        await db.query(
            `INSERT INTO purchase_invoices (id, invoiceNumber, date, supplier, total, createdBy) 
             VALUES (?, ?, ?, ?, ?, ?)`,
            [invoiceId, finalInvoiceNumber, date || new Date().toISOString().slice(0, 10), supplier, total || 0, 'system']
        );
        
        for (const item of items) {
            await db.query(
                `INSERT INTO purchase_invoice_items (invoiceId, productId, productName, quantity, price, locationId) 
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [invoiceId, item.productId, item.productName, item.quantity, item.price, 1]
            );
            
            // تحديث المخزون (زيادة الكمية)
            const [existing] = await db.query('SELECT * FROM stock WHERE productId = ?', [item.productId]);
            if (existing.length === 0) {
                await db.query('INSERT INTO stock (productId, quantity, locationId) VALUES (?, ?, 1)', [item.productId, item.quantity]);
            } else {
                await db.query('UPDATE stock SET quantity = quantity + ? WHERE productId = ?', [item.quantity, item.productId]);
            }
        }
        
        await db.query('COMMIT');
        
        // إرسال إشعار فوري عند إضافة فاتورة شراء
        await notifyNewInvoice('purchase', finalInvoiceNumber, supplier, total);
        
        // فحص المخزون المنخفض بعد الشراء (يمكن يقلل التنبيهات)
        setTimeout(() => {
            checkLowStockAndNotify(db);
        }, 1000);
        
        res.json({ success: true, message: 'تم إضافة فاتورة الشراء بنجاح', data: { id: invoiceId, invoiceNumber: finalInvoiceNumber } });
    } catch (error) {
        await db.query('ROLLBACK');
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في إضافة فاتورة الشراء', error: error.message });
    }
});

// DELETE - حذف فاتورة شراء (لزر مسح البيانات)
app.delete('/api/purchases/:id', async (req, res) => {
    try {
        await db.query('DELETE FROM purchase_invoices WHERE id = ?', [req.params.id]);
        res.json({ success: true, message: 'تم حذف الفاتورة بنجاح' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في حذف الفاتورة', error: error.message });
    }
});

// ========== API سجل الحركات (Audit Log) ==========

// GET - جلب سجل الحركات
app.get('/api/audit', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM audit_log ORDER BY date DESC, id DESC LIMIT 500');
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error('Error in /api/audit:', error);
        res.status(500).json({ success: false, message: 'خطأ في جلب سجل الحركات', error: error.message });
    }
});

// POST - إضافة حركة جديدة إلى السجل
app.post('/api/audit', async (req, res) => {
    const { action, user } = req.body;
    
    if (!action) {
        return res.status(400).json({ success: false, message: 'الحركة مطلوبة' });
    }
    
    try {
        const id = Date.now();
        const userName = user || 'نظام';
        const device = req.headers['user-agent'] || 'غير معروف';
        await db.query(
            `INSERT INTO audit_log (id, date, user, action, device) VALUES (?, NOW(), ?, ?, ?)`,
            [id, userName, action, device]
        );
        res.json({ success: true, message: 'تم تسجيل الحركة' });
    } catch (error) {
        console.error('Error adding audit log:', error);
        res.status(500).json({ success: false, message: 'خطأ في تسجيل الحركة', error: error.message });
    }
});

// ========== API المرتجعات (Returns) الجديد ==========

// GET - جلب جميع المرتجعات
app.get('/api/returns', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM returns ORDER BY date DESC, id DESC');
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error('Error in /api/returns:', error);
        // إذا كان الجدول غير موجود، نرجع مصفوفة فارغة
        res.json({ success: true, data: [] });
    }
});

// POST - إضافة مرتجع جديد
app.post('/api/returns', async (req, res) => {
    const { returnNumber, date, type, invoiceNumber, party, items, total, reason, createdBy } = req.body;
    
    if (!items || items.length === 0) {
        return res.status(400).json({ success: false, message: 'المرتجع فارغ' });
    }
    
    try {
        // التأكد من وجود الجدول
        await db.query(`
            CREATE TABLE IF NOT EXISTS returns (
                id BIGINT PRIMARY KEY,
                returnNumber VARCHAR(50) NOT NULL UNIQUE,
                date DATE NOT NULL,
                type ENUM('sale', 'purchase') NOT NULL,
                invoiceNumber VARCHAR(50) NOT NULL,
                party VARCHAR(255),
                total DECIMAL(10,2) DEFAULT 0,
                reason TEXT,
                createdBy VARCHAR(255),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        
        await db.query(`
            CREATE TABLE IF NOT EXISTS return_items (
                id INT AUTO_INCREMENT PRIMARY KEY,
                returnId BIGINT NOT NULL,
                productId BIGINT NOT NULL,
                productName VARCHAR(255),
                quantity INT DEFAULT 0,
                price DECIMAL(10,2) DEFAULT 0,
                total DECIMAL(10,2) DEFAULT 0,
                FOREIGN KEY (returnId) REFERENCES returns(id) ON DELETE CASCADE
            )
        `);
        
        const returnId = Date.now();
        
        await db.query(
            `INSERT INTO returns (id, returnNumber, date, type, invoiceNumber, party, total, reason, createdBy) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [returnId, returnNumber, date, type, invoiceNumber, party, total, reason, createdBy || 'نظام']
        );
        
        for (const item of items) {
            await db.query(
                `INSERT INTO return_items (returnId, productId, productName, quantity, price, total) 
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [returnId, item.productId, item.productName, item.quantity, item.price, item.total || (item.quantity * item.price)]
            );
        }
        
        broadcastNotification(
            `🔄 مرتجع ${type === 'sale' ? 'مبيعات' : 'مشتريات'} جديد`,
            `تم تسجيل مرتجع رقم ${returnNumber} للـ ${party} بقيمة ${parseFloat(total).toLocaleString()} ج.م`,
            'warning',
            { returnNumber, type, party, total }
        );
        
        res.json({ success: true, message: 'تم إضافة المرتجع بنجاح', data: { id: returnId, returnNumber } });
    } catch (error) {
        console.error('Error adding return:', error);
        res.status(500).json({ success: false, message: 'خطأ في إضافة المرتجع', error: error.message });
    }
});

// DELETE - حذف مرتجع
app.delete('/api/returns/:id', async (req, res) => {
    try {
        await db.query('DELETE FROM returns WHERE id = ?', [req.params.id]);
        res.json({ success: true, message: 'تم حذف المرتجع بنجاح' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'خطأ في حذف المرتجع', error: error.message });
    }
});

// ========== تشغيل السيرفر ==========
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 السيرفر شغال على http://localhost:${PORT}`);
    console.log(`🔌 WebSocket شغال على ws://localhost:8080`);
    console.log(`📡 اختبر الرابط: http://localhost:${PORT}/api/test`);
    console.log(`\n🔐 API المصادقة:`);
    console.log(`   POST تسجيل دخول: http://localhost:${PORT}/api/auth/login`);
    console.log(`   POST إنشاء حساب: http://localhost:${PORT}/api/auth/register`);
    console.log(`\n📦 API المنتجات: http://localhost:${PORT}/api/products`);
    console.log(`📊 API المخزون: http://localhost:${PORT}/api/stock`);
    console.log(`🧾 API فواتير البيع: http://localhost:${PORT}/api/sales`);
    console.log(`📋 API فواتير الشراء: http://localhost:${PORT}/api/purchases`);
    console.log(`🏢 API الموردين: http://localhost:${PORT}/api/suppliers`);
    console.log(`📍 API الأماكن: http://localhost:${PORT}/api/locations`);
    console.log(`👥 API العملاء: http://localhost:${PORT}/api/customers`);
    console.log(`📜 API سجل الحركات: http://localhost:${PORT}/api/audit`);
    console.log(`🔄 API المرتجعات: http://localhost:${PORT}/api/returns`);
    console.log(`\n🗑️  API الحذف:`);
    console.log(`   DELETE فاتورة بيع: http://localhost:${PORT}/api/sales/:id`);
    console.log(`   DELETE فاتورة شراء: http://localhost:${PORT}/api/purchases/:id`);
    console.log(`   POST مسح المخزون: http://localhost:${PORT}/api/stock/clear`);
    console.log(`\n⚡ الإشعارات الفورية (WebSocket):`);
    console.log(`   - تنبيهات المخزون المنخفض كل 30 ثانية`);
    console.log(`   - إشعارات عند إضافة فواتير جديدة`);
    console.log(`   - إشعارات عند إضافة/حذف منتجات وعملاء وموردين`);
});