// src/config/database.js
const mysql = require("mysql2/promise");

// إعداد اتصال قاعدة البيانات مع SSL (مهم جداً لـ Aiven)
const pool = mysql.createPool({
  host: "inventory-db-anas-5e9b.k.aivencloud.com",
  port: 24706,
  user: "avnadmin",
  password: "AVNS_bPvskC49QtvMtVX01e9",
  database: "defaultdb",
  ssl: {
    rejectUnauthorized: true, // لازم عشان SSL
  },
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// دالة اختبار الاتصال
async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log("✅ اتصال قاعدة البيانات ناجح!");
    connection.release();
    return true;
  } catch (error) {
    console.error("❌ فشل اتصال قاعدة البيانات:", error.message);
    return false;
  }
}

module.exports = { pool, testConnection };
