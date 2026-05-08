const mysql = require('mysql2');
require('dotenv').config();

// إنشاء اتصال مباشر (بدون Pool) للاختبار
const connection = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'inventory_db',
    port: 3306
});

// محاولة الاتصال
connection.connect((err) => {
    if (err) {
        console.error('❌ خطأ في الاتصال بقاعدة البيانات:', err.message);
        console.error('تأكد من:');
        console.error('1. XAMPP شغال');
        console.error('2. MySQL شغال في XAMPP');
        console.error('3. قاعدة البيانات inventory_db موجودة');
        return;
    }
    console.log('✅ تم الاتصال بقاعدة البيانات بنجاح!');
});

// تحويل الاتصال إلى Promise
const promiseConnection = connection.promise();

module.exports = promiseConnection;