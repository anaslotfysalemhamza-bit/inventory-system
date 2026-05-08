// ========== صلاحيات القائمة الجانبية لكل دور ==========
const roleMenus = {
  admin: [
    { icon: "fas fa-tachometer-alt", name: "لوحة التحكم", link: "index.html" },
    { icon: "fas fa-boxes", name: "المنتجات", link: "products.html" },
    {
      icon: "fas fa-chart-line",
      name: "تحديث الأسعار",
      link: "price_update.html",
    },
    { icon: "fas fa-map-marker-alt", name: "الأماكن", link: "locations.html" },
    {
      icon: "fas fa-truck-loading",
      name: "فاتورة شراء",
      link: "purchase.html",
    },
    { icon: "fas fa-shopping-cart", name: "فاتورة بيع", link: "sale.html" },
    { icon: "fas fa-users", name: "العملاء", link: "customers.html" },
    { icon: "fas fa-truck", name: "الموردين", link: "suppliers.html" },
    { icon: "fas fa-undo-alt", name: "المرتجعات", link: "returns.html" },
    { icon: "fas fa-history", name: "سجل الحركات", link: "audit.html" },
    { icon: "fas fa-warehouse", name: "المخزون الحالي", link: "stock.html" },
    { icon: "fas fa-chart-pie", name: "التقارير", link: "reports.html" },
  ],
  storekeeper: [
    {
      icon: "fas fa-tachometer-alt",
      name: "الرئيسية",
      link: "storekeeper.html",
    },
    { icon: "fas fa-boxes", name: "المنتجات", link: "products.html" },
    {
      icon: "fas fa-chart-line",
      name: "تحديث الأسعار",
      link: "price_update.html",
    },
    { icon: "fas fa-map-marker-alt", name: "الأماكن", link: "locations.html" },
    {
      icon: "fas fa-truck-loading",
      name: "فاتورة شراء",
      link: "purchase.html",
    },
    { icon: "fas fa-warehouse", name: "المخزون الحالي", link: "stock.html" },
    { icon: "fas fa-chart-pie", name: "التقارير", link: "reports.html" },
  ],
  cashier: [
    { icon: "fas fa-cash-register", name: "نظام الكاشير", link: "pos.html" },
  ],
};

// ========== الحصول على اسم الملف الحالي من الرابط ==========
function getCurrentPage() {
  const path = window.location.pathname;
  const page = path.substring(path.lastIndexOf("/") + 1);
  return page;
}

// ========== دالة توليد القائمة الجانبية مع تحديد الصفحة النشطة ==========
function generateSidebar() {
  const currentUser = JSON.parse(localStorage.getItem("currentUser"));
  if (!currentUser) return;

  const role = currentUser.role;
  const menus = roleMenus[role] || roleMenus.cashier;
  const currentPage = getCurrentPage();

  let sidebarHTML = `
        <div class="sidebar-header">
            <div class="logo">
                <i class="fas fa-crown"></i>
                <span>مخزني</span>
            </div>
            <button class="close-sidebar" id="closeSidebar">
                <i class="fas fa-times"></i>
            </button>
        </div>
        <nav class="sidebar-nav">
    `;

  for (let menu of menus) {
    // مقارنة اسم الملف الحالي مع رابط القائمة
    const isActive =
      currentPage === menu.link ||
      (menu.link === "index.html" && currentPage === "") ||
      (menu.link === "storekeeper.html" && currentPage === "storekeeper.html");

    const activeClass = isActive ? "active" : "";

    sidebarHTML += `
            <a href="${menu.link}" class="nav-item ${activeClass}">
                <i class="${menu.icon}"></i>
                <span>${menu.name}</span>
            </a>
        `;
  }

  sidebarHTML += `
        </nav>
        <div class="sidebar-footer">
            <button class="logout-btn" onclick="logout()">
                <i class="fas fa-sign-out-alt"></i> تسجيل خروج
            </button>
        </div>
    `;

  // حفظ القائمة في localStorage عشان الصفحات تستخدمها
  localStorage.setItem("sidebarHTML", sidebarHTML);
  return sidebarHTML;
}

// ========== دالة عرض القائمة في الصفحة ==========
function renderSidebar() {
  const sidebar = document.getElementById("sidebar");
  if (sidebar) {
    const sidebarHTML = localStorage.getItem("sidebarHTML");
    if (sidebarHTML) {
      sidebar.innerHTML = sidebarHTML;
    } else {
      sidebar.innerHTML = generateSidebar();
    }
    reattachSidebarEvents();
    // تحديث الـ active بعد التحميل
    highlightCurrentPage();
  }
}

// ========== تحديد الصفحة الحالية بعد تحميل السايدبار ==========
function highlightCurrentPage() {
  const currentPage = getCurrentPage();
  const navItems = document.querySelectorAll(".nav-item");

  navItems.forEach((item) => {
    const link = item.getAttribute("href");
    if (link === currentPage) {
      item.classList.add("active");
    } else if (currentPage === "" && link === "index.html") {
      item.classList.add("active");
    } else if (
      currentPage === "storekeeper.html" &&
      link === "storekeeper.html"
    ) {
      item.classList.add("active");
    } else {
      // لو فيه active تاني، نشيله
      if (item.classList.contains("active") && link !== currentPage) {
        item.classList.remove("active");
      }
    }
  });
}

// ========== إعادة ربط الأحداث ==========
function reattachSidebarEvents() {
  const closeSidebar = document.getElementById("closeSidebar");
  const menuToggle = document.getElementById("menuToggle");
  const sidebar = document.getElementById("sidebar");

  if (closeSidebar) {
    closeSidebar.onclick = () => sidebar.classList.remove("open");
  }

  if (menuToggle) {
    menuToggle.onclick = () => sidebar.classList.add("open");
  }

  document.addEventListener("click", (e) => {
    if (window.innerWidth <= 992) {
      if (
        sidebar &&
        !sidebar.contains(e.target) &&
        menuToggle &&
        !menuToggle.contains(e.target)
      ) {
        sidebar.classList.remove("open");
      }
    }
  });
}

// ========== تحديث القائمة عند تغيير المستخدم ==========
function updateSidebarForUser() {
  generateSidebar();
  renderSidebar();
}

// ========== تسجيل الخروج ==========
function logout() {
  localStorage.removeItem("currentUser");
  localStorage.removeItem("sidebarHTML");
  window.location.href = "login.html";
}

// ========== تشغيل القائمة عند تحميل الصفحة ==========
document.addEventListener("DOMContentLoaded", () => {
  renderSidebar();
});

// ========== دالة للتحقق من الصلاحية ومنع الوصول غير المصرح به ==========
function checkPageAccess(allowedRoles) {
  const currentUser = JSON.parse(localStorage.getItem("currentUser"));
  if (!currentUser) {
    window.location.href = "login.html";
    return false;
  }
  if (allowedRoles && !allowedRoles.includes(currentUser.role)) {
    if (currentUser.role === "storekeeper") {
      window.location.href = "storekeeper.html";
    } else if (currentUser.role === "cashier") {
      window.location.href = "pos.html";
    } else {
      window.location.href = "login.html";
    }
    return false;
  }
  return true;
}

// ========== تصدير الدوال للاستخدام في الصفحات ==========
window.checkPageAccess = checkPageAccess;
window.logout = logout;

// ========== فلترة القائمة الجانبية حسب الصلاحيات ==========
function filterMenuByPermissions(menus) {
  const filtered = [];
  
  for (const menu of menus) {
    // تحديد الصلاحية المطلوبة لكل صفحة
    const pagePermission = {
      'index.html': PERMISSIONS?.REPORTS_VIEW,
      'storekeeper.html': PERMISSIONS?.STOCK_VIEW,
      'products.html': PERMISSIONS?.PRODUCT_VIEW,
      'price_update.html': PERMISSIONS?.PRODUCT_PRICE_EDIT,
      'locations.html': PERMISSIONS?.LOCATION_VIEW,
      'purchase.html': PERMISSIONS?.PURCHASE_CREATE,
      'sale.html': PERMISSIONS?.SALE_CREATE,
      'customers.html': PERMISSIONS?.CUSTOMER_VIEW,
      'suppliers.html': PERMISSIONS?.SUPPLIER_VIEW,
      'returns.html': PERMISSIONS?.SALE_CREATE,
      'audit.html': PERMISSIONS?.AUDIT_VIEW,
      'stock.html': PERMISSIONS?.STOCK_VIEW,
      'reports.html': PERMISSIONS?.REPORTS_VIEW,
      'pos.html': PERMISSIONS?.SALE_CREATE,
    };
    
    const requiredPerm = pagePermission[menu.link];
    if (!requiredPerm || window.can?.(requiredPerm)) {
      filtered.push(menu);
    }
  }
  
  return filtered;
}

// تعديل دالة generateSidebar الأصلية
const originalGenerateSidebar = generateSidebar;
window.generateSidebar = function() {
  const currentUser = JSON.parse(localStorage.getItem("currentUser"));
  if (!currentUser) return;
  
  const role = currentUser.role;
  let menus = roleMenus[role] || roleMenus.cashier;
  
  // فلترة القائمة حسب الصلاحيات
  if (window.can) {
    menus = filterMenuByPermissions(menus);
  }
  
  const currentPage = getCurrentPage();
  
  let sidebarHTML = `
        <div class="sidebar-header">
            <div class="logo">
                <i class="fas fa-crown"></i>
                <span>مخزني</span>
            </div>
            <button class="close-sidebar" id="closeSidebar">
                <i class="fas fa-times"></i>
            </button>
        </div>
        <nav class="sidebar-nav">
    `;
  
  for (let menu of menus) {
    const isActive = currentPage === menu.link || (menu.link === "index.html" && currentPage === "");
    const activeClass = isActive ? "active" : "";
    
    sidebarHTML += `
            <a href="${menu.link}" class="nav-item ${activeClass}">
                <i class="${menu.icon}"></i>
                <span>${menu.name}</span>
            </a>
        `;
  }
  
  sidebarHTML += `
        </nav>
        <div class="sidebar-footer">
            <button class="logout-btn" onclick="logout()">
                <i class="fas fa-sign-out-alt"></i> تسجيل خروج
            </button>
        </div>
    `;
  
  localStorage.setItem("sidebarHTML", sidebarHTML);
  return sidebarHTML;
};
