// check-permission.js
// ========== نظام حماية الصفحات ==========

const PERMISSIONS = {
    PRODUCT_VIEW: 'product.view',
    PRODUCT_PRICE_EDIT: 'product.price.edit',
    SALE_CREATE: 'sale.create',
    PURCHASE_CREATE: 'purchase.create',
    STOCK_VIEW: 'stock.view',
    CUSTOMER_VIEW: 'customer.view',
    SUPPLIER_VIEW: 'supplier.view',
    LOCATION_VIEW: 'location.view',
    REPORTS_VIEW: 'reports.view',
    AUDIT_VIEW: 'audit.view',
};

// صلاحيات كل دور
const ROLE_PERMISSIONS = {
    admin: Object.values(PERMISSIONS),  // المدير عنده كل الصلاحيات
    
    storekeeper: [
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.PURCHASE_CREATE,
        PERMISSIONS.STOCK_VIEW,
    ],
    
    cashier: [
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.SALE_CREATE,
        PERMISSIONS.CUSTOMER_VIEW,
    ],
};

// دالة التحقق من الصلاحية
function checkPagePermission(requiredPermission) {
    const currentUser = JSON.parse(localStorage.getItem('currentUser'));
    
    if (!currentUser) {
        window.location.href = 'login.html';
        return false;
    }
    
    const userPermissions = ROLE_PERMISSIONS[currentUser.role] || [];
    
    if (requiredPermission && !userPermissions.includes(requiredPermission)) {
        // لو مش عنده صلاحية، يتحول للصفحة المناسبة
        if (currentUser.role === 'storekeeper') {
            window.location.href = 'storekeeper.html';
        } else if (currentUser.role === 'cashier') {
            window.location.href = 'pos.html';
        } else {
            window.location.href = 'index.html';
        }
        return false;
    }
    
    return true;
}