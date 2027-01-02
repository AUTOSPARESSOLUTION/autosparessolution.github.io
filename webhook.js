
// ============================================================
// 🚀 ASSIST WhatsApp Webhook v3.1 - COMPLETE INTEGRATED
// ============================================================

const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const compression = require('compression');
const { LRUCache } = require('lru-cache');

// 🔐 SYNC APPROVAL — loaded early so setNotifier works
const syncApproval = require('./modules/sync-approval');
const {
    processDistributorFile,
    getDistributorsForPart,
    resolvePartStockAndSource,
    ensureDistributorTable
} = require('./modules/distributor-stock');
// ============================================================
// 📁 ENSURE DIRECTORIES EXIST
// ============================================================

const dirs = ['db', 'logs', 'uploads', 'temp', 'invoices', 'data', 'backups', 'documents', 'archives','downloads'];
dirs.forEach(dir => {
    const dirPath = path.join(__dirname, dir);
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
        console.log(`📁 Created directory: ${dir}`);
    }
});

// ============================================================
// 📦 IMPORT MODULES
// ============================================================

const db = require('./modules/database');
const { dbRun, dbGet, dbAll, initDatabase, migratePaymentTables } = require('./modules/database');
const { importCSV } = require('./modules/csv-loader');
const { parseOrder, extractPartNumber, extractQuantity, parseOrderWithDescription } = require('./modules/order-parser');
const scheduler = require('./modules/scheduler');
const invoice = require('./modules/invoice');
// ============================================================
// 🗄️ MONGODB SYNC MODULE
// ============================================================

const mongoSync = require('./modules/mongo-sync');
// ============================================================
// 🖼️ PRODUCT IMAGES MODULE
// ============================================================

const productImages = require('./modules/product-images');
// 🎨 DYNAMIC BRAND MANAGER
let brandManager = null;
try {
    brandManager = require('./modules/brand-config');
    console.log('✅ Brand Manager loaded');
} catch(e) {
    console.log('⚠️ Brand Manager not found, using fallback');
    brandManager = {
        getActiveBrands: () => [],
        getBrandsForWhatsApp: () => [],
        getBrandTextList: () => 'RANE, TVS, WABCO, RBL, RML, GIRLING, LMM, M&M, MTBL, STL, VF',
        updateBrands: async () => false,
        brands: [],
        getSummary: () => ({ total: 0, active: 0 })
    };
}

// 🎨 BRAND COLLAGE GENERATOR
let brandCollage = null;
try {
    brandCollage = require('./modules/brand-collage');
    console.log('✅ Brand Collage Generator loaded');
} catch(e) {
    console.log('⚠️ Brand Collage Generator not found');
    brandCollage = {
        generateWelcomeBrochure: async () => null,
        cleanupTempFiles: () => {}
    };
}
// 🔄 DYNAMIC FILE WATCHER
// 🔄 DYNAMIC FILE WATCHER
let fileWatcher = null;
try {
    fileWatcher = require('./modules/file-watcher');
    console.log('✅ File Watcher loaded');
    
    // The enhancedLoader is now defined inside the file-watcher module
    // No need to inject it here
    
} catch(e) {
    console.log('⚠️ File Watcher not found');
    fileWatcher = {
        startWatching: () => {},
        stopWatching: () => {},
        getStatus: () => ({}),
        getProcessedFiles: () => []
    };
}
// 🖼️ SHARP FOR IMAGE PROCESSING - PASTE HERE ⬇️⬇️⬇️
let sharp = null;
try {
    sharp = require('sharp');
    console.log('✅ Sharp loaded for image processing');
} catch(e) {
    console.log('⚠️ Sharp not available, image enhancement disabled');
}
// 🖼️ SHARP FOR IMAGE PROCESSING - PASTE HERE ⬆️⬆️⬆️

// Optional modules with fallbacks
let customerLog = null;
try { customerLog = require('./modules/customer-log'); } catch(e) { 
    customerLog = { 
        logEnquiry: async () => {}, 
        getEnquiryStats: async () => ({}), 
        getWaitingNotifications: async () => [],
        trackOutOfStock: async () => {},
        notifyRestock: async () => ({ notified: 0, failed: 0 })
    };
}

let dealerIntelligence = null;
try { dealerIntelligence = require('./modules/dealer-intelligence'); } catch(e) { 
    dealerIntelligence = { 
        getDealerOffersForCustomer: async () => ({ customer: null, offers: [] }), 
        init: () => {} 
    };
}

let supplierVendor = null;
try { supplierVendor = require('./modules/supplier-vendor'); } catch(e) { supplierVendor = {}; }

let supplierEnquiry = null;
try { supplierEnquiry = require('./modules/supplier-enquiry'); } catch(e) { supplierEnquiry = {}; }

let geminiPurchase = null;
try { geminiPurchase = require('./modules/gemini-purchase'); } catch(e) { geminiPurchase = { extractPurchaseInvoiceWithGemini: async () => null }; }

let geminiPayment = null;
try { geminiPayment = require('./modules/gemini-payment'); } catch(e) { geminiPayment = { extractPaymentWithGemini: async () => null }; }

let payment = null;
try { payment = require('./modules/payment'); } catch(e) { payment = { recordSupplierPayment: async () => ({}), recordCustomerPayment: async () => ({}) }; }

let deliverySystem = null;
try { deliverySystem = require('./modules/delivery-system'); } catch(e) { deliverySystem = { processOrderDelivery: async () => null }; }

let vendorManagement = null;
try { vendorManagement = require('./modules/vendor-management'); } catch(e) { vendorManagement = { getAllVendors: async () => [] }; }

let XLSX = null;
try { XLSX = require('xlsx'); } catch(e) {}

let ExcelJS = null;
try { ExcelJS = require('exceljs'); } catch(e) {}

let PdfPrinter = null;
try { PdfPrinter = require('pdfmake'); } catch(e) {}

let pdfParse = null;
try { pdfParse = require('pdf-parse'); } catch(e) {}


let Tesseract = null;
try { Tesseract = require('tesseract.js'); } catch(e) {}

// ============================================================
// 🆕 NEW MODULES FOR ENHANCED SYSTEM - PASTE HERE ⬇️
// ============================================================

const orderRouter = require('./modules/order-router-v2');
const supplierPortal = require('./modules/supplier-portal');
const customerEngagement = require('./modules/customer-engagement');
const productCoverage = require('./modules/product-coverage');

// Pending registrations for first-time users
const pendingRegistration = new Map();
// ============================================================
// 🆕 ADD THIS ONE LINE ⬇️⬇️⬇️
// ============================================================

const enhancedSearch = require('./modules/enhanced-search');

// ============================================================
// 📁 AUTO SPARES JSON IMPORT SYSTEM
// ============================================================
// ============================================================
// 📁 CSV HELPER FUNCTIONS - DYNAMIC TOTAL CALCULATION
// ============================================================

async function getCSVFiles() {
    try {
        const csvDir = path.join(__dirname);
        const files = fs.readdirSync(csvDir);
        return files.filter(f => f.endsWith('.csv') && f.startsWith('prices-'));
    } catch (e) {
        console.error('⚠️ Error reading CSV files:', e.message);
        return [];
    }
}

async function calculateTotalRows(csvFiles) {
    let totalRows = 0;
    
    for (const file of csvFiles) {
        try {
            const filePath = path.join(__dirname, file);
            const stats = fs.statSync(filePath);
            
            if (stats.size > 1000000) {
                const estimatedRows = Math.round((stats.size / 1024 / 1024) * 50000);
                totalRows += estimatedRows;
            } else {
                const content = fs.readFileSync(filePath, 'utf8');
                const lines = content.split('\n').length;
                totalRows += lines - 1;
            }
        } catch (e) {
            console.log(`⚠️ Could not read ${file}:`, e.message);
        }
    }
    
    return totalRows;
}

// Store global variables
global.expectedTotalProducts = 0;
global.importStartTime = Date.now();
global.lastProgress = {};

async function updateExpectedTotal() {
    try {
        const csvFiles = await getCSVFiles();
        const total = await calculateTotalRows(csvFiles);
        global.expectedTotalProducts = total;
        console.log(`📊 Expected total: ${total.toLocaleString()} products from ${csvFiles.length} CSV files`);
        return total;
    } catch (e) {
        console.error('⚠️ Error updating expected total:', e.message);
        return 0;
    }
}


// ============================================================
// 📁 JSON STORAGE PATHS
// ============================================================

const JSON_STORAGE = {
    fullBackup: path.join(__dirname, 'data', 'autospares_backup.json'),
    customers: path.join(__dirname, 'data', 'customers.json'),
    suppliers: path.join(__dirname, 'data', 'suppliers.json'),
    products: path.join(__dirname, 'data', 'products.json'),
    invoices: path.join(__dirname, 'data', 'invoices.json'),
    purchaseInvoices: path.join(__dirname, 'data', 'purchaseInvoices.json'),
    customerPayments: path.join(__dirname, 'data', 'customerPayments.json'),
    supplierPayments: path.join(__dirname, 'data', 'supplierPayments.json'),
    customerLedger: path.join(__dirname, 'data', 'customerLedger.json'),
    supplierLedger: path.join(__dirname, 'data', 'supplierLedger.json'),
    inventoryTransactions: path.join(__dirname, 'data', 'inventoryTransactions.json'),
    proformas: path.join(__dirname, 'data', 'proformas.json'),
    quotations: path.join(__dirname, 'data', 'quotations.json'),
    users: path.join(__dirname, 'data', 'users.json')
};

// Ensure data directory exists
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
    console.log('📁 Created data directory');
}

// 1️⃣ IMPORT FULL BACKUP JSON - UPDATED WITH FIXES
// 1️⃣ IMPORT FULL BACKUP JSON - COMPLETE DEBUG VERSION
// 1️⃣ IMPORT FULL BACKUP JSON - CORRECTED VERSION
async function importFullBackup(filePath = JSON_STORAGE.fullBackup) {
    try {
        if (!fs.existsSync(filePath)) {
            console.log(`⚠️ Backup JSON not found: ${filePath}`);
            return { success: false, message: 'File not found' };
        }

        console.log('📥 Loading full backup JSON...');
        const data = fs.readFileSync(filePath, 'utf8');
        const backup = JSON.parse(data);
        
        // ============================================================
        // 📦 PARSE CUSTOMER PAYMENTS
        // ============================================================
        let customerPayments = [];
        console.log(`🔍 Checking customerPayments...`);
        
        try {
            if (backup.customerPayments) {
                // If it's a string, parse it
                if (typeof backup.customerPayments === 'string') {
                    const parsed = JSON.parse(backup.customerPayments);
                    customerPayments = Array.isArray(parsed) ? parsed : [parsed];
                    console.log(`✅ Parsed ${customerPayments.length} customer payments from string`);
                } 
                // If it's already an array
                else if (Array.isArray(backup.customerPayments)) {
                    customerPayments = backup.customerPayments;
                    console.log(`✅ customerPayments is array: ${customerPayments.length} payments`);
                } 
                // If it's a single object
                else {
                    customerPayments = [backup.customerPayments];
                    console.log(`✅ customerPayments is object: 1 payment`);
                }
            } else {
                console.log(`⚠️ No customerPayments key found`);
            }
        } catch (err) {
            console.error(`❌ Error parsing customerPayments:`, err.message);
            // Try emergency extraction
            if (typeof backup.customerPayments === 'string') {
                const match = backup.customerPayments.match(/\[[\s\S]*\]/);
                if (match) {
                    try {
                        const parsed = JSON.parse(match[0]);
                        customerPayments = Array.isArray(parsed) ? parsed : [parsed];
                        console.log(`✅ Emergency extraction: ${customerPayments.length} payments`);
                    } catch (e) {}
                }
            }
        }
        console.log(`💰 customerPayments: ${customerPayments.length} payments`);

        // ============================================================
        // 📦 PARSE SUPPLIER PAYMENTS
        // ============================================================
        let supplierPayments = [];
        console.log(`🔍 Checking supplierPayments...`);
        
        try {
            if (backup.supplierPayments) {
                if (typeof backup.supplierPayments === 'string') {
                    const parsed = JSON.parse(backup.supplierPayments);
                    supplierPayments = Array.isArray(parsed) ? parsed : [parsed];
                    console.log(`✅ Parsed ${supplierPayments.length} supplier payments from string`);
                } else if (Array.isArray(backup.supplierPayments)) {
                    supplierPayments = backup.supplierPayments;
                    console.log(`✅ supplierPayments is array: ${supplierPayments.length} payments`);
                } else {
                    supplierPayments = [backup.supplierPayments];
                    console.log(`✅ supplierPayments is object: 1 payment`);
                }
            } else {
                console.log(`⚠️ No supplierPayments key found`);
            }
        } catch (err) {
            console.error(`❌ Error parsing supplierPayments:`, err.message);
            if (typeof backup.supplierPayments === 'string') {
                const match = backup.supplierPayments.match(/\[[\s\S]*\]/);
                if (match) {
                    try {
                        const parsed = JSON.parse(match[0]);
                        supplierPayments = Array.isArray(parsed) ? parsed : [parsed];
                        console.log(`✅ Emergency extraction: ${supplierPayments.length} payments`);
                    } catch (e) {}
                }
            }
        }
        console.log(`💰 supplierPayments: ${supplierPayments.length} payments`);

        // ============================================================
        // 📦 PARSE OTHER DATA
        // ============================================================
        function parseData(data) {
            if (!data) return [];
            if (Array.isArray(data)) return data;
            if (typeof data === 'string') {
                try {
                    const parsed = JSON.parse(data);
                    return Array.isArray(parsed) ? parsed : [parsed];
                } catch (e) {
                    return [];
                }
            }
            if (typeof data === 'object' && data !== null) {
                return [data];
            }
            return [];
        }

        const customers = parseData(backup.customers);
        const suppliers = parseData(backup.suppliers);
        const products = parseData(backup.products);
        const invoices = parseData(backup.allInvoices);
        const purchaseInvoices = parseData(backup.purchaseInvoices);
        const users = parseData(backup.users);

        console.log(`📊 Found data:`, {
            customers: customers.length,
            suppliers: suppliers.length,
            products: products.length,
            invoices: invoices.length,
            purchaseInvoices: purchaseInvoices.length,
            customerPayments: customerPayments.length,
            supplierPayments: supplierPayments.length,
            users: users.length
        });

        const results = {
            customers: 0,
            suppliers: 0,
            products: 0,
            invoices: 0,
            purchaseInvoices: 0,
            customerPayments: 0,
            supplierPayments: 0,
            users: 0
        };

        // Import Customers
        if (customers.length > 0) {
            console.log(`👤 Importing ${customers.length} customers...`);
            results.customers = await importCustomersArray(customers);
        }

        // Import Suppliers
        if (suppliers.length > 0) {
            console.log(`🏢 Importing ${suppliers.length} suppliers...`);
            results.suppliers = await importSuppliersArray(suppliers);
        }

        // Import Products
        if (products.length > 0) {
            console.log(`📦 Importing ${products.length} products...`);
            results.products = await importProductsArray(products);
        }

        // Import Invoices
        if (invoices.length > 0) {
            console.log(`📄 Importing ${invoices.length} invoices...`);
            results.invoices = await importInvoicesArray(invoices);
        }

        // Import Purchase Invoices
        if (purchaseInvoices.length > 0) {
            console.log(`📥 Importing ${purchaseInvoices.length} purchase invoices...`);
            results.purchaseInvoices = await importPurchaseInvoicesArray(purchaseInvoices);
        }

        // ============================================================
        // 💰 IMPORT CUSTOMER PAYMENTS
        // ============================================================
        if (customerPayments.length > 0) {
            console.log(`💰💰💰 Importing ${customerPayments.length} customer payments...`);
            try {
                results.customerPayments = await importCustomerPaymentsArray(customerPayments);
                console.log(`💰💰💰 Imported ${results.customerPayments} customer payments`);
            } catch (err) {
                console.error(`❌ Customer payments import failed:`, err.message);
                results.customerPayments = 0;
            }
        } else {
            console.log(`⚠️ No customer payments to import`);
        }

        // ============================================================
        // 💰 IMPORT SUPPLIER PAYMENTS
        // ============================================================
        if (supplierPayments.length > 0) {
            console.log(`💰💰💰 Importing ${supplierPayments.length} supplier payments...`);
            try {
                results.supplierPayments = await importSupplierPaymentsArray(supplierPayments);
                console.log(`💰💰💰 Imported ${results.supplierPayments} supplier payments`);
            } catch (err) {
                console.error(`❌ Supplier payments import failed:`, err.message);
                results.supplierPayments = 0;
            }
        } else {
            console.log(`⚠️ No supplier payments to import`);
        }

        // Import Users
        if (users.length > 0) {
            console.log(`👥 Importing ${users.length} users...`);
            results.users = await importUsersArray(users);
        }

        console.log('✅ Full backup import complete!');
        console.log(`   👤 Customers: ${results.customers}`);
        console.log(`   🏢 Suppliers: ${results.suppliers}`);
        console.log(`   📦 Products: ${results.products}`);
        console.log(`   📄 Invoices: ${results.invoices}`);
        console.log(`   📥 Purchase Invoices: ${results.purchaseInvoices}`);
        console.log(`   💰 Customer Payments: ${results.customerPayments}`);
        console.log(`   💰 Supplier Payments: ${results.supplierPayments}`);
        console.log(`   👥 Users: ${results.users}`);

        return { success: true, results };

    } catch (error) {
        console.error('❌ Full backup import error:', error.message);
        console.error(error.stack);
        return { success: false, error: error.message };
    }
}
// 2️⃣ IMPORT CUSTOMERS ARRAY - FIXED with dynamic column handling

// 2️⃣ IMPORT CUSTOMERS ARRAY - ENHANCED FOR JSON STRUCTURE
// 2️⃣ IMPORT CUSTOMERS ARRAY - FIXED to match actual table structure
async function importCustomersArray(customers) {
    let imported = 0;
    let errors = 0;
    let skipped = 0;

    console.log(`📊 Processing ${customers.length} customers...`);

    // Get existing columns in customers table
    const existingColumns = await new Promise((resolve) => {
        db.db.all(`PRAGMA table_info(customers)`, [], (err, rows) => {
            if (err) {
                console.error('❌ Error getting table info:', err.message);
                resolve([]);
            } else {
                resolve(rows.map(r => r.name));
            }
        });
    });
    console.log(`📋 Existing columns in customers: ${existingColumns.join(', ')}`);

    for (const customer of customers) {
        try {
            // Try multiple possible phone field names
            const phone = customer.phone || 
                         customer.mobileNo || 
                         customer.mobile || 
                         customer.phoneNumber ||
                         customer.phoneNumber;

            if (!phone) {
                console.log(`⚠️ Skipping customer - no phone`);
                skipped++;
                continue;
            }

            const cleanPhone = phone.toString().replace(/\D/g, '');
            if (cleanPhone.length < 10) {
                console.log(`⚠️ Skipping customer - invalid phone: ${cleanPhone}`);
                skipped++;
                continue;
            }

            // Check if customer exists
            const existing = await new Promise((resolve) => {
                db.db.get(
                    `SELECT phone FROM customers WHERE phone = ?`,
                    [cleanPhone],
                    (err, row) => resolve(row)
                );
            });

            // Map JSON fields to database fields - MATCH ACTUAL TABLE STRUCTURE
            const customerData = {
                phone: cleanPhone,
                name: customer.name || customer.customerName || `Customer-${cleanPhone.slice(-4)}`,
                email: customer.email || customer.customerEmail || '',
                address: customer.address || '',
                city: customer.district || customer.city || '',
                state: customer.state || '',
                gstin: customer.gstin || customer.gst || '',
                // Use the actual column names from your table
                business: customer.business || customer.company || customer.companyName || '',
                customer_type: customer.customer_type || customer.type || customer.role || 'retail',
                credit_limit: customer.creditLimit || customer.credit_limit || 0,
                customer_code: customer.customerCode || customer.customer_code || '',
                status: customer.status || 'active',
                total_purchases: customer.totalPurchased || customer.total_purchased || customer.total_spent || 0,
                // These might not exist in your table - check carefully
                outstanding: customer.outstanding || 0,
                total_orders: customer.totalOrders || customer.total_orders || 0
            };

            if (existing) {
                // Build dynamic UPDATE - ONLY use columns that exist
                const setFields = [];
                const setValues = [];
                
                // Only include fields that actually exist in the table
                const fieldMap = {
                    name: customerData.name,
                    email: customerData.email,
                    address: customerData.address,
                    city: customerData.city,
                    state: customerData.state,
                    gstin: customerData.gstin,
                    business: customerData.business,  // Note: 'business' not 'company_name'
                    customer_type: customerData.customer_type,
                    credit_limit: customerData.credit_limit,
                    customer_code: customerData.customer_code,
                    status: customerData.status,
                    total_purchases: customerData.total_purchases  // Note: 'total_purchases' not 'total_purchased'
                };

                for (const [field, value] of Object.entries(fieldMap)) {
                    if (existingColumns.includes(field) && value !== undefined && value !== null && value !== '') {
                        setFields.push(`${field} = ?`);
                        setValues.push(value);
                    }
                }

                if (setFields.length > 0) {
                    setFields.push('updated_at = CURRENT_TIMESTAMP');
                    setValues.push(cleanPhone);

                    await new Promise((resolve, reject) => {
                        db.db.run(
                            `UPDATE customers SET ${setFields.join(', ')} WHERE phone = ?`,
                            setValues,
                            function(err) {
                                if (err) reject(err);
                                else resolve();
                            }
                        );
                    });
                    console.log(`🔄 Updated customer: ${cleanPhone} - ${customerData.name}`);
                }
            } else {
                // Build dynamic INSERT - ONLY columns that exist
                const fields = ['phone', 'name', 'email', 'address'];
                const values = [cleanPhone, customerData.name, customerData.email, customerData.address];

                // Add optional fields if they exist and have values
                const optionalFields = [
                    { field: 'city', value: customerData.city },
                    { field: 'state', value: customerData.state },
                    { field: 'gstin', value: customerData.gstin },
                    { field: 'business', value: customerData.business },
                    { field: 'customer_type', value: customerData.customer_type || 'retail' },
                    { field: 'credit_limit', value: customerData.credit_limit },
                    { field: 'customer_code', value: customerData.customer_code },
                    { field: 'status', value: customerData.status || 'active' },
                    { field: 'total_purchases', value: customerData.total_purchases }
                ];

                for (const opt of optionalFields) {
                    if (existingColumns.includes(opt.field) && opt.value !== undefined && opt.value !== null && opt.value !== '') {
                        fields.push(opt.field);
                        values.push(opt.value);
                    }
                }

                // Add created_at if it exists
                if (existingColumns.includes('created_at')) {
                    fields.push('created_at');
                    values.push('CURRENT_TIMESTAMP');
                }

                const placeholders = values.map(v => v === 'CURRENT_TIMESTAMP' ? 'CURRENT_TIMESTAMP' : '?');
                const finalValues = values.filter(v => v !== 'CURRENT_TIMESTAMP');
                const query = `INSERT INTO customers (${fields.join(', ')}) VALUES (${placeholders.join(', ')})`;

                await new Promise((resolve, reject) => {
                    db.db.run(query, finalValues, function(err) {
                        if (err) {
                            console.error(`❌ Insert error for ${cleanPhone}:`, err.message);
                            reject(err);
                        } else {
                            resolve();
                        }
                    });
                });
                console.log(`✅ Imported customer: ${cleanPhone} - ${customerData.name}`);
            }
            imported++;
        } catch (err) {
            console.error(`❌ Error importing customer:`, err.message);
            errors++;
        }
    }

    console.log(`📊 Customers: ${imported} imported, ${skipped} skipped, ${errors} errors`);
    return imported;
}
         
// 3️⃣ IMPORT SUPPLIERS ARRAY - FIXED
async function importSuppliersArray(suppliers) {
    let imported = 0;
    let errors = 0;
    let skipped = 0;

    console.log(`📊 Processing ${suppliers.length} suppliers...`);

    // Get existing columns in suppliers table
    const existingColumns = await new Promise((resolve) => {
        db.db.all(`PRAGMA table_info(suppliers)`, [], (err, rows) => {
            if (err) {
                console.error('❌ Error getting table info:', err.message);
                resolve([]);
            } else {
                resolve(rows.map(r => r.name));
            }
        });
    });
    console.log(`📋 Existing columns in suppliers: ${existingColumns.join(', ')}`);

    for (const supplier of suppliers) {
        try {
            const phone = supplier.phone || 
                         supplier.phoneNumber || 
                         supplier.mobile || 
                         supplier.mobileNo ||
                         supplier.contactPhone ||
                         supplier.supplierPhone;
            
            if (!phone) {
                console.log(`⚠️ Skipping supplier - no phone`);
                skipped++;
                continue;
            }

            const cleanPhone = phone.toString().replace(/\D/g, '');
            if (cleanPhone.length < 10) {
                console.log(`⚠️ Skipping supplier - invalid phone: ${cleanPhone}`);
                skipped++;
                continue;
            }

            const existing = await new Promise((resolve) => {
                db.db.get(
                    `SELECT phone FROM suppliers WHERE phone = ?`,
                    [cleanPhone],
                    (err, row) => resolve(row)
                );
            });

            const supplierName = supplier.name || 
                                supplier.supplierName || 
                                supplier.business || 
                                supplier.companyName || 
                                'Unknown';

            if (existing) {
                // Build dynamic UPDATE
                const setFields = [];
                const setValues = [];

                // Always include these fields
                setFields.push('name = ?');
                setValues.push(supplierName);
                setFields.push('email = ?');
                setValues.push(supplier.email || '');
                setFields.push('address = ?');
                setValues.push(supplier.address || '');
                setFields.push('gstin = ?');
                setValues.push(supplier.gstin || supplier.gst || '');
                setFields.push('status = ?');
                setValues.push(supplier.status || 'active');

                // Only add contact_person if column exists
                if (existingColumns.includes('contact_person')) {
                    setFields.push('contact_person = ?');
                    setValues.push(supplier.contactPerson || supplier.contact_person || '');
                }
                if (existingColumns.includes('contact_person_phone')) {
                    setFields.push('contact_person_phone = ?');
                    setValues.push(supplier.contactPersonPhone || supplier.contact_person_phone || '');
                }

                setFields.push('updated_at = CURRENT_TIMESTAMP');
                setValues.push(cleanPhone);

                await new Promise((resolve, reject) => {
                    db.db.run(
                        `UPDATE suppliers SET ${setFields.join(', ')} WHERE phone = ?`,
                        setValues,
                        function(err) {
                            if (err) reject(err);
                            else resolve();
                        }
                    );
                });
                console.log(`🔄 Updated supplier: ${cleanPhone}`);
            } else {
                // Build dynamic INSERT
                const fields = ['name', 'phone', 'email', 'address', 'gstin', 'status'];
                const values = [supplierName, cleanPhone, supplier.email || '', supplier.address || '', supplier.gstin || supplier.gst || '', supplier.status || 'active'];

                if (existingColumns.includes('contact_person') && (supplier.contactPerson || supplier.contact_person)) {
                    fields.push('contact_person');
                    values.push(supplier.contactPerson || supplier.contact_person || '');
                }
                if (existingColumns.includes('contact_person_phone') && (supplier.contactPersonPhone || supplier.contact_person_phone)) {
                    fields.push('contact_person_phone');
                    values.push(supplier.contactPersonPhone || supplier.contact_person_phone || '');
                }

                if (existingColumns.includes('created_at')) {
                    fields.push('created_at');
                    values.push('CURRENT_TIMESTAMP');
                }

                const placeholders = values.map(v => v === 'CURRENT_TIMESTAMP' ? 'CURRENT_TIMESTAMP' : '?');
                const finalValues = values.filter(v => v !== 'CURRENT_TIMESTAMP');
                const query = `INSERT INTO suppliers (${fields.join(', ')}) VALUES (${placeholders.join(', ')})`;

                await new Promise((resolve, reject) => {
                    db.db.run(query, finalValues, function(err) {
                        if (err) reject(err);
                        else resolve();
                    });
                });
                console.log(`✅ Imported supplier: ${cleanPhone} - ${supplierName}`);
            }
            imported++;
        } catch (err) {
            console.error(`❌ Error importing supplier:`, err.message);
            errors++;
        }
    }

    console.log(`📊 Suppliers: ${imported} imported, ${skipped} skipped, ${errors} errors`);
    return imported;
}
// 4️⃣ IMPORT PRODUCTS ARRAY
async function importProductsArray(products) {
    let imported = 0;
    let errors = 0;

    for (const product of products) {
        try {
            const part = product.id || product.sku || product.part;
            if (!part) {
                console.warn('⚠️ Skipping product with no part number:', product);
                errors++;
                continue;
            }

            await new Promise((resolve, reject) => {
                db.db.run(
                    `INSERT OR REPLACE INTO products 
                     (part, description, brand, make, model, stock, list_price, mrp, billing_price, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
                    [
                        part,
                        product.name || product.description || '',
                        product.brand || '',
                        product.make || '',
                        product.model || '',
                        product.currentStock || product.stock || 0,
                        product.price || product.list_price || 0,
                        product.price || product.mrp || 0,
                        product.billing_price || product.price || 0
                    ],
                    function(err) {
                        if (err) reject(err);
                        else resolve();
                    }
                );
            });
            imported++;
        } catch (err) {
            console.error(`❌ Error importing product ${product.id || product.sku}:`, err.message);
            errors++;
        }
    }

    return imported;
}

// 5️⃣ IMPORT INVOICES ARRAY
async function importInvoicesArray(invoices) {
    let imported = 0;
    let errors = 0;

    for (const invoice of invoices) {
        try {
            const invoiceData = {
                invoice_no: invoice.invoiceNo || `INV-${Date.now().toString().slice(-6)}`,
                customer_phone: invoice.buyer?.phone || '',
                customer_name: invoice.buyer?.name || '',
                customer_gstin: invoice.buyer?.gstin || '',
                customer_address: invoice.buyer?.address || '',
                invoice_date: invoice.date || new Date().toISOString(),
                due_date: invoice.dueDate || invoice.date || new Date().toISOString(),
                subtotal: invoice.subtotal || 0,
                cgst: invoice.cgst || 0,
                sgst: invoice.sgst || 0,
                igst: invoice.igst || 0,
                round_off: invoice.roundOff || 0,
                grand_total: invoice.grandTotal || invoice.total || 0,
                items: JSON.stringify(invoice.items || []),
                payment_status: invoice.status === 'Paid' ? 'paid' : 'Pending',
                invoice_type: invoice.invoiceType || 'credit',
                status: invoice.status || 'Pending'
            };

            if (invoiceData.customer_phone) {
                // Use 'sales_invoices' table (not 'order_master')
                await new Promise((resolve, reject) => {
                    db.db.run(
                        `INSERT OR REPLACE INTO sales_invoices 
                         (invoice_no, customer_phone, customer_name, customer_gstin, customer_address,
                          invoice_date, due_date, subtotal, cgst, sgst, igst, round_off, grand_total,
                          items, payment_status, invoice_type, status, created_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            invoiceData.invoice_no,
                            invoiceData.customer_phone,
                            invoiceData.customer_name,
                            invoiceData.customer_gstin,
                            invoiceData.customer_address,
                            invoiceData.invoice_date,
                            invoiceData.due_date,
                            invoiceData.subtotal,
                            invoiceData.cgst,
                            invoiceData.sgst,
                            invoiceData.igst,
                            invoiceData.round_off,
                            invoiceData.grand_total,
                            invoiceData.items,
                            invoiceData.payment_status,
                            invoiceData.invoice_type,
                            invoiceData.status,
                            invoiceData.invoice_date
                        ],
                        function(err) {
                            if (err) reject(err);
                            else resolve();
                        }
                    );
                });
                imported++;
            } else {
                console.warn(`⚠️ Skipping invoice ${invoiceData.invoice_no} - no customer phone`);
                errors++;
            }
        } catch (err) {
            console.error(`❌ Error importing invoice ${invoice.invoiceNo}:`, err.message);
            errors++;
        }
    }

    return imported;
}
// 6️⃣ IMPORT PURCHASE INVOICES ARRAY
async function importPurchaseInvoicesArray(purchaseInvoices) {
    let imported = 0;
    let errors = 0;

    for (const invoice of purchaseInvoices) {
        try {
            const supplierPhone = invoice.supplier?.phone || '';
            const supplierName = invoice.supplier?.name || '';

            if (!supplierPhone) {
                console.warn(`⚠️ Skipping purchase invoice - no supplier phone`);
                errors++;
                continue;
            }

            // Use 'suppliers' table (not 'supplier_master')
            await new Promise((resolve, reject) => {
                db.db.run(
                    `INSERT OR REPLACE INTO purchase_invoices 
                     (invoice_no, supplier_id, supplier_name, supplier_gstin,
                      invoice_date, due_date, subtotal, gst_amount, total_amount,
                      items, payment_status, notes, created_at)
                     VALUES (?, 
                        (SELECT id FROM suppliers WHERE phone = ?),
                        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        invoice.invoiceNo || `PI-${Date.now().toString().slice(-6)}`,
                        supplierPhone,
                        supplierName,
                        invoice.supplier?.gstin || '',
                        invoice.date || new Date().toISOString(),
                        invoice.dueDate || invoice.date || new Date().toISOString(),
                        invoice.subtotal || 0,
                        invoice.gst || 0,
                        invoice.grandTotal || invoice.total || 0,
                        JSON.stringify(invoice.items || []),
                        'pending',
                        invoice.notes || '',
                        invoice.date || new Date().toISOString()
                    ],
                    function(err) {
                        if (err) reject(err);
                        else resolve();
                    }
                );
            });
            imported++;
        } catch (err) {
            console.error(`❌ Error importing purchase invoice ${invoice.invoiceNo}:`, err.message);
            errors++;
        }
    }

    return imported;
}
// 7️⃣ IMPORT CUSTOMER PAYMENTS - FIXED FOR JSON STRUCTURE
// 7️⃣ IMPORT CUSTOMER PAYMENTS - IMPROVED FOR EMAIL & PHONE
// 7️⃣ IMPORT CUSTOMER PAYMENTS - FIXED FOR YOUR JSON STRUCTURE
// 7️⃣ IMPORT CUSTOMER PAYMENTS - DEBUG VERSION
// 7️⃣ IMPORT CUSTOMER PAYMENTS - SIMPLIFIED FORCE IMPORT
// 7️⃣ IMPORT CUSTOMER PAYMENTS - SIMPLIFIED FORCE IMPORT
// ============================================================
// 7️⃣ IMPORT CUSTOMER PAYMENTS - FINAL VERSION
// ============================================================
async function importCustomerPaymentsArray(payments) {
    let imported = 0;
    let errors = 0;
    let skipped = 0;

    console.log(`💰 Importing ${Array.isArray(payments) ? payments.length : 0} customer payments...`);

    if (!Array.isArray(payments) || payments.length === 0) {
        console.log(`⚠️ No customer payments to import`);
        return 0;
    }

    // Ensure required table exists
    await dbRun(`
        CREATE TABLE IF NOT EXISTS customer_payments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            receipt_no TEXT UNIQUE NOT NULL,
            customer_phone TEXT NOT NULL,
            customer_email TEXT,
            amount REAL NOT NULL,
            payment_mode TEXT NOT NULL,
            reference TEXT,
            remarks TEXT,
            payment_date TEXT DEFAULT CURRENT_TIMESTAMP,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // Check actual table columns
    const customerPaymentColumns = await dbAll(
        `PRAGMA table_info(customer_payments)`
    );
    const availableColumns = customerPaymentColumns.map(row => row.name);

    // Process sequentially
    for (let i = 0; i < payments.length; i++) {
        const payment = payments[i];

        try {
            if (!payment || typeof payment !== 'object') {
                skipped++;
                continue;
            }

            const customerEmail = String(
                payment.customerEmail ||
                payment.customer_email ||
                payment.email ||
                ''
            ).trim();

            const rawPhone = String(
                payment.customerPhone ||
                payment.customer_phone ||
                payment.phone ||
                payment.mobile ||
                ''
            ).trim();

            const amount = Number.parseFloat(payment.amount);
            const paymentMode = String(
                payment.paymentMode ||
                payment.payment_mode ||
                payment.mode ||
                'Cash'
            ).trim();
            const reference = String(
                payment.reference ||
                payment.ref ||
                payment.paymentReference ||
                payment.payment_reference ||
                ''
            ).trim();
            const remarks = String(
                payment.remarks ||
                payment.note ||
                payment.notes ||
                ''
            ).trim();
            const receiptNo = String(
                payment.receiptNo ||
                payment.receipt_no ||
                payment.receipt ||
                `CP-${Date.now()}-${i + 1}`
            ).trim();
            const paymentDate = payment.paymentDate ||
                payment.payment_date ||
                payment.date ||
                new Date().toISOString();

            console.log(
                `📋 Customer Payment ${i + 1}/${payments.length}: ` +
                `receipt=${receiptNo}, email=${customerEmail}, amount=${amount}`
            );

            if (!Number.isFinite(amount) || amount <= 0) {
                console.log(`⚠️ Skipping ${receiptNo}: invalid amount`);
                skipped++;
                continue;
            }

            // 🔧 FIX: Use direct db query to find customer by email
            let customerPhone = null;

            if (customerEmail) {
                console.log(`🔍 Looking for customer with email: ${customerEmail}`);
                
                // Use db.db.all directly
                const customerRows = await new Promise((resolve) => {
                    db.db.all(
                        `SELECT phone, name, email FROM customers WHERE email = ?`,
                        [customerEmail],
                        (err, rows) => {
                            if (err) {
                                console.error(`❌ Email lookup error:`, err.message);
                                resolve([]);
                            } else {
                                console.log(`✅ Email lookup found ${rows ? rows.length : 0} results`);
                                resolve(rows || []);
                            }
                        }
                    );
                });

                if (customerRows && customerRows.length > 0) {
                    customerPhone = customerRows[0].phone;
                    console.log(`✅ Found customer by email: ${customerEmail} -> ${customerPhone}`);
                } else {
                    console.log(`⚠️ No customer found with email: ${customerEmail}`);
                }
            }

            // If not found by email, try phone
            if (!customerPhone && rawPhone) {
                const cleanPhone = rawPhone.replace(/\D/g, '');
                console.log(`🔍 Looking for customer with phone: ${cleanPhone}`);
                
                const customerRows = await new Promise((resolve) => {
                    db.db.all(
                        `SELECT phone FROM customers WHERE phone = ?`,
                        [cleanPhone],
                        (err, rows) => {
                            if (err) {
                                console.error(`❌ Phone lookup error:`, err.message);
                                resolve([]);
                            } else {
                                resolve(rows || []);
                            }
                        }
                    );
                });

                if (customerRows && customerRows.length > 0) {
                    customerPhone = customerRows[0].phone;
                    console.log(`✅ Found customer by phone: ${cleanPhone}`);
                } else {
                    console.log(`⚠️ No customer found with phone: ${cleanPhone}`);
                }
            }

            if (!customerPhone) {
                console.log(`⚠️ Customer not found for payment ${receiptNo}: ${customerEmail || rawPhone || 'NO EMAIL/PHONE'}`);
                skipped++;
                continue;
            }

            const cleanPhone = customerPhone.replace(/\D/g, '');
            if (!cleanPhone) {
                skipped++;
                continue;
            }

            // Check duplicate receipt
            const existing = await new Promise((resolve) => {
                db.db.get(
                    `SELECT id FROM customer_payments WHERE receipt_no = ? LIMIT 1`,
                    [receiptNo],
                    (err, row) => {
                        if (err) resolve(null);
                        else resolve(row);
                    }
                );
            });

            if (existing) {
                console.log(`ℹ️ Customer payment already exists: ${receiptNo}`);
                skipped++;
                continue;
            }

            // Build INSERT
            const fields = ['receipt_no', 'customer_phone', 'amount', 'payment_mode'];
            const values = [receiptNo, cleanPhone, amount, paymentMode];

            if (availableColumns.includes('customer_email')) {
                fields.push('customer_email');
                values.push(customerEmail);
            }
            if (availableColumns.includes('reference')) {
                fields.push('reference');
                values.push(reference);
            }
            if (availableColumns.includes('remarks')) {
                fields.push('remarks');
                values.push(remarks);
            }
            if (availableColumns.includes('payment_date')) {
                fields.push('payment_date');
                values.push(paymentDate);
            }
            if (availableColumns.includes('created_at')) {
                fields.push('created_at');
                values.push(new Date().toISOString());
            }

            const placeholders = fields.map(() => '?').join(', ');

            await new Promise((resolve, reject) => {
                db.db.run(
                    `INSERT INTO customer_payments (${fields.join(', ')}) VALUES (${placeholders})`,
                    values,
                    function(err) {
                        if (err) reject(err);
                        else resolve();
                    }
                );
            });

            // Update customer total_spent
            await new Promise((resolve) => {
                db.db.run(
                    `UPDATE customers SET total_spent = COALESCE(total_spent, 0) + ? WHERE phone = ?`,
                    [amount, cleanPhone],
                    function(err) {
                        if (err) console.error(`❌ Update total_spent error:`, err.message);
                        resolve();
                    }
                );
            });

            imported++;
            console.log(`✅ Imported customer payment ${i + 1}/${payments.length}: ${receiptNo} - ₹${amount}`);

        } catch (err) {
            errors++;
            console.error(`❌ Customer payment ${i + 1} failed:`, err.message);
        }
    }

    console.log(`\n📊 Customer Payments Summary:`);
    console.log(`   ✅ Imported: ${imported}`);
    console.log(`   ⏭️ Skipped: ${skipped}`);
    console.log(`   ❌ Errors: ${errors}`);

    return imported;
}
                            
// 8️⃣ IMPORT SUPPLIER PAYMENTS
// 8️⃣ IMPORT SUPPLIER PAYMENTS - IMPROVED
// 8️⃣ IMPORT SUPPLIER PAYMENTS - FIXED
// 8️⃣ IMPORT SUPPLIER PAYMENTS - COMPLETELY FIXED
// ============================================================
// 8️⃣ IMPORT SUPPLIER PAYMENTS - FINAL VERSION
// ============================================================
async function importSupplierPaymentsArray(payments) {
    let imported = 0;
    let errors = 0;
    let skipped = 0;

    console.log(
        `💰 Importing ${Array.isArray(payments) ? payments.length : 0} supplier payments...`
    );

    if (!Array.isArray(payments) || payments.length === 0) {
        console.log(`⚠️ No supplier payments to import`);
        return 0;
    }

    // --------------------------------------------------------
    // IMPORTANT:
    // DO NOT ALTER THE EXISTING TABLE.
    // DO NOT ADD supplier_email.
    //
    // We use supplier_id as the relationship.
    // --------------------------------------------------------

    const supplierPaymentTable = await dbGet(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name = 'supplier_payments'
        LIMIT 1
    `);

    if (!supplierPaymentTable) {
        throw new Error(
            'supplier_payments table does not exist. ' +
            'Create it using your database schema before importing payments.'
        );
    }

    // --------------------------------------------------------
    // Read actual columns
    // --------------------------------------------------------
    const tableInfo = await dbAll(
        `PRAGMA table_info(supplier_payments)`
    );

    const columns = tableInfo.map(row => row.name);

    console.log(
        `📋 supplier_payments columns: ${columns.join(', ')}`
    );

    // supplier_id is required by this import
    if (!columns.includes('supplier_id')) {
        throw new Error(
            'supplier_payments table does not contain supplier_id'
        );
    }

    // --------------------------------------------------------
    // Get suppliers once
    // --------------------------------------------------------
    const allSuppliers = await dbAll(`
        SELECT id, name, phone, email
        FROM suppliers
    `);

    console.log(
        `📋 Found ${allSuppliers.length} suppliers for payment lookup`
    );

    // --------------------------------------------------------
    // Build supplier lookup maps
    // --------------------------------------------------------
    const emailMap = new Map();
    const nameMap = new Map();

    for (const supplier of allSuppliers) {

        if (supplier.email) {
            emailMap.set(
                supplier.email.toString().trim().toLowerCase(),
                supplier
            );
        }

        if (supplier.name) {
            nameMap.set(
                supplier.name.toString().trim().toLowerCase(),
                supplier
            );
        }
    }

    // --------------------------------------------------------
    // Process sequentially
    // IMPORTANT:
    // No Promise.all()
    // No nested transactions
    // --------------------------------------------------------
    for (let i = 0; i < payments.length; i++) {
        const payment = payments[i];

        try {
            if (!payment || typeof payment !== 'object') {
                skipped++;
                continue;
            }

            // ------------------------------------------------
            // Read JSON fields
            // ------------------------------------------------
            const supplierEmail = String(
                payment.supplierEmail ||
                payment.supplier_email ||
                payment.email ||
                ''
            ).trim();

            const supplierName = String(
                payment.supplierName ||
                payment.supplier_name ||
                payment.name ||
                ''
            ).trim();

            const amount = Number.parseFloat(payment.amount);

            const paymentMethod = String(
                payment.paymentMethod ||
                payment.payment_method ||
                payment.mode ||
                'Cash'
            ).trim();

            const paymentReference = String(
                payment.paymentReference ||
                payment.payment_reference ||
                payment.reference ||
                payment.ref ||
                ''
            ).trim();

            const paymentDate =
                payment.paymentDate ||
                payment.payment_date ||
                payment.date ||
                new Date().toISOString();

            const invoiceNo = String(
                payment.invoiceNo ||
                payment.invoice_no ||
                ''
            ).trim();

            const notes = String(
                payment.notes ||
                payment.remarks ||
                payment.note ||
                ''
            ).trim();

            const paymentId = String(
                payment.paymentId ||
                payment.payment_id ||
                payment.id ||
                `SP-${Date.now()}-${i + 1}`
            ).trim();

            console.log(
                `📋 Supplier Payment ${i + 1}/${payments.length}: ` +
                `email=${supplierEmail}, amount=${amount}`
            );

            // ------------------------------------------------
            // Validate amount
            // ------------------------------------------------
            if (!Number.isFinite(amount) || amount <= 0) {
                console.log(
                    `⚠️ Skipping ${paymentId}: invalid amount`
                );
                skipped++;
                continue;
            }

            // ------------------------------------------------
            // Find supplier
            // Priority:
            // 1. Email
            // 2. Name
            // ------------------------------------------------
            let supplier = null;

            if (supplierEmail) {
                supplier =
                    emailMap.get(
                        supplierEmail.toLowerCase()
                    ) || null;
            }

            if (!supplier && supplierName) {
                supplier =
                    nameMap.get(
                        supplierName.toLowerCase()
                    ) || null;
            }

            // ------------------------------------------------
            // DO NOT silently create fake suppliers.
            //
            // This is an accounting import.
            // If supplier cannot be matched, skip it.
            // ------------------------------------------------
            if (!supplier) {
                console.log(
                    `⚠️ Supplier not found: ` +
                    `${supplierEmail || supplierName || 'UNKNOWN'}`
                );

                skipped++;
                continue;
            }

            console.log(
                `✅ Found supplier: ${supplier.name} -> ID ${supplier.id}`
            );

            // ------------------------------------------------
            // Check duplicate
            // ------------------------------------------------
            const existing = await dbGet(
                `SELECT id
                 FROM supplier_payments
                 WHERE payment_id = ?
                 LIMIT 1`,
                [paymentId]
            );

            if (existing) {
                console.log(
                    `ℹ️ Supplier payment already exists: ${paymentId}`
                );
                skipped++;
                continue;
            }

            // ------------------------------------------------
            // Build INSERT dynamically.
            //
            // CRITICAL:
            // supplier_email is NEVER inserted unless the
            // existing database table actually contains it.
            // ------------------------------------------------
            const fields = [];
            const values = [];

            function addField(field, value) {
                if (columns.includes(field)) {
                    fields.push(field);
                    values.push(value);
                }
            }

            addField('payment_id', paymentId);
            addField('supplier_id', supplier.id);
            addField('supplier_name', supplier.name || '');
            
            // Only include email if the REAL table has it.
            if (columns.includes('supplier_email')) {
                addField('supplier_email', supplier.email || supplierEmail || '');
            }

            addField('amount', amount);
            addField('payment_method', paymentMethod);
            addField('payment_reference', paymentReference);
            addField('payment_date', paymentDate);
            addField('invoice_no', invoiceNo);
            addField('notes', notes);

            if (columns.includes('status')) {
                addField('status', 'completed');
            }

            if (columns.includes('created_by')) {
                addField('created_by', 'backup_import');
            }

            if (columns.includes('created_at')) {
                addField('created_at', new Date().toISOString());
            }

            if (!fields.includes('payment_id')) {
                throw new Error(
                    'supplier_payments.payment_id column is missing'
                );
            }

            if (!fields.includes('supplier_id')) {
                throw new Error(
                    'supplier_payments.supplier_id column is missing'
                );
            }

            const placeholders = fields
                .map(() => '?')
                .join(', ');

            await dbRun(
                `INSERT INTO supplier_payments
                 (${fields.join(', ')})
                 VALUES (${placeholders})`,
                values
            );

            // ------------------------------------------------
            // Update supplier outstanding if column exists
            // ------------------------------------------------
            const supplierColumns = await dbAll(
                `PRAGMA table_info(suppliers)`
            );

            const supplierColumnNames =
                supplierColumns.map(row => row.name);

            if (supplierColumnNames.includes('outstanding')) {
                await dbRun(
                    `UPDATE suppliers
                     SET outstanding =
                         COALESCE(outstanding, 0) - ?
                     WHERE id = ?`,
                    [amount, supplier.id]
                );
            }

            imported++;

            console.log(
                `✅ Imported supplier payment ` +
                `${i + 1}/${payments.length}: ` +
                `${paymentId} - ₹${amount}`
            );

        } catch (err) {
            errors++;

            console.error(
                `❌ Supplier payment ${i + 1} failed:`,
                err.message
            );
        }
    }

    console.log(`\n📊 Supplier Payments Summary:`);
    console.log(`   ✅ Imported: ${imported}`);
    console.log(`   ⏭️ Skipped: ${skipped}`);
    console.log(`   ❌ Errors: ${errors}`);

    return imported;
}
// 9️⃣ IMPORT USERS - FIXED with dynamic column handling
async function importUsersArray(users) {
    let imported = 0;
    let errors = 0;
    let skipped = 0;

    console.log(`📊 Processing ${users.length} users...`);

    // Get existing columns in customers table
    const existingColumns = await new Promise((resolve) => {
        db.db.all(`PRAGMA table_info(customers)`, [], (err, rows) => {
            if (err) {
                console.error('❌ Error getting table info:', err.message);
                resolve([]);
            } else {
                resolve(rows.map(r => r.name));
            }
        });
    });
    console.log(`📋 Existing columns in customers: ${existingColumns.join(', ')}`);

    for (const user of users) {
        try {
            const phone = user.phone || user.mobile || user.mobileNo;
            if (!phone) {
                console.log(`⚠️ Skipping user - no phone`);
                skipped++;
                continue;
            }

            const cleanPhone = phone.toString().replace(/\D/g, '');
            if (cleanPhone.length < 10) {
                console.log(`⚠️ Skipping user - invalid phone: ${cleanPhone}`);
                skipped++;
                continue;
            }

            // Check if user already exists
            const existing = await new Promise((resolve) => {
                db.db.get(
                    `SELECT phone FROM customers WHERE phone = ?`,
                    [cleanPhone],
                    (err, row) => resolve(row)
                );
            });

            if (existing) {
                console.log(`ℹ️ User ${cleanPhone} already exists`);
                continue;
            }

            if (user.role === 'customer' || user.role === undefined) {
                // Build dynamic insert based on existing columns
                const fields = ['phone', 'name', 'email', 'address'];
                const values = [
                    cleanPhone,
                    user.name || `Customer-${cleanPhone.slice(-4)}`,
                    user.email || '',
                    user.address || ''
                ];

                // Add columns if they exist
                if (existingColumns.includes('city')) {
                    fields.push('city');
                    values.push(user.district || user.city || '');
                }
                if (existingColumns.includes('state')) {
                    fields.push('state');
                    values.push(user.state || '');
                }
                if (existingColumns.includes('pincode')) {
                    fields.push('pincode');
                    values.push(user.pincode || '');
                }
                if (existingColumns.includes('gstin')) {
                    fields.push('gstin');
                    values.push(user.gstin || '');
                }
                if (existingColumns.includes('company_name')) {
                    fields.push('company_name');
                    values.push(user.business || '');
                }
                if (existingColumns.includes('customer_type')) {
                    fields.push('customer_type');
                    values.push(user.role || 'retail');
                }
                if (existingColumns.includes('registered_at')) {
                    fields.push('registered_at');
                    values.push('CURRENT_TIMESTAMP');
                }

                const placeholders = values.map((v, i) => {
                    if (v === 'CURRENT_TIMESTAMP') return 'CURRENT_TIMESTAMP';
                    return '?';
                });

                const query = `INSERT INTO customers (${fields.join(', ')}) VALUES (${placeholders.join(', ')})`;
                const finalValues = values.filter(v => v !== 'CURRENT_TIMESTAMP');

                await new Promise((resolve, reject) => {
                    db.db.run(query, finalValues, function(err) {
                        if (err) {
                            console.error(`❌ Insert error for ${cleanPhone}:`, err.message);
                            reject(err);
                        } else {
                            resolve();
                        }
                    });
                });
                imported++;
                console.log(`✅ Imported user: ${cleanPhone}`);
            }
        } catch (err) {
            console.error(`❌ Error importing user ${user.phone}:`, err.message);
            errors++;
        }
    }

    console.log(`📊 Users: ${imported} imported, ${skipped} skipped, ${errors} errors`);
    return imported;
}
// ============================================================
// 👤 CUSTOMER HELPER FUNCTIONS - FIXED
// ============================================================
// ============================================================
// 👤 CUSTOMER HELPER FUNCTIONS - FIXED TABLE NAMES
// ============================================================

async function getCustomerByPhone(phone) {
    return new Promise((resolve, reject) => {
        db.db.get(
            `SELECT * FROM customers WHERE phone = ?`,
            [phone],
            (err, row) => {
                if (err) reject(err);
                else resolve(row);
            }
        );
    });
}

async function getAllCustomers(limit = 100) {
    return new Promise((resolve, reject) => {
        db.db.all(
            `SELECT * FROM customers ORDER BY name LIMIT ?`,
            [limit],
            (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            }
        );
    });
}

async function getAllSuppliers() {
    return new Promise((resolve, reject) => {
        db.db.all(
            `SELECT * FROM suppliers ORDER BY name`,
            [],
            (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            }
        );
    });
}

async function getCustomerStats(phone) {
    return new Promise((resolve) => {
        // Check if orders table exists
        db.db.get(
            `SELECT name FROM sqlite_master WHERE type='table' AND name='orders'`,
            [],
            (err, tableExists) => {
                if (err || !tableExists) {
                    resolve({ total_orders: 0, total_spent: 0, avg_order_value: 0, last_order_date: null });
                    return;
                }
                
                db.db.get(
                    `SELECT 
                        COUNT(*) as total_orders,
                        COALESCE(SUM(total), 0) as total_spent,
                        COALESCE(AVG(total), 0) as avg_order_value,
                        MAX(created_at) as last_order_date
                     FROM orders 
                     WHERE customer_phone = ? AND status != 'cancelled'`,
                    [phone],
                    (err, row) => {
                        if (err) resolve({ total_orders: 0, total_spent: 0, avg_order_value: 0, last_order_date: null });
                        else resolve(row || { total_orders: 0, total_spent: 0, avg_order_value: 0, last_order_date: null });
                    }
                );
            }
        );
    });
}

async function getCustomerOrderHistory(phone, limit = 5) {
    return new Promise((resolve) => {
        db.db.get(
            `SELECT name FROM sqlite_master WHERE type='table' AND name='orders'`,
            [],
            (err, tableExists) => {
                if (err || !tableExists) {
                    resolve([]);
                    return;
                }
                
                db.db.all(
                    `SELECT * FROM orders 
                     WHERE customer_phone = ? 
                     ORDER BY created_at DESC LIMIT ?`,
                    [phone, limit],
                    (err, rows) => {
                        if (err) resolve([]);
                        else resolve(rows || []);
                    }
                );
            }
        );
    });
}

const app = express();
const PORT = process.env.PORT || 10000;
// ============================================================
// 🔧 CONFIGURATION
// ============================================================

const CONFIG = {
    phoneNumberId: process.env.ID,
    accessToken: process.env.TOKEN,
    verifyToken: process.env.VERIFY || "assist123",
    businessPhone: process.env.PHONE || "9830300193",
    chatgptKey: process.env.CHATGPT_API_KEY,
    deepseekKey: process.env.DEEPSEEK_API_KEY,
    geminiKey: process.env.GEMINI_KEY,
    maxMemory: process.env.MAX_OLD_SPACE_SIZE || 512,
    cacheTTL: 120000,
    defaultPickup: process.env.DEFAULT_PICKUP || 'default',
    geminiTimeout: 30000,
    responseTimeout: 60000,
    debug: process.env.DEBUG === 'true',
    brandUpdateInterval: parseInt(process.env.BRAND_UPDATE_INTERVAL) || 300000
};

const ADMIN_PHONE = process.env.ADMIN_PHONE || "9830300193";
let currentPricingRules = {
    localDiscount: null,
    outstationDiscount: null,
    advanceRequired: 0,
    finalPayable: 0
};

const pendingAdminActions = new Map();
let adminActiveAction = null;
let adminOrderQueue = [];
let autoApprovePricing = null;
console.log('====================================');
console.log('🚀 ASSIST WhatsApp Webhook v3.1 - COMPLETE INTEGRATED');
console.log(`📞 Business Phone: ${CONFIG.businessPhone}`);
console.log(`🔐 Admin Phone: ${ADMIN_PHONE}`);
console.log(`🆔 Phone Number ID: ${CONFIG.phoneNumberId}`);
console.log(`🔑 Token: ${CONFIG.accessToken ? '✅ Set' : '❌ Not set'}`);
console.log(`🧠 Gemini: ${CONFIG.geminiKey ? '✅ Set' : '❌ Not set'}`);
console.log(`🎨 Brand Manager: ${brandManager ? '✅ Active' : '❌ Fallback'}`);
console.log(`🎨 Brand Collage: ${brandCollage ? '✅ Active' : '❌ Fallback'}`);
console.log(`⏱️ Gemini Timeout: ${CONFIG.geminiTimeout}ms`);
console.log(`⏱️ Response Timeout: ${CONFIG.responseTimeout}ms`);
console.log('====================================');

// ============================================================
// 📞 PHONE NUMBER NORMALIZATION
// ============================================================

function normalizePhone(phone) {
    if (!phone) return '';
    let cleaned = phone.replace(/\D/g, '');
    if (cleaned.startsWith('91') && cleaned.length > 10) {
        cleaned = cleaned.substring(2);
    }
    if (cleaned.length === 12 && cleaned.startsWith('91')) {
        cleaned = cleaned.substring(2);
    }
    return cleaned;
}

function isAdmin(phone) {
    const normalizedFrom = normalizePhone(phone);
    const normalizedAdmin = normalizePhone(ADMIN_PHONE);
    return normalizedFrom === normalizedAdmin;
}

// ============================================================
// 🆕 HELPERS (paste these 4 functions here)
// ============================================================

function classifyAdminDocument(filename, caption, mimeType) {
    const isExcel = /\.(xlsx|xls|csv)$/i.test(String(filename || '')) ||
                    /spreadsheet|excel|csv/i.test(String(mimeType || ''));
    if (!isExcel) return 'OTHER';

    const fname = String(filename || '').toLowerCase();
    const cap = String(caption || '').toLowerCase();

    if (/\b(customer|order|punch|bulk)\b/.test(cap) && !/\b(distributor|stock)\b/.test(cap)) return 'CUSTOMER_ORDER';
    if (/\b(distributor|stock|outstation)\b/.test(cap) || /\blocal\b/.test(cap)) return 'DISTRIBUTOR_STOCK';

    if (/\b(order|customer|punch|bulk)\b/.test(fname) && !/\b(distributor|stock)\b/.test(fname)) return 'CUSTOMER_ORDER';

    if (/(distributor|stock)/i.test(fname) || /(outstation|outside)/i.test(fname) ||
        /\bout\b/i.test(fname) || /\blocal\b/i.test(fname)) {
        return 'DISTRIBUTOR_STOCK';
    }

    return 'CUSTOMER_ORDER';
}

async function getEffectiveDistributorStock(part, systemStock = null) {
    const stockInfo = await resolvePartStockAndSource(part, null, systemStock);
    const hasDistributorStock = stockInfo.existsInDistributor &&
                                !stockInfo.isOutOfStock &&
                                Number(stockInfo.availableQty || 0) > 0;
    return {
        stockInfo,
        hasDistributorStock,
        isOutOfStock: !hasDistributorStock,
        availableQty: hasDistributorStock ? Number(stockInfo.availableQty || 0) : 0,
        source: stockInfo.source,
        sourceName: stockInfo.sourceName,
        existsInDistributor: stockInfo.existsInDistributor,
        stockOrigin: stockInfo.stockOrigin,
        distributorSummary: stockInfo.distributorSummary
    };
}

function getCartMrpTotal(cartItems) {
    return (cartItems || []).reduce((sum, it) => {
        const qty = Number(it.qty || 0);
        const mrp = Number(it.mrp || 0);
        const fallback = Number(it.price || 0);
        return sum + (mrp > 0 ? mrp : fallback) * qty;
    }, 0);
}

function getCartBillingGstTotal(cartItems) {
    return (cartItems || []).reduce((sum, it) => {
        const qty = Number(it.qty || 0);
        const billing = Number(it.billing_price || 0);
        const price = Number(it.price || 0);
        const unit = billing > 0 ? billing * 1.18 : price;
        return sum + unit * qty;
    }, 0);
}
// ============================================================
// 🔒 REACTIVE-ONLY MODE
// No proactive/auto outbound messages. Only reply when inbound
// message exists (customer/admin) or explicit admin trigger.
// ============================================================
const inboundLastSeen = new Map();
const INBOUND_WINDOW_MS = 24 * 60 * 60 * 1000; // WhatsApp 24h rule

function markInbound(phone) {
    const n = normalizePhone(phone);
    if (n) inboundLastSeen.set(n, Date.now());
}

function hasInboundWindow(phone) {
    const n = normalizePhone(phone);
    const t = inboundLastSeen.get(n);
    return !!t && (Date.now() - t <= INBOUND_WINDOW_MS);
}

function canSendOutbound(to, options = {}) {
    // Admin explicitly commanded / system is replying in an active flow
    if (options.adminTriggered === true) return true;

    // Reply only if this number messaged us within 24h
    if (hasInboundWindow(to)) return true;

    console.log(`⛔ Auto/outbound blocked to ${normalizePhone(to)} — no inbound message`);
    return false;
}
function classifyAdminDocument(filename, caption, mimeType) {
    const isExcel = /\.(xlsx|xls|csv)$/i.test(String(filename || '')) ||
                    /spreadsheet|excel|csv/i.test(String(mimeType || ''));
    if (!isExcel) return 'OTHER';

    const fname = String(filename || '').toLowerCase();
    const cap = String(caption || '').toLowerCase();

    if (/\b(customer|order|punch|bulk)\b/.test(cap) && !/\b(distributor|stock)\b/.test(cap)) return 'CUSTOMER_ORDER';
    if (/\b(distributor|stock|outstation)\b/.test(cap) || /\blocal\b/.test(cap)) return 'DISTRIBUTOR_STOCK';

    if (/\b(order|customer|punch|bulk)\b/.test(fname) && !/\b(distributor|stock)\b/.test(fname)) return 'CUSTOMER_ORDER';

    if (/(distributor|stock)/i.test(fname) ||
        /(outstation|outside)/i.test(fname) ||
        /\bout\b/i.test(fname) ||
        /\blocal\b/i.test(fname)) {
        return 'DISTRIBUTOR_STOCK';
    }

    return 'CUSTOMER_ORDER';
}
// ============================================================
// 🛡️ MIDDLEWARE
// ============================================================

app.use(cors());
app.use(compression({ threshold: 1024, level: 6 }));
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: false
}));
app.use(express.json({ limit: '10mb', verify: (req, res, buf) => { req.rawBody = buf.toString(); } }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.set('trust proxy', 1);

// ============================================================
// 🛡️ RATE LIMITING
// ============================================================

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    message: 'Too many requests, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
});
app.use('/webhook', limiter);

// ============================================================
// 🛡️ DUPLICATE MESSAGE DETECTION
// ============================================================

const messageCache = new LRUCache({
    max: 5000,
    ttl: 120000
});

const processingSet = new Set();

function isMessageProcessed(messageId) {
    if (!messageId) return false;
    if (processingSet.has(messageId)) {
        if (CONFIG.debug) console.log(`⏳ Message ${messageId} is already being processed`);
        return true;
    }
    if (messageCache.has(messageId)) {
        if (CONFIG.debug) console.log(`⏩ Duplicate message ${messageId} - skipping`);
        return true;
    }
    processingSet.add(messageId);
    return false;
}

function markMessageProcessed(messageId) {
    if (messageId) {
        messageCache.set(messageId, Date.now());
        processingSet.delete(messageId);
    }
}

// ============================================================
// ⏱️ TIMEOUT WRAPPER
// ============================================================

async function withTimeout(promise, ms = CONFIG.responseTimeout, errorMessage = 'Operation timed out') {
    return Promise.race([
        promise,
        new Promise((_, reject) => 
            setTimeout(() => reject(new Error(errorMessage)), ms)
        )
    ]);
}

// ============================================================
// 🤖 GEMINI RATE LIMITER
// ============================================================

class GeminiRateLimiter {
    constructor() {
        this.queue = [];
        this.processing = false;
        this.minDelay = 2000;
        this.lastRequest = 0;
        this.maxRetries = 3;
        this.retryDelay = 5000;
        this.requestCount = 0;
        this.windowStart = Date.now();
        this.maxRequestsPerMinute = 15;
    }

    async request(prompt, data, mimeType = 'image/jpeg', retries = 0) {
        const now = Date.now();
        if (now - this.windowStart > 60000) {
            this.requestCount = 0;
            this.windowStart = now;
        }

        if (this.requestCount >= this.maxRequestsPerMinute) {
            console.log(`⏳ Gemini rate limit reached. Waiting 60 seconds...`);
            await new Promise(resolve => setTimeout(resolve, 60000));
            this.requestCount = 0;
            this.windowStart = Date.now();
        }

        const waitTime = Math.max(0, this.minDelay - (now - this.lastRequest));
        if (waitTime > 0) {
            console.log(`⏳ Waiting ${waitTime}ms before Gemini request...`);
            await new Promise(resolve => setTimeout(resolve, waitTime));
        }

        this.lastRequest = Date.now();
        this.requestCount++;

        try {
            const result = await this.callGemini(prompt, data, mimeType);
            return result;
        } catch (error) {
            if (retries < this.maxRetries) {
                const delay = this.retryDelay * (retries + 1);
                console.log(`🔄 Gemini retry ${retries + 1}/${this.maxRetries} in ${delay}ms...`);
                await new Promise(resolve => setTimeout(resolve, delay));
                return this.request(prompt, data, mimeType, retries + 1);
            }
            throw error;
        }
    }

    async callGemini(prompt, data, mimeType) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${CONFIG.geminiKey}`;
        
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{
                    parts: [
                        { text: prompt },
                        { inline_data: { mime_type: mimeType, data: data } }
                    ]
                }],
                generationConfig: {
                    temperature: 0.1,
                    maxOutputTokens: 500,
                    topP: 0.95
                }
            })
        });

        if (!response.ok) {
            const error = await response.json();
            console.error(`❌ Gemini API error:`, error);
            
            if (response.status === 429) {
                console.log(`⏳ Gemini rate limited. Waiting 30 seconds...`);
                await new Promise(resolve => setTimeout(resolve, 30000));
                throw new Error('Rate limited');
            }
            
            throw new Error(`Gemini API error: ${response.status}`);
        }

        return await response.json();
    }
}

const geminiRateLimiter = new GeminiRateLimiter();

// ============================================================
// 💾 GEMINI CACHE
// ============================================================

const geminiCache = new LRUCache({
    max: 100,
    ttl: 60 * 60 * 1000
});

// ============================================================
// 📢 ALERT SYSTEM
// ============================================================

class AlertSystem {
    constructor() {
        this.alerts = [];
        this.subscribers = new Map();
        this.startTime = Date.now();
    }

    async sendUserAlert(phone, type, message, data = {}) {
        try {
            const alertKey = `${phone}-${type}-${Date.now().toString().slice(0, 10)}`;
            if (messageCache.has(alertKey)) {
                console.log(`⏩ Duplicate alert skipped: ${type} for ${phone}`);
                return false;
            }
            messageCache.set(alertKey, true);

            const formattedMessage = this.formatAlertMessage(type, message, data);
            await sendWhatsAppMessage(phone, formattedMessage);
            console.log(`📢 Alert sent to ${phone}: ${type}`);
            
            await this.storeAlert(phone, type, message, data);
            return true;
        } catch (error) {
            console.error(`❌ Failed to send alert to ${phone}:`, error.message);
            return false;
        }
    }

    formatAlertMessage(type, message, data) {
        const icons = {
            orderConfirmation: '✅',
            orderShipped: '🚚',
            orderDelivered: '📦',
            outOfStock: '⚠️',
            restockNotification: '🔄',
            paymentReceived: '💰',
            paymentFailed: '❌',
            deliveryAssigned: '📋',
            deliveryCompleted: '🎯',
            systemLoading: '⏳',
            systemReady: '✅',
            lowStock: '⚠️',
            newOrder: '🆕',
            importComplete: '✅',
            systemError: '❌',
            adminNotification: '👑',
            brandUpdate: '🎨'
        };

        const icon = icons[type] || '📢';
        const timestamp = new Date().toLocaleString('en-IN', { 
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: 'short'
        });

        let formatted = `${icon} *${this.getAlertTitle(type)}*\n━━━━━━━━━━━━━━━━━━━━\n`;
        formatted += `${message}\n\n`;
        formatted += `🕐 ${timestamp}\n`;
        formatted += `\n📞 Call: ${CONFIG.businessPhone}`;
        return formatted;
    }

    getAlertTitle(type) {
        const titles = {
            orderConfirmation: 'Order Confirmed! 🎉',
            orderShipped: 'Order Shipped! 🚚',
            orderDelivered: 'Order Delivered! 📦',
            outOfStock: 'Out of Stock ⚠️',
            restockNotification: 'Back in Stock! 🔄',
            paymentReceived: 'Payment Received 💰',
            paymentFailed: 'Payment Failed ❌',
            deliveryAssigned: 'Delivery Assigned 📋',
            deliveryCompleted: 'Delivery Completed 🎯',
            systemLoading: 'System Loading ⏳',
            systemReady: 'System Ready ✅',
            lowStock: 'Low Stock Alert ⚠️',
            newOrder: 'New Order! 🆕',
            importComplete: 'Import Complete ✅',
            systemError: 'System Error ❌',
            adminNotification: 'Admin Notification 👑',
            brandUpdate: 'Brands Updated 🎨'
        };
        return titles[type] || 'Alert';
    }

    async storeAlert(phone, type, message, data) {
        try {
            await db.db.run(
                `INSERT INTO alerts (phone, type, message, data, created_at) 
                 VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`,
                [phone, type, message, JSON.stringify(data)]
            );
        } catch (error) {
            console.error('❌ Failed to store alert:', error.message);
        }
    }

    async getUserAlerts(phone, limit = 10) {
        return new Promise((resolve, reject) => {
            db.db.all(
                `SELECT * FROM alerts WHERE phone = ? ORDER BY created_at DESC LIMIT ?`,
                [phone, limit],
                (err, rows) => {
                    if (err) reject(err);
                    else resolve(rows);
                }
            );
        });
    }

    async sendSystemStatus(phone, status, progress = 0) {
        let message, type;
        
        if (status === 'loading') {
            type = 'systemLoading';
            message = `🔧 *System is Loading*\n\n` +
                      `📦 Products being loaded: ${progress}%\n` +
                      `⏱️ Estimated time: ${Math.ceil((100 - progress) / 3)} seconds\n\n` +
                      `💡 Please wait a moment...`;
        } else if (status === 'ready') {
            type = 'systemReady';
            const stats = await db.getStats();
            message = `✅ *System is Ready!*\n\n` +
                      `📦 ${stats.total_products || 0} products available\n` +
                      `🔍 Send a part number or description to search\n` +
                      `📸 Send a photo of your order list\n` +
                      `🎙️ Send a voice message to order`;
        }

        await this.sendUserAlert(phone, type, message);
    }

    async sendOrderConfirmation(phone, orderId, items, total, outOfStockItems = [], notFoundItems = []) {
        let message = `✅ *ORDER CONFIRMED!*\n\n`;
        message += `📦 Order ID: ${orderId}\n`;
        message += `📝 Items:\n`;
        items.forEach((item, index) => {
            message += `   ${index + 1}. ${item.part} x${item.qty} = ₹${(item.price * item.qty).toFixed(2)}\n`;
        });
        message += `\n💰 *Total: ₹${total.toFixed(2)}*\n\n`;
        
        if (outOfStockItems && outOfStockItems.length > 0) {
            message += `⚠️ *Out of Stock:* ${outOfStockItems.join(', ')}\n`;
            message += `🔔 We'll notify you when available.\n\n`;
        }
        
        if (notFoundItems && notFoundItems.length > 0) {
            message += `❌ *Not Found:* ${notFoundItems.join(', ')}\n\n`;
        }
        
        message += `📊 *Download Options:*\n`;
        message += `   Reply "Download Excel" or "Download PDF"\n\n`;
        message += `📞 Call: ${CONFIG.businessPhone}`;
        
        await this.sendUserAlert(phone, 'orderConfirmation', message, { orderId, items, total });
                // 🆕 FETCH CUSTOMER NAME
              const custRecord = await db.db.get(
            `SELECT name FROM customers WHERE phone LIKE ?`,
            [`%${normalizePhone(phone)}%`]
        );
        const customerName = (custRecord && custRecord.name) ? custRecord.name : 'Guest Customer';

        if (
            currentPricingRules &&
            currentPricingRules.localDiscount !== null &&
            currentPricingRules.outstationDiscount !== null
        ) {
            try {
                const excelBuffer = await generateExcelSummary(
                    orderId, items, total, customerName, phone,
                    notFoundItems, outOfStockItems, currentPricingRules
                );
                if (excelBuffer) {
                    await sendDocumentMessage(phone, excelBuffer, `${orderId}_Summary.xlsx`, `📊 Order Summary - ${orderId}`);
                    await sendDocumentMessage(ADMIN_PHONE, excelBuffer, `${orderId}_Admin.xlsx`, `👑 Admin Copy`);
                }
            } catch (e) { console.error(e.message); }

            try {
                const pdfBuffer = await generatePDFSummary(
                    orderId, items, total, customerName, phone,
                    notFoundItems, outOfStockItems, currentPricingRules
                );
                if (pdfBuffer) {
                    await sendDocumentMessage(phone, pdfBuffer, `${orderId}_Summary.pdf`, `📄 Order Summary - ${orderId}`);
                    await sendDocumentMessage(ADMIN_PHONE, pdfBuffer, `${orderId}_Admin.pdf`, `👑 Admin Copy`);
                }
            } catch (e) { console.error(e.message); }
        }
        
        return true;
    }

    async sendOutOfStockAlert(phone, part, description) {
        const message = `❌ *Out of Stock*\n\n` +
                        `Part: ${part}\n` +
                        `📝 ${description || 'N/A'}\n\n` +
                        `🔔 We'll notify you when it's back in stock!`;
        
        await this.sendUserAlert(phone, 'outOfStock', message, { part, description });
    }

    async sendNewOrderAlert(orderId, customer, items, total) {
        const adminPhone = normalizePhone(ADMIN_PHONE);
        const message = `🆕 *New Order!*\n\n` +
                        `📦 Order: ${orderId}\n` +
                        `👤 Customer: ${customer}\n` +
                        `📝 Items: ${items.length}\n` +
                        `💰 Total: ₹${total.toFixed(2)}\n\n` +
                        `✅ Process order now`;
        
        await this.sendUserAlert(adminPhone, 'newOrder', message, { orderId, customer, items, total });
    }

    async sendAdminNotification(customerPhone, messageText, type = 'enquiry') {
        const adminPhone = normalizePhone(ADMIN_PHONE);
        const message = `👤 *Customer Activity*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                        `📞 Customer: ${customerPhone}\n` +
                        `📝 Type: ${type}\n` +
                        `💬 Message: ${messageText}\n\n` +
                        `🕐 ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`;
        
        await this.sendUserAlert(adminPhone, 'adminNotification', message, { customerPhone, type, messageText });
    }

        async sendImportCompleteAlert(products) {
        const adminPhone = normalizePhone(ADMIN_PHONE);
        const timestamp = new Date().toLocaleString('en-IN', { 
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: 'short'
        });
        
        // Get final stats
        const stats = await db.getStats();
        const totalProducts = stats.total_products || products || 0;
        
        // Calculate total time taken
        const elapsedSeconds = (Date.now() - (global.importStartTime || Date.now())) / 1000;
        let timeTaken = '';
        if (elapsedSeconds > 60) {
            const minutes = Math.floor(elapsedSeconds / 60);
            const seconds = Math.round(elapsedSeconds % 60);
            timeTaken = `${minutes}m ${seconds}s`;
        } else {
            timeTaken = `${Math.round(elapsedSeconds)}s`;
        }
        
        const message = `✅ *Import Complete!*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                        `📦 ${totalProducts.toLocaleString()} products loaded\n` +
                        `⏱️ System ready for requests\n` +
                        `⏳ Time taken: ${timeTaken}\n\n` +
                        `🚀 Bot is now active\n\n` +
                        `🕐 ${timestamp}\n\n` +
                        `📞 Call: ${CONFIG.businessPhone}`;
        
        await this.sendUserAlert(adminPhone, 'importComplete', message, { 
            products: totalProducts,
            timeTaken: timeTaken 
        });
    }
}
const alertSystem = new AlertSystem();

// 🔐 SYNC APPROVAL — setNotifier must come after alertSystem is ready
syncApproval.setNotifier(async (message) => {
    const adminPhone = normalizePhone(ADMIN_PHONE);
    await sendWhatsAppMessage(adminPhone, message);
});
console.log('🔐 Sync Approval System ready — auto-sync DISABLED');



// ============================================================
// 📤 SEND IMAGE MESSAGE
// ============================================================

async function sendImageMessage(to, imageUrl, caption, options = {}) {
    try {
        if (!canSendOutbound(to, options)) {
            console.log(`⛔ Image send blocked for ${normalizePhone(to)}`);
            return null;
        }
        const normalizedPhone = to.replace(/\D/g, '');
        
        const response = await fetch(imageUrl);
        if (!response.ok) throw new Error(`Failed to download image: ${response.status}`);
        const buffer = await response.arrayBuffer();
        
        const formData = new FormData();
        const blob = new Blob([buffer], { type: 'image/png' });
        formData.append('file', blob, 'logo.png');
        formData.append('messaging_product', 'whatsapp');
        formData.append('type', 'image/png');
        
        const uploadUrl = `https://graph.facebook.com/v23.0/${CONFIG.phoneNumberId}/media`;
        const uploadResponse = await fetch(uploadUrl, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${CONFIG.accessToken}`,
            },
            body: formData
        });
        
        const uploadResult = await uploadResponse.json();
        if (!uploadResult.id) {
            throw new Error('Failed to upload image');
        }
        
        const sendUrl = `https://graph.facebook.com/v23.0/${CONFIG.phoneNumberId}/messages`;
        const sendResponse = await fetch(sendUrl, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${CONFIG.accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: normalizedPhone,
                type: 'image',
                image: {
                    id: uploadResult.id,
                    caption: caption || ''
                }
            })
        });
        
        if (!sendResponse.ok) {
            throw new Error(`Failed to send image: ${sendResponse.status}`);
        }
        
        console.log(`📸 Image sent to ${normalizedPhone}: ${caption}`);
        return await sendResponse.json();
        
    } catch (error) {
        console.error('❌ Image send error:', error.message);
        return null;
    }
}

// ============================================================
// 📤 SEND IMAGE BUFFER (For Brochure)
// ============================================================

async function sendImageBuffer(to, buffer, caption, options = {}) {
    try {
        if (!canSendOutbound(to, options)) {
            console.log(`⛔ Image buffer send blocked for ${normalizePhone(to)}`);
            return null;
        }
        const normalizedPhone = to.replace(/\D/g, '');
        
        const formData = new FormData();
        const blob = new Blob([buffer], { type: 'image/jpeg' });
        formData.append('file', blob, 'welcome_brochure.jpg');
        formData.append('messaging_product', 'whatsapp');
        formData.append('type', 'image/jpeg');
        
        const uploadUrl = `https://graph.facebook.com/v23.0/${CONFIG.phoneNumberId}/media`;
        const uploadResponse = await fetch(uploadUrl, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${CONFIG.accessToken}`,
            },
            body: formData
        });
        
        const uploadResult = await uploadResponse.json();
        if (!uploadResult.id) {
            throw new Error('Failed to upload image');
        }
        
        const sendUrl = `https://graph.facebook.com/v23.0/${CONFIG.phoneNumberId}/messages`;
        const sendResponse = await fetch(sendUrl, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${CONFIG.accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: normalizedPhone,
                type: 'image',
                image: {
                    id: uploadResult.id,
                    caption: caption || 'Welcome to Auto Spares Solution!'
                }
            })
        });
        
        if (!sendResponse.ok) {
            throw new Error(`Failed to send image: ${sendResponse.status}`);
        }
        
        console.log(`📸 Brochure sent to ${normalizedPhone}`);
        return await sendResponse.json();
        
    } catch (error) {
        console.error('❌ Image buffer send error:', error.message);
        return null;
    }
}

// ============================================================
// 👋 SEND WELCOME WITH DYNAMIC BROCHURE
// ============================================================

async function sendWelcomeWithAllBrands(to) {
    try {
        console.log(`🎨 Generating dynamic brochure for ${to}`);
        
        let allBrands = [];
        let brandText = '';
        
        if (brandManager && brandManager.getActiveBrands) {
            await brandManager.updateBrands(false);
            allBrands = brandManager.getActiveBrands();
            brandText = allBrands.map(b => b.name).join(' • ');
            console.log(`📊 Retrieved ${allBrands.length} brands from manager`);
        } else {
            allBrands = [
                { id: 'rane', name: 'RANE', active: true },
                { id: 'tvs', name: 'TVS', active: true },
                { id: 'rbl', name: 'RBL', active: true },
                { id: 'rml', name: 'RML', active: true },
                { id: 'girling', name: 'GIRLING', active: true },
                { id: 'lmm', name: 'LMM', active: true },
                { id: 'mm', name: 'M&M', active: true },
                { id: 'mtbl', name: 'MTBL', active: true },
                { id: 'stl', name: 'STL', active: true },
                { id: 'vf', name: 'VF', active: true },
                { id: 'wabco', name: 'WABCO', active: true }
            ];
            brandText = allBrands.map(b => b.name).join(' • ');
        }
        
        // Generate brochure
        let brochureBuffer = null;
        try {
            brochureBuffer = await brandCollage.generateWelcomeBrochure(allBrands, to);
        } catch (error) {
            console.error('❌ Brochure generation failed:', error.message);
        }
        
        if (brochureBuffer) {
            await sendImageBuffer(to, brochureBuffer, 
                `🚗 Welcome to Auto Spares Solution!\n🏷️ ${allBrands.length} Premium Brands`
            );
            
            await sendWhatsAppMessage(to,
                `👋 *Welcome to Auto Spares Solution!*\n\n` +
                `🤖 I'm your AI Sales Assistant\n\n` +
                `🏷️ *${allBrands.length} Premium Brands:* ${brandText}\n\n` +
                `🔍 *Search:* Send part number or description\n` +
                `📸 *Send Photo:* Take photo of your order list\n` +
                `🎙️ *Send Voice:* Speak your order\n` +
                `🛒 *Order:* "0801BA0285N 2"\n` +
                `✅ *Confirm:* "Confirm Order"\n` +
                `🗑️ *Clear:* "Clear Cart"\n\n` +
                `📞 *Call:* ${CONFIG.businessPhone}\n` +
                `🛒 *Shop:* https://autosparessolution.com`
            );
            
            await sendWhatsAppMessage(to,
                `📝 *How to Order:*\n\n` +
                `1️⃣ Send *Part Number* (e.g., "0801BA0285N")\n` +
                `2️⃣ Add *Quantity* (e.g., "0801BA0285N 2")\n` +
                `3️⃣ Send multiple parts in separate lines\n` +
                `4️⃣ Reply "Confirm Order" to complete\n` +
                `5️⃣ Get Excel & PDF summary\n\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
        } else {
            // Fallback: Text-only
            await sendWhatsAppMessage(to, 
                `👋 *Welcome to Auto Spares Solution!*\n\n` +
                `🤖 I'm your AI Sales Assistant\n\n` +
                `🏷️ *${allBrands.length} Premium Brands:* ${brandText}\n\n` +
                `🔍 *Search:* Send part number or description\n` +
                `📸 *Send Photo:* Take photo of your order list\n` +
                `🎙️ *Send Voice:* Speak your order\n` +
                `🛒 *Order:* "0801BA0285N 2"\n` +
                `✅ *Confirm:* "Confirm Order"\n` +
                `🗑️ *Clear:* "Clear Cart"\n\n` +
                `📞 *Call:* ${CONFIG.businessPhone}\n` +
                `🛒 *Shop:* https://autosparessolution.com`
            );
        }
        
        setTimeout(() => {
            try {
                brandCollage.cleanupTempFiles();
            } catch (error) {}
        }, 5000);
        
    } catch (error) {
        console.error(`❌ Failed to send welcome to ${to}:`, error.message);
        await sendWhatsAppMessage(to, 
            `👋 *Welcome to Auto Spares Solution!*\n\n` +
            `📞 Call: ${CONFIG.businessPhone}\n` +
            `🛒 Shop: https://autosparessolution.com`
        );
    }
}

// ============================================================
// 🏢 COMPANY DETAILS & IMAGE HELPERS
// ============================================================
const COMPANY_NAME = 'Auto Spares Solution';
const COMPANY_GSTIN = '19ANOPD3300R1ZO';
const COMPANY_ADDRESS = 'Howrah, West Bengal, India - 711108';
const COMPANY_PHONE = '9830300193';
const COMPANY_WEBSITE = 'www.autosparessolution.com';
const COMPANY_EMAIL = 'contact@autosparessolution.com';

const LOGO_URL = 'https://autosparessolution.github.io/images/ASS.jpg';
const QR_URL = 'https://autosparessolution.github.io/images/ASS.QR.jpg';

async function fetchImageBuffer(url) {
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 6000);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);
        if (!res.ok) return null;
        return Buffer.from(await res.arrayBuffer());
    } catch (e) {
        console.error('⚠️ Image fetch failed:', url, e.message);
        return null;
    }
}

function getProductMrpAndBilling(part) {
    return new Promise((resolve) => {
        if (!db || !db.db) return resolve({ mrp: 0, billing_price: 0, stock: 0, description: '' });
        db.db.get(
            `SELECT part, description, mrp, billing_price, stock
             FROM products WHERE UPPER(TRIM(part)) = UPPER(TRIM(?)) LIMIT 1`,
            [String(part || '').trim()],
            (err, row) => resolve(row || { mrp: 0, billing_price: 0, stock: 0, description: '' })
        );
    });
}

async function resolveInvoiceItem(item, notFoundItems = [], outOfStockItems = []) {
    const part = String(item.part || '').trim();
    const dbProd = await getProductMrpAndBilling(part);
    const actualMrp = Number(dbProd.mrp ?? item.mrp ?? 0);
    const desc = item.description || dbProd.description || 'N/A';

    const stockInfo = await resolvePartStockAndSource(part, item.source, item.stock ?? dbProd.stock);
    const source = stockInfo.source;

    const norm = part.toUpperCase().replace(/\s+/g, '');
    const isOut =
        stockInfo.isOutOfStock ||
        (outOfStockItems || []).some(p => String(p).trim().toUpperCase().replace(/\s+/g, '') === norm) ||
        (Number(item.stock) === 0 && !stockInfo.existsInDistributor);

    const isNotFound =
        (notFoundItems || []).some(p => String(p).trim().toUpperCase().replace(/\s+/g, '') === norm) ||
        (!dbProd.part && !stockInfo.existsInDistributor);

    let status = 'In Stock';
    let statusColor = 'FF00B050';

    if (isOut) {
        status = 'Out of Stock';
        statusColor = 'FFFF0000';
    } else if (isNotFound) {
        status = 'Not Found';
        statusColor = 'FFFFA500';
    } else if (item.requestedPart && item.requestedPart.toUpperCase().replace(/\s+/g, '') !== norm) {
        status = 'Matched';
        statusColor = 'FF0072B0';
    }

    return { part, description: desc, qty: Number(item.qty || 0), mrp: actualMrp, source, status, statusColor };
}

// ============================================================
// 🆕 INVOICE ROW RESOLVER (source-split, partial, GitHub)
// ============================================================

function getProductForInvoice(part) {
    return new Promise((resolve) => {
        if (!db || !db.db) return resolve(null);
        db.db.get(
            `SELECT part, description, mrp, billing_price, stock
             FROM products
             WHERE UPPER(TRIM(part)) = UPPER(TRIM(?)) LIMIT 1`,
            [String(part || '').trim()],
            (err, row) => resolve(row || null)
        );
    });
}

async function resolveInvoiceRows(item, notFoundItems = [], outOfStockItems = []) {
    const part = String(item.part || '').trim();
    const dbProd = await getProductForInvoice(part);
    const actualMrp = Number(dbProd?.mrp ?? item.mrp ?? 0);
    const desc = item.description || dbProd?.description || 'N/A';

    const requestedQty = Number(item.qty || 0);
    const stockInfo = await resolvePartStockAndSource(part, item.source, item.stock ?? dbProd?.stock);

    const norm = part.toUpperCase().replace(/\s+/g, '');
    const inOutList = (outOfStockItems || []).some(
        p => String(p).trim().toUpperCase().replace(/\s+/g, '') === norm
    );
    const inNotFoundList = (notFoundItems || []).some(
        p => String(p).trim().toUpperCase().replace(/\s+/g, '') === norm
    );

    const isGithubStock = stockInfo.stockOrigin === 'GITHUB';
    const matchedFlag = item.requestedPart && item.requestedPart.toUpperCase().replace(/\s+/g, '') !== norm;

    // Full distributor breakdown across LOCAL + OUTSTATION (for Admin copy only)
    const allDistributorSummary = stockInfo.distributorSummary || '';
    const totalAccumulatedQty = Number(stockInfo.availableQty || 0);

    const base = {
        part,
        description: desc,
        requestedQty,
        mrp: actualMrp,
        stockOrigin: stockInfo.stockOrigin,
        isGithubStock,
        distributorSummary: stockInfo.distributorSummary,
        allDistributorSummary,
        totalAccumulatedQty
    };

    // ---------- GitHub / own stock only ----------
    if (isGithubStock) {
        const ownQty = Number(stockInfo.availableQty || 0);
        let customerStatus = 'Out of Stock', customerStatusColor = 'FFFF0000';
        let adminStatus = ownQty > 0 ? 'In Stock (GitHub)' : 'Out of Stock';
        let adminStatusColor = ownQty > 0 ? 'FF00B050' : 'FFFF0000';

        if (inNotFoundList) {
            customerStatus = 'Not Found'; customerStatusColor = 'FFFFA500';
            adminStatus = 'Not Found'; adminStatusColor = 'FFFFA500';
        } else if (matchedFlag) {
            customerStatus = 'Matched'; customerStatusColor = 'FF0072B0';
            adminStatus = 'Matched'; adminStatusColor = 'FF0072B0';
        }

        return [{
            ...base,
            qty: requestedQty,
            source: 'GITHUB',
            sourceLabel: '—',
            sourceName: 'GITHUB / OWN STOCK',
            availableQty: ownQty,
            allDistributorSummary: 'GITHUB / OWN STOCK',
            totalAccumulatedQty: ownQty,
            isPartial: false,
            customerStatus, customerStatusColor,
            adminStatus, adminStatusColor,
            status: customerStatus, statusColor: customerStatusColor
        }];
    }

    // ---------- Distributor stock ----------
    const rows = stockInfo.rows || [];
    const localRows = rows.filter(r => String(r.location).toUpperCase() !== 'OUTSTATION');
    const outRows = rows.filter(r => String(r.location).toUpperCase() === 'OUTSTATION');

    const localQty = localRows.reduce((s, r) => s + Number(r.quantity || 0), 0);
    const outQty = outRows.reduce((s, r) => s + Number(r.quantity || 0), 0);
    const totalAvail = localQty + outQty;

    const localSummary = localRows.map(r => `${r.distributor_name} (${r.quantity})`).join(', ');
    const outSummary = outRows.map(r => `${r.distributor_name} (${r.quantity})`).join(', ');

    // Full breakdown string built explicitly from rows (LOCAL + OUTSTATION)
    const fullBreakdownParts = [];
    if (localRows.length > 0) {
        fullBreakdownParts.push(
            'LOCAL: ' + localRows.map(r => `${r.distributor_name} (${r.quantity})`).join(', ')
        );
    }
    if (outRows.length > 0) {
        fullBreakdownParts.push(
            'OUTSTATION: ' + outRows.map(r => `${r.distributor_name} (${r.quantity})`).join(', ')
        );
    }
    const fullBreakdown = fullBreakdownParts.join(' | ');

    if (inNotFoundList && totalAvail <= 0) {
        return [{
            ...base,
            qty: requestedQty,
            source: 'LOCAL', sourceLabel: '—', sourceName: '',
            availableQty: 0,
            allDistributorSummary: fullBreakdown || allDistributorSummary,
            totalAccumulatedQty: totalAvail,
            isPartial: false,
            customerStatus: 'Not Found', customerStatusColor: 'FFFFA500',
            adminStatus: 'Not Found', adminStatusColor: 'FFFFA500',
            status: 'Not Found', statusColor: 'FFFFA500'
        }];
    }

    if (totalAvail <= 0 || inOutList) {
        const prefIsOut = String(item.source || '').toUpperCase().includes('OUT');
        const src = (prefIsOut && outRows.length > 0)
            ? 'OUTSTATION'
            : (localRows.length > 0 ? 'LOCAL' : (outRows.length > 0 ? 'OUTSTATION' : 'LOCAL'));
        const summary = src === 'OUTSTATION' ? outSummary : localSummary;

        return [{
            ...base,
            qty: requestedQty,
            source: src,
            sourceLabel: src,
            sourceName: summary,
            availableQty: 0,
            allDistributorSummary: fullBreakdown || allDistributorSummary,
            totalAccumulatedQty: totalAvail,
            isPartial: false,
            customerStatus: 'Out of Stock', customerStatusColor: 'FFFF0000',
            adminStatus: 'Out of Stock', adminStatusColor: 'FFFF0000',
            status: 'Out of Stock', statusColor: 'FFFF0000'
        }];
    }

    // Source-wise allocation
    const prefIsOut = String(item.source || '').toUpperCase().includes('OUT');
    const order = (prefIsOut && outQty > 0) ? ['OUTSTATION', 'LOCAL'] : ['LOCAL', 'OUTSTATION'];
    const qtyBySource = { LOCAL: localQty, OUTSTATION: outQty };
    const summaryBySource = { LOCAL: localSummary, OUTSTATION: outSummary };

    let remaining = requestedQty;
    const allocations = [];

    for (const src of order) {
        if (remaining <= 0) break;
        const avail = qtyBySource[src] || 0;
        if (avail <= 0) continue;
        const take = Math.min(remaining, avail);
        allocations.push({ source: src, qty: take, avail });
        remaining -= take;
    }

    const isPartial = remaining > 0;

    return allocations.map(a => {
        let customerStatus = 'In Stock', customerStatusColor = 'FF00B050';
        let adminStatus = 'In Stock', adminStatusColor = 'FF00B050';

        if (isPartial) {
            customerStatus = 'Partial Stock'; customerStatusColor = 'FFFFA500';
            adminStatus = `Partial (${a.avail} available)`; adminStatusColor = 'FFFFA500';
        } else if (matchedFlag) {
            customerStatus = 'Matched'; customerStatusColor = 'FF0072B0';
            adminStatus = 'Matched'; adminStatusColor = 'FF0072B0';
        }

        return {
            ...base,
            qty: a.qty,
            source: a.source,
            sourceLabel: a.source,
            sourceName: summaryBySource[a.source] || '',   // per-source (used by old flows)
            availableQty: a.avail,                        // per-source (used by customer partial Avl Qty)
            allDistributorSummary: fullBreakdown || allDistributorSummary,
            totalAccumulatedQty: totalAvail,              // full accumulated across LOCAL + OUTSTATION
            isPartial,
            customerStatus, customerStatusColor,
            adminStatus, adminStatusColor,
            status: customerStatus, statusColor: customerStatusColor
        };
    });
}

// Backward-compatible wrapper (returns merged row if multiple)
async function resolveInvoiceItem(item, notFoundItems = [], outOfStockItems = []) {
    const rows = await resolveInvoiceRows(item, notFoundItems, outOfStockItems);
    if (rows.length === 0) return null;
    if (rows.length === 1) return rows[0];

    const totalQty = rows.reduce((s, r) => s + r.qty, 0);
    const first = rows[0];
    return {
        ...first,
        qty: totalQty,
        isPartial: rows.some(r => r.isPartial),
        availableQty: rows.reduce((s, r) => s + r.availableQty, 0),
        distributorSummary: rows.map(r => r.sourceName).filter(Boolean).join(' | ')
    };
}

// ============================================================
// 🆕 INVOICE HELPERS
// ============================================================

function getProductForInvoice(part) {
    return new Promise((resolve) => {
        if (!db || !db.db) return resolve(null);
        db.db.get(
            `SELECT part, description, mrp, billing_price, stock
             FROM products
             WHERE UPPER(TRIM(part)) = UPPER(TRIM(?)) LIMIT 1`,
            [String(part || '').trim()],
            (err, row) => resolve(row || null)
        );
    });
}

function isPlaceholderCustomerName(name) {
    const n = String(name || '').trim().toLowerCase();
    if (!n) return true;
    if (n === 'guest customer' || n === 'guest') return true;
    if (n === 'new guest') return true;
    if (n.startsWith('customer-')) return true;
    if (n.startsWith('guest customer')) return true;
    return false;
}

async function resolveCustomerNameForInvoice(customerPhone, fallbackName = null) {
    const raw = String(customerPhone || '').trim();
    if (!raw) {
        return (!fallbackName || isPlaceholderCustomerName(fallbackName))
            ? 'Guest Customer'
            : String(fallbackName).trim();
    }

    const digits = raw.replace(/\D/g, '');
    let tenDigit = digits;
    if (tenDigit.startsWith('91') && tenDigit.length > 10) tenDigit = tenDigit.substring(2);

    const variants = new Set();
    if (raw) variants.add(raw);
    if (digits) variants.add(digits);
    if (tenDigit) {
        variants.add(tenDigit);
        variants.add('91' + tenDigit);
        variants.add('+91' + tenDigit);
        variants.add('+91 ' + tenDigit);
        variants.add('0' + tenDigit);
    }

    try {
        for (const v of variants) {
            const row = await new Promise((resolve) => {
                db.db.get(
                    `SELECT name FROM customers WHERE phone = ? LIMIT 1`,
                    [v],
                    (err, r) => resolve(r || null)
                );
            });
            if (row && row.name && !isPlaceholderCustomerName(row.name)) {
                return String(row.name).trim();
            }
        }

        if (tenDigit && tenDigit.length >= 10) {
            const row = await new Promise((resolve) => {
                db.db.get(
                    `SELECT name FROM customers WHERE phone LIKE ? LIMIT 1`,
                    [`%${tenDigit}%`],
                    (err, r) => resolve(r || null)
                );
            });
            if (row && row.name && !isPlaceholderCustomerName(row.name)) {
                return String(row.name).trim();
            }
        }

        try {
            const row2 = await new Promise((resolve) => {
                db.db.get(
                    `SELECT name FROM customer_master WHERE phone LIKE ? LIMIT 1`,
                    [`%${tenDigit || digits}%`],
                    (err, r) => resolve(r || null)
                );
            });
            if (row2 && row2.name && !isPlaceholderCustomerName(row2.name)) {
                return String(row2.name).trim();
            }
        } catch (_) {}

    } catch (err) {
        console.error('resolveCustomerNameForInvoice error:', err.message);
    }

    if (fallbackName && !isPlaceholderCustomerName(fallbackName)) {
        return String(fallbackName).trim();
    }
    return 'Guest Customer';
}

// ============================================================
// 🆕 INVOICE ROW RESOLVER (source-split, partial, GitHub)
// ============================================================

async function resolveInvoiceRows(item, notFoundItems = [], outOfStockItems = []) {
    const part = String(item.part || '').trim();
    const dbProd = await getProductForInvoice(part);
    const actualMrp = Number(dbProd?.mrp ?? item.mrp ?? 0);
    const desc = item.description || dbProd?.description || 'N/A';

    const requestedQty = Number(item.qty || 0);
    const stockInfo = await resolvePartStockAndSource(part, item.source, item.stock ?? dbProd?.stock);

    const norm = part.toUpperCase().replace(/\s+/g, '');
    const inOutList = (outOfStockItems || []).some(
        p => String(p).trim().toUpperCase().replace(/\s+/g, '') === norm
    );
    const inNotFoundList = (notFoundItems || []).some(
        p => String(p).trim().toUpperCase().replace(/\s+/g, '') === norm
    );

    const isGithubStock = stockInfo.stockOrigin === 'GITHUB';
    const matchedFlag = item.requestedPart && item.requestedPart.toUpperCase().replace(/\s+/g, '') !== norm;

    const base = {
        part,
        description: desc,
        requestedQty,
        mrp: actualMrp,
        stockOrigin: stockInfo.stockOrigin,
        isGithubStock,
        distributorSummary: stockInfo.distributorSummary
    };

    // ---------- GitHub / own stock only ----------
    if (isGithubStock) {
        const ownQty = Number(stockInfo.availableQty || 0);
        let customerStatus = 'Out of Stock', customerStatusColor = 'FFFF0000';
        let adminStatus = ownQty > 0 ? 'In Stock (GitHub)' : 'Out of Stock';
        let adminStatusColor = ownQty > 0 ? 'FF00B050' : 'FFFF0000';

        if (inNotFoundList) {
            customerStatus = 'Not Found'; customerStatusColor = 'FFFFA500';
            adminStatus = 'Not Found'; adminStatusColor = 'FFFFA500';
        } else if (matchedFlag) {
            customerStatus = 'Matched'; customerStatusColor = 'FF0072B0';
            adminStatus = 'Matched'; adminStatusColor = 'FF0072B0';
        }

        return [{
            ...base,
            qty: requestedQty,
            source: 'GITHUB',
            sourceLabel: '—',
            sourceName: 'GITHUB / OWN STOCK',
            availableQty: ownQty,
            isPartial: false,
            customerStatus, customerStatusColor,
            adminStatus, adminStatusColor,
            status: customerStatus, statusColor: customerStatusColor
        }];
    }

    // ---------- Distributor stock ----------
    const rows = stockInfo.rows || [];
    const localRows = rows.filter(r => String(r.location).toUpperCase() !== 'OUTSTATION');
    const outRows = rows.filter(r => String(r.location).toUpperCase() === 'OUTSTATION');

    const localQty = localRows.reduce((s, r) => s + Number(r.quantity || 0), 0);
    const outQty = outRows.reduce((s, r) => s + Number(r.quantity || 0), 0);
    const totalAvail = localQty + outQty;

    const localSummary = localRows.map(r => `${r.distributor_name} (${r.quantity})`).join(', ');
    const outSummary = outRows.map(r => `${r.distributor_name} (${r.quantity})`).join(', ');

    if (inNotFoundList && totalAvail <= 0) {
        return [{
            ...base,
            qty: requestedQty,
            source: 'LOCAL', sourceLabel: '—', sourceName: '',
            availableQty: 0,
            isPartial: false,
            customerStatus: 'Not Found', customerStatusColor: 'FFFFA500',
            adminStatus: 'Not Found', adminStatusColor: 'FFFFA500',
            status: 'Not Found', statusColor: 'FFFFA500'
        }];
    }

    if (totalAvail <= 0 || inOutList) {
        const prefIsOut = String(item.source || '').toUpperCase().includes('OUT');
        const src = (prefIsOut && outRows.length > 0)
            ? 'OUTSTATION'
            : (localRows.length > 0 ? 'LOCAL' : (outRows.length > 0 ? 'OUTSTATION' : 'LOCAL'));
        const summary = src === 'OUTSTATION' ? outSummary : localSummary;

        return [{
            ...base,
            qty: requestedQty,
            source: src,
            sourceLabel: src,
            sourceName: summary,
            availableQty: 0,
            isPartial: false,
            customerStatus: 'Out of Stock', customerStatusColor: 'FFFF0000',
            adminStatus: 'Out of Stock', adminStatusColor: 'FFFF0000',
            status: 'Out of Stock', statusColor: 'FFFF0000'
        }];
    }

    // Source-wise allocation
    const prefIsOut = String(item.source || '').toUpperCase().includes('OUT');
    const order = (prefIsOut && outQty > 0) ? ['OUTSTATION', 'LOCAL'] : ['LOCAL', 'OUTSTATION'];
    const qtyBySource = { LOCAL: localQty, OUTSTATION: outQty };
    const summaryBySource = { LOCAL: localSummary, OUTSTATION: outSummary };

    let remaining = requestedQty;
    const allocations = [];

    for (const src of order) {
        if (remaining <= 0) break;
        const avail = qtyBySource[src] || 0;
        if (avail <= 0) continue;
        const take = Math.min(remaining, avail);
        allocations.push({ source: src, qty: take, avail });
        remaining -= take;
    }

    const isPartial = remaining > 0;

    return allocations.map(a => {
        let customerStatus = 'In Stock', customerStatusColor = 'FF00B050';
        let adminStatus = 'In Stock', adminStatusColor = 'FF00B050';

        if (isPartial) {
            customerStatus = 'Partial Stock'; customerStatusColor = 'FFFFA500';
            adminStatus = `Partial (${a.avail} available)`; adminStatusColor = 'FFFFA500';
        } else if (matchedFlag) {
            customerStatus = 'Matched'; customerStatusColor = 'FF0072B0';
            adminStatus = 'Matched'; adminStatusColor = 'FF0072B0';
        }

        return {
            ...base,
            qty: a.qty,
            source: a.source,
            sourceLabel: a.source,
            sourceName: summaryBySource[a.source] || '',
            availableQty: a.avail,
            isPartial,
            customerStatus, customerStatusColor,
            adminStatus, adminStatusColor,
            status: customerStatus, statusColor: customerStatusColor
        };
    });
}

async function resolveInvoiceItem(item, notFoundItems = [], outOfStockItems = []) {
    const rows = await resolveInvoiceRows(item, notFoundItems, outOfStockItems);
    if (rows.length === 0) return null;
    if (rows.length === 1) return rows[0];
    const totalQty = rows.reduce((s, r) => s + r.qty, 0);
    const first = rows[0];
    return {
        ...first,
        qty: totalQty,
        isPartial: rows.some(r => r.isPartial),
        availableQty: rows.reduce((s, r) => s + r.availableQty, 0),
        distributorSummary: rows.map(r => r.sourceName).filter(Boolean).join(' | ')
    };
}

// ============================================================
// 📊 EXCEL GENERATOR
// ============================================================

async function generateExcelSummary(orderId, items, total, arg4, arg5, arg6, arg7, arg8) {
    try {
        if (!ExcelJS) return null;

        let customerName = 'Guest Customer';
        let customerPhone = '';
        let notFoundItems = [];
        let outOfStockItems = [];
        let pricing = {};

        if (typeof arg5 === 'string' && Array.isArray(arg6)) {
            customerName = arg4 || 'Guest Customer';
            customerPhone = arg5;
            notFoundItems = arg6 || [];
            outOfStockItems = Array.isArray(arg7) ? arg7 : [];
            pricing = (arg8 && typeof arg8 === 'object') ? arg8 : {};
        } else if (typeof arg5 === 'string' && typeof arg6 === 'object' && arg6 !== null) {
            customerName = arg4 || 'Guest Customer';
            customerPhone = arg5;
            pricing = arg6;
        } else {
            customerPhone = typeof arg4 === 'string' ? arg4 : '';
            notFoundItems = Array.isArray(arg5) ? arg5 : [];
            outOfStockItems = Array.isArray(arg6) ? arg6 : [];
            pricing = (arg7 && typeof arg7 === 'object') ? arg7 : {};
        }

        // 🆕 Always resolve actual customer name from DB at generation time
        customerName = await resolveCustomerNameForInvoice(customerPhone, customerName);

        const isAdminCopy = pricing.isAdminCopy === true;
        const localDisc = Number(pricing.localDiscount);
        const outDisc = Number(pricing.outstationDiscount);
        if (!Number.isFinite(localDisc) || !Number.isFinite(outDisc)) {
            console.error('❌ Excel: dynamic discount missing');
            return null;
        }
        const advReq = Number.isFinite(Number(pricing.advanceRequired)) ? Number(pricing.advanceRequired) : 0;
        const finalPayable = Number.isFinite(Number(pricing.finalPayable)) ? Number(pricing.finalPayable) : 0;

        const resolvedRows = [];
        for (const item of items) {
            const rows = await resolveInvoiceRows(item, notFoundItems, outOfStockItems);
            for (const r of rows) resolvedRows.push(r);
        }

        const hasPartialCustomer = !isAdminCopy && resolvedRows.some(r => !r.isGithubStock && r.isPartial);

        const headerCols = ['#', 'Part Number', 'Description', 'Qty', 'MRP (₹)', 'Price (₹)', 'Total (₹)', 'Status', 'Source'];
        if (isAdminCopy) {
            headerCols.push('Source Name', 'Avl Qty');
        } else if (hasPartialCustomer) {
            headerCols.push('Avl Qty');
        }

        const lastColLetter = String.fromCharCode(64 + headerCols.length);
        const baseWidths = [6, 20, 35, 8, 12, 13, 15, 14, 14];
        if (isAdminCopy) baseWidths.push(24, 12);
        else if (hasPartialCustomer) baseWidths.push(12);

        const workbook = new ExcelJS.Workbook();
        workbook.creator = COMPANY_NAME;
        workbook.created = new Date();
        const sheet = workbook.addWorksheet('Order Summary');
        baseWidths.forEach((w, i) => sheet.getColumn(i + 1).width = w);

        const logoBuf = await fetchImageBuffer(LOGO_URL);
        if (logoBuf) {
            const imageId = workbook.addImage({ buffer: logoBuf, extension: 'jpeg' });
            sheet.addImage(imageId, { tl: { col: 0, row: 0 }, ext: { width: 110, height: 60 } });
        }

        sheet.mergeCells(`C1:${lastColLetter}1`);
        sheet.getCell('C1').value = COMPANY_NAME;
        sheet.getCell('C1').font = { bold: true, size: 18, color: { argb: 'FF0072B0' } };
        sheet.getCell('C1').alignment = { horizontal: 'center', vertical: 'middle' };

        sheet.mergeCells(`C2:${lastColLetter}2`);
        sheet.getCell('C2').value = COMPANY_ADDRESS;
        sheet.getCell('C2').font = { size: 10 };
        sheet.getCell('C2').alignment = { horizontal: 'center' };

        sheet.mergeCells(`C3:${lastColLetter}3`);
        sheet.getCell('C3').value = `GSTIN: ${COMPANY_GSTIN} | Ph: ${COMPANY_PHONE} | Web: ${COMPANY_WEBSITE} | ${COMPANY_EMAIL}`;
        sheet.getCell('C3').font = { size: 9, color: { argb: 'FF555555' } };
        sheet.getCell('C3').alignment = { horizontal: 'center' };

        sheet.getRow(1).height = 28;
        sheet.getRow(2).height = 18;
        sheet.getRow(3).height = 18;

        sheet.mergeCells(`A5:${lastColLetter}5`);
        sheet.getCell('A5').value = `Order ID: ${orderId || 'N/A'} | Date: ${new Date().toLocaleDateString('en-GB')}`;
        sheet.getCell('A5').font = { bold: true, size: 11 };

        sheet.mergeCells(`A6:${lastColLetter}6`);
        sheet.getCell('A6').value = `Customer: ${customerName} (${customerPhone || 'N/A'})`;
        sheet.getCell('A6').font = { bold: true, size: 11 };

        const headerRow = sheet.addRow(headerCols);
        headerRow.height = 26;
        headerRow.eachCell((cell) => {
            cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0072B0' } };
            cell.alignment = { horizontal: 'center', vertical: 'middle' };
            cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        });

        let rowIndex = 0;
        let totalMrp = 0, localMrp = 0, localPrice = 0, outMrp = 0, outPrice = 0, grandTotal = 0;
        const computedOut = [];
        const computedNotFound = [];

        for (const r of resolvedRows) {
            const actualMrp = r.mrp;
            const qty = r.qty;
            const itemMrpTotal = actualMrp * qty;

            // ✅ Price = MRP × (1 − discount%) — no GST added
            let unitPrice = 0;
            if (r.source === 'OUTSTATION' || r.source === 'OUT') {
                unitPrice = actualMrp * (1 - outDisc / 100);
                outMrp += itemMrpTotal;
                outPrice += unitPrice * qty;
            } else {
                unitPrice = actualMrp * (1 - localDisc / 100);
                localMrp += itemMrpTotal;
                localPrice += unitPrice * qty;
            }

            const itemTotal = unitPrice * qty;
            totalMrp += itemMrpTotal;
            grandTotal += itemTotal;

            const displayStatus = isAdminCopy ? r.adminStatus : r.customerStatus;
            const displayStatusColor = isAdminCopy ? r.adminStatusColor : r.customerStatusColor;
            const displaySource = isAdminCopy
                ? (r.isGithubStock ? 'GITHUB' : r.source)
                : (r.isGithubStock ? '—' : r.source);

            if (isAdminCopy) {
                if (displayStatus.startsWith('Out of Stock')) computedOut.push(r.part);
                if (displayStatus === 'Not Found') computedNotFound.push(r.part);
            } else {
                if (displayStatus === 'Out of Stock') computedOut.push(r.part);
                if (displayStatus === 'Not Found') computedNotFound.push(r.part);
            }

            const rowValues = [
                ++rowIndex,
                r.part,
                r.description,
                qty,
                actualMrp.toFixed(2),
                unitPrice.toFixed(2),
                itemTotal.toFixed(2),
                displayStatus,
                displaySource
            ];

            if (isAdminCopy) {
                rowValues.push(r.sourceName || '-', Number(r.availableQty || 0));
            } else if (hasPartialCustomer) {
                const showAvl = r.isPartial && !r.isGithubStock;
                rowValues.push(showAvl ? Number(r.availableQty || 0) : '-');
            }

            const row = sheet.addRow(rowValues);
            row.height = 24;
            row.eachCell((cell, col) => {
                cell.alignment = { horizontal: col === 3 ? 'left' : 'center', vertical: 'middle' };
                cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
                if ([5, 6, 7].includes(col)) cell.numFmt = '#,##0.00';
                if (col === 8) cell.font = { bold: true, color: { argb: displayStatusColor } };
            });

            // 🟡 Admin: yellow for GitHub rows
            if (isAdminCopy && r.isGithubStock) {
                row.eachCell((cell) => {
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
                });
            }
        }

        sheet.addRow([]);

        const f1Vals = ['', '', 'TOTAL MRP', '', totalMrp.toFixed(2), 'GRAND TOTAL:', grandTotal.toFixed(2), 'ADV REQ', advReq];
        const f2Vals = ['', '', 'LOCAL', '', localMrp.toFixed(2), `${localDisc}%`, localPrice.toFixed(2), '', ''];
        const f3Vals = ['', '', 'OUT', '', outMrp.toFixed(2), `${outDisc}%`, outPrice.toFixed(2), '', ''];
        const f4Vals = ['', '', '', '', '', '', finalPayable.toFixed(2), '', ''];

        while (f1Vals.length < headerCols.length) f1Vals.push('');
        while (f2Vals.length < headerCols.length) f2Vals.push('');
        while (f3Vals.length < headerCols.length) f3Vals.push('');
        while (f4Vals.length < headerCols.length) f4Vals.push('');

        const f1 = sheet.addRow(f1Vals);
        const f2 = sheet.addRow(f2Vals);
        const f3 = sheet.addRow(f3Vals);
        const f4 = sheet.addRow(f4Vals);

        [f1, f2, f3, f4].forEach(r => {
            r.height = 22;
            r.eachCell((cell, col) => {
                if (col >= 3 && col <= headerCols.length) {
                    cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
                }
                if ([3, 5, 6, 7, 8].includes(col)) cell.alignment = { horizontal: 'right', vertical: 'middle' };
                if (col === 7 || col === 8) cell.font = { bold: true, color: { argb: 'FF0072B0' } };
            });
        });

        const uniqOut = [...new Set(computedOut)];
        const uniqNotFound = [...new Set(computedNotFound)];

        if (uniqOut.length > 0) {
            sheet.addRow([]);
            const wRow = sheet.addRow(['⚠️ OUT OF STOCK ITEMS:', uniqOut.join(', ')]);
            sheet.mergeCells(`A${wRow.number}:${lastColLetter}${wRow.number}`);
            wRow.getCell(1).font = { bold: true, color: { argb: 'FFFF0000' } };
        }
        if (uniqNotFound.length > 0) {
            sheet.addRow([]);
            const nRow = sheet.addRow(['⚠️ NOT FOUND ITEMS:', uniqNotFound.join(', ')]);
            sheet.mergeCells(`A${nRow.number}:${lastColLetter}${nRow.number}`);
            nRow.getCell(1).font = { bold: true, color: { argb: 'FFFFA500' } };
        }

        const qrBuf = await fetchImageBuffer(QR_URL);
        if (qrBuf) {
            const qrRow = f4.number + 2;
            const qrId = workbook.addImage({ buffer: qrBuf, extension: 'jpeg' });
            sheet.addImage(qrId, { tl: { col: 6, row: qrRow }, ext: { width: 110, height: 110 } });
            sheet.mergeCells(`A${qrRow + 4}:F${qrRow + 6}`);
            const payText = sheet.getCell(`A${qrRow + 4}`);
            payText.value = `Scan QR to Pay\nPlease share payment screenshot.\nCall: ${COMPANY_PHONE} | ${COMPANY_WEBSITE}`;
            payText.font = { bold: true, size: 10, color: { argb: 'FF0072B0' } };
            payText.alignment = { horizontal: 'right', vertical: 'middle' };
        }

        return await workbook.xlsx.writeBuffer();
    } catch (err) {
        console.error('❌ Excel generation error:', err.message);
        return null;
    }
}

// ============================================================
// 📄 PDF GENERATOR
// ============================================================

async function generatePDFSummary(orderId, items, total, arg4, arg5, arg6, arg7, arg8) {
    try {
        if (!PdfPrinter) return null;

        let customerName = 'Guest Customer';
        let customerPhone = '';
        let notFoundItems = [];
        let outOfStockItems = [];
        let pricing = {};

        if (typeof arg5 === 'string' && Array.isArray(arg6)) {
            customerName = arg4 || 'Guest Customer';
            customerPhone = arg5;
            notFoundItems = arg6 || [];
            outOfStockItems = Array.isArray(arg7) ? arg7 : [];
            pricing = (arg8 && typeof arg8 === 'object') ? arg8 : {};
        } else if (typeof arg5 === 'string' && typeof arg6 === 'object' && arg6 !== null) {
            customerName = arg4 || 'Guest Customer';
            customerPhone = arg5;
            pricing = arg6;
        } else {
            customerPhone = typeof arg4 === 'string' ? arg4 : '';
            notFoundItems = Array.isArray(arg5) ? arg5 : [];
            outOfStockItems = Array.isArray(arg6) ? arg6 : [];
            pricing = (arg7 && typeof arg7 === 'object') ? arg7 : {};
        }

        // 🆕 Always resolve actual customer name from DB at generation time
        customerName = await resolveCustomerNameForInvoice(customerPhone, customerName);

        const isAdminCopy = pricing.isAdminCopy === true;
        const localDisc = Number(pricing.localDiscount);
        const outDisc = Number(pricing.outstationDiscount);
        if (!Number.isFinite(localDisc) || !Number.isFinite(outDisc)) {
            console.error('❌ PDF: dynamic discount missing');
            return null;
        }
        const advReq = Number.isFinite(Number(pricing.advanceRequired)) ? Number(pricing.advanceRequired) : 0;
        const finalPayable = Number.isFinite(Number(pricing.finalPayable)) ? Number(pricing.finalPayable) : 0;

        const resolvedRows = [];
        for (const item of items) {
            const rows = await resolveInvoiceRows(item, notFoundItems, outOfStockItems);
            for (const r of rows) resolvedRows.push(r);
        }

        const hasPartialCustomer = !isAdminCopy && resolvedRows.some(r => !r.isGithubStock && r.isPartial);

        const printer = new PdfPrinter({
            Roboto: {
                normal: 'Helvetica',
                bold: 'Helvetica-Bold',
                italics: 'Helvetica-Oblique',
                bolditalics: 'Helvetica-BoldOblique'
            }
        });

        const headerCells = [
            { text: '#', style: 'tableHeader' },
            { text: 'Part Number', style: 'tableHeader' },
            { text: 'Description', style: 'tableHeader' },
            { text: 'Qty', style: 'tableHeader' },
            { text: 'MRP (₹)', style: 'tableHeader' },
            { text: 'Price (₹)', style: 'tableHeader' },
            { text: 'Total (₹)', style: 'tableHeader' },
            { text: 'Status', style: 'tableHeader' },
            { text: 'Source', style: 'tableHeader' }
        ];

        if (isAdminCopy) {
            headerCells.push({ text: 'Source Name', style: 'tableHeader' });
            headerCells.push({ text: 'Avl Qty', style: 'tableHeader' });
        } else if (hasPartialCustomer) {
            headerCells.push({ text: 'Avl Qty', style: 'tableHeader' });
        }

        const tableBody = [headerCells];

        let rowIndex = 0;
        let totalMrp = 0, localMrp = 0, localPrice = 0, outMrp = 0, outPrice = 0, grandTotal = 0;

        for (const r of resolvedRows) {
            const actualMrp = r.mrp;
            const qty = r.qty;
            const itemMrpTotal = actualMrp * qty;

            // ✅ Price = MRP × (1 − discount%) — no GST added
            let unitPrice = 0;
            if (r.source === 'OUTSTATION' || r.source === 'OUT') {
                unitPrice = actualMrp * (1 - outDisc / 100);
                outMrp += itemMrpTotal;
                outPrice += unitPrice * qty;
            } else {
                unitPrice = actualMrp * (1 - localDisc / 100);
                localMrp += itemMrpTotal;
                localPrice += unitPrice * qty;
            }

            const itemTotal = unitPrice * qty;
            totalMrp += itemMrpTotal;
            grandTotal += itemTotal;

            const displayStatus = isAdminCopy ? r.adminStatus : r.customerStatus;
            const displaySource = isAdminCopy
                ? (r.isGithubStock ? 'GITHUB' : r.source)
                : (r.isGithubStock ? '—' : r.source);

            const statusColor =
                displayStatus.startsWith('Out of Stock') ? '#FF0000' :
                displayStatus.startsWith('Not Found') ? '#FFA500' :
                displayStatus.startsWith('Partial') ? '#FFA500' :
                displayStatus.startsWith('Matched') ? '#0072B0' : '#008000';

            const rowFill = (isAdminCopy && r.isGithubStock) ? { fillColor: '#FFF2CC' } : {};

            const rowCells = [
                { text: (++rowIndex).toString(), alignment: 'center', ...rowFill },
                { text: r.part, bold: true, alignment: 'center', ...rowFill },
                { text: r.description, ...rowFill },
                { text: qty.toString(), alignment: 'center', ...rowFill },
                { text: actualMrp.toFixed(2), alignment: 'right', ...rowFill },
                { text: unitPrice.toFixed(2), alignment: 'right', ...rowFill },
                { text: itemTotal.toFixed(2), alignment: 'right', bold: true, ...rowFill },
                { text: displayStatus, alignment: 'center', bold: true, color: statusColor, ...rowFill },
                { text: displaySource, alignment: 'center', ...rowFill }
            ];

            if (isAdminCopy) {
                rowCells.push({ text: r.sourceName || '-', alignment: 'center', ...rowFill });
                rowCells.push({ text: String(r.availableQty || 0), alignment: 'center', ...rowFill });
            } else if (hasPartialCustomer) {
                const showAvl = r.isPartial && !r.isGithubStock;
                rowCells.push({ text: showAvl ? String(r.availableQty || 0) : '-', alignment: 'center', ...rowFill });
            }

            tableBody.push(rowCells);
        }

        const extraCols = isAdminCopy ? 2 : (hasPartialCustomer ? 1 : 0);
        const emptyTail = Array.from({ length: extraCols }, () => ({ text: '' }));

        tableBody.push([
            { text: '', colSpan: 4, border: [false, false, false, false] }, {}, {}, {},
            { text: 'TOTAL MRP', alignment: 'right', bold: true },
            { text: totalMrp.toFixed(2), alignment: 'right', bold: true },
            { text: 'GRAND TOTAL:', alignment: 'right', bold: true },
            { text: grandTotal.toFixed(2), alignment: 'right', bold: true, color: '#0072B0' },
            { text: 'ADV REQ', alignment: 'center', bold: true },
            ...emptyTail
        ]);

        tableBody.push([
            { text: '', colSpan: 4, border: [false, false, false, false] }, {}, {}, {},
            { text: 'LOCAL', alignment: 'right', bold: true },
            { text: localMrp.toFixed(2), alignment: 'right' },
            { text: `${localDisc}%`, alignment: 'right', bold: true },
            { text: localPrice.toFixed(2), alignment: 'right', bold: true, color: '#0072B0' },
            { text: advReq.toString(), alignment: 'center', bold: true, color: '#0072B0' },
            ...emptyTail
        ]);

        tableBody.push([
            { text: '', colSpan: 4, border: [false, false, false, false] }, {}, {}, {},
            { text: 'OUT', alignment: 'right', bold: true },
            { text: outMrp.toFixed(2), alignment: 'right' },
            { text: `${outDisc}%`, alignment: 'right', bold: true },
            { text: outPrice.toFixed(2), alignment: 'right', bold: true, color: '#0072B0' },
            { text: '', border: [true, true, true, false] },
            ...emptyTail
        ]);

        tableBody.push([
            { text: '', colSpan: 4, border: [false, false, false, false] }, {}, {}, {},
            { text: '', border: [true, false, false, true] },
            { text: '', border: [false, false, false, true] },
            { text: '', border: [false, false, true, true] },
            { text: finalPayable.toFixed(2), alignment: 'right', bold: true, color: '#0072B0', border: [true, false, true, true] },
            { text: '', border: [true, false, true, true] },
            ...emptyTail
        ]);

        const logoBuf = await fetchImageBuffer(LOGO_URL);
        const qrBuf = await fetchImageBuffer(QR_URL);
        const logoB64 = logoBuf ? `data:image/jpeg;base64,${logoBuf.toString('base64')}` : null;
        const qrB64 = qrBuf ? `data:image/jpeg;base64,${qrBuf.toString('base64')}` : null;

        const headerContent = [];
        if (logoB64) headerContent.push({ image: 'logo', width: 110, alignment: 'center', margin: [0, 0, 0, 5] });
        headerContent.push({ text: COMPANY_NAME, style: 'companyHeader', alignment: 'center' });
        headerContent.push({ text: COMPANY_ADDRESS, alignment: 'center', fontSize: 9, color: '#555555' });
        headerContent.push({ text: `GSTIN: ${COMPANY_GSTIN} | Ph: ${COMPANY_PHONE} | ${COMPANY_EMAIL}`, alignment: 'center', fontSize: 9, color: '#555555', margin: [0, 0, 0, 2] });
        headerContent.push({ text: `Web: ${COMPANY_WEBSITE}`, alignment: 'center', fontSize: 9, color: '#555555', margin: [0, 0, 0, 12] });
        headerContent.push({
            text: `Order ID: ${orderId} | Date: ${new Date().toLocaleDateString('en-GB')} | Customer: ${customerName} (${customerPhone})`,
            alignment: 'center', bold: true, margin: [0, 0, 0, 12]
        });

        const footerContent = [];
        if (qrB64) {
            footerContent.push({
                columns: [
                    { text: 'Scan QR Code to Pay\n(Please share payment screenshot)', alignment: 'left', bold: true, color: '#0072B0', margin: [0, 10, 0, 0] },
                    { image: 'qr', width: 75, alignment: 'right' }
                ],
                margin: [0, 15, 0, 0]
            });
        }

        const widths = isAdminCopy
            ? ['3%', '12%', '20%', '4%', '8%', '10%', '10%', '6%', '6%', '14%', '7%']
            : (hasPartialCustomer
                ? ['4%', '14%', '25%', '5%', '9%', '11%', '11%', '7%', '6%', '8%']
                : ['4%', '15%', '28%', '5%', '10%', '12%', '12%', '7%', '7%']);

        const docDefinition = {
            pageSize: 'A4',
            pageOrientation: 'landscape',
            pageMargins: [30, 30, 30, 30],
            images: {
                ...(logoB64 && { logo: logoB64 }),
                ...(qrB64 && { qr: qrB64 })
            },
            content: headerContent.concat([
                { table: { headerRows: 1, widths, body: tableBody } },
                ...footerContent
            ]),
            styles: {
                companyHeader: { fontSize: 18, bold: true, color: '#0072B0', alignment: 'center' },
                tableHeader: { bold: true, fontSize: 9, color: '#FFFFFF', fillColor: '#0072B0', alignment: 'center' }
            },
            defaultStyle: { fontSize: 9 }
        };

        const pdfDoc = printer.createPdfKitDocument(docDefinition);
        return new Promise((resolve, reject) => {
            const chunks = [];
            pdfDoc.on('data', chunk => chunks.push(chunk));
            pdfDoc.on('end', () => resolve(Buffer.concat(chunks)));
            pdfDoc.on('error', reject);
            pdfDoc.end();
        });
    } catch (err) {
        console.error('❌ PDF generation error:', err.message);
        return null;
    }
}
// ============================================================
// 📤 SEND DOCUMENT MESSAGE + SAVE FOR DIRECT DOWNLOAD
// ============================================================

async function sendDocumentMessage(to, buffer, filename, caption, options = {}) {
    const safeName = String(filename || 'document.bin').replace(/[^a-zA-Z0-9._-]/g, '_');
    let downloadUrl = '';

    // 1️⃣ ALWAYS SAVE THE FILE ON SERVER FIRST
    try {
        const downloadsDir = path.join(__dirname, 'downloads');
        if (!fs.existsSync(downloadsDir)) {
            fs.mkdirSync(downloadsDir, { recursive: true });
        }
        const filePath = path.join(downloadsDir, safeName);
        fs.writeFileSync(filePath, buffer);

        const baseUrl = (process.env.RENDER_EXTERNAL_URL || 'https://assist-whatsapp-webhook.onrender.com').replace(/\/$/, '');
        downloadUrl = `${baseUrl}/downloads/${encodeURIComponent(safeName)}`;
               console.log(`💾 Saved file for direct download: ${downloadUrl}`);
    } catch (saveErr) {
        console.error('⚠️ Could not save file to downloads folder:', saveErr.message);
    }

    // 🔒 Reactive-only guard: save file above, but do NOT auto-send
    if (!canSendOutbound(to, options)) {
        console.log(`⛔ Document send blocked for ${normalizePhone(to)} — saved only`);
        return null;
    }

    // 2️⃣ TRY SENDING VIA WHATSAPP (may fail if Meta blocked)
    try {
        const normalizedPhone = to.replace(/\D/g, '');
        
        const formData = new FormData();
        const blob = new Blob([buffer], { type: getMimeType(safeName) });
        formData.append('file', blob, safeName);
        formData.append('messaging_product', 'whatsapp');
        formData.append('type', getMimeType(safeName));
        
        const uploadUrl = `https://graph.facebook.com/v23.0/${CONFIG.phoneNumberId}/media`;
        const uploadResponse = await fetch(uploadUrl, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${CONFIG.accessToken}`,
            },
            body: formData
        });
        
        const uploadResult = await uploadResponse.json();
        
        if (!uploadResult.id) {
            console.error('❌ Upload failed:', uploadResult);
            throw new Error('Failed to upload document');
        }
        
        const url = `https://graph.facebook.com/v23.0/${CONFIG.phoneNumberId}/messages`;
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${CONFIG.accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: normalizedPhone,
                type: 'document',
                document: {
                    id: uploadResult.id,
                    filename: safeName,
                    caption: caption || 'Order Summary'
                }
            })
        });
        
        const result = await response.json();
        console.log(`📤 Document sent to ${normalizedPhone}: ${safeName}`);
        return result;
        
    } catch (error) {
        console.error('❌ Document send error:', error.message);

        // 3️⃣ FALLBACK: Send WhatsApp text with direct download link
        if (downloadUrl) {
            try {
                await sendWhatsAppMessage(to, 
                    `⚠️ *Could not send document directly.*\n\n` +
                    `📊 ${safeName}\n` +
                    `💡 *Download here:*\n${downloadUrl}\n\n` +
                    `📞 Call: ${CONFIG.businessPhone}`
                );
            } catch (fallbackError) {
                console.error('❌ Fallback link message also failed:', fallbackError.message);
            }
        }
        return null;
    }
}

function getMimeType(filename) {
    if (filename.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (filename.endsWith('.xls')) return 'application/vnd.ms-excel';
    if (filename.endsWith('.pdf')) return 'application/pdf';
    if (filename.endsWith('.csv')) return 'text/csv';
    return 'application/octet-stream';
}
// ============================================================
// 📦 DATABASE READY FLAG
// ============================================================

let isDbReady = false;
let dbReadyMessage = 'Loading database...';
let importProgress = 0;
let TOTAL_PRODUCTS = 0;

// ============================================================
// 🗄️ DATABASE INITIALIZATION
// ============================================================

async function initAllTables() {
    try {
        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS customer_enquiries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    phone TEXT NOT NULL,
                    type TEXT NOT NULL,
                    text TEXT,
                    media_id TEXT,
                    products_found TEXT,
                    products_out_of_stock TEXT,
                    status TEXT,
                    response TEXT,
                    metadata TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ customer_enquiries table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS customer_interests (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    phone TEXT NOT NULL,
                    part TEXT NOT NULL,
                    interest_type TEXT NOT NULL,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(phone, part)
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ customer_interests table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS customer_stock_alerts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    phone TEXT NOT NULL,
                    part TEXT NOT NULL,
                    alert_type TEXT DEFAULT 'restock',
                    status TEXT DEFAULT 'pending',
                    sent_at TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(phone, part)
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ customer_stock_alerts table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS stock_update_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    part TEXT NOT NULL,
                    description TEXT,
                    brand TEXT,
                    model TEXT,
                    old_stock INTEGER DEFAULT 0,
                    new_stock INTEGER DEFAULT 0,
                    change_amount INTEGER DEFAULT 0,
                    update_type TEXT,
                    source TEXT,
                    file_name TEXT,
                    updated_by TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ stock_update_history table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS otp_attempts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    delivery_id TEXT NOT NULL,
                    attempted_otp TEXT NOT NULL,
                    verified_by TEXT,
                    success BOOLEAN DEFAULT 0,
                    timestamp TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ otp_attempts table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS credit_notes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    credit_note_no TEXT UNIQUE NOT NULL,
                    invoice_no TEXT NOT NULL,
                    customer_phone TEXT NOT NULL,
                    customer_name TEXT NOT NULL,
                    amount REAL NOT NULL,
                    reason TEXT,
                    created_by TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    status TEXT DEFAULT 'issued'
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ credit_notes table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS invoice_audit (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    invoice_no TEXT NOT NULL,
                    action TEXT NOT NULL,
                    details TEXT,
                    performed_by TEXT,
                    performed_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ invoice_audit table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS delivery_boys (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    boy_id TEXT UNIQUE NOT NULL,
                    phone TEXT UNIQUE NOT NULL,
                    name TEXT NOT NULL,
                    email TEXT,
                    address TEXT,
                    pincode TEXT,
                    vehicle_type TEXT DEFAULT 'Bike',
                    vehicle_number TEXT,
                    license_number TEXT,
                    device_type TEXT DEFAULT 'smart',
                    notification_method TEXT DEFAULT 'whatsapp',
                    status TEXT DEFAULT 'active',
                    rating REAL DEFAULT 0,
                    total_deliveries INTEGER DEFAULT 0,
                    successful_deliveries INTEGER DEFAULT 0,
                    failed_deliveries INTEGER DEFAULT 0,
                    current_location TEXT,
                    is_available BOOLEAN DEFAULT 1,
                    max_distance_km INTEGER DEFAULT 10,
                    preferred_pincodes TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ delivery_boys table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS deliveries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    delivery_id TEXT UNIQUE NOT NULL,
                    order_id TEXT NOT NULL,
                    customer_phone TEXT NOT NULL,
                    customer_name TEXT NOT NULL,
                    customer_address TEXT NOT NULL,
                    customer_pincode TEXT NOT NULL,
                    customer_location TEXT,
                    delivery_boy_phone TEXT NOT NULL,
                    delivery_boy_name TEXT NOT NULL,
                    delivery_boy_device_type TEXT DEFAULT 'smart',
                    delivery_boy_notification_method TEXT DEFAULT 'whatsapp',
                    vendor_id TEXT NOT NULL,
                    vendor_name TEXT NOT NULL,
                    vendor_address TEXT NOT NULL,
                    vendor_pincode TEXT NOT NULL,
                    vendor_location TEXT,
                    status TEXT DEFAULT 'assigned',
                    status_history TEXT,
                    current_location TEXT,
                    otp TEXT,
                    otp_verified BOOLEAN DEFAULT 0,
                    otp_verified_by TEXT,
                    otp_verified_at TEXT,
                    customer_confirmed BOOLEAN DEFAULT 0,
                    delivery_boy_confirmed BOOLEAN DEFAULT 0,
                    delivery_mode TEXT DEFAULT 'local',
                    vendor_as_delivery BOOLEAN DEFAULT 0,
                    transporter_name TEXT,
                    transporter_phone TEXT,
                    transporter_vehicle TEXT,
                    transporter_notes TEXT,
                    booking_reference TEXT,
                    assigned_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    accepted_at TEXT,
                    picked_up_at TEXT,
                    out_for_delivery_at TEXT,
                    delivered_at TEXT,
                    cancelled_at TEXT,
                    delivery_charges REAL DEFAULT 0,
                    distance_km REAL DEFAULT 0,
                    estimated_pickup_time TEXT,
                    estimated_delivery_time TEXT,
                    actual_delivery_time TEXT,
                    rating INTEGER,
                    feedback TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ deliveries table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS delivery_locations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    delivery_id TEXT NOT NULL,
                    lat REAL NOT NULL,
                    lng REAL NOT NULL,
                    address TEXT,
                    accuracy REAL,
                    speed REAL,
                    bearing REAL,
                    timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
                    source TEXT DEFAULT 'gps'
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ delivery_locations table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS out_of_stock_tracking (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    part TEXT NOT NULL,
                    description TEXT,
                    brand TEXT,
                    customer_phone TEXT NOT NULL,
                    customer_name TEXT,
                    quantity_requested INTEGER DEFAULT 1,
                    enquiry_text TEXT,
                    notified BOOLEAN DEFAULT 0,
                    notified_at TEXT,
                    restocked_at TEXT,
                    status TEXT DEFAULT 'waiting',
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(part, customer_phone)
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ out_of_stock_tracking table ready');

        try {
            await new Promise((resolve, reject) => {
                db.db.run('ALTER TABLE out_of_stock_tracking ADD COLUMN phone TEXT', (err) => {
                    if (err && !err.message.includes('duplicate column name')) {
                        reject(err);
                    } else {
                        resolve();
                    }
                });
            });
            console.log('✅ Added phone column to out_of_stock_tracking');
        } catch (error) {
            console.log('⚠️ Phone column already exists:', error.message);
        }

        try {
            await new Promise((resolve, reject) => {
                db.db.run('ALTER TABLE out_of_stock_tracking ADD COLUMN customer_phone TEXT', (err) => {
                    if (err && !err.message.includes('duplicate column name')) {
                        reject(err);
                    } else {
                        resolve();
                    }
                });
            });
            console.log('✅ Added customer_phone column to out_of_stock_tracking');
        } catch (error) {
            console.log('⚠️ customer_phone column already exists:', error.message);
        }

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS alerts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    phone TEXT NOT NULL,
                    type TEXT NOT NULL,
                    message TEXT NOT NULL,
                    data TEXT,
                    read BOOLEAN DEFAULT 0,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ alerts table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS user_preferences (
                    phone TEXT PRIMARY KEY,
                    preferences TEXT NOT NULL,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ user_preferences table ready');

        // 🆕 Additional tables for complete system
        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS customers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    phone TEXT NOT NULL UNIQUE,
                    name TEXT,
                    email TEXT,
                    address TEXT,
                    city TEXT,
                    state TEXT,
                    pincode TEXT,
                    gstin TEXT,
                    company_name TEXT,
                    customer_type TEXT DEFAULT 'retail',
                    total_orders INTEGER DEFAULT 0,
                    total_spent REAL DEFAULT 0,
                    last_order_at TEXT,
                    registered_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ customers table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS suppliers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    phone TEXT NOT NULL,
                    email TEXT,
                    address TEXT,
                    gstin TEXT,
                    contact_person TEXT,
                    status TEXT DEFAULT 'active',
                    rating REAL DEFAULT 0,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ suppliers table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS supplier_products (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    supplier_id INTEGER NOT NULL,
                    part TEXT NOT NULL,
                    description TEXT,
                    price REAL DEFAULT 0,
                    stock INTEGER DEFAULT 0,
                    is_primary BOOLEAN DEFAULT 0,
                    last_updated TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
                    UNIQUE(supplier_id, part)
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ supplier_products table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS supplier_enquiries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    supplier_id INTEGER NOT NULL,
                    part TEXT NOT NULL,
                    customer_phone TEXT NOT NULL,
                    customer_name TEXT,
                    quantity INTEGER DEFAULT 1,
                    status TEXT DEFAULT 'pending',
                    enquiry_text TEXT,
                    response_text TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    responded_at TEXT,
                    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ supplier_enquiries table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS purchase_invoices (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    invoice_no TEXT UNIQUE NOT NULL,
                    supplier_id INTEGER NOT NULL,
                    supplier_name TEXT NOT NULL,
                    supplier_gstin TEXT,
                    invoice_date TEXT,
                    due_date TEXT,
                    subtotal REAL DEFAULT 0,
                    gst_amount REAL DEFAULT 0,
                    total_amount REAL DEFAULT 0,
                    items TEXT,
                    payment_status TEXT DEFAULT 'pending',
                    payment_date TEXT,
                    payment_method TEXT,
                    payment_reference TEXT,
                    notes TEXT,
                    uploaded_by TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ purchase_invoices table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS purchase_order_items (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    purchase_invoice_id INTEGER NOT NULL,
                    part TEXT NOT NULL,
                    description TEXT,
                    quantity INTEGER DEFAULT 0,
                    unit_price REAL DEFAULT 0,
                    total_price REAL DEFAULT 0,
                    gst_rate REAL DEFAULT 18,
                    gst_amount REAL DEFAULT 0,
                    status TEXT DEFAULT 'pending',
                    received_quantity INTEGER DEFAULT 0,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (purchase_invoice_id) REFERENCES purchase_invoices(id)
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ purchase_order_items table ready');

        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS supplier_payments (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    payment_id TEXT UNIQUE NOT NULL,
                    supplier_id INTEGER NOT NULL,
                    supplier_name TEXT NOT NULL,
                    amount REAL NOT NULL,
                    payment_method TEXT NOT NULL,
                    payment_reference TEXT,
                    payment_date TEXT DEFAULT CURRENT_TIMESTAMP,
                    invoice_no TEXT,
                    notes TEXT,
                    status TEXT DEFAULT 'completed',
                    created_by TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ supplier_payments table ready');
        
        // ============================================================
        // 🆕 SUPPLIER ACCESS TABLE
        // ============================================================
        
        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS supplier_access (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    supplier_id INTEGER NOT NULL,
                    phone TEXT NOT NULL,
                    status TEXT DEFAULT 'active',
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ supplier_access table ready');
                // ============================================================
        // 🆕 DELIVERY BOYS ACCESS TABLE
        // ============================================================
        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS delivery_boys_access (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    delivery_boy_id INTEGER NOT NULL,
                    phone TEXT NOT NULL,
                    status TEXT DEFAULT 'active',
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (delivery_boy_id) REFERENCES delivery_boys(id)
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ delivery_boys_access table ready');
         // ============================================================
        // 🆕 SUPPLIER INVENTORY TABLE
        // ============================================================
        await new Promise((resolve, reject) => {
    db.db.run(`
        CREATE TABLE IF NOT EXISTS supplier_inventory (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            supplier_id INTEGER NOT NULL,
            part TEXT NOT NULL,
            quantity INTEGER DEFAULT 0,
            price REAL DEFAULT 0,
            is_active BOOLEAN DEFAULT 1,
            last_updated TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
            UNIQUE(supplier_id, part)
        )
    `, (err) => {
        if (err) reject(err);
        else resolve();
    });
});
console.log('✅ supplier_inventory table ready');
                // ============================================================
        // 🔧 FIX: Add missing columns to customers table
        // ============================================================

        try {
            await new Promise((resolve, reject) => {
                db.db.run('ALTER TABLE customers ADD COLUMN city TEXT', (err) => {
                    if (err && !err.message.includes('duplicate column name')) {
                        reject(err);
                    } else {
                        resolve();
                    }
                });
            });
            console.log('✅ Added city column to customers');
        } catch (error) {
            console.log('⚠️ city column already exists:', error.message);
        }

        try {
            await new Promise((resolve, reject) => {
                db.db.run('ALTER TABLE customers ADD COLUMN state TEXT', (err) => {
                    if (err && !err.message.includes('duplicate column name')) {
                        reject(err);
                    } else {
                        resolve();
                    }
                });
            });
            console.log('✅ Added state column to customers');
        } catch (error) {
            console.log('⚠️ state column already exists:', error.message);
        }

        try {
            await new Promise((resolve, reject) => {
                db.db.run('ALTER TABLE customers ADD COLUMN gstin TEXT', (err) => {
                    if (err && !err.message.includes('duplicate column name')) {
                        reject(err);
                    } else {
                        resolve();
                    }
                });
            });
            console.log('✅ Added gstin column to customers');
        } catch (error) {
            console.log('⚠️ gstin column already exists:', error.message);
        }
        // ============================================================
        // 📋 MISSING TABLES FOR ORDER MANAGEMENT SYSTEM
        // ============================================================

        // 1️⃣ SALES INVOICES TABLE
        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS sales_invoices (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    invoice_no TEXT UNIQUE NOT NULL,
                    customer_phone TEXT NOT NULL,
                    customer_name TEXT NOT NULL,
                    customer_gstin TEXT,
                    customer_address TEXT,
                    invoice_date TEXT,
                    due_date TEXT,
                    subtotal REAL DEFAULT 0,
                    cgst REAL DEFAULT 0,
                    sgst REAL DEFAULT 0,
                    igst REAL DEFAULT 0,
                    round_off REAL DEFAULT 0,
                    grand_total REAL DEFAULT 0,
                    items TEXT NOT NULL,
                    payment_status TEXT DEFAULT 'Pending',
                    invoice_type TEXT DEFAULT 'credit',
                    status TEXT DEFAULT 'Pending',
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ sales_invoices table ready');

        // 2️⃣ CUSTOMER PAYMENTS TABLE
        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS customer_payments (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    receipt_no TEXT UNIQUE NOT NULL,
                    customer_phone TEXT NOT NULL,
                    amount REAL NOT NULL,
                    payment_mode TEXT NOT NULL,
                    reference TEXT,
                    remarks TEXT,
                    payment_date TEXT DEFAULT CURRENT_TIMESTAMP,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ customer_payments table ready');

        // 3️⃣ CUSTOMER LEDGER TABLE
        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS customer_ledger (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    customer_phone TEXT NOT NULL,
                    date TEXT NOT NULL,
                    type TEXT NOT NULL,
                    ref TEXT NOT NULL,
                    debit REAL DEFAULT 0,
                    credit REAL DEFAULT 0,
                    balance REAL DEFAULT 0,
                    narration TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ customer_ledger table ready');

        // 4️⃣ SUPPLIER LEDGER TABLE
        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS supplier_ledger (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    supplier_phone TEXT NOT NULL,
                    date TEXT NOT NULL,
                    type TEXT NOT NULL,
                    ref TEXT NOT NULL,
                    debit REAL DEFAULT 0,
                    credit REAL DEFAULT 0,
                    balance REAL DEFAULT 0,
                    narration TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ supplier_ledger table ready');

        // 5️⃣ PROFORMA INVOICES TABLE
        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS proforma_invoices (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    proforma_no TEXT UNIQUE NOT NULL,
                    customer_phone TEXT NOT NULL,
                    customer_name TEXT NOT NULL,
                    customer_gstin TEXT,
                    customer_address TEXT,
                    date TEXT,
                    valid_until TEXT,
                    items TEXT NOT NULL,
                    subtotal REAL DEFAULT 0,
                    cgst REAL DEFAULT 0,
                    sgst REAL DEFAULT 0,
                    grand_total REAL DEFAULT 0,
                    status TEXT DEFAULT 'active',
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ proforma_invoices table ready');

        // 6️⃣ QUOTATIONS TABLE
        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS quotations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    quotation_no TEXT UNIQUE NOT NULL,
                    customer_phone TEXT NOT NULL,
                    customer_name TEXT NOT NULL,
                    customer_gstin TEXT,
                    customer_address TEXT,
                    date TEXT,
                    valid_until TEXT,
                    items TEXT NOT NULL,
                    subtotal REAL DEFAULT 0,
                    cgst REAL DEFAULT 0,
                    sgst REAL DEFAULT 0,
                    grand_total REAL DEFAULT 0,
                    status TEXT DEFAULT 'active',
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ quotations table ready');

        // 7️⃣ INVENTORY TRANSACTIONS TABLE
        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS inventory_transactions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    product_part TEXT NOT NULL,
                    type TEXT NOT NULL,
                    quantity INTEGER NOT NULL,
                    date TEXT NOT NULL,
                    ref TEXT,
                    balance_after INTEGER DEFAULT 0,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ inventory_transactions table ready');

        // 8️⃣ SUPPLIER CREDIT NOTES TABLE
        await new Promise((resolve, reject) => {
            db.db.run(`
                CREATE TABLE IF NOT EXISTS supplier_credit_notes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    credit_note_no TEXT UNIQUE NOT NULL,
                    supplier_phone TEXT NOT NULL,
                    amount REAL NOT NULL,
                    reason TEXT,
                    invoice_no TEXT,
                    status TEXT DEFAULT 'issued',
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        console.log('✅ supplier_credit_notes table ready');
               await ensureDistributorTable();
        console.log('✅ distributor_stock table ready');

        await createIndexes();
        console.log('✅ All tables created/verified');

    } catch (error) {
        console.error('❌ Create tables error:', error.message);
    }
}

async function createIndexes() {
    try {
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_products_part ON products(part)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_products_make ON products(make)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_products_model ON products(model)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_products_stock ON products(stock)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_products_description ON products(description)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(phone)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_invoices_phone ON invoices(customer_phone)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_deliveries_status ON deliveries(status)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_deliveries_boy ON deliveries(delivery_boy_phone)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_out_of_stock_part ON out_of_stock_tracking(part)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_out_of_stock_phone ON out_of_stock_tracking(customer_phone)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_out_of_stock_status ON out_of_stock_tracking(status)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_alerts_phone ON alerts(phone)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_alerts_created ON alerts(created_at)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_suppliers_phone ON suppliers(phone)');
        await db.db.run('CREATE INDEX IF NOT EXISTS idx_purchase_invoices_no ON purchase_invoices(invoice_no)');
        console.log('✅ Indexes created');
    } catch (error) {
        console.error('❌ Index creation error:', error.message);
    }
}
// ============================================================
// 📥 DIRECT FILE DOWNLOAD (BYPASSES META BLOCK)
// ============================================================
const DOWNLOADS_DIR = path.join(__dirname, 'downloads');
if (!fs.existsSync(DOWNLOADS_DIR)) fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });

// Serve files directly: /downloads/ORD-123456_Summary.pdf
app.use('/downloads', express.static(DOWNLOADS_DIR));

// Admin webpage listing all generated Excel/PDFs
app.get('/downloads-list', (req, res) => {
    try {
        const files = fs.readdirSync(DOWNLOADS_DIR)
            .filter(f => /\.(xlsx|pdf|csv)$/i.test(f))
            .map(f => {
                const stats = fs.statSync(path.join(DOWNLOADS_DIR, f));
                return { name: f, time: stats.mtime, size: stats.size };
            })
            .sort((a, b) => b.time - a.time);

        const rows = files.map(f => `
            <tr>
                <td><a href="/downloads/${encodeURIComponent(f.name)}" target="_blank">${f.name}</a></td>
                <td>${(f.size / 1024).toFixed(1)} KB</td>
                <td>${new Date(f.time).toLocaleString('en-IN')}</td>
            </tr>
        `).join('');

        res.send(`
            <html>
            <head><title>Order Downloads</title></head>
            <body style="font-family:Arial;padding:20px;">
                <h2>📥 Generated Excel & PDF Files (${files.length})</h2>
                <p>Direct downloads from Render server — no WhatsApp needed.</p>
                <table border="1" cellpadding="8" cellspacing="0" style="border-collapse:collapse;width:100%;">
                    <tr style="background:#0072B0;color:#fff;">
                        <th>File</th><th>Size</th><th>Generated</th>
                    </tr>
                    ${rows || '<tr><td colspan="3">No files yet</td></tr>'}
                </table>
            </body>
            </html>
        `);
    } catch (err) {
        res.status(500).send('Error reading downloads: ' + err.message);
    }
});

// API JSON list if needed
app.get('/api/downloads', (req, res) => {
    try {
        const files = fs.readdirSync(DOWNLOADS_DIR).map(f => ({
            name: f,
            url: `/downloads/${encodeURIComponent(f)}`
        }));
        res.json({ success: true, count: files.length, files });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});
// ============================================================
// 🏥 HEALTH CHECK
// ============================================================

app.get('/health', async (req, res) => {
    try {
        const stats = await db.getStats();
        res.json({ 
            status: isDbReady ? 'ready' : 'loading',
            version: '3.1.0',
            timestamp: new Date().toISOString(),
            products: stats || { total_products: 0 },
            memory: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + 'MB',
            cache: messageCache.size,
            isReady: isDbReady,
            importProgress: Math.round((importProgress / TOTAL_PRODUCTS) * 100),
            message: dbReadyMessage,
            gemini: {
                queueLength: geminiRateLimiter.queue.length,
                processing: geminiRateLimiter.processing,
                cacheSize: geminiCache.size
            },
            brands: brandManager ? {
                total: brandManager.brands?.length || 0,
                active: brandManager.getActiveBrands?.().length || 0,
                lastUpdate: brandManager.lastUpdate || null
            } : null
        });
    } catch (error) {
        res.status(500).json({ status: 'error', message: error.message });
    }
});

// ============================================================
// 🏠 ROOT
// ============================================================

app.get('/', (req, res) => {
    res.json({
        name: 'ASSIST WhatsApp Webhook v3.1',
        version: '3.1.0',
        status: isDbReady ? 'ready' : 'loading',
        memory: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + 'MB used',
        endpoints: {
            health: '/health',
            webhook: '/webhook',
            search: '/api/search?q=part_number',
            invoice: '/api/invoice/:invoiceNo',
            invoices: '/api/invoices',
            admin: '/api/admin/dashboard',
            customers: '/api/customers',
            suppliers: '/api/suppliers',
            alerts: '/api/alerts/:phone',
            gemini: '/api/gemini-status',
            import: '/api/import-status',
            brands: '/api/brands'
        }
    });
});

// ============================================================
// 🔍 API: SEARCH PRODUCTS
// ============================================================

app.get('/api/search', async (req, res) => {
    try {
        const { q, limit = 20 } = req.query;
        if (!q) return res.status(400).json({ error: 'Query parameter "q" is required' });
        const results = await db.searchProducts(q, parseInt(limit));
        res.json({ query: q, count: results.length, results });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ============================================================
// 📊 ADMIN: DASHBOARD
// ============================================================

app.get('/api/admin/dashboard', async (req, res) => {
    try {
        const stats = await db.getStats();
        res.json({ success: true, products: stats, timestamp: new Date().toISOString() });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================
// 👤 CUSTOMER MASTER API
// ============================================================

app.get('/api/customers', async (req, res) => {
    try {
        const customers = await db.getAllCustomers();
        res.json({ success: true, customers, count: customers.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/customers/:phone', async (req, res) => {
    try {
        const { phone } = req.params;
        const customer = await db.getCustomerByPhone(phone);
        if (customer) res.json({ success: true, customer });
        else res.status(404).json({ success: false, error: 'Customer not found' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================
// 📊 SUPPLIER API
// ============================================================

app.get('/api/suppliers', async (req, res) => {
    try {
        const suppliers = await db.getAllSuppliers();
        res.json({ success: true, suppliers, count: suppliers.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================
// 📢 ALERT API ENDPOINTS
// ============================================================

app.get('/api/alerts/:phone', async (req, res) => {
    try {
        const { phone } = req.params;
        const { limit = 10 } = req.query;
        const alerts = await alertSystem.getUserAlerts(phone, parseInt(limit));
        res.json({ success: true, alerts, count: alerts.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================
// 🤖 GEMINI STATUS API
// ============================================================

app.get('/api/gemini-status', (req, res) => {
    res.json({
        rateLimiter: {
            queueLength: geminiRateLimiter.queue.length,
            processing: geminiRateLimiter.processing,
            lastRequest: geminiRateLimiter.lastRequest,
            requestCount: geminiRateLimiter.requestCount,
            maxRequestsPerMinute: geminiRateLimiter.maxRequestsPerMinute
        },
        cache: {
            size: geminiCache.size,
            max: geminiCache.max
        },
        status: 'active',
        timestamp: new Date().toISOString()
    });
});

// ============================================================
// 📊 IMPORT STATUS API
// ============================================================

app.get('/api/import-status', (req, res) => {
    res.json({
        isReady: isDbReady,
        totalProducts: TOTAL_PRODUCTS,
        loadedProducts: importProgress,
        progress: Math.round((importProgress / TOTAL_PRODUCTS) * 100),
        message: dbReadyMessage
    });
});

// ============================================================
// 🎨 BRAND API ENDPOINTS
// ============================================================

app.get('/api/brands', async (req, res) => {
    try {
        const { active = 'true', limit } = req.query;
        
        let brands = brandManager.brands || [];
        
        if (active === 'true') {
            brands = brandManager.getActiveBrands ? brandManager.getActiveBrands() : brands;
        }
        
        if (limit) {
            brands = brands.slice(0, parseInt(limit));
        }
        
        res.json({
            success: true,
            count: brands.length,
            total: brandManager.brands?.length || 0,
            brands: brands.map(b => ({
                id: b.id,
                name: b.name,
                logo: b.logo,
                active: b.active !== false,
                priority: b.priority || 999
            })),
            lastUpdate: brandManager.lastUpdate || null
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

app.post('/api/brands/update', async (req, res) => {
    try {
        const from = req.body.from || req.query.from;
        if (!isAdmin(from) && !req.query.admin === 'true') {
            return res.status(403).json({
                success: false,
                error: 'Admin access required'
            });
        }
        
        const result = brandManager.updateBrands ? 
            await brandManager.updateBrands(true) : false;
        
        res.json({
            success: result,
            message: result ? 'Brands updated successfully' : 'Update failed',
            totalBrands: brandManager.brands?.length || 0,
            activeBrands: brandManager.getActiveBrands ? 
                brandManager.getActiveBrands().length : 0,
            lastUpdate: brandManager.lastUpdate || null
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

app.get('/api/brands/summary', async (req, res) => {
    try {
        const summary = brandManager.getSummary ? 
            brandManager.getSummary() : 
            { total: brandManager.brands?.length || 0, active: 0 };
        res.json({
            success: true,
            summary
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
// ============================================================
// 📊 ORDER STATUS TRACKING & NOTIFICATION SYSTEM
// ============================================================

async function getOrderStatusSummary(orderId) {
    try {
        const notifications = await db.db.all(`
            SELECT son.*, s.name as supplier_name, s.phone as supplier_phone
            FROM supplier_order_notifications son
            JOIN suppliers s ON son.supplier_id = s.id
            WHERE son.order_id = ?
            ORDER BY son.notification_sent ASC
        `, [orderId]);
        
        const delivery = await db.db.get(
            `SELECT * FROM deliveries WHERE order_id = ? ORDER BY assigned_at DESC LIMIT 1`,
            [orderId]
        );
        const order = await db.db.get(`SELECT * FROM orders WHERE order_id = ?`, [orderId]);
        const totalSuppliers = notifications.length;
        const accepted = notifications.filter(n => n.status === 'accepted').length;
        const rejected = notifications.filter(n => n.status === 'rejected').length;
        const pending = notifications.filter(n => n.status === 'pending' || n.status === 'sent').length;
        
        let overallStatus = 'pending';
        if (rejected > 0 && accepted === 0) overallStatus = 'rejected';
        else if (accepted === totalSuppliers && totalSuppliers > 0) {
            if (delivery && delivery.status === 'delivered') overallStatus = 'delivered';
            else if (delivery && delivery.status === 'out_for_delivery') overallStatus = 'out_for_delivery';
            else if (delivery && delivery.status === 'picked_up') overallStatus = 'picked_up';
            else if (delivery && delivery.status === 'accepted') overallStatus = 'delivery_accepted';
            else overallStatus = 'accepted';
        } else if (accepted > 0 && accepted < totalSuppliers) overallStatus = 'partial';
        
        return {
            order_id: orderId, order, notifications, delivery,
            total_suppliers: totalSuppliers, accepted, rejected, pending,
            overallStatus,
            isComplete: accepted === totalSuppliers && totalSuppliers > 0,
            isPartial: accepted > 0 && accepted < totalSuppliers,
            isRejected: rejected > 0 && accepted === 0
        };
    } catch (error) {
        console.error('❌ Get order status error:', error.message);
        return null;
    }
}

async function notifyAllParties(orderId, event, data = {}) {
    try {
        const status = await getOrderStatusSummary(orderId);
        if (!status) return;
        
        const order = status.order;
        const customerPhone = order?.phone;
        const adminPhone = CONFIG.adminPhone;
        const supplierPhones = status.notifications.filter(n => n.supplier_phone).map(n => n.supplier_phone);
        const deliveryBoyPhone = status.delivery?.delivery_boy_phone;
        
        let customerMessage = '';
        let supplierMessage = '';
        let adminMessage = '';
        
        switch (event) {
            case 'supplier_accepted':
                customerMessage = `✅ *Order Update*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Order: ${orderId}\n✅ ${data.accepted_count || 0}/${data.total_suppliers || 0} items confirmed\n📊 Progress: ${Math.round(((data.accepted_count || 0) / (data.total_suppliers || 1)) * 100)}%\n\n📞 Call: ${CONFIG.businessPhone}`;
                supplierMessage = `📨 *Order Update*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Order: ${orderId}\n✅ ${data.supplier_name || 'A supplier'} accepted\n📊 ${data.accepted_count || 0}/${data.total_suppliers || 0} suppliers accepted\n\n🔄 Waiting for other suppliers...\n📞 Call: ${CONFIG.businessPhone}`;
                break;
            case 'supplier_rejected':
                customerMessage = `ℹ️ *Order Update*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Order: ${orderId}\n🔄 Some items are being reassigned.\n📊 Status: Processing\n⏱️ We'll update you shortly.\n📞 Call: ${CONFIG.businessPhone}`;
                adminMessage = `⚠️ *Supplier Rejected Order*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Order: ${orderId}\n🏢 Supplier: ${data.supplier_name || 'N/A'}\n💡 Reason: ${data.reason || 'No reason provided'}\n\n🔄 Please reassign this order.`;
                break;
            case 'all_suppliers_accepted':
                customerMessage = `🎉 *Order Ready!*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Order: ${orderId}\n✅ All items confirmed!\n📊 Status: Preparing for delivery\n\n🚚 A delivery boy will be assigned shortly.\n📞 Call: ${CONFIG.businessPhone}`;
                supplierMessage = `🎉 *Order Complete!*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Order: ${orderId}\n✅ All suppliers accepted!\n📊 Status: Preparing for delivery\n📞 Call: ${CONFIG.businessPhone}`;
                break;
            case 'delivery_assigned':
                customerMessage = `🚚 *Delivery Boy Assigned!*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Order: ${orderId}\n👤 ${data.boy_name || 'Delivery Boy'}\n📞 ${data.boy_phone || 'N/A'}\n📊 Status: Assigned\n\n⏱️ Delivery boy is on the way.\n📞 Call: ${CONFIG.businessPhone}`;
                supplierMessage = `🚚 *Delivery Boy Assigned*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Order: ${orderId}\n👤 ${data.boy_name || 'N/A'}\n📞 ${data.boy_phone || 'N/A'}\n📞 Call: ${CONFIG.businessPhone}`;
                break;
            case 'delivery_picked_up':
                customerMessage = `📦 *Order Picked Up!*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Order: ${orderId}\n✅ Order picked up for delivery\n📊 Status: En Route\n\n⏱️ Estimated delivery in 30-60 minutes.\n📞 Call: ${CONFIG.businessPhone}`;
                supplierMessage = `📦 *Order Picked Up*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Order: ${orderId}\n✅ Order picked up\n📞 Call: ${CONFIG.businessPhone}`;
                break;
            case 'delivery_completed':
                customerMessage = `✅ *Order Delivered!*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Order: ${orderId}\n✅ Delivered successfully!\n🕐 ${new Date().toLocaleString()}\n\n⭐ *Rate Your Experience:*\n   "Rate 5" - Excellent\n   "Rate 4" - Good\n   "Rate 3" - Average\n\n📞 Call: ${CONFIG.businessPhone}`;
                supplierMessage = `✅ *Order Delivered*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Order: ${orderId}\n✅ Order delivered successfully!\n📞 Call: ${CONFIG.businessPhone}`;
                break;
        }
        
        if (customerMessage && customerPhone) await sendWhatsAppMessage(customerPhone, customerMessage);
        if (supplierMessage) {
            for (const phone of supplierPhones) {
                if (phone !== data.trigger_phone) await sendWhatsAppMessage(phone, supplierMessage);
            }
        }
        if (adminMessage && adminPhone) await sendWhatsAppMessage(adminPhone, adminMessage);
        return { success: true };
    } catch (error) {
        console.error('❌ Notify all parties error:', error.message);
        return { success: false, error: error.message };
    }
}
// ============================================================
// 📩 WEBHOOK VERIFICATION
// ============================================================

app.get('/webhook', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    if (mode === 'subscribe' && token === CONFIG.verifyToken) {
        console.log('✅ Webhook Verified!');
        return res.status(200).send(challenge);
    }
    console.log('❌ Verification Failed!');
    res.status(403).send('Verification failed');
});

// ============================================================
// 📩 WEBHOOK RECEIVE
// ============================================================

app.post('/webhook', async (req, res) => {
    try {
        const entry = req.body.entry?.[0];
        const change = entry?.changes?.[0];
        const value = change?.value;
        
        if (value?.statuses) {
            return res.sendStatus(200);
        }
        
        const message = value?.messages?.[0];
        if (!message) {
            return res.sendStatus(200);
        }
        
        const from = message.from;
        const type = message.type || 'text';
        const messageId = message.id;
                markInbound(from);
        if (isMessageProcessed(messageId)) {
            return res.sendStatus(200);
        }
        
        console.log(`📩 From: ${from} | Type: ${type} | ID: ${messageId}`);
        
                if (!isDbReady) {
    // 📊 DYNAMIC PROGRESS CALCULATION
    let actualProgress = 0;
    let totalProducts = 0;
    let estimatedTime = '';
    
    try {
        const stats = await db.getStats();
        totalProducts = stats.total_products || 0;
        
        // ✅ Use dynamic expected total from CSV files
        let expectedTotal = global.expectedTotalProducts || 433708;
        
        if (totalProducts > 0 && expectedTotal > 0) {
            actualProgress = Math.min(99, Math.round((totalProducts / expectedTotal) * 100));
            
            // Calculate speed: rows per second
            const elapsedSeconds = (Date.now() - (global.importStartTime || Date.now())) / 1000;
            const rowsPerSecond = elapsedSeconds > 0 ? totalProducts / elapsedSeconds : 866;
            
            // Calculate remaining time
            const remainingRows = Math.max(0, expectedTotal - totalProducts);
            const estimatedSeconds = Math.ceil(remainingRows / (rowsPerSecond || 1));
            
            // Format time
            if (estimatedSeconds > 60) {
                const minutes = Math.floor(estimatedSeconds / 60);
                const seconds = estimatedSeconds % 60;
                estimatedTime = `${minutes}m ${seconds}s`;
            } else {
                estimatedTime = `${estimatedSeconds} seconds`;
            }
        } else {
            const estSec = Math.ceil(Math.max(0, 100 - actualProgress) / 1.5);
            estimatedTime = estSec > 60 ? `${Math.floor(estSec/60)}m ${estSec%60}s` : `${estSec} seconds`;
        }
    } catch (e) {
        const estSec = Math.ceil(Math.max(0, 100 - actualProgress) / 1.5);
        estimatedTime = estSec > 60 ? `${Math.floor(estSec/60)}m ${estSec%60}s` : `${estSec} seconds`;
    }
    
    if (actualProgress >= 100) actualProgress = 99;
    
    // Create progress bar
    const barLength = 20;
    const filled = Math.floor(actualProgress / 5);
    const empty = barLength - filled;
    const progressBar = '█'.repeat(filled) + '░'.repeat(empty);
    
    await sendWhatsAppMessage(from, 
        `⏳ *System is Loading...*\n\n` +
        `📊 Progress: ${actualProgress}%\n` +
        `📦 ${totalProducts.toLocaleString()} products loaded so far\n` +
        `⏱️ Estimated wait: ${estimatedTime}\n\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
        `${progressBar} ${actualProgress}%\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `💡 We'll notify you when the system is ready!\n` +
        `📞 Call: ${CONFIG.businessPhone}`
    );
    
    const pendingWelcomeKey = `pending_welcome_${from}`;
    messageCache.set(pendingWelcomeKey, true);
    
    markMessageProcessed(messageId);
    return res.sendStatus(200);
}
        
        const pendingWelcomeKey = `pending_welcome_${from}`;
        const welcomeKey = `welcome_sent_${from}`;
        
        if (messageCache.has(pendingWelcomeKey) && !messageCache.has(welcomeKey)) {
            console.log(`👋 Auto-sending welcome to ${from} (was waiting during loading)`);
            
            await sendWelcomeWithAllBrands(from);
            
            messageCache.set(welcomeKey, true);
            messageCache.delete(pendingWelcomeKey);
            
            try {
                await withTimeout(
                    processMessage(message, from, type),
                    CONFIG.responseTimeout,
                    'Message processing timed out'
                );
            } catch (error) {
                console.error(`❌ Processing error: ${error.message}`);
                await sendWhatsAppMessage(from, 
                    `⚠️ Sorry, couldn't process your message.\n` +
                    `Please try again.\n📞 Call: ${CONFIG.businessPhone}`
                );
            }
            
            markMessageProcessed(messageId);
            return res.sendStatus(200);
        }
        
        if (!messageCache.has(welcomeKey) && type === 'text') {
            const msgText = message.text?.body || '';
            const isCommand = msgText.toLowerCase().includes('admin') || 
                             msgText.toLowerCase().includes('confirm') ||
                             msgText.toLowerCase().includes('clear') ||
                             msgText.toLowerCase().includes('help') ||
                             msgText.toLowerCase().includes('hi') ||
                             msgText.toLowerCase().includes('hello') ||
                             msgText.toLowerCase().includes('status') ||
                             msgText.toLowerCase().includes('health');
            
            if (!isCommand && !isAdmin(from) && msgText.length > 1) {
                await sendWelcomeWithAllBrands(from);
                messageCache.set(welcomeKey, true);
            } else {
                messageCache.set(welcomeKey, true);
            }
        }
        
        if (!isAdmin(from) && type === 'text') {
            const msgText = message.text?.body || '';
            if (msgText && msgText.length > 2 &&
                !msgText.toLowerCase().includes('status') && 
                !msgText.toLowerCase().includes('health') &&
                !msgText.toLowerCase().includes('welcome')) {
                await alertSystem.sendAdminNotification(from, msgText, 'customer_message');
            }
        }
        
        try {
            await withTimeout(
                processMessage(message, from, type),
                CONFIG.responseTimeout,
                'Message processing timed out'
            );
        } catch (error) {
            console.error(`❌ Processing error: ${error.message}`);
            
            await sendWhatsAppMessage(from, 
                `⚠️ Sorry, couldn't process your message.\n` +
                `Please try again.\n📞 Call: ${CONFIG.businessPhone}`
            );
        } finally {
            markMessageProcessed(messageId);
        }
        
        res.sendStatus(200);
        
    } catch (error) {
        console.error(`❌ Webhook error: ${error.message}`);
        res.sendStatus(200);
    }
});

// ============================================================
// 📨 MESSAGE PROCESSOR
// ============================================================

async function processMessage(message, from, type) {
    if (type === 'image') {
        await handleWhatsAppImage(message, from);
    } else if (type === 'text') {
        await handleWhatsAppMessage(message, from);
    } else if (type === 'document') {
        await handleDocumentMessage(message, from);
    } else if (type === 'audio') {
        await handleVoiceMessage(message, from);
    } else if (type === 'location') {
        await handleLocationMessage(message, from);
    } else {
        await sendWhatsAppMessage(from, 
            `📩 Received your ${type} message.\n\n` +
            `💡 Please send text, images, or documents.\n` +
            `📞 Call: ${CONFIG.businessPhone}`
        );
    }
}

// ============================================================
// 📤 SEND WHATSAPP MESSAGE
// ============================================================

async function sendWhatsAppMessage(to, message, options = {}) {
    if (!canSendOutbound(to, options)) {
        return null;
    }

    const maxRetries = 3;
    let retries = 0;
    
    while (retries < maxRetries) {
        try {
            const normalizedPhone = to.replace(/\D/g, '');
            const url = `https://graph.facebook.com/v23.0/${CONFIG.phoneNumberId}/messages`;
            
            console.log(`📤 Sending to ${normalizedPhone}`);
console.log(`📤 Message length: ${message.length}`);

// ✅ Check if message contains product image URL
const imageMatch = message.match(/📸 \*Product Image:\*\n(https?:\/\/[^\s]+\.(png|jpg|jpeg|gif|webp))/i);
if (imageMatch) {
    const imageUrl = imageMatch[1];
    const textWithoutImage = message.replace(/📸 \*Product Image:\*\nhttps?:\/\/[^\s]+\.(png|jpg|jpeg|gif|webp)\n\n/, '');
    console.log(`📸 Sending as image instead of text`);
    return await sendImageMessage(normalizedPhone, imageUrl, textWithoutImage,options);
}
            
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 10000);
            
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${CONFIG.accessToken}`,
                    'Content-Type': 'application/json'
                },
                signal: controller.signal,
                body: JSON.stringify({
                    messaging_product: 'whatsapp',
                    to: normalizedPhone,
                    type: 'text',
                    text: { body: message.slice(0, 4096) }
                })
            });
            
            clearTimeout(timeoutId);
            
            if (!response.ok) {
                const errorText = await response.text();
                if (response.status === 429) {
                    console.log(`⏳ Rate limited. Waiting 5 seconds...`);
                    await new Promise(resolve => setTimeout(resolve, 5000));
                    retries++;
                    continue;
                }
                throw new Error(`WhatsApp API error ${response.status}: ${errorText}`);
            }
            
            const result = await response.json();
            if (result.messages?.[0]?.id) {
                console.log(`✅ Message sent to ${normalizedPhone}`);
                return result;
            }
            throw new Error('No message ID in response');
            
        } catch (error) {
            retries++;
            console.error(`❌ Send attempt ${retries} failed: ${error.message}`);
            
            if (retries < maxRetries) {
                const delay = retries * 2000;
                console.log(`🔄 Retrying in ${delay}ms...`);
                await new Promise(resolve => setTimeout(resolve, delay));
            } else {
                console.error(`❌ All ${maxRetries} attempts failed`);
                throw error;
            }
        }
    }
}
// ============================================================
// 📸 SEND IMAGE MESSAGE (For Product Images)
// ============================================================

async function sendImageMessage(to, imageUrl, caption) {
    try {
        const normalizedPhone = to.replace(/\D/g, '');
        
        console.log(`📸 Downloading image: ${imageUrl}`);
        const response = await fetch(imageUrl);
        if (!response.ok) throw new Error(`Failed to download image: ${response.status}`);
        const buffer = await response.arrayBuffer();
        
        const formData = new FormData();
        const blob = new Blob([buffer], { type: 'image/png' });
        formData.append('file', blob, 'product.png');
        formData.append('messaging_product', 'whatsapp');
        formData.append('type', 'image/png');
        
        const uploadUrl = `https://graph.facebook.com/v23.0/${CONFIG.phoneNumberId}/media`;
        const uploadResponse = await fetch(uploadUrl, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${CONFIG.accessToken}`,
            },
            body: formData
        });
        
        const uploadResult = await uploadResponse.json();
        if (!uploadResult.id) {
            throw new Error('Failed to upload image');
        }
        
        const sendUrl = `https://graph.facebook.com/v23.0/${CONFIG.phoneNumberId}/messages`;
        const sendResponse = await fetch(sendUrl, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${CONFIG.accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: normalizedPhone,
                type: 'image',
                image: {
                    id: uploadResult.id,
                    caption: caption || 'Product Image'
                }
            })
        });
        
        if (!sendResponse.ok) {
            throw new Error(`Failed to send image: ${sendResponse.status}`);
        }
        
        console.log(`📸 Image sent to ${normalizedPhone}`);
        return await sendResponse.json();
        
    } catch (error) {
        console.error('❌ Image send error:', error.message);
        
        // Fallback: Send text with URL
        await sendWhatsAppMessage(to, 
            `📸 *Product Image:*\n${imageUrl}\n\n${caption || ''}`
        );
        return null;
    }
}
// ============================================================
// 🛡️ PENDING REQUESTS
// ============================================================

const pendingInvoiceRequests = new Map();
const pendingCustomerDetails = new Map();
const pendingOrderFinalization = new Map();
const pendingPurchaseUpload = new Map();
const pendingPaymentConfirmation = new Map();

// ============================================================
// 📥 MEDIA DOWNLOAD
// ============================================================

async function downloadMediaWithToken(mediaId) {
    try {
        const url = `https://graph.facebook.com/v23.0/${mediaId}`;
        const response = await fetch(url, { headers: { 'Authorization': `Bearer ${CONFIG.accessToken}` } });
        if (!response.ok) throw new Error(`Failed to get media URL: ${response.status}`);
        const data = await response.json();
        if (!data.url) throw new Error('No URL in media response');
        const downloadResponse = await fetch(data.url, { headers: { 'Authorization': `Bearer ${CONFIG.accessToken}` } });
        if (!downloadResponse.ok) throw new Error(`Failed to download media: ${downloadResponse.status}`);
        const buffer = await downloadResponse.arrayBuffer();
        return Buffer.from(buffer);
    } catch (error) {
        console.error('❌ Media download error:', error.message);
        throw error;
    }
}

// ============================================================
// 🚀 OPTIMIZED SEARCH
// ============================================================

async function optimizedSearch(query, limit = 10) {
    const exact = await db.getProductExact(query.toUpperCase());
    if (exact) return [exact];
    
    try {
        const [byPart, byVehicle, byDesc] = await Promise.all([
            db.searchProducts(query, limit),
            db.searchByVehicle(query, limit),
            db.searchDescriptionOnly(query, limit)
        ]);
        
        const seen = new Set();
        const results = [];
        for (const arr of [byPart, byVehicle, byDesc]) {
            for (const item of arr) {
                if (!seen.has(item.part)) {
                    seen.add(item.part);
                    results.push(item);
                }
            }
        }
        
        // ✅ If SQLite has results, return them
        if (results.length > 0) {
            return results.slice(0, limit);
        }
        
        // 🆕 FALLBACK: Search MongoDB if SQLite has nothing
        console.log(`🔍 SQLite empty for "${query}", searching MongoDB...`);
        const mongoResults = await mongoSync.searchProductsInMongo(query, limit);
        if (mongoResults && mongoResults.length > 0) {
            console.log(`✅ Found ${mongoResults.length} products in MongoDB`);
            return mongoResults;
        }
        
        return [];
    } catch (error) {
        console.error('❌ Optimized search error:', error.message);
        return await db.searchProducts(query, limit);
    }
}
// ============================================================
// 🎙️ VOICE MESSAGE HANDLER
// ============================================================

async function handleVoiceMessage(message, from) {
    try {
        const audioId = message.audio?.id;
        const duration = message.audio?.duration || 0;
        
        console.log(`🎙️ Voice message from ${from}, duration: ${duration}s, ID: ${audioId}`);

        await sendWhatsAppMessage(from, 
            `🎙️ *Voice Message Received!*\n\n` +
            `🔊 Processing your voice...\n` +
            `⏳ Please wait 15-30 seconds...\n\n` +
            `📝 You can also type your message.\n` +
            `📞 Call: ${CONFIG.businessPhone}`
        );

        if (!CONFIG.geminiKey) {
            await sendWhatsAppMessage(from, 
                `🎙️ *Voice Processing Limited*\n\n` +
                `💡 Please type your message.\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            return;
        }

        console.log(`📥 Downloading audio: ${audioId}`);
        const audioBuffer = await withTimeout(
            downloadMediaWithToken(audioId),
            10000,
            'Audio download timed out'
        );
        console.log(`📥 Audio downloaded: ${audioBuffer.length} bytes`);

        console.log(`🤖 Transcribing with Gemini...`);
        
        const base64Audio = audioBuffer.toString('base64');
        const prompt = `Transcribe this audio message from a customer.
        
IMPORTANT RULES:
1. Look for EXACT part numbers (alphanumeric, 5-20 characters like 0801BA0285N)
2. If you find a part number, return ONLY the part number
3. If you find part number with quantity, return "PART_NUMBER QTY"
4. Example: "0801BA0285N 2"
5. If multiple part numbers, list each on new line
6. If no part number found, return the full transcription`;

        const data = await geminiRateLimiter.request(prompt, base64Audio, 'audio/ogg');
        
        let transcribedText = null;
        if (data.candidates?.[0]?.content?.parts?.[0]?.text) {
            transcribedText = data.candidates[0].content.parts[0].text.trim();
            if (transcribedText === 'INVALID' || transcribedText.length < 2) {
                transcribedText = null;
            }
        }
        
        if (!transcribedText) {
            console.log(`⚠️ No transcription result`);
            await sendWhatsAppMessage(from, 
                `🎙️ *Couldn't understand the audio*\n\n` +
                `💡 Please try speaking clearly and slowly.\n` +
                `📝 You can also type your message.\n\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            return;
        }

        console.log(`📝 Transcribed: "${transcribedText}"`);

        const mockMessage = { text: { body: transcribedText } };
        await handleWhatsAppMessage(mockMessage, from);

    } catch (error) {
        console.error(`❌ Voice handler error:`, error.message);
        await sendWhatsAppMessage(from, 
            `🎙️ *Voice Processing Failed*\n\n` +
            `⚠️ Error: ${error.message}\n\n` +
            `💡 Please try again or type your message.\n` +
            `📞 Call: ${CONFIG.businessPhone}`
        );
    }
}

// ============================================================
// 📸 IMAGE HANDLER
// ============================================================

async function handleWhatsAppImage(message, from) {
    try {
        const mediaId = message.image.id;
        const caption = message.image.caption || "";
        console.log(`📸 Processing image from ${from}`);
        console.log(`📸 Media ID: ${mediaId}`);
        console.log(`📸 Caption: "${caption}"`);

        await sendWhatsAppMessage(from, 
            `📸 *Photo Received!*\n\n` +
            `🔍 Extracting part numbers from image...\n` +
            `⏳ Please wait 15-30 seconds...\n\n` +
            `💡 You can also type the part number directly.\n` +
            `📞 Call: ${CONFIG.businessPhone}`
        );

        if (!CONFIG.geminiKey) {
            await sendWhatsAppMessage(from, 
                `📸 *Image Processing Limited*\n\n` +
                `💡 Please type the part numbers directly.\n` +
                `📝 Example: "0801BA0285N 2"\n\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            return;
        }

        console.log(`📥 Downloading image: ${mediaId}`);
        const imageBuffer = await withTimeout(
            downloadMediaWithToken(mediaId),
            15000,
            'Image download timed out'
        );
        console.log(`📸 Image downloaded: ${imageBuffer.length} bytes`);

        const cacheKey = `image_${imageBuffer.length}_${caption}`;
        let extractedText = null;
        
        if (geminiCache.has(cacheKey)) {
            console.log(`📦 Returning cached result for image`);
            extractedText = geminiCache.get(cacheKey);
        } else {
            console.log(`🤖 Processing image with Gemini Vision...`);
            
            let buffer = imageBuffer;
            try {
                const sharp = require('sharp');
                buffer = await sharp(buffer)
                    .resize(2000, 2000, { fit: 'inside', withoutEnlargement: true })
                    .sharpen({ sigma: 1.5, m1: 1.0, m2: 2.0 })
                    .normalize()
                    .modulate({ brightness: 1.1, saturation: 1.2 })
                    .jpeg({ quality: 95, progressive: true, chromaSubsampling: '4:4:4' })
                    .toBuffer();
                console.log(`📸 Enhanced image: ${buffer.length} bytes`);
            } catch (sharpError) {
                console.log(`⚠️ Sharp processing failed: ${sharpError.message}`);
                buffer = imageBuffer;
            }

            const base64Image = buffer.toString('base64');
            const prompt = `You are an OCR expert for auto parts. Extract ALL part numbers from this image.

CRITICAL RULES:
1. Look for PART NUMBERS (alphanumeric, 5-20 characters like 0801BA0285N)
2. Look for QUANTITIES (numbers after part numbers)
3. Extract EVERY part number you can find
4. If quantity is present, include it (format: PART_NUMBER QUANTITY)
5. If multiple parts, list each on new line
6. DO NOT return random numbers (like 11648, 0, 1, 2) unless they are part of a part number

OUTPUT FORMAT:
- Single part: "PART_NUMBER QUANTITY"
- Multiple parts: "PART_NUMBER1 QUANTITY1\nPART_NUMBER2 QUANTITY2"

Caption: "${caption || 'No caption'}"

Extracted text:`;

            const data = await geminiRateLimiter.request(prompt, base64Image, 'image/jpeg');
            
            if (data.candidates?.[0]?.content?.parts?.[0]?.text) {
                let content = data.candidates[0].content.parts[0].text.trim();
                console.log(`📝 Gemini extracted: "${content}"`);
                
                content = content.replace(/^["']|["']$/g, '').trim();
                
                if (content !== 'NO_PARTS_FOUND' && content.length > 3) {
                    const lines = content.split('\n');
                    const validParts = [];
                    
                    for (const line of lines) {
                        const trimmed = line.trim();
                        if (!trimmed) continue;
                        
                        const partMatch = trimmed.match(/\b([A-Z0-9]{5,20})\b/i);
                        if (partMatch) {
                            const partNumber = partMatch[1].toUpperCase();
                            if (/^[A-Z0-9]{5,20}$/.test(partNumber)) {
                                const qtyMatch = trimmed.match(/(\d+)/);
                                const qty = qtyMatch ? parseInt(qtyMatch[1]) : 1;
                                validParts.push(`${partNumber} ${qty}`);
                            }
                        }
                    }
                    
                    if (validParts.length > 0) {
                        extractedText = validParts.join('\n');
                        console.log(`✅ Valid parts: ${extractedText}`);
                    } else if (content.length > 3) {
                        extractedText = content;
                    }
                }
            }
            
            if (extractedText) {
                geminiCache.set(cacheKey, extractedText);
            }
        }
        
        if (extractedText) {
            const parts = extractedText.split('\n').filter(line => line.trim().length > 0);
            
            if (parts.length === 1) {
                const mockMessage = { text: { body: parts[0] } };
                await handleWhatsAppMessage(mockMessage, from);
            } else if (parts.length > 1) {
                const mockMessage = { text: { body: extractedText } };
                await handleWhatsAppMessage(mockMessage, from);
            } else {
                const partMatch = extractedText.match(/\b([A-Z0-9]{5,20})\b/i);
                if (partMatch) {
                    const mockMessage = { text: { body: partMatch[1] } };
                    await handleWhatsAppMessage(mockMessage, from);
                } else {
                    await sendWhatsAppMessage(from, 
                        `📸 *No valid part numbers found*\n\n` +
                        `💡 Please type the part numbers directly.\n` +
                        `📝 Example: "0801BA0285N 2"\n\n` +
                        `📞 Call: ${CONFIG.businessPhone}`
                    );
                }
            }
        } else {
            console.log(`⚠️ No text extracted from image`);
            
            if (Tesseract) {
                console.log(`🔄 Trying Tesseract OCR fallback...`);
                try {
                    const result = await Tesseract.recognize(imageBuffer, 'eng', {
                        logger: m => console.log(`📊 Tesseract: ${m.status}`)
                    });
                    
                    const ocrText = result.data.text.trim();
                    if (ocrText.length > 3) {
                        console.log(`📝 Tesseract extracted: "${ocrText}"`);
                        const partMatch = ocrText.match(/\b([A-Z0-9]{5,20})\b/i);
                        if (partMatch) {
                            const mockMessage = { text: { body: partMatch[1] } };
                            await handleWhatsAppMessage(mockMessage, from);
                            return;
                        }
                    }
                } catch (tesseractError) {
                    console.log(`⚠️ Tesseract failed: ${tesseractError.message}`);
                }
            }
            
            await sendWhatsAppMessage(from, 
                `📸 *Couldn't read the image*\n\n` +
                `💡 Please type the part numbers directly.\n` +
                `📝 Example: "0801BA0285N 2"\n\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
        }

    } catch (error) {
        console.error(`❌ Image handler error:`, error.message);
        await sendWhatsAppMessage(from, 
            `📸 *Sorry, couldn't process your image.*\n\n` +
            `💡 Please send the part number directly.\n` +
            `📞 Call: ${CONFIG.businessPhone}`
        );
    }
}

// ============================================================
// 🔍 HELPER FUNCTIONS
// ============================================================

function formatProductForWhatsApp(product, index = 0, isAdminView = false) {
    const listPrice = product.list_price || 0;
    const mrpPrice = product.mrp || 0;
    const billingPrice = product.billing_price || 0;
    const priceWithGST = billingPrice * 1.18;

    let reply = `${index + 1}. *${product.part}*\n`;
    reply += `📝 ${product.description || 'N/A'}\n`;
    if (product.brand) reply += `🏷️ Brand: ${product.brand}\n`;
    if (product.make) reply += `🚗 Make: ${product.make}\n`;
    if (product.model) reply += `🎯 Model: ${product.model}\n`;
    if (listPrice > 0) reply += `💰 LIST PRICE: ₹${listPrice.toFixed(2)}\n`;
    if (mrpPrice > 0) reply += `💰 MRP PRICE: ₹${mrpPrice.toFixed(2)}\n`;

    // 🔒 Billing / incl. GST only for Admin
    if (isAdminView && billingPrice > 0) {
        reply += `💳 Billing Price: ₹${billingPrice.toFixed(2)}\n`;
        reply += `💳 Price incl. GST: ₹${priceWithGST.toFixed(2)}\n`;
    }

    reply += `📦 ${product.stock > 0 ? `✅ ${product.stock} pcs` : '❌ Out of Stock'}`;
    return reply;
}
async function searchProducts(query, from) {
    try {
        console.log(`🔍 Enhanced search for: "${query}"`);
        const results = await optimizedSearch(query, 10);
        
        if (results.length > 0) {
            let reply = `🔍 Found ${results.length} result(s) for "${query}"\n\n`;
            results.slice(0, 5).forEach((p, i) => {
                reply += formatProductForWhatsApp(p, i, isAdmin(from));
                reply += `\n`;
            });
            if (results.length > 5) {
                reply += `... and ${results.length - 5} more\n\n`;
            }
            reply += `🛒 To order: Send part number with quantity\n`;
            reply += `📞 Call: ${CONFIG.businessPhone}`;
            await sendWhatsAppMessage(from, reply);
            return true;
        }
        return false;
    } catch (error) {
        console.log('⚠️ Search error:', error.message);
        return false;
    }
}
// ============================================================
// 🆕 REGISTRATION HELPER FUNCTIONS
// ============================================================

async function startRegistration(phone, role) {
    pendingRegistration.set(phone, { role, step: 1, data: {} });
    
    let message = '';
    switch(role) {
        case 'customer':
            message = `✅ *Customer Registration Started!*\n\n` +
                      `📝 Please send your *Full Name*:\n` +
                      `📞 Call: ${CONFIG.businessPhone}`;
            break;
        case 'supplier':
            message = `✅ *Supplier Registration Started!*\n\n` +
                      `📝 Please send your *Business Name*:\n` +
                      `📞 Call: ${CONFIG.businessPhone}`;
            break;
        case 'delivery':
        case 'delivery boy':
            message = `✅ *Delivery Boy Registration Started!*\n\n` +
                      `📝 Please send your *Full Name*:\n` +
                      `📞 Call: ${CONFIG.businessPhone}`;
            break;
        default:
            message = `✅ *Registration Started!*\n\n` +
                      `📝 Please send your *Full Name*:\n` +
                      `📞 Call: ${CONFIG.businessPhone}`;
    }
    
    await sendWhatsAppMessage(phone, message);
}

async function continueRegistration(phone, message) {
    const reg = pendingRegistration.get(phone);
    if (!reg) return;
    
    const { role, step, data } = reg;
    
    if (step === 1) {
        // Name step
        data.name = message;
        reg.step = 2;
        pendingRegistration.set(phone, reg);
        
        await sendWhatsAppMessage(phone,
            `✅ Got it! 📝\n\n` +
            `📞 Now send your *Phone Number* (10 digits):\n` +
            `📞 Call: ${CONFIG.businessPhone}`
        );
        return;
    }
    
    if (step === 2) {
        // Phone number step - verify
        const cleanPhone = message.replace(/\D/g, '');
        if (cleanPhone.length === 10) {
            data.phone = cleanPhone;
            reg.step = 3;
            pendingRegistration.set(phone, reg);
            
            // Save to database based on role
            try {
                if (role === 'customer') {
                    await db.db.run(
                        `INSERT INTO customers (phone, name, registered_at) VALUES (?, ?, CURRENT_TIMESTAMP)`,
                        [cleanPhone, data.name]
                    );
                } else if (role === 'supplier') {
                    await db.db.run(
                        `INSERT INTO suppliers (name, phone, status, created_at) VALUES (?, ?, 'active', CURRENT_TIMESTAMP)`,
                        [data.name, cleanPhone]
                    );
                } else if (role === 'delivery' || role === 'delivery boy') {
                    await db.db.run(
                        `INSERT INTO delivery_boys (name, phone, status, created_at) VALUES (?, ?, 'active', CURRENT_TIMESTAMP)`,
                        [data.name, cleanPhone]
                    );
                }
                
                pendingRegistration.delete(phone);
                
                await sendWhatsAppMessage(phone,
                    `✅ *Registration Complete!* 🎉\n\n` +
                    `👤 Name: ${data.name}\n` +
                    `📞 Phone: ${cleanPhone}\n` +
                    `📋 Role: ${role.toUpperCase()}\n\n` +
                    `🚀 You're now registered!\n` +
                    `🔍 Send a part number to start shopping!\n\n` +
                    `📞 Call: ${CONFIG.businessPhone}`
                );
            } catch (error) {
                console.error('❌ Registration save error:', error.message);
                await sendWhatsAppMessage(phone,
                    `❌ *Registration Failed*\n\n` +
                    `Error: ${error.message}\n\n` +
                    `💡 Please try again later.\n` +
                    `📞 Call: ${CONFIG.businessPhone}`
                );
            }
        } else {
            await sendWhatsAppMessage(phone,
                `❌ *Invalid Phone Number*\n\n` +
                `📞 Please send a valid 10-digit phone number.\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
        }
        return;
    }
}
// ============================================================
// 📱 HANDLE WHATSAPP TEXT MESSAGE
// ============================================================

async function handleWhatsAppMessage(message, from) {
    try {
        const text = message.text?.body || '';
        console.log(`💬 Message: "${text}"`);

        const cleaned = text.replace(/^["']|["']$/g, '').replace(/["']/g, '').replace(/\s+/g, ' ').trim();
        const msgLower = cleaned.toLowerCase().trim();

        const adminUser = isAdmin(from);
        const adminKey = normalizePhone(ADMIN_PHONE);
        const normalizedFrom = normalizePhone(from);

        // 👑 Explicit Admin help (never falls into customer flow)
        if (adminUser && ['admin help', 'admin commands'].includes(msgLower)) {
            await sendWhatsAppMessage(from,
                `👑 *ADMIN COMMANDS*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                `💰 *Discounts (your dynamic choice)*\n` +
                `• \`set discount 18 5\`\n` +
                `  (saves LOCAL% OUT% for "default" reply)\n` +
                `• \`set daily default 18 5 [Adv] [Final]\`\n` +
                `  (Option B: auto-generate all orders instantly)\n` +
                `• \`cancel daily default\`\n` +
                `  (back to asking you on every order)\n\n` +
                `📦 *Distributor Stock Upload*\n` +
                `• \`Distributor A Local.xlsx\`\n` +
                `• \`Distributor B Outstation.xlsx\`\n\n` +
                `🧾 *Customer Order Excel (punch on behalf)*\n` +
                `• \`Customer_Order.xlsx\`\n` +
                `• caption: \`customer order\`\n\n` +
                `💾 *Sync* \`sync now\` | \`pending syncs\` | \`approve SYNC-0001\`\n\n` +
                `🚫 While bot waits for your reply, send \`cancel\`.\n\n` +
                `📞 ${CONFIG.businessPhone}`
            );
            return;
        }

        // Admin control commands that bypass pending interceptor
        const isAdminControlCommand =
            msgLower.startsWith('set discount') ||
            msgLower.startsWith('set daily default') ||
            ['cancel daily default', 'stop daily default', 'disable daily default',
             'pending syncs', 'sync now', 'sync status', 'mongo status'].includes(msgLower) ||
            msgLower.startsWith('approve sync-') ||
            msgLower.startsWith('reject sync-') ||
            msgLower.startsWith('admin ');

        // 🚨 ADMIN PENDING STATE INTERCEPTOR
        if (adminUser && pendingAdminActions.has(adminKey) && !isAdminControlCommand) {
            const action = pendingAdminActions.get(adminKey);

            if (['cancel', 'abort', 'stop'].includes(msgLower)) {
                pendingAdminActions.delete(adminKey);
                adminActiveAction = null;
                await sendWhatsAppMessage(from, `❌ Pending action canceled.`);
                return;
            }

            if (action.type === 'DISTRIBUTOR_CHOICE') {
                const chosenDist = action.distributors.find(d =>
                    d.distributor_name.toLowerCase().includes(msgLower)
                );
                if (!chosenDist) {
                    await sendWhatsAppMessage(from,
                        `❌ Invalid distributor.\nReply with: ${action.distributors.map(d => d.distributor_name).join(', ')}\nOr reply \`cancel\`.`
                    );
                    return;
                }

                pendingAdminActions.delete(adminKey);

                const exactProduct = await db.getProductExact(action.pendingItem.part);
                if (exactProduct) {
                    const billingPrice = exactProduct.billing_price || exactProduct.list_price || 0;
                    const priceWithGST = billingPrice * 1.18;
                    const total = priceWithGST * action.pendingItem.qty;
                    const cart = await db.getCart(action.customerPhone);
                    let cartItems = cart && cart.items ? JSON.parse(cart.items) : [];
                    let cartTotal = cart && cart.total ? cart.total : 0;

                    cartItems.push({
                        part: exactProduct.part,
                        description: exactProduct.description,
                        qty: action.pendingItem.qty,
                        price: priceWithGST,
                        list_price: exactProduct.list_price,
                        mrp: exactProduct.mrp,
                        billing_price: billingPrice,
                        stock: chosenDist.quantity || exactProduct.stock,
                        requestedPart: action.pendingItem.part,
                        source: chosenDist.location
                    });
                    cartTotal += total;
                    await db.saveCart(action.customerPhone, cartItems, cartTotal, cartTotal);

                    await sendWhatsAppMessage(action.customerPhone,
                        `✅ *Distributor Assigned (${chosenDist.location})!*\n\n` +
                        `*${exactProduct.part}* x${action.pendingItem.qty} added to cart.\n` +
                        `📍 Source: *${chosenDist.location}*\n` +
                        `Reply *"Confirm Order"* to finish.`
                    );
                }
                return;
            }

            if (action.type === 'DISCOUNT_APPROVAL') {
                // Dynamic discount only — no predecided fallback
                let localDisc = null;
                let outDisc = null;

                if (['default', 'use default', 'saved'].includes(msgLower)) {
                    if (currentPricingRules.localDiscount === null || currentPricingRules.outstationDiscount === null) {
                        await sendWhatsAppMessage(from,
                            `❌ No saved default discount exists.\n` +
                            `Reply with exact percentages: \`LOCAL% OUT%\` (e.g., \`18 5\`).`
                        );
                        return;
                    }
                    localDisc = Number(currentPricingRules.localDiscount);
                    outDisc = Number(currentPricingRules.outstationDiscount);
                } else {
                    const parts = msgLower.split(/\s+/);
                    if (parts.length < 2) {
                        await sendWhatsAppMessage(from,
                            `❌ Send two numbers: \`LOCAL% OUT%\` (e.g., \`10 5\`).`
                        );
                        return;
                    }
                    localDisc = parseFloat(parts[0]);
                    outDisc = parseFloat(parts[1]);

                    if (!Number.isFinite(localDisc) || !Number.isFinite(outDisc) ||
                        localDisc < 0 || localDisc > 100 || outDisc < 0 || outDisc > 100) {
                        await sendWhatsAppMessage(from,
                            `❌ Invalid discount.\nSend two numbers between 0 and 100, e.g. \`10 5\`.`
                        );
                        return;
                    }
                }

                                const pricingRules = {
                    localDiscount: localDisc,
                    outstationDiscount: outDisc,
                    advanceRequired: action.advance ?? 0,
                    finalPayable: action.final ?? 0
                };

                await sendWhatsAppMessage(from,
                    `⏳ Generating Invoice for ${action.customerName}\n` +
                    `LOCAL: ${localDisc}% | OUTSTATION: ${outDisc}%`
                );

                const customerPricing = { ...pricingRules, isAdminCopy: false };
                const adminPricing = { ...pricingRules, isAdminCopy: true };

                console.log('📊 Admin approval generator:', {
                    orderId: action.orderId,
                    customerPricing,
                    adminPricing
                });

                const excelCustomer = await generateExcelSummary(
                    action.orderId, action.items, action.total,
                    action.customerName, action.customerPhone,
                    action.notFoundItems || [], action.outOfStockItems || [],
                    customerPricing
                );
                const excelAdmin = await generateExcelSummary(
                    action.orderId, action.items, action.total,
                    action.customerName, action.customerPhone,
                    action.notFoundItems || [], action.outOfStockItems || [],
                    adminPricing
                );
                const pdfCustomer = await generatePDFSummary(
                    action.orderId, action.items, action.total,
                    action.customerName, action.customerPhone,
                    action.notFoundItems || [], action.outOfStockItems || [],
                    customerPricing
                );
                const pdfAdmin = await generatePDFSummary(
                    action.orderId, action.items, action.total,
                    action.customerName, action.customerPhone,
                    action.notFoundItems || [], action.outOfStockItems || [],
                    adminPricing
                );

                if (excelCustomer) {
                    await sendDocumentMessage(action.customerPhone, excelCustomer, `${action.orderId}_Summary.xlsx`, `📊 Order Summary`);
                }
                if (excelAdmin) {
                    await sendDocumentMessage(from, excelAdmin, `${action.orderId}_Admin.xlsx`, `👑 Admin Copy`);
                }
                if (pdfCustomer) {
                    await sendDocumentMessage(action.customerPhone, pdfCustomer, `${action.orderId}_Summary.pdf`, `📄 Order Summary`);
                }
                if (pdfAdmin) {
                    await sendDocumentMessage(from, pdfAdmin, `${action.orderId}_Admin.pdf`, `👑 Admin Copy`);
                }
                adminActiveAction = null;
                pendingAdminActions.delete(adminKey);

                if (adminOrderQueue.length > 0) {
                    const nextOrder = adminOrderQueue.shift();
                    adminActiveAction = nextOrder;
                    pendingAdminActions.set(adminKey, nextOrder);
                    await sendWhatsAppMessage(from,
                        `🚨 *NEXT PENDING ORDER*\n` +
                        `👤 Customer: *${nextOrder.customerName}*\n` +
                        `💰 Total: ₹${nextOrder.total.toFixed(2)}\n\n` +
                        `Reply with dynamic discount: \`LOCAL% OUT%\` (e.g. \`10 5\`) or \`cancel\`.`
                    );
                } else {
                    await sendWhatsAppMessage(from, `✅ All pending orders cleared.`);
                }
                return;
            }
        }

        // Soft registration (never blocks admin)
        const isCustomer = await db.db.get(`SELECT * FROM customers WHERE phone = ?`, [from]);
        const isSupplier = await db.db.get(`SELECT * FROM supplier_access WHERE phone = ?`, [from]);
        const isDeliveryBoy = await db.db.get(`SELECT * FROM delivery_boys WHERE phone = ?`, [from]);

        const isRegistered = isCustomer || isSupplier || isDeliveryBoy || adminUser;
        const isPending = pendingRegistration.has(from);

        if (!isRegistered && !isPending) {
            const regMatch = text.match(/^(customer|supplier|delivery|delivery boy)$/i);
            if (regMatch) {
                await startRegistration(from, regMatch[1].toLowerCase());
                return;
            }

            const promptKey = `prompted_guest_${from}`;
            if (!messageCache.has(promptKey)) {
                messageCache.set(promptKey, true);
                await sendWhatsAppMessage(from,
                    `👋 *Welcome to Auto Spares Solution!*\n\n` +
                    `🔍 Type a part number to search/order immediately.\n` +
                    `👤 Want registration? Reply *Customer*, *Supplier*, or *Delivery Boy*.\n\n` +
                    `📞 Call: ${CONFIG.businessPhone}`
                );
            }
            // No return — let user flow continue
        }

        if (isPending && !isRegistered) {
            await continueRegistration(from, message);
            return;
        }
        // ============================================================
        // 🛡️ STEP 1: ADMIN COMMANDS
        // ============================================================
        
        // ============================================================
// 👑 COMPLETE ADMIN COMMANDS
// ============================================================

if (isAdmin(from)) {
            // 🆕 DYNAMIC DISCOUNT / AUTO-APPROVE COMMANDS
        if (msgLower.startsWith('set discount')) {
            const parts = text.replace(/set discount/i, '').trim().split(/\s+/).filter(p => p);
            if (parts.length < 2) {
                await sendWhatsAppMessage(from, `📝 Format: set discount LOCAL% OUT% [Advance] [Final]`);
                return;
            }
            const l = parseFloat(parts[0]);
            const o = parseFloat(parts[1]);
            if (!Number.isFinite(l) || !Number.isFinite(o) || l < 0 || l > 100 || o < 0 || o > 100) {
                await sendWhatsAppMessage(from, `❌ Invalid discount. Use 0-100.`);
                return;
            }
            currentPricingRules.localDiscount = l;
            currentPricingRules.outstationDiscount = o;
            currentPricingRules.advanceRequired = parseFloat(parts[2] || 0) || 0;
            currentPricingRules.finalPayable = parseFloat(parts[3] || 0) || 0;

            await sendWhatsAppMessage(from,
                `✅ *Default Discounts Saved (Dynamic)*\n` +
                `LOCAL: ${l}% | OUTSTATION: ${o}%\n` +
                `ADV: ₹${currentPricingRules.advanceRequired} | FINAL: ₹${currentPricingRules.finalPayable}\n\n` +
                `At order confirmation, you can reply \`default\` to use these, or type other numbers.`
            );
            return;
        }

        if (msgLower.startsWith('set daily default')) {
            const parts = text.replace(/set daily default/i, '').trim().split(/\s+/).filter(p => p);
            if (parts.length < 2) {
                await sendWhatsAppMessage(from, `📝 Format: set daily default LOCAL% OUT% [Advance] [Final]`);
                return;
            }
            const l = parseFloat(parts[0]);
            const o = parseFloat(parts[1]);
            if (!Number.isFinite(l) || !Number.isFinite(o) || l < 0 || l > 100 || o < 0 || o > 100) {
                await sendWhatsAppMessage(from, `❌ Invalid discount. Use 0-100.`);
                return;
            }
            autoApprovePricing = {
                localDiscount: l,
                outstationDiscount: o,
                advanceRequired: parseFloat(parts[2] || 0) || 0,
                finalPayable: parseFloat(parts[3] || 0) || 0
            };
            await sendWhatsAppMessage(from,
                `✅ *Option B Activated (Auto-Approve)*\n` +
                `LOCAL: ${l}% | OUTSTATION: ${o}%\n` +
                `All confirmations generate instantly with these numbers.\n\n` +
                `Type \`cancel daily default\` to return to dynamic prompt.`
            );
            return;
        }

        if (['cancel daily default', 'stop daily default', 'disable daily default'].includes(msgLower)) {
            if (!autoApprovePricing) {
                await sendWhatsAppMessage(from, `⚠️ Auto-Approve is not active.`);
                return;
            }
            autoApprovePricing = null;
            await sendWhatsAppMessage(from, `✅ *Auto-Approve Canceled.*\nYou will be asked dynamically for discounts on every order.`);
            return;
        }
        // ============================================================
    // 🆕 ADD SUPPLIER COMMAND
    // ============================================================
    
    if (msgLower.startsWith('add supplier')) {
        try {
            const phoneMatch = text.match(/(\d{10})/);
            if (!phoneMatch) {
                await sendWhatsAppMessage(from, 
                    `❌ *Invalid Phone Number*\n\n` +
                    `📝 Format: Add supplier 9876543210|Business Name|Address|GSTIN\n` +
                    `📞 Call: ${CONFIG.businessPhone}`
                );
                return;
            }
            
            const cleanPhone = phoneMatch[1];
            const parts = text.split('|').map(p => p.trim());
            const name = parts[1] || 'Unknown Supplier';
            const address = parts[2] || '';
            const gstin = parts[3] || '';
            
            const existing = await db.db.get(
                `SELECT id, name FROM suppliers WHERE phone = ?`,
                [cleanPhone]
            );
            
            let supplierId;
            
            if (existing) {
                await db.db.run(
                    `UPDATE suppliers SET name = ?, address = ?, gstin = ?, updated_at = CURRENT_TIMESTAMP WHERE phone = ?`,
                    [name, address, gstin, cleanPhone]
                );
                supplierId = existing.id;
                await sendWhatsAppMessage(from, 
                    `🔄 *Supplier Updated!*\n\n🏢 ${name}\n📞 ${cleanPhone}\n✅ Supplier details updated!`
                );
            } else {
                const result = await db.db.run(
                    `INSERT INTO suppliers (name, phone, address, gstin, status, created_at) 
                     VALUES (?, ?, ?, ?, 'active', CURRENT_TIMESTAMP)`,
                    [name, cleanPhone, address, gstin]
                );
                supplierId = result.lastID;
                await db.db.run(
                    `INSERT INTO supplier_access (supplier_id, phone, status, created_at) 
                     VALUES (?, ?, 'active', CURRENT_TIMESTAMP)`,
                    [supplierId, cleanPhone]
                );
                await sendWhatsAppMessage(from, 
                    `✅ *Supplier Added!*\n\n🏢 ${name}\n📞 ${cleanPhone}\n📍 ${address || 'N/A'}\n📋 GST: ${gstin || 'N/A'}\n\n✅ Supplier can now receive orders!`
                );
            }
            
            await sendWhatsAppMessage(cleanPhone,
                `🏢 *You've been registered as a Supplier!*\n\n🏢 ${name}\n📞 ${cleanPhone}\n📦 You'll receive order notifications.\n📝 Send "My Orders" to see pending orders.`
            );
            
        } catch (error) {
            console.error('❌ Add supplier error:', error.message);
            await sendWhatsAppMessage(from, `❌ *Failed to add supplier*\n\nError: ${error.message}`);
        }
        return;
    }
    // ============================================================
// 🚚 LIST DELIVERY BOYS COMMAND
// ============================================================

if (msgLower === 'list delivery boys' || msgLower === 'list delivery' || msgLower === 'delivery boys list' || msgLower === 'delivery boys') {
    try {
        const deliveryBoys = await new Promise((resolve) => {
            db.db.all(
                `SELECT * FROM delivery_boys ORDER BY name`,
                [],
                (err, rows) => {
                    if (err) {
                        console.error('❌ Delivery boys query error:', err.message);
                        resolve([]);
                    } else {
                        resolve(rows || []);
                    }
                }
            );
        });
        
        if (!deliveryBoys || deliveryBoys.length === 0) {
            await sendWhatsAppMessage(from, 
                `🚚 *No Delivery Boys Found*\n\n` +
                `📝 *To add:*\n` +
                `Add delivery [phone]|[name]|[city]|[vehicle]|[vehicle no]\n\n` +
                `*Example:*\n` +
                `Add delivery 9999999999|Rahul|Mumbai|Bike|MH01AB1234\n\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            return;
        }
        
        let reply = `🚚 *Delivery Boys List (${deliveryBoys.length})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        
        deliveryBoys.forEach((boy, i) => {
            const statusEmoji = boy.status === 'active' ? '✅' : '❌';
            
            reply += `${i + 1}. ${statusEmoji} *${boy.name || 'Unknown'}*\n`;
            reply += `   📞 ${boy.phone || 'N/A'}\n`;
            if (boy.address || boy.city) reply += `   📍 ${boy.address || boy.city}\n`;
            if (boy.vehicle_type) reply += `   🚗 ${boy.vehicle_type}`;
            if (boy.vehicle_number) reply += ` - ${boy.vehicle_number}`;
            reply += `\n`;
            if (boy.total_deliveries > 0) reply += `   📦 ${boy.total_deliveries} deliveries\n`;
            if (boy.rating > 0) reply += `   ⭐ ${boy.rating.toFixed(1)}\n`;
            reply += `   📊 Status: ${boy.status || 'active'}\n\n`;
        });
        
        reply += `━━━━━━━━━━━━━━━━━━━━\n`;
        reply += `📝 *Commands:*\n`;
        reply += `   "Add delivery [phone]|[name]|[city]|[vehicle]|[vehicle no]"\n`;
        reply += `   "Delete delivery [phone]"\n`;
        reply += `📞 Call: ${CONFIG.businessPhone}`;
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        console.error('❌ List delivery boys error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}

// ============================================================
// 🗑️ DELETE DELIVERY BOY COMMAND
// ============================================================

if (msgLower.startsWith('delete delivery')) {
    try {
        const phoneMatch = text.match(/(\d{10})/);
        if (!phoneMatch) {
            await sendWhatsAppMessage(from, 
                `❌ *Invalid Phone Number*\n\n` +
                `📝 *Format:*\n` +
                `Delete delivery [10-digit phone]\n\n` +
                `*Example:*\n` +
                `Delete delivery 9999999999`
            );
            return;
        }
        
        const cleanPhone = phoneMatch[1];
        
        const existing = await db.db.get(
            `SELECT * FROM delivery_boys WHERE phone = ?`,
            [cleanPhone]
        );
        
        if (!existing) {
            await sendWhatsAppMessage(from, `❌ No delivery boy found with phone: ${cleanPhone}`);
            return;
        }
        
        await db.db.run(
            `UPDATE delivery_boys SET status = 'inactive', updated_at = CURRENT_TIMESTAMP WHERE phone = ?`,
            [cleanPhone]
        );
        
        await sendWhatsAppMessage(from, 
            `✅ *Delivery Boy Deactivated!*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
            `👤 Name: ${existing.name}\n` +
            `📞 Phone: ${cleanPhone}\n` +
            `📊 Status: ❌ Inactive\n\n` +
            `💡 To reactivate, add again with same phone number.`
        );
        return;
    } catch (error) {
        console.error('❌ Delete delivery boy error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}


   // ============================================================
// 🆕 ADD DELIVERY BOY COMMAND (FIXED)
// ============================================================

if (msgLower.startsWith('add delivery')) {
    try {
        const phoneMatch = text.match(/(\d{10})/);
        if (!phoneMatch) {
            await sendWhatsAppMessage(from, 
                `❌ *Invalid Phone Number*\n\n` +
                `📝 Format: Add delivery 9876543210|Name|City|Vehicle|Vehicle Number\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            return;
        }
        
        const cleanPhone = phoneMatch[1];
        const parts = text.split('|').map(p => p.trim());
        const name = parts[1] || 'Unknown Delivery Boy';
        const city = parts[2] || '';
        const vehicleType = parts[3] || 'Bike';
        const vehicleNumber = parts[4] || '';
        
        console.log(`📝 Adding delivery boy: ${name} (${cleanPhone})`);
        
        // Check if delivery boy already exists
        const existing = await db.db.get(
            `SELECT id, name FROM delivery_boys WHERE phone = ?`,
            [cleanPhone]
        );
        
        let deliveryBoyId;
        
        if (existing) {
            // UPDATE existing
            await db.db.run(
                `UPDATE delivery_boys SET name = ?, address = ?, vehicle_type = ?, vehicle_number = ?, updated_at = CURRENT_TIMESTAMP WHERE phone = ?`,
                [name, city, vehicleType, vehicleNumber, cleanPhone]
            );
            deliveryBoyId = existing.id;
            console.log(`🔄 Updated delivery boy: ${cleanPhone}`);
            
            await sendWhatsAppMessage(from, 
                `🔄 *Delivery Boy Updated!*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                `👤 Name: ${name}\n` +
                `📞 Phone: ${cleanPhone}\n` +
                `📍 City: ${city || 'N/A'}\n` +
                `🚗 Vehicle: ${vehicleType}\n` +
                `📋 Number: ${vehicleNumber || 'N/A'}\n\n` +
                `✅ Delivery boy details updated!`
            );
        } else {
            // INSERT new — with boy_id
            const boyId = `DB-${Date.now().toString().slice(-8)}`;
            
            const result = await db.db.run(
                `INSERT INTO delivery_boys (boy_id, name, phone, address, vehicle_type, vehicle_number, status, created_at) 
                 VALUES (?, ?, ?, ?, ?, ?, 'active', CURRENT_TIMESTAMP)`,
                [boyId, name, cleanPhone, city, vehicleType, vehicleNumber]
            );
            deliveryBoyId = result.lastID;
            console.log(`✅ Inserted delivery boy ID: ${deliveryBoyId}, boy_id: ${boyId}`);
            
            // Also add to delivery_boys_access
            try {
                await db.db.run(
                    `INSERT INTO delivery_boys_access (delivery_boy_id, phone, status, created_at) 
                     VALUES (?, ?, 'active', CURRENT_TIMESTAMP)`,
                    [deliveryBoyId, cleanPhone]
                );
                console.log(`✅ Added ${cleanPhone} to delivery_boys_access`);
            } catch (accessErr) {
                console.error('⚠️ delivery_boys_access error:', accessErr.message);
            }
            
            await sendWhatsAppMessage(from, 
                `✅ *Delivery Boy Added!*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                `🆔 Boy ID: ${boyId}\n` +
                `👤 Name: ${name}\n` +
                `📞 Phone: ${cleanPhone}\n` +
                `📍 City: ${city || 'N/A'}\n` +
                `🚗 Vehicle: ${vehicleType}\n` +
                `📋 Number: ${vehicleNumber || 'N/A'}\n\n` +
                `✅ Delivery boy can now accept deliveries!\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
        }   // ← CLOSES the if/else properly
        
        // Notify the delivery boy (only if registration succeeded)
        if (deliveryBoyId) {
            try {
                await sendWhatsAppMessage(cleanPhone,
                    `🚚 *You've been registered as a Delivery Boy!*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                    `👤 ${name}\n` +
                    `📞 ${cleanPhone}\n` +
                    `📍 ${city || 'N/A'}\n` +
                    `🚗 ${vehicleType}\n\n` +
                    `📦 You'll receive delivery assignments.\n` +
                    `📝 Send "My Deliveries" to see pending deliveries.\n` +
                    `📞 Call: ${CONFIG.businessPhone}`
                );
            } catch (notifyErr) {
                console.error('⚠️ Notify delivery boy failed:', notifyErr.message);
            }
        }
        
    } catch (error) {
        console.error('❌ Add delivery boy error:', error.message);
        console.error('❌ Stack:', error.stack);
        await sendWhatsAppMessage(from, 
            `❌ *Failed to add delivery boy*\n\n` +
            `Error: ${error.message}\n` +
            `📞 Call: ${CONFIG.businessPhone}`
        );
    }
    return;
}
    // ============================================================
// 🆕 ADD CUSTOMER COMMAND
// ============================================================

if (msgLower.startsWith('add customer')) {
    try {
        const phoneMatch = text.match(/(\d{10})/);
        if (!phoneMatch) {
            await sendWhatsAppMessage(from, 
                `❌ *Invalid Phone Number*\n\n` +
                `📝 Format: Add customer 9876543210|Name|City|Email|GSTIN\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            return;
        }
        
        const cleanPhone = phoneMatch[1];
        const parts = text.split('|').map(p => p.trim());
        const name = parts[1] || 'Unknown Customer';
        const city = parts[2] || '';
        const email = parts[3] || '';
        const gstin = parts[4] || '';
        
        // Check if customer already exists
        const existing = await db.db.get(
            `SELECT id, name FROM customers WHERE phone = ?`,
            [cleanPhone]
        );
        
        if (existing) {
            await db.db.run(
                `UPDATE customers SET name = ?, city = ?, email = ?, gstin = ?, updated_at = CURRENT_TIMESTAMP WHERE phone = ?`,
                [name, city, email, gstin, cleanPhone]
            );
            await sendWhatsAppMessage(from, 
                `🔄 *Customer Updated!*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                `👤 Name: ${name}\n` +
                `📞 Phone: ${cleanPhone}\n` +
                `📍 City: ${city || 'N/A'}\n` +
                `📧 Email: ${email || 'N/A'}\n` +
                `📋 GST: ${gstin || 'N/A'}\n\n` +
                `✅ Customer details updated!`
            );
        } else {
            await db.db.run(
                `INSERT INTO customers (name, phone, city, email, gstin, status, registered_at) 
                 VALUES (?, ?, ?, ?, ?, 'active', CURRENT_TIMESTAMP)`,
                [name, cleanPhone, city, email, gstin]
            );
            await sendWhatsAppMessage(from, 
                `✅ *Customer Added!*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                `👤 Name: ${name}\n` +
                `📞 Phone: ${cleanPhone}\n` +
                `📍 City: ${city || 'N/A'}\n` +
                `📧 Email: ${email || 'N/A'}\n` +
                `📋 GST: ${gstin || 'N/A'}\n\n` +
                `✅ Customer can now place orders!\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
        }
        
        // Notify the customer
        await sendWhatsAppMessage(cleanPhone,
            `👋 *Welcome to Auto Spares Solution!*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
            `👤 ${name}\n` +
            `📞 ${cleanPhone}\n` +
            `📍 ${city || 'N/A'}\n\n` +
            `🔍 Send a part number to start shopping!\n` +
            `🛒 Example: "0801BA0285N 2"\n` +
            `📞 Call: ${CONFIG.businessPhone}`
        );
        
    } catch (error) {
        console.error('❌ Add customer error:', error.message);
        await sendWhatsAppMessage(from, 
            `❌ *Failed to add customer*\n\n` +
            `Error: ${error.message}\n` +
            `📞 Call: ${CONFIG.businessPhone}`
        );
    }
    return;
}
    // ============================================================
    // 1️⃣ ADMIN ORDERS - View all pending/active orders
    // ============================================================
    if (msgLower === 'admin orders' || msgLower === 'pending orders' || msgLower === 'orders') {
        try {
            const orders = await new Promise((resolve) => {
                db.db.all(
                    `SELECT * FROM orders WHERE status IN ('pending', 'confirmed', 'processing') 
                     ORDER BY created_at DESC LIMIT 50`,
                    [],
                    (err, rows) => {
                        if (err) {
                            console.error('❌ Orders query error:', err.message);
                            resolve([]);
                        } else {
                            resolve(rows || []);
                        }
                    }
                );
            });
            
            if (!orders || orders.length === 0) {
                await sendWhatsAppMessage(from, '📋 *No pending orders found.*');
                return;
            }
            
            let reply = `📋 *Pending Orders (${orders.length})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
            
            orders.forEach((order, index) => {
                let itemCount = 0;
                try {
                    if (order.items) {
                        const items = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
                        itemCount = Array.isArray(items) ? items.length : 0;
                    }
                } catch (e) {}
                
                const statusEmoji = order.status === 'pending' ? '⏳' : 
                                   order.status === 'confirmed' ? '✅' : '🔄';
                
                reply += `${index + 1}. ${statusEmoji} *${order.order_id || order.id}*\n`;
                reply += `   👤 ${order.phone || 'N/A'}\n`;
                reply += `   💰 ₹${(order.total || 0).toFixed(2)}\n`;
                reply += `   📝 ${itemCount} items\n`;
                reply += `   📊 ${order.status || 'pending'}\n`;
                reply += `   🕐 ${order.created_at ? new Date(order.created_at).toLocaleString() : 'N/A'}\n\n`;
            });
            
            reply += `━━━━━━━━━━━━━━━━━━━━\n`;
            reply += `📝 *Commands:*\n`;
            reply += `   "Confirm order for 919830300193" - Confirm order\n`;
            reply += `   "Customer cart 919830300193" - View cart\n`;
            reply += `   "Stock status 0801BA0285N" - Check stock\n`;
            reply += `   "Invoice ORD-958704" - Generate invoice\n`;
            reply += `   "Ship order ORD-958704" - Mark as shipped\n`;
            reply += `   "Deliver order ORD-958704" - Mark as delivered\n`;
            reply += `   "Cancel order ORD-958704" - Cancel order`;
            
            await sendWhatsAppMessage(from, reply);
            return;
        } catch (error) {
            console.error('❌ Admin orders error:', error.message);
            await sendWhatsAppMessage(from, `⚠️ Error: ${error.message}`);
            return;
        }
    }
    // ============================================================
// 🖼️ IMAGE MANAGEMENT COMMANDS
// ============================================================

// Check product image
if (msgLower.startsWith('check image')) {
    try {
        const part = text.replace(/check image/i, '').trim().toUpperCase();
        if (!part) {
            await sendWhatsAppMessage(from, '📝 Format: "Check image 0801BA0285N"');
            return;
        }
        
        const productImageManager = require('./product-images');
        const imageUrl = await productImageManager.getProductImage(part);
        
        let reply = `🖼️ *Image Status for ${part}*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        reply += `📸 Image: ${imageUrl ? '✅ Available' : '❌ Not Available'}\n`;
        
        if (imageUrl) {
            reply += `\n🔗 URL: ${imageUrl}`;
        } else {
            reply += `\n💡 Try uploading: "Upload image ${part}"`;
        }
        
        await sendWhatsAppMessage(from, reply);
        
    } catch (error) {
        console.error('❌ Check image error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
    }
    return;
}

// Upload image (requires image URL)
if (msgLower.startsWith('upload image')) {
    try {
        const parts = text.replace(/upload image/i, '').trim().split(' ');
        const part = parts[0]?.toUpperCase();
        const imageUrl = parts[1];
        
        if (!part || !imageUrl) {
            await sendWhatsAppMessage(from, 
                `📝 Format: "Upload image 0801BA0285N https://example.com/image.png"\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            return;
        }
        
        await sendWhatsAppMessage(from, `🔄 Downloading image for ${part}...`);
        
        const productImageManager = require('./product-images');
        const result = await productImageManager.downloadImage(part, imageUrl);
        
        if (result) {
            await sendWhatsAppMessage(from, 
                `✅ *Image Uploaded!*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                `📦 Part: ${part}\n` +
                `🔗 URL: ${result}\n\n` +
                `🖼️ Check with: "Check image ${part}"`
            );
        } else {
            await sendWhatsAppMessage(from, `❌ Failed to upload image for ${part}`);
        }
        
    } catch (error) {
        console.error('❌ Upload image error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
    }
    return;
}

// List available images
if (msgLower === 'list images') {
    try {
        const productImageManager = require('./product-images');
        const stats = await productImageManager.getImageStats();
        
        if (stats.totalImages === 0) {
            await sendWhatsAppMessage(from, '📋 *No product images found.*\n\n📝 Upload: "Upload image 0801BA0285N [url]"');
            return;
        }
        
        let reply = `🖼️ *Product Images (${stats.totalImages})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        stats.images.slice(0, 20).forEach((img, i) => {
            reply += `${i + 1}. ${img.part}\n`;
        });
        
        if (stats.totalImages > 20) {
            reply += `\n... and ${stats.totalImages - 20} more`;
        }
        
        reply += `\n\n📝 Check: "Check image [part]"`;
        await sendWhatsAppMessage(from, reply);
        
    } catch (error) {
        console.error('❌ List images error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
    }
    return;
            }
    // ============================================================
    // 2️⃣ CONFIRM ORDER FOR CUSTOMER
    // ============================================================
    const confirmMatch = msgLower.match(/confirm order for (\d+)/);
    if (confirmMatch) {
        const customerPhone = confirmMatch[1];
        console.log(`👑 Admin confirming order for ${customerPhone}`);
        
        try {
            // Get customer's cart
            const cart = await new Promise((resolve) => {
                db.db.get(
                    `SELECT * FROM carts WHERE phone = ?`,
                    [customerPhone],
                    (err, row) => {
                        if (err) {
                            console.error('❌ Cart query error:', err.message);
                            resolve(null);
                        } else {
                            resolve(row || null);
                        }
                    }
                );
            });
            
            if (!cart || !cart.items) {
                await sendWhatsAppMessage(from, 
                    `❌ *No cart found for ${customerPhone}*\n\n` +
                    `Customer hasn't added any items to cart.`
                );
                return;
            }
            
            let items = [];
            try {
                items = typeof cart.items === 'string' ? JSON.parse(cart.items) : cart.items;
            } catch (e) {
                items = [];
            }
            
            if (!items || items.length === 0) {
                await sendWhatsAppMessage(from, `❌ *Cart is empty for ${customerPhone}*`);
                return;
            }
            
            // Create order
            const orderId = `ORD-${Date.now().toString().slice(-6)}`;
            const total = cart.total || 0;
            
            await new Promise((resolve, reject) => {
                db.db.run(
                    `INSERT INTO orders (order_id, phone, items, total, status, created_at)
                     VALUES (?, ?, ?, ?, 'confirmed', CURRENT_TIMESTAMP)`,
                    [orderId, customerPhone, JSON.stringify(items), total],
                    (err) => {
                        if (err) reject(err);
                        else resolve();
                    }
                );
            });
            
            // Clear cart
            await new Promise((resolve) => {
                db.db.run(
                    `DELETE FROM carts WHERE phone = ?`,
                    [customerPhone],
                    () => resolve()
                );
            });
            
            // Notify customer
            await sendWhatsAppMessage(customerPhone,
                `✅ *ORDER CONFIRMED!*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                `📦 Order ID: ${orderId}\n` +
                `📝 Items: ${items.length}\n` +
                `💰 Total: ₹${total.toFixed(2)}\n\n` +
                `📦 We'll process your order shortly.\n\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            
            // Notify admin
            await sendWhatsAppMessage(from,
                `✅ *ORDER CONFIRMED ON BEHALF OF CUSTOMER!*\n\n` +
                `📦 Order ID: ${orderId}\n` +
                `👤 Customer: ${customerPhone}\n` +
                `📝 Items: ${items.length}\n` +
                `💰 Total: ₹${total.toFixed(2)}\n\n` +
                `✅ Customer has been notified.`
            );
            
            return;
        } catch (error) {
            console.error('❌ Confirm order error:', error.message);
            await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
            return;
        }
    }
    
    // ============================================================
    // 3️⃣ CUSTOMER CART - View customer's cart
    // ============================================================
    const cartMatch = msgLower.match(/customer cart (\d+)/);
    if (cartMatch) {
        const customerPhone = cartMatch[1];
        console.log(`👑 Admin viewing cart for ${customerPhone}`);
        
        try {
            const cart = await new Promise((resolve) => {
                db.db.get(
                    `SELECT * FROM carts WHERE phone = ?`,
                    [customerPhone],
                    (err, row) => {
                        if (err) {
                            console.error('❌ Cart query error:', err.message);
                            resolve(null);
                        } else {
                            resolve(row || null);
                        }
                    }
                );
            });
            
            if (!cart || !cart.items) {
                await sendWhatsAppMessage(from, `🛒 *Cart is empty for ${customerPhone}*`);
                return;
            }
            
            let items = [];
            try {
                items = typeof cart.items === 'string' ? JSON.parse(cart.items) : cart.items;
            } catch (e) {
                items = [];
            }
            
            if (!items || items.length === 0) {
                await sendWhatsAppMessage(from, `🛒 *Cart is empty for ${customerPhone}*`);
                return;
            }
            
            let reply = `🛒 *Cart for ${customerPhone}*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
            
            items.forEach((item, index) => {
                const itemTotal = (item.price || 0) * (item.qty || 0);
                reply += `${index + 1}. ${item.part} x${item.qty} = ₹${itemTotal.toFixed(2)}\n`;
                if (item.description) reply += `   📝 ${item.description}\n`;
                if (item.stock !== undefined) {
                    reply += `   📦 ${item.stock > 0 ? `✅ ${item.stock} available` : '❌ Out of Stock'}\n`;
                }
                reply += `\n`;
            });
            
            reply += `━━━━━━━━━━━━━━━━━━━━\n`;
            reply += `💰 *Total: ₹${(cart.total || 0).toFixed(2)}*\n`;
            reply += `━━━━━━━━━━━━━━━━━━━━\n\n`;
            reply += `✅ *To confirm:* "Confirm order for ${customerPhone}"`;
            
            await sendWhatsAppMessage(from, reply);
            return;
        } catch (error) {
            console.error('❌ Customer cart error:', error.message);
            await sendWhatsAppMessage(from, `⚠️ Error: ${error.message}`);
            return;
        }
    }
    
    // ============================================================
    // 4️⃣ STOCK STATUS - Check stock availability
    // ============================================================
    const stockStatusMatch = msgLower.match(/stock status ([a-z0-9]{5,20})/);
    if (stockStatusMatch) {
        const partNumber = stockStatusMatch[1].toUpperCase();
        console.log(`👑 Admin checking stock for: ${partNumber}`);
        
        try {
            const product = await new Promise((resolve) => {
                db.db.get(
                    `SELECT * FROM products WHERE part = ?`,
                    [partNumber],
                    (err, row) => {
                        if (err) {
                            console.error('❌ Product query error:', err.message);
                            resolve(null);
                        } else {
                            resolve(row || null);
                        }
                    }
                );
            });
            
            if (!product) {
                await sendWhatsAppMessage(from, `❌ *Part not found:* ${partNumber}`);
                return;
            }
            
            let reply = `📦 *Stock Status*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
            reply += `🔧 Part: ${product.part}\n`;
            reply += `📝 ${product.description || 'N/A'}\n`;
            if (product.brand) reply += `🏷️ Brand: ${product.brand}\n`;
            if (product.make) reply += `🚗 Make: ${product.make}\n`;
            if (product.model) reply += `🎯 Model: ${product.model}\n`;
            reply += `\n📦 Stock: ${product.stock > 0 ? `✅ ${product.stock} pcs available` : '❌ Out of Stock'}\n`;
            reply += `💰 Price: ₹${((product.billing_price || 0) * 1.18).toFixed(2)} (incl. GST)\n`;
            
            if (product.stock > 0 && product.stock < 10) {
                reply += `\n⚠️ *Low Stock Alert!* Only ${product.stock} pcs left.`;
            }
            
            await sendWhatsAppMessage(from, reply);
            return;
        } catch (error) {
            console.error('❌ Stock status error:', error.message);
            await sendWhatsAppMessage(from, `⚠️ Error: ${error.message}`);
            return;
        }
    }
    
    // ============================================================
    // 5️⃣ GENERATE INVOICE
    // ============================================================
    const invoiceMatch = msgLower.match(/invoice ([a-z0-9-]+)/);
    if (invoiceMatch) {
        const orderId = invoiceMatch[1].toUpperCase();
        console.log(`👑 Generating invoice for: ${orderId}`);
        
        try {
            const order = await new Promise((resolve) => {
                db.db.get(
                    `SELECT * FROM orders WHERE order_id = ? OR id = ?`,
                    [orderId, orderId],
                    (err, row) => {
                        if (err) {
                            console.error('❌ Order query error:', err.message);
                            resolve(null);
                        } else {
                            resolve(row || null);
                        }
                    }
                );
            });
            
            if (!order) {
                await sendWhatsAppMessage(from, `❌ *Order not found:* ${orderId}`);
                return;
            }
            
            let items = [];
            try {
                items = typeof order.items === 'string' ? JSON.parse(order.items) : (order.items || []);
            } catch (e) {
                items = [];
            }
            
            const customerPhone = order.phone;
            const invoiceNo = `INV-${Date.now().toString().slice(-6)}`;
            
            // Save to sales_invoices table
            await new Promise((resolve, reject) => {
                db.db.run(
                    `INSERT INTO sales_invoices 
                     (invoice_no, customer_phone, customer_name, items, subtotal, grand_total, status, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        invoiceNo,
                        customerPhone,
                        'Customer',
                        JSON.stringify(items),
                        order.total || 0,
                        order.total || 0,
                        'Generated',
                        new Date().toISOString()
                    ],
                    (err) => {
                        if (err) reject(err);
                        else resolve();
                    }
                );
            });
            
            let reply = `📄 *Invoice Generated*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
            reply += `🧾 Invoice: ${invoiceNo}\n`;
            reply += `🆔 Order: ${orderId}\n`;
            reply += `👤 Customer: ${customerPhone}\n`;
            reply += `📊 Status: ${order.status || 'pending'}\n`;
            reply += `💰 Total: ₹${(order.total || 0).toFixed(2)}\n\n`;
            
            if (items.length > 0) {
                reply += `📝 *Items:*\n`;
                items.forEach((item, i) => {
                    const itemTotal = (item.price || 0) * (item.qty || 0);
                    reply += `${i + 1}. ${item.part} x${item.qty} = ₹${itemTotal.toFixed(2)}\n`;
                });
                reply += `\n`;
            }
            
            reply += `━━━━━━━━━━━━━━━━━━━━\n`;
            reply += `💡 *Send to customer:* "Send invoice ${invoiceNo} to ${customerPhone}"`;
            
            await sendWhatsAppMessage(from, reply);
            
            // Try to send PDF
            try {
                const pdfBuffer = await generatePDFSummary(orderId, items, order.total || 0, customerPhone);
                if (pdfBuffer) {
                    await sendDocumentMessage(from, pdfBuffer, `Invoice_${invoiceNo}.pdf`,
                        `📄 Invoice ${invoiceNo} - Order ${orderId}`);
                }
            } catch (pdfError) {
                console.error('❌ PDF generation error:', pdfError.message);
            }
            
            return;
        } catch (error) {
            console.error('❌ Invoice generation error:', error.message);
            await sendWhatsAppMessage(from, `⚠️ Error: ${error.message}`);
            return;
        }
    }
    
    // ============================================================
    // 6️⃣ SHIP ORDER - Mark order as shipped
    // ============================================================
    const shipMatch = msgLower.match(/ship order ([a-z0-9-]+)/);
    if (shipMatch) {
        const orderId = shipMatch[1].toUpperCase();
        console.log(`👑 Shipping order: ${orderId}`);
        
        try {
            const order = await new Promise((resolve) => {
                db.db.get(
                    `SELECT * FROM orders WHERE order_id = ? OR id = ?`,
                    [orderId, orderId],
                    (err, row) => {
                        if (err) {
                            console.error('❌ Order query error:', err.message);
                            resolve(null);
                        } else {
                            resolve(row || null);
                        }
                    }
                );
            });
            
            if (!order) {
                await sendWhatsAppMessage(from, `❌ *Order not found:* ${orderId}`);
                return;
            }
            
            if (order.status === 'shipped') {
                await sendWhatsAppMessage(from, `🚚 *Order ${orderId} is already shipped.*`);
                return;
            }
            
            if (order.status === 'delivered') {
                await sendWhatsAppMessage(from, `📦 *Order ${orderId} is already delivered.*`);
                return;
            }
            
            if (order.status === 'cancelled') {
                await sendWhatsAppMessage(from, `❌ *Order ${orderId} is cancelled.* Cannot ship.`);
                return;
            }
            
            // Update order status
            await new Promise((resolve, reject) => {
                db.db.run(
                    `UPDATE orders SET status = 'shipped', updated_at = CURRENT_TIMESTAMP WHERE order_id = ? OR id = ?`,
                    [orderId, orderId],
                    (err) => {
                        if (err) reject(err);
                        else resolve();
                    }
                );
            });
            
            // Notify customer
            const customerPhone = order.phone;
            await sendWhatsAppMessage(customerPhone,
                `🚚 *Order Shipped!*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                `📦 Order: ${orderId}\n` +
                `✅ Your order has been shipped!\n\n` +
                `📦 You'll receive delivery updates.\n\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            
            await sendWhatsAppMessage(from,
                `✅ *Order Shipped!*\n\n` +
                `📦 Order: ${orderId}\n` +
                `👤 Customer: ${customerPhone}\n` +
                `🕐 ${new Date().toLocaleString()}\n\n` +
                `✅ Customer has been notified.`
            );
            return;
        } catch (error) {
            console.error('❌ Ship order error:', error.message);
            await sendWhatsAppMessage(from, `⚠️ Error: ${error.message}`);
            return;
        }
    }
    
    // ============================================================
    // 7️⃣ DELIVER ORDER - Mark order as delivered
    // ============================================================
    const deliverMatch = msgLower.match(/deliver order ([a-z0-9-]+)/);
    if (deliverMatch) {
        const orderId = deliverMatch[1].toUpperCase();
        console.log(`👑 Delivering order: ${orderId}`);
        
        try {
            const order = await new Promise((resolve) => {
                db.db.get(
                    `SELECT * FROM orders WHERE order_id = ? OR id = ?`,
                    [orderId, orderId],
                    (err, row) => {
                        if (err) {
                            console.error('❌ Order query error:', err.message);
                            resolve(null);
                        } else {
                            resolve(row || null);
                        }
                    }
                );
            });
            
            if (!order) {
                await sendWhatsAppMessage(from, `❌ *Order not found:* ${orderId}`);
                return;
            }
            
            if (order.status === 'delivered') {
                await sendWhatsAppMessage(from, `📦 *Order ${orderId} is already delivered.*`);
                return;
            }
            
            if (order.status === 'cancelled') {
                await sendWhatsAppMessage(from, `❌ *Order ${orderId} is cancelled.* Cannot deliver.`);
                return;
            }
            
            // Update order status
            await new Promise((resolve, reject) => {
                db.db.run(
                    `UPDATE orders SET status = 'delivered', updated_at = CURRENT_TIMESTAMP WHERE order_id = ? OR id = ?`,
                    [orderId, orderId],
                    (err) => {
                        if (err) reject(err);
                        else resolve();
                    }
                );
            });
            
            // Notify customer
            const customerPhone = order.phone;
            await sendWhatsAppMessage(customerPhone,
                `📦 *Order Delivered!*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                `📦 Order: ${orderId}\n` +
                `✅ Your order has been delivered!\n\n` +
                `📝 We hope you enjoy your purchase!\n\n` +
                `⭐ Please rate your experience.\n\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            
            await sendWhatsAppMessage(from,
                `✅ *Order Delivered!*\n\n` +
                `📦 Order: ${orderId}\n` +
                `👤 Customer: ${customerPhone}\n` +
                `🕐 ${new Date().toLocaleString()}\n\n` +
                `✅ Customer has been notified.`
            );
            return;
        } catch (error) {
            console.error('❌ Deliver order error:', error.message);
            await sendWhatsAppMessage(from, `⚠️ Error: ${error.message}`);
            return;
        }
    }
    
    // ============================================================
    // 8️⃣ CANCEL ORDER - Cancel the order
    // ============================================================
    const cancelMatch = msgLower.match(/cancel order ([a-z0-9-]+)/);
    if (cancelMatch) {
        const orderId = cancelMatch[1].toUpperCase();
        console.log(`👑 Cancelling order: ${orderId}`);
        
        try {
            const order = await new Promise((resolve) => {
                db.db.get(
                    `SELECT * FROM orders WHERE order_id = ? OR id = ?`,
                    [orderId, orderId],
                    (err, row) => {
                        if (err) {
                            console.error('❌ Order query error:', err.message);
                            resolve(null);
                        } else {
                            resolve(row || null);
                        }
                    }
                );
            });
            
            if (!order) {
                await sendWhatsAppMessage(from, `❌ *Order not found:* ${orderId}`);
                return;
            }
            
            if (order.status === 'cancelled') {
                await sendWhatsAppMessage(from, `❌ *Order ${orderId} is already cancelled.*`);
                return;
            }
            
            if (order.status === 'delivered') {
                await sendWhatsAppMessage(from, `❌ *Order ${orderId} is already delivered.* Cannot cancel.`);
                return;
            }
            
            // Update order status
            await new Promise((resolve, reject) => {
                db.db.run(
                    `UPDATE orders SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE order_id = ? OR id = ?`,
                    [orderId, orderId],
                    (err) => {
                        if (err) reject(err);
                        else resolve();
                    }
                );
            });
            
            // Notify customer
            const customerPhone = order.phone;
            await sendWhatsAppMessage(customerPhone,
                `❌ *Order Cancelled*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                `📦 Order: ${orderId}\n` +
                `❌ Your order has been cancelled.\n\n` +
                `📝 Reason: Admin cancelled the order.\n\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            
            await sendWhatsAppMessage(from,
                `✅ *Order Cancelled!*\n\n` +
                `📦 Order: ${orderId}\n` +
                `👤 Customer: ${customerPhone}\n` +
                `🕐 ${new Date().toLocaleString()}\n\n` +
                `✅ Customer has been notified.`
            );
            return;
        } catch (error) {
            console.error('❌ Cancel order error:', error.message);
            await sendWhatsAppMessage(from, `⚠️ Error: ${error.message}`);
            return;
        }
    }
    
    // ============================================================
    // 9️⃣ SEND INVOICE TO CUSTOMER
    // ============================================================
    const sendInvoiceMatch = msgLower.match(/send invoice ([a-z0-9-]+) to (\d+)/);
    if (sendInvoiceMatch) {
        const invoiceNo = sendInvoiceMatch[1].toUpperCase();
        const customerPhone = sendInvoiceMatch[2];
        console.log(`👑 Sending invoice ${invoiceNo} to ${customerPhone}`);
        
        try {
            const invoice = await new Promise((resolve) => {
                db.db.get(
                    `SELECT * FROM sales_invoices WHERE invoice_no = ?`,
                    [invoiceNo],
                    (err, row) => {
                        if (err) {
                            console.error('❌ Invoice query error:', err.message);
                            resolve(null);
                        } else {
                            resolve(row || null);
                        }
                    }
                );
            });
            
            if (!invoice) {
                await sendWhatsAppMessage(from, `❌ *Invoice not found:* ${invoiceNo}`);
                return;
            }
            
            let items = [];
            try {
                items = typeof invoice.items === 'string' ? JSON.parse(invoice.items) : (invoice.items || []);
            } catch (e) {}
            
            let reply = `📄 *Your Invoice*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
            reply += `🧾 Invoice: ${invoiceNo}\n`;
            reply += `💰 Total: ₹${(invoice.grand_total || 0).toFixed(2)}\n\n`;
            
            if (items.length > 0) {
                reply += `📝 *Items:*\n`;
                items.forEach((item, i) => {
                    const itemTotal = (item.price || 0) * (item.qty || 0);
                    reply += `${i + 1}. ${item.part} x${item.qty} = ₹${itemTotal.toFixed(2)}\n`;
                });
                reply += `\n`;
            }
            
            reply += `━━━━━━━━━━━━━━━━━━━━\n`;
            reply += `📞 Call: ${CONFIG.businessPhone}`;
            
            await sendWhatsAppMessage(customerPhone, reply);
            
            await sendWhatsAppMessage(from,
                `✅ *Invoice sent to customer!*\n\n` +
                `🧾 Invoice: ${invoiceNo}\n` +
                `👤 Customer: ${customerPhone}`
            );
            return;
        } catch (error) {
            console.error('❌ Send invoice error:', error.message);
            await sendWhatsAppMessage(from, `⚠️ Error: ${error.message}`);
            return;
        }
    }
    // ============================================================
// 🗄️ MONGODB SYNC COMMANDS
// ============================================================

// Sync now - Force sync to MongoDB
if (msgLower === 'sync now') {
    await sendWhatsAppMessage(from, '🔄 Syncing data to MongoDB...');
    try {
        await mongoSync.manualSync();
        await sendWhatsAppMessage(from, '✅ Sync complete!');
    } catch (error) {
        await sendWhatsAppMessage(from, `❌ Sync failed: ${error.message}`);
    }
    return;
}
// 🆕 Force sync products (one-time manual trigger)
if (msgLower === 'force sync products' || msgLower === 'sync products now') {
    await sendWhatsAppMessage(from, 
        '📦 Force syncing products to MongoDB...\n\n' +
        '⏳ This may take 5-10 minutes for 6 lakh products.\n\n' +
        '💡 Do this ONCE. It will use ~50 MB bandwidth.'
    );
    
    try {
        const success = await mongoSync.forceSyncProductsNow();
        
        if (success) {
            await sendWhatsAppMessage(from, 
                '✅ *Products synced to MongoDB!*\n\n' +
                '🔄 Search now works from MongoDB fallback.'
            );
        } else {
            await sendWhatsAppMessage(from, 
                '❌ Sync failed — check Render logs.'
            );
        }
    } catch (error) {
        await sendWhatsAppMessage(from, `❌ Sync failed: ${error.message}`);
    }
    return;
}
// Sync status - Check sync status
if (msgLower === 'sync status' || msgLower === 'mongo status') {
    const status = mongoSync.getSyncStatus();
    await sendWhatsAppMessage(from, 
        `📊 *MongoDB Sync Status*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
        `🔗 Connected: ${status.isConnected ? '✅' : '❌'}\n` +
        `🔄 Running: ${status.isRunning ? '⏳' : '⏸️'}\n` +
        `📡 Sync: ${status.interval === 'active' ? '✅' : '❌'}\n` +
        `📦 Enabled: ${status.isEnabled ? '✅' : '❌'}\n\n` +
        `📝 "Sync now" to force sync\n` +
        `📞 Call: ${CONFIG.businessPhone}`
    );
    return;
}
    // ============================================================
// 🔐 SYNC APPROVAL COMMANDS (Admin Only)
// ============================================================

// List pending syncs
if (msgLower === 'pending syncs' || msgLower === 'sync pending' || msgLower === 'sync queue') {
    const items = syncApproval.list();
    if (items.length === 0) {
        await sendWhatsAppMessage(from, '✅ *No pending sync requests.*');
        return;
    }
    let reply = `🔔 *Pending Sync Requests (${items.length})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
    items.slice(0, 20).forEach(r => {
        reply += `🆔 *${r.id}*\n`;
        reply += `   📋 ${r.type}\n`;
        reply += `   📝 ${r.description}\n`;
        reply += `   🕐 ${r.requestedAt.toLocaleTimeString('en-IN')}\n\n`;
    });
    if (items.length > 20) reply += `...and ${items.length - 20} more\n\n`;
    reply += `Reply:\n`;
    reply += `   ✅ "approve <id>"\n`;
    reply += `   ❌ "reject <id>"\n`;
    reply += `   ✅ "approve all"`;
    await sendWhatsAppMessage(from, reply);
    return;
}

// Approve one
const approveSyncMatch = msgLower.match(/^approve\s+(sync-\d+)$/i);
if (approveSyncMatch) {
    const id = approveSyncMatch[1].toUpperCase();
    await sendWhatsAppMessage(from, `⏳ Approving *${id}*...`);
    const result = await syncApproval.approve(id);
    await sendWhatsAppMessage(from, result.message);
    return;
}

// Reject one
const rejectSyncMatch = msgLower.match(/^reject\s+(sync-\d+)$/i);
if (rejectSyncMatch) {
    const id = rejectSyncMatch[1].toUpperCase();
    const result = syncApproval.reject(id);
    await sendWhatsAppMessage(from, result.message);
    return;
}

// Approve all
if (msgLower === 'approve all') {
    const items = syncApproval.list();
    if (items.length === 0) {
        await sendWhatsAppMessage(from, '✅ *No pending syncs.*');
        return;
    }
    await sendWhatsAppMessage(from, `⏳ Approving ${items.length} sync(s)...`);
    let ok = 0, fail = 0;
    for (const r of items) {
        const res = await syncApproval.approve(r.id);
        if (res.success) ok++; else fail++;
    }
    await sendWhatsAppMessage(from,
        `✅ *Approval Complete*\n\n✅ Approved: ${ok}\n❌ Failed: ${fail}`);
    return;
}

// Reject all
if (msgLower === 'reject all') {
    const items = syncApproval.list();
    if (items.length === 0) {
        await sendWhatsAppMessage(from, '✅ *No pending syncs.*');
        return;
    }
    let n = 0;
    for (const r of items) { syncApproval.reject(r.id); n++; }
    await sendWhatsAppMessage(from, `✅ Rejected ${n} sync(s).`);
    return;
}
    // ============================================================
// 🔄 ADMIN: RESUME FALLBACK SERVER (Render)
// ============================================================
if (msgLower === 'resume fallback' || msgLower === 'start fallback') {
    try {
        await sendWhatsAppMessage(from, '🔄 Resuming fallback server (Render)...');

        const RENDER_API_KEY = process.env.RENDER_API_KEY;
        const RENDER_SERVICE_ID = process.env.RENDER_SERVICE_ID;

        if (!RENDER_API_KEY || !RENDER_SERVICE_ID) {
            await sendWhatsAppMessage(from,
                `❌ *Missing configuration*\n\n` +
                `Please set these environment variables:\n` +
                `   RENDER_API_KEY\n` +
                `   RENDER_SERVICE_ID\n\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            return;
        }

        const response = await fetch(
            `https://api.render.com/v1/services/${RENDER_SERVICE_ID}/resume`,
            {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${RENDER_API_KEY}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        if (response.ok || response.status === 202) {
            await sendWhatsAppMessage(from,
                `✅ *Fallback Server Resumed!*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                `🌐 Service ID: ${RENDER_SERVICE_ID}\n` +
                `⏳ Status: Starting up (~1-2 min)\n\n` +
                `💡 Check with: "Fallback status"\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
        } else {
            const errText = await response.text();
            await sendWhatsAppMessage(from,
                `❌ *Failed to resume fallback*\n\n` +
                `Status: ${response.status}\n` +
                `Error: ${errText}\n\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
        }
    } catch (error) {
        console.error('❌ Resume fallback error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
    }
    return;
}

// ============================================================
// 📊 ADMIN: CHECK FALLBACK STATUS (Render)
// ============================================================
if (msgLower === 'fallback status' || msgLower === 'render status') {
    try {
        await sendWhatsAppMessage(from, '🔍 Checking fallback server status...');

        const RENDER_API_KEY = process.env.RENDER_API_KEY;
        const RENDER_SERVICE_ID = process.env.RENDER_SERVICE_ID;

        if (!RENDER_API_KEY || !RENDER_SERVICE_ID) {
            await sendWhatsAppMessage(from,
                `❌ *Missing configuration*\n\n` +
                `Set RENDER_API_KEY and RENDER_SERVICE_ID\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            return;
        }

        const response = await fetch(
            `https://api.render.com/v1/services/${RENDER_SERVICE_ID}`,
            {
                headers: {
                    'Authorization': `Bearer ${RENDER_API_KEY}`,
                    'Accept': 'application/json'
                }
            }
        );

        if (!response.ok) {
            throw new Error(`API returned ${response.status}`);
        }

        const data = await response.json();
        const service = data.service || data;

        let reply = `📊 *Fallback Server Status*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        reply += `🆔 Service: ${service.name || 'N/A'}\n`;
        reply += `🌐 URL: ${service.serviceDetails?.url || 'N/A'}\n`;
        reply += `📡 Type: ${service.type || 'N/A'}\n`;
        reply += `⚙️ Suspended: ${service.suspended ? '❌ YES' : '✅ NO'}\n`;
        reply += `🔄 Auto Deploy: ${service.autoDeploy || 'N/A'}\n`;
        reply += `📅 Created: ${service.createdAt ? new Date(service.createdAt).toLocaleString() : 'N/A'}\n`;
        reply += `\n💡 Commands:\n`;
        reply += `   "Resume fallback" - Start the service\n`;
        reply += `   "Suspend fallback" - Stop the service\n`;
        reply += `📞 Call: ${CONFIG.businessPhone}`;

        await sendWhatsAppMessage(from, reply);
    } catch (error) {
        console.error('❌ Fallback status error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
    }
    return;
}

// ============================================================
// 🛑 ADMIN: SUSPEND FALLBACK SERVER (Save Bandwidth)
// ============================================================
if (msgLower === 'suspend fallback' || msgLower === 'stop fallback') {
    try {
        await sendWhatsAppMessage(from, '🛑 Suspending fallback server (saving bandwidth)...');

        const RENDER_API_KEY = process.env.RENDER_API_KEY;
        const RENDER_SERVICE_ID = process.env.RENDER_SERVICE_ID;

        if (!RENDER_API_KEY || !RENDER_SERVICE_ID) {
            await sendWhatsAppMessage(from, `❌ Missing RENDER_API_KEY or RENDER_SERVICE_ID`);
            return;
        }

        const response = await fetch(
            `https://api.render.com/v1/services/${RENDER_SERVICE_ID}/suspend`,
            {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${RENDER_API_KEY}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        if (response.ok || response.status === 202) {
            await sendWhatsAppMessage(from,
                `✅ *Fallback Server Suspended!*\n\n` +
                `💾 Bandwidth saved\n` +
                `💡 Resume with: "Resume fallback"\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
        } else {
            await sendWhatsAppMessage(from, `❌ Failed to suspend: ${response.status}`);
        }
    } catch (error) {
        console.error('❌ Suspend fallback error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
    }
    return;
}
    // ============================================================
    // 🔟 ADMIN HELP
    // ============================================================
    if (msgLower === 'admin help' || msgLower === 'help admin') {
        await sendWhatsAppMessage(from,
            `👑 *Admin Commands*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
            `📋 *Order Management:*\n` +
            `   "Admin orders" - View pending orders\n` +
            `   "Confirm order for 919830300193" - Confirm order\n` +
            `   "Customer cart 919830300193" - View cart\n` +
            `   "Stock status 0801BA0285N" - Check stock\n` +
            `   "Invoice ORD-958704" - Generate invoice\n` +
            `   "Ship order ORD-958704" - Mark as shipped\n` +
            `   "Deliver order ORD-958704" - Mark as delivered\n` +
            `   "Cancel order ORD-958704" - Cancel order\n\n` +
            `📤 *Invoice:*\n` +
            `   "Send invoice INV-123456 to 919830300193" - Send invoice\n\n` +
            `📞 Call: ${CONFIG.businessPhone}`
        );
        return;
    }
}
            
            // 📋 Admin: View all pending orders
            if (msgLower === 'admin orders' || msgLower === 'pending orders') {
                try {
                    const orders = await db.getAllOrders();
                    const pendingOrders = orders.filter(o => o.status === 'pending' || o.status === 'confirmed');
                    
                    if (pendingOrders.length === 0) {
                        await sendWhatsAppMessage(from, '📋 *No pending orders.*');
                        return;
                    }
                    
                    let reply = `📋 *Pending Orders*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
                    pendingOrders.forEach((order, index) => {
                        reply += `${index + 1}. *${order.order_id}*\n`;
                        reply += `   👤 ${order.customer_phone}\n`;
                        reply += `   💰 ₹${order.total}\n`;
                        reply += `   📝 ${order.items ? JSON.parse(order.items).length : 0} items\n`;
                        reply += `   🕐 ${new Date(order.created_at).toLocaleString()}\n\n`;
                    });
                    reply += `✅ *To confirm:* "Confirm order for [phone]"\n`;
                    await sendWhatsAppMessage(from, reply);
                    return;
                } catch (error) {
                    console.error('❌ Admin orders error:', error.message);
                    await sendWhatsAppMessage(from, '⚠️ Error fetching orders.');
                    return;
                }
            }
            
            // ✅ Admin: Confirm customer order
            const confirmMatch = msgLower.match(/confirm order for (\d+)/);
            if (confirmMatch) {
                const customerPhone = confirmMatch[1];
                console.log(`👑 Admin confirming order for ${customerPhone}`);
                
                try {
                    const cart = await db.getCart(customerPhone);
                    if (!cart || !cart.items) {
                        await sendWhatsAppMessage(from, 
                            `❌ *No cart found for ${customerPhone}*\n\n` +
                            `Customer hasn't added any items to cart.`
                        );
                        return;
                    }
                    
                    const items = JSON.parse(cart.items);
                    const orderId = `ORD-${Date.now().toString().slice(-6)}`;
                    await db.saveOrder(orderId, customerPhone, items, cart.total);
                    await db.clearCart(customerPhone);
                    
                    await alertSystem.sendOrderConfirmation(customerPhone, orderId, items, cart.total);
                    
                    await sendWhatsAppMessage(from,
                        `✅ *ORDER CONFIRMED ON BEHALF OF CUSTOMER!*\n\n` +
                        `📦 Order ID: ${orderId}\n` +
                        `👤 Customer: ${customerPhone}\n` +
                        `📝 Items: ${items.length}\n` +
                        `💰 Total: ₹${cart.total.toFixed(2)}\n\n` +
                        `✅ Customer has been notified.`
                    );
                    
                    await alertSystem.sendNewOrderAlert(orderId, customerPhone, items, cart.total);
                    return;
                    
                } catch (error) {
                    console.error('❌ Admin confirm order error:', error.message);
                    await sendWhatsAppMessage(from,
                        `❌ *Failed to confirm order*\n\n` +
                        `Error: ${error.message}`
                    );
                    return;
                }
            }
            
            // 🛒 Admin: View customer cart
            const cartMatch = msgLower.match(/customer cart (\d+)/);
            if (cartMatch) {
                const customerPhone = cartMatch[1];
                console.log(`👑 Admin viewing cart for ${customerPhone}`);
                
                try {
                    const cart = await db.getCart(customerPhone);
                    if (!cart || !cart.items) {
                        await sendWhatsAppMessage(from,
                            `🛒 *Cart is empty for ${customerPhone}*`
                        );
                        return;
                    }
                    
                    const items = JSON.parse(cart.items);
                    let reply = `🛒 *Cart for ${customerPhone}*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
                    items.forEach((item, index) => {
                        reply += `${index + 1}. ${item.part} x${item.qty} = ₹${(item.price * item.qty).toFixed(2)}\n`;
                    });
                    reply += `\n💰 *Total: ₹${cart.total.toFixed(2)}*\n\n`;
                    reply += `✅ *To confirm:* "Confirm order for ${customerPhone}"`;
                    await sendWhatsAppMessage(from, reply);
                    return;
                } catch (error) {
                    console.error('❌ Admin cart error:', error.message);
                    await sendWhatsAppMessage(from, '⚠️ Error fetching cart.');
                    return;
                }
            }
            
            // 📦 Stock Status
            const stockMatch = msgLower.match(/stock status ([a-z0-9]{5,20})/);
            if (stockMatch) {
                const partNumber = stockMatch[1].toUpperCase();
                const product = await db.getProductExact(partNumber);
                if (product) {
                    let reply = `📦 *Stock Status: ${product.part}*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
                    reply += `📝 ${product.description || 'N/A'}\n`;
                    if (product.brand) reply += `🏷️ Brand: ${product.brand}\n`;
                    if (product.make) reply += `🚗 Make: ${product.make}\n`;
                    if (product.model) reply += `🎯 Model: ${product.model}\n`;
                    reply += `\n📦 Stock: ${product.stock > 0 ? `✅ ${product.stock} pcs available` : '❌ Out of Stock'}`;
                    reply += `\n💰 Price: ₹${(product.billing_price * 1.18).toFixed(2)} (incl. GST)`;
                    await sendWhatsAppMessage(from, reply);
                } else {
                    await sendWhatsAppMessage(from, `❌ Part ${partNumber} not found.`);
                }
                return;
            }
            
            // 📢 Admin Alerts
            if (msgLower === 'admin alerts' || msgLower === 'alerts') {
                const alerts = await alertSystem.getUserAlerts(normalizePhone(ADMIN_PHONE), 10);
                if (alerts.length === 0) {
                    await sendWhatsAppMessage(from, '📢 *No recent alerts.*');
                    return;
                }
                let reply = `📢 *Recent Alerts*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
                alerts.forEach((alert, index) => {
                    reply += `${index + 1}. ${alert.type}\n`;
                    reply += `   ${alert.message.substring(0, 60)}...\n`;
                    reply += `   🕐 ${new Date(alert.created_at).toLocaleString()}\n\n`;
                });
                reply += `📞 Call: ${CONFIG.businessPhone}`;
                await sendWhatsAppMessage(from, reply);
                return;
            }
            
            // 🎨 Brand Management Commands
            
            // 📋 List brands
            if (msgLower === 'brands' || msgLower === 'list brands') {
                const active = brandManager.getActiveBrands ? brandManager.getActiveBrands() : [];
                const all = brandManager.brands || [];
                
                let reply = `🎨 *Brands*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
                reply += `📊 Total: ${all.length} | Active: ${active.length}\n\n`;
                
                active.slice(0, 15).forEach((b, i) => {
                    reply += `${i + 1}. *${b.name}* (${b.id})\n`;
                    reply += `   📷 ${b.logo || 'No logo'}\n`;
                    reply += `   🎯 Priority: ${b.priority || 999}\n\n`;
                });
                
                if (active.length > 15) {
                    reply += `... and ${active.length - 15} more\n\n`;
                }
                
                reply += `📝 *Commands:*\n`;
                reply += `   "Update brands" - Force update from remote\n`;
                reply += `   "Add brand id|name|logo" - Add new brand\n`;
                reply += `   "Remove brand id" - Remove brand\n`;
                reply += `   "Refresh brochure" - Regenerate brochure`;
                
                await sendWhatsAppMessage(from, reply);
                return;
            }
            
            // 🔄 Update brands
            if (msgLower === 'update brands' || msgLower === 'refresh brands') {
                await sendWhatsAppMessage(from, '🔄 Updating brands from remote sources...');
                
                const result = brandManager.updateBrands ? 
                    await brandManager.updateBrands(true) : false;
                
                if (result) {
                    const active = brandManager.getActiveBrands ? 
                        brandManager.getActiveBrands() : [];
                    await sendWhatsAppMessage(from,
                        `✅ *Brands Updated!*\n\n` +
                        `📊 Total: ${brandManager.brands?.length || 0}\n` +
                        `✅ Active: ${active.length}\n` +
                        `🕐 Last Update: ${brandManager.lastUpdate?.toLocaleString() || 'N/A'}\n\n` +
                        `📋 "Brands" to view all`
                    );
                } else {
                    await sendWhatsAppMessage(from, '❌ Failed to update brands. Please try again later.');
                }
                return;
            }
            
            // 🔄 Refresh brochure
            if (msgLower === 'refresh brochure' || msgLower === 'update brochure') {
                await sendWhatsAppMessage(from, '🔄 Refreshing brochure cache...');
                
                // Clear cache
                if (brandCollage && brandCollage.clearCache) {
                    brandCollage.clearCache();
                } else {
                    // Manually clear cache
                    try {
                        const { LRUCache } = require('lru-cache');
                    } catch (e) {}
                }
                
                // Force brand update
                if (brandManager && brandManager.updateBrands) {
                    await brandManager.updateBrands(true);
                }
                
                await sendWhatsAppMessage(from,
                    `✅ *Brochure Refreshed!*\n\n` +
                    `📊 Total Brands: ${brandManager?.getActiveBrands?.().length || 0}\n` +
                    `🕐 Last Updated: ${new Date().toLocaleString()}\n\n` +
                    `📋 New users will see the updated brochure.`
                );
                return;
            }
            
            // ➕ Add brand
            const addBrandMatch = msgLower.match(/add brand ([^|]+)\|([^|]+)\|([^|]+)/);
            if (addBrandMatch) {
                const id = addBrandMatch[1].trim().toLowerCase();
                const name = addBrandMatch[2].trim();
                const logo = addBrandMatch[3].trim();
                
                const existing = brandManager.getBrandById ? 
                    brandManager.getBrandById(id) : null;
                
                if (existing) {
                    await sendWhatsAppMessage(from, `❌ Brand "${id}" already exists.`);
                    return;
                }
                
                if (brandManager.brands) {
                    brandManager.brands.push({
                        id,
                        name,
                        logo,
                        active: true,
                        priority: brandManager.brands.length + 1
                    });
                    
                    if (brandManager.saveBrandsToFile) {
                        brandManager.saveBrandsToFile();
                    }
                }
                
                await sendWhatsAppMessage(from,
                    `✅ *Brand Added!*\n\n` +
                    `🆔 ID: ${id}\n` +
                    `📛 Name: ${name}\n` +
                    `📷 Logo: ${logo}\n\n` +
                    `📋 "Brands" to view all\n` +
                    `🔄 "Refresh brochure" to update brochure`
                );
                return;
            }
            
            // ❌ Remove brand
            const removeBrandMatch = msgLower.match(/remove brand ([a-z0-9-]+)/);
            if (removeBrandMatch) {
                const id = removeBrandMatch[1].trim().toLowerCase();
                
                const brand = brandManager.getBrandById ? 
                    brandManager.getBrandById(id) : null;
                    
                if (!brand) {
                    await sendWhatsAppMessage(from, `❌ Brand "${id}" not found.`);
                    return;
                }
                
                brand.active = false;
                
                if (brandManager.saveBrandsToFile) {
                    brandManager.saveBrandsToFile();
                }
                
                await sendWhatsAppMessage(from,
                    `✅ *Brand Deactivated!*\n\n` +
                    `🆔 ID: ${id}\n` +
                    `📛 Name: ${brand.name}\n\n` +
                    `💡 Use "Update brands" to reactivate from remote\n` +
                    `🔄 "Refresh brochure" to update brochure`
                );
                return;
            }
            
            // 📊 Brand summary
            if (msgLower === 'brand summary' || msgLower === 'brand stats') {
                const summary = brandManager.getSummary ? 
                    brandManager.getSummary() : 
                    { total: brandManager.brands?.length || 0, active: 0 };
                
                let reply = `📊 *Brand Summary*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
                reply += `📦 Total: ${summary.total || 0}\n`;
                reply += `✅ Active: ${summary.active || 0}\n`;
                reply += `❌ Inactive: ${(summary.total || 0) - (summary.active || 0)}\n`;
                reply += `🕐 Last Update: ${summary.lastUpdate?.toLocaleString() || 'N/A'}\n\n`;
                reply += `📋 "Brands" to view all`;
                
                await sendWhatsAppMessage(from, reply);
                return;
            }
                    // ============================================================
            // 🆕 ADMIN: ENGAGEMENT & COVERAGE COMMANDS
            // ============================================================
            
            if (msgLower === 'engagement stats' || msgLower === 'engagement') {
                const stats = await customerEngagement.getEngagementStats();
                let reply = '📊 *Engagement Stats*\n━━━━━━━━━━━━━━━━━━━━\n\n';
                if (stats.length === 0) { reply += 'No engagement data yet.\n'; } else {
                    stats.forEach(s => {
                        reply += `📋 ${s.wish_type.toUpperCase()}\n   📤 Sent: ${s.total_sent}\n   ✅ Delivered: ${s.delivered}\n   💬 Replies: ${s.replies}\n   ⭐ Engagement: ${s.avg_engagement || 0}%\n\n`;
                    });
                }
                await sendWhatsAppMessage(from, reply);
                return;
            }
            
            if (msgLower === 'send festival wishes') {
                await sendWhatsAppMessage(from, '🔄 Sending festival wishes...');
                await customerEngagement.checkUpcomingFestivals();
                await sendWhatsAppMessage(from, '✅ Festival wishes sent!');
                return;
            }
            
            if (msgLower === 'send weekly brochure') {
                await sendWhatsAppMessage(from, '🔄 Sending weekly brochure...');
                await customerEngagement.sendWeeklyBrochure();
                await sendWhatsAppMessage(from, '✅ Weekly brochure sent!');
                return;
            }
            
            if (msgLower === 'uncovered products' || msgLower === 'coverage report') {
                await sendWhatsAppMessage(from, '🔄 Generating coverage report...');
                const uncovered = await productCoverage.getUncoveredProducts();
                if (uncovered.length === 0) { await sendWhatsAppMessage(from, '✅ *All Products Covered!*'); return; }
                let reply = `📋 *Uncovered Products (${uncovered.length})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
                uncovered.slice(0, 15).forEach((p, i) => {
                    reply += `${i + 1}. ${p.coverage_status === 'NO_COVERAGE' ? '❌' : '⚠️'} *${p.part}*\n   📝 ${p.description || 'N/A'}\n   📊 ${p.coverage_status.replace('_', ' ')}\n\n`;
                });
                await sendWhatsAppMessage(from, reply);
                return;
            }
            
            if (msgLower === 'coverage summary') {
                const summary = await productCoverage.getCoverageSummary();
                if (!summary) { await sendWhatsAppMessage(from, '❌ Failed to get coverage summary.'); return; }
                const coveragePercent = summary.total_products > 0 ? Math.round((summary.fully_covered_products / summary.total_products) * 100) : 0;
                let reply = `📊 *Coverage Summary*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Total Products: ${summary.total_products}\n✅ Covered: ${summary.fully_covered_products} (${coveragePercent}%)\n❌ Uncovered: ${summary.uncovered_products}\n`;
                await sendWhatsAppMessage(from, reply);
                return;
            }
            // ============================================================
// 🔍 DEBUG: Check payment data structure in backup
// ============================================================
if (isAdmin(from) && msgLower === 'debug payments') {
    try {
        const filePath = JSON_STORAGE.fullBackup;
        if (!fs.existsSync(filePath)) {
            await sendWhatsAppMessage(from, '❌ Backup file not found.');
            return;
        }
        
        const data = fs.readFileSync(filePath, 'utf8');
        const backup = JSON.parse(data);
        
        let reply = `🔍 *Backup File Analysis*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        
        // Check if customerPayments exists
        const hasCustomerPayments = 'customerPayments' in backup;
        reply += `📋 customerPayments key exists: ${hasCustomerPayments ? '✅' : '❌'}\n`;
        
        if (hasCustomerPayments) {
            const raw = backup.customerPayments;
            reply += `📊 Type: ${typeof raw}\n`;
            
            let payments = [];
            try {
                if (typeof raw === 'string') {
                    payments = JSON.parse(raw);
                } else if (Array.isArray(raw)) {
                    payments = raw;
                } else {
                    payments = [raw];
                }
            } catch (e) {
                reply += `❌ Parse error: ${e.message}\n`;
            }
            
            reply += `📊 Payments found: ${payments.length}\n\n`;
            
            if (payments.length > 0) {
                const first = payments[0];
                reply += `📋 *First Payment Structure:*\n`;
                reply += `   ${JSON.stringify(first, null, 2).substring(0, 500)}\n\n`;
                
                reply += `📋 *Keys in first payment:*\n`;
                Object.keys(first).forEach(key => {
                    const value = first[key];
                    const type = typeof value;
                    const displayValue = type === 'string' ? `"${value}"` : String(value).substring(0, 50);
                    reply += `   • ${key}: ${type} = ${displayValue}\n`;
                });
            }
        } else {
            // Check if it's nested differently
            reply += `\n🔍 Checking for nested payment data...\n`;
            const keys = Object.keys(backup);
            reply += `📋 Top-level keys: ${keys.join(', ')}\n`;
            
            // Try to find payments in any nested structure
            for (const key of keys) {
                const val = backup[key];
                if (typeof val === 'string' && val.includes('customerPayments')) {
                    reply += `✅ Found "customerPayments" in key: ${key}\n`;
                }
                if (typeof val === 'object' && val !== null) {
                    if (Array.isArray(val) && val.length > 0 && val[0].customerEmail) {
                        reply += `✅ Found payments in key: ${key} (${val.length} items)\n`;
                    }
                }
            }
        }
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}
            // 📊 Check database tables
if (isAdmin(from) && msgLower === 'check tables') {
    try {
        const tables = await new Promise((resolve) => {
            db.db.all(
                `SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`,
                [],
                (err, rows) => {
                    if (err) resolve([]);
                    else resolve(rows || []);
                }
            );
        });
        
        let reply = `📊 *Database Tables*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        tables.forEach((t, i) => {
            reply += `${i + 1}. ${t.name}\n`;
        });
        reply += `\n📊 Total: ${tables.length} tables`;
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}
// ============================================================
// 🚚 DEBUG DELIVERY BOYS COMMAND
// ============================================================

if (isAdmin(from) && (msgLower === 'debug delivery' || msgLower === 'debug delivery boys' || msgLower === 'check delivery boys')) {
    try {
        // Check if table exists
        const tableExists = await new Promise((resolve) => {
            db.db.get(
                `SELECT name FROM sqlite_master WHERE type='table' AND name='delivery_boys'`,
                [],
                (err, row) => {
                    if (err) resolve(false);
                    else resolve(!!row);
                }
            );
        });
        
        let reply = `🚚 *DEBUG: Delivery Boys Table*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        reply += `📋 Table exists: ${tableExists ? '✅ Yes' : '❌ No'}\n\n`;
        
        if (!tableExists) {
            reply += `❌ delivery_boys table does not exist!\n`;
            await sendWhatsAppMessage(from, reply);
            return;
        }
        
        // Get count
        const count = await new Promise((resolve) => {
            db.db.get(`SELECT COUNT(*) as count FROM delivery_boys`, [], (err, row) => {
                if (err) resolve({ error: err.message });
                else resolve(row);
            });
        });
        
        if (count && count.error) {
            reply += `❌ Error: ${count.error}\n`;
            await sendWhatsAppMessage(from, reply);
            return;
        }
        
        reply += `📊 Total delivery boys: ${count?.count || 0}\n\n`;
        
        // Get all data
        const allData = await new Promise((resolve) => {
            db.db.all(`SELECT * FROM delivery_boys LIMIT 10`, [], (err, rows) => {
                if (err) resolve([]);
                else resolve(rows || []);
            });
        });
        
        if (allData.length > 0) {
            reply += `📋 *Delivery Boys Found:*\n\n`;
            allData.forEach((row, i) => {
                reply += `${i + 1}. 👤 *${row.name || 'Unknown'}*\n`;
                reply += `   📞 Phone: ${row.phone || 'N/A'}\n`;
                reply += `   📍 Address: ${row.address || 'N/A'}\n`;
                reply += `   🚗 Vehicle: ${row.vehicle_type || 'N/A'} - ${row.vehicle_number || 'N/A'}\n`;
                reply += `   📊 Status: ${row.status || 'N/A'}\n`;
                reply += `   📦 Deliveries: ${row.total_deliveries || 0}\n`;
                reply += `   🕐 Created: ${row.created_at || 'N/A'}\n\n`;
            });
        } else {
            reply += `❌ No delivery boys found in database\n\n`;
            reply += `💡 To add:\n`;
            reply += `"Add delivery 9999999999|Name|City|Bike|MH01AB1234"\n`;
        }
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        console.error('❌ Debug delivery error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}
// 📋 Check customers table
if (isAdmin(from) && msgLower === 'check customers') {
    try {
        const count = await new Promise((resolve) => {
            db.db.get(
                `SELECT COUNT(*) as count FROM customers`,
                [],
                (err, row) => {
                    if (err) resolve(0);
                    else resolve(row?.count || 0);
                }
            );
        });
        
        const sample = await new Promise((resolve) => {
            db.db.all(
                `SELECT * FROM customers LIMIT 3`,
                [],
                (err, rows) => {
                    if (err) resolve([]);
                    else resolve(rows || []);
                }
            );
        });
        
        let reply = `👤 *Customers Table*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        reply += `📊 Total: ${count} customers\n\n`;
        
        if (sample.length > 0) {
            reply += `📋 *Sample:*\n`;
            sample.forEach((c, i) => {
                reply += `${i + 1}. ${c.name || 'Unknown'} (${c.phone})\n`;
                reply += `   📍 ${c.city || 'N/A'}\n`;
                reply += `   📌 ${c.state || 'N/A'}\n\n`;
            });
        }
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}
        
            // 🔍 Find customer by phone or email
    if (msgLower.startsWith('find customer')) {
        try {
            const searchTerm = cleaned.replace(/find customer/i, '').trim();
            if (!searchTerm) {
                await sendWhatsAppMessage(from, '📝 Format: "Find customer 9933478238" or "Find customer email@example.com"');
                return;
            }
            
            console.log(`🔍 Searching for customer: ${searchTerm}`);
            
            const cleanPhone = searchTerm.replace(/\D/g, '');
            let customer = null;
            
            if (cleanPhone.length >= 10) {
                customer = await new Promise((resolve) => {
                    db.db.get(
                        `SELECT * FROM customers WHERE phone = ?`,
                        [cleanPhone],
                        (err, row) => {
                            if (err) resolve(null);
                            else resolve(row);
                        }
                    );
                });
            }
            
            if (!customer && searchTerm.includes('@')) {
                customer = await new Promise((resolve) => {
                    db.db.get(
                        `SELECT * FROM customers WHERE email = ?`,
                        [searchTerm],
                        (err, row) => {
                            if (err) resolve(null);
                            else resolve(row);
                        }
                    );
                });
            }
            
            if (!customer && searchTerm.includes('@')) {
                const emailPrefix = searchTerm.split('@')[0];
                customer = await new Promise((resolve) => {
                    db.db.get(
                        `SELECT * FROM customers WHERE email LIKE ?`,
                        [`%${emailPrefix}%`],
                        (err, row) => {
                            if (err) resolve(null);
                            else resolve(row);
                        }
                    );
                });
            }
            
            if (customer) {
                let reply = `✅ *Customer Found!*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
                reply += `👤 Name: ${customer.name || 'N/A'}\n`;
                reply += `📞 Phone: ${customer.phone || 'N/A'}\n`;
                reply += `📧 Email: ${customer.email || 'N/A'}\n`;
                reply += `🏢 Business: ${customer.business || customer.company_name || 'N/A'}\n`;
                reply += `📍 City: ${customer.city || customer.district || 'N/A'}\n`;
                reply += `📌 State: ${customer.state || 'N/A'}\n`;
                reply += `📋 GST: ${customer.gstin || 'N/A'}\n`;
                reply += `📊 Status: ${customer.status || 'Active'}\n`;
                reply += `💰 Credit Limit: ₹${customer.credit_limit || 0}\n`;
                reply += `📦 Total Purchases: ₹${customer.total_purchases || customer.total_spent || 0}\n`;
                reply += `🕐 Created: ${customer.created_at || customer.registered_at || 'N/A'}\n`;
                reply += `🕐 Updated: ${customer.updated_at || 'N/A'}`;
                await sendWhatsAppMessage(from, reply);
            } else {
                await sendWhatsAppMessage(from, 
                    `❌ *No customer found*\n\n` +
                    `🔍 Search Term: ${searchTerm}\n\n` +
                    `💡 Try:\n` +
                    `   - Full phone number: 9933478238\n` +
                    `   - Email: sahuja57332@gmail.com`
                );
            }
            return;
        } catch (error) {
            console.error('❌ Find customer error:', error.message);
            await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
            return;
        }
    }

    // 📋 Check customers table
    if (isAdmin(from) && (msgLower === 'check customers' || msgLower === 'customers count')) {
        try {
            const count = await new Promise((resolve) => {
                db.db.get(
                    `SELECT COUNT(*) as count FROM customers`,
                    [],
                    (err, row) => {
                        if (err) resolve({ error: err.message });
                        else resolve(row);
                    }
                );
            });
            
            if (count && count.error) {
                await sendWhatsAppMessage(from, `❌ Error: ${count.error}`);
                return;
            }
            
            const total = count?.count || 0;
            
            if (total === 0) {
                await sendWhatsAppMessage(from, 
                    `👤 *Customers Table*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
                    `❌ No customers found.\n\n` +
                    `📝 Try: "import backup" to import customers`
                );
                return;
            }
            
            const sample = await new Promise((resolve) => {
                db.db.all(
                    `SELECT phone, name, email, city FROM customers LIMIT 5`,
                    [],
                    (err, rows) => {
                        if (err) resolve([]);
                        else resolve(rows || []);
                    }
                );
            });
            
            let reply = `👤 *Customers*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
            reply += `📊 Total: ${total} customers\n\n`;
            
            if (sample.length > 0) {
                reply += `📋 *Sample:*\n`;
                sample.forEach((c, i) => {
                    reply += `${i + 1}. ${c.name || 'Unknown'} (${c.phone})\n`;
                    reply += `   📧 ${c.email || 'N/A'}\n`;
                    reply += `   📍 ${c.city || 'N/A'}\n\n`;
                });
            }
            
            reply += `📝 Try: "find customer [phone]"`;
            await sendWhatsAppMessage(from, reply);
            return;
        } catch (error) {
            await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
            return;
        }
    }
        // 🔍 DEBUG - Check what's in customers table with raw SQL
if (isAdmin(from) && msgLower === 'debug customers') {
    try {
        // Check if table exists
        const tableExists = await new Promise((resolve) => {
            db.db.get(
                `SELECT name FROM sqlite_master WHERE type='table' AND name='customers'`,
                [],
                (err, row) => {
                    if (err) resolve(false);
                    else resolve(!!row);
                }
            );
        });
        
        let reply = `🔍 *DEBUG: Customers Table*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        reply += `📋 Table exists: ${tableExists ? '✅ Yes' : '❌ No'}\n\n`;
        
        if (!tableExists) {
            reply += `❌ customers table does not exist!\n`;
            reply += `💡 Run: "fix columns" to create it`;
            await sendWhatsAppMessage(from, reply);
            return;
        }
        
        // Get count
        const count = await new Promise((resolve) => {
            db.db.get(`SELECT COUNT(*) as count FROM customers`, [], (err, row) => {
                if (err) {
                    console.error('❌ Count error:', err.message);
                    resolve({ error: err.message });
                } else {
                    resolve(row);
                }
            });
        });
        
        if (count && count.error) {
            reply += `❌ Error: ${count.error}\n`;
            await sendWhatsAppMessage(from, reply);
            return;
        }
        
        reply += `📊 Total rows: ${count?.count || 0}\n\n`;
        
        // Get all data
        const allData = await new Promise((resolve) => {
            db.db.all(`SELECT * FROM customers LIMIT 5`, [], (err, rows) => {
                if (err) resolve([]);
                else resolve(rows || []);
            });
        });
        
        if (allData.length > 0) {
            reply += `📋 *Data Found:*\n`;
            allData.forEach((row, i) => {
                reply += `${i + 1}. Phone: ${row.phone || 'N/A'}\n`;
                reply += `   Name: ${row.name || 'N/A'}\n`;
                reply += `   Email: ${row.email || 'N/A'}\n`;
                reply += `   City: ${row.city || 'N/A'}\n`;
                reply += `   State: ${row.state || 'N/A'}\n`;
                reply += `   Business: ${row.business || 'N/A'}\n\n`;
            });
        } else {
            reply += `❌ No data found in customers table\n\n`;
            reply += `💡 Try running: "import customers" to import data\n`;
            reply += `💡 Or check if data is in "customer_master" table`;
        }
        
        // Also check customer_master
        const masterExists = await new Promise((resolve) => {
            db.db.get(`SELECT name FROM sqlite_master WHERE type='table' AND name='customer_master'`, [], (err, row) => {
                if (err) resolve(false);
                else resolve(!!row);
            });
        });
        
        if (masterExists) {
            const masterCount = await new Promise((resolve) => {
                db.db.get(`SELECT COUNT(*) as count FROM customer_master`, [], (err, row) => {
                    if (err) resolve(0);
                    else resolve(row?.count || 0);
                });
            });
            reply += `\n📊 customer_master: ${masterCount} rows\n`;
        }
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        console.error('❌ Debug error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}
// 🔍 Check ALL customer tables
if (isAdmin(from) && msgLower === 'check all customers') {
    try {
        let reply = `👤 *ALL Customer Tables*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        
        // Check customers table
        const customersCount = await new Promise((resolve) => {
            db.db.get(`SELECT COUNT(*) as count FROM customers`, [], (err, row) => {
                if (err) resolve(0);
                else resolve(row?.count || 0);
            });
        });
        reply += `📊 customers: ${customersCount} rows\n`;
        
        // Check customer_master table
        const customerMasterCount = await new Promise((resolve) => {
            db.db.get(`SELECT COUNT(*) as count FROM customer_master`, [], (err, row) => {
                if (err) resolve(0);
                else resolve(row?.count || 0);
            });
        });
        reply += `📊 customer_master: ${customerMasterCount} rows\n`;
        
        // Check if data exists in customers but with different column names
        if (customersCount === 0 && customerMasterCount === 0) {
            reply += `\n⚠️ No customer data found in any table!\n`;
            reply += `📝 Checking if import actually worked...\n\n`;
            
            // Check the import function's target table
            reply += `🔍 Check your import function:\n`;
            reply += `   - importCustomersArray() inserts into "customers" table\n`;
            reply += `   - But your helper functions query "customer_master"\n`;
            reply += `   - This is a mismatch!\n\n`;
            reply += `💡 Fix: Update your helper functions to use "customers" table`;
        }
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}
    // 💰 Check customer payments
    if (isAdmin(from) && (msgLower === 'check customer payments' || msgLower === 'check payments')) {
        try {
            const count = await new Promise((resolve) => {
                db.db.get(
                    `SELECT COUNT(*) as count FROM customer_payments`,
                    [],
                    (err, row) => {
                        if (err) resolve(0);
                        else resolve(row?.count || 0);
                    }
                );
            });
            
            const payments = await new Promise((resolve) => {
                db.db.all(
                    `SELECT * FROM customer_payments ORDER BY payment_date DESC LIMIT 10`,
                    [],
                    (err, rows) => {
                        if (err) resolve([]);
                        else resolve(rows || []);
                    }
                );
            });
            
            let reply = `💰 *Customer Payments*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
            reply += `📊 Total: ${count} payments\n\n`;
            
            if (payments.length === 0) {
                reply += `❌ No payments found.\n\n`;
                reply += `📝 To import: "import customer payments"`;
            } else {
                let totalAmount = 0;
                reply += `📋 *Recent Payments:*\n`;
                payments.forEach((p, i) => {
                    const amount = parseFloat(p.amount) || 0;
                    totalAmount += amount;
                    reply += `${i + 1}. ₹${amount.toFixed(2)} - ${p.customer_phone || 'N/A'}\n`;
                    reply += `   📋 ${p.receipt_no || 'N/A'}\n`;
                    reply += `   💳 ${p.payment_mode || 'Cash'}\n\n`;
                });
                reply += `━━━━━━━━━━━━━━━━━━━━\n`;
                reply += `💰 Total: ₹${totalAmount.toFixed(2)}`;
            }
            
            await sendWhatsAppMessage(from, reply);
            return;
        } catch (error) {
            await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
            return;
        }
    }

    // 💰 Import customer payments only
    if (isAdmin(from) && msgLower === 'import customer payments') {
        try {
            await sendWhatsAppMessage(from, '🔄 Importing customer payments...');
            
            const data = fs.readFileSync(JSON_STORAGE.fullBackup, 'utf8');
            const backup = JSON.parse(data);
            
            let payments = [];
            try {
                payments = JSON.parse(backup.customerPayments || '[]');
            } catch (e) {
                payments = backup.customerPayments || [];
            }
            
            if (payments.length === 0) {
                await sendWhatsAppMessage(from, '❌ No customer payments found in backup.');
                return;
            }
            
            await sendWhatsAppMessage(from, `📊 Found ${payments.length} payments. Importing...`);
            const result = await importCustomerPaymentsArray(payments);
            
            await sendWhatsAppMessage(from,
                `✅ *Customer Payments Imported!*\n\n` +
                `💰 ${result} payments imported\n` +
                `📋 Check with: "customer payments"`
            );
            return;
        } catch (error) {
            await sendWhatsAppMessage(from, `❌ Import failed: ${error.message}`);
            return;
        }
    }

    // 💰 Import supplier payments only
    if (isAdmin(from) && msgLower === 'import supplier payments') {
        try {
            await sendWhatsAppMessage(from, '🔄 Importing supplier payments...');
            
            const data = fs.readFileSync(JSON_STORAGE.fullBackup, 'utf8');
            const backup = JSON.parse(data);
            
            let payments = [];
            try {
                payments = JSON.parse(backup.supplierPayments || '[]');
            } catch (e) {
                payments = backup.supplierPayments || [];
            }
            
            if (payments.length === 0) {
                await sendWhatsAppMessage(from, '❌ No supplier payments found in backup.');
                return;
            }
            
            await sendWhatsAppMessage(from, `📊 Found ${payments.length} payments. Importing...`);
            const result = await importSupplierPaymentsArray(payments);
            
            await sendWhatsAppMessage(from,
                `✅ *Supplier Payments Imported!*\n\n` +
                `💰 ${result} payments imported\n` +
                `📋 Check with: "supplier payments"`
            );
            return;
        } catch (error) {
            await sendWhatsAppMessage(from, `❌ Import failed: ${error.message}`);
            return;
        }
    }
       // ============================================================
// 🔧 FIX: Add ALL Missing Columns to Database
// ============================================================

if (isAdmin(from) && msgLower === 'fix columns') {
    try {
        await sendWhatsAppMessage(from, '🔄 Adding all missing columns to database...');
        
        const results = [];
        
        // ALL columns needed for customers table
        const customerColumns = [
            { name: 'pincode', type: 'TEXT' },
            { name: 'total_spent', type: 'REAL DEFAULT 0' },
            { name: 'total_orders', type: 'INTEGER DEFAULT 0' },
            { name: 'last_order_at', type: 'TEXT' },
            { name: 'credit_limit', type: 'REAL DEFAULT 0' },
            { name: 'outstanding', type: 'REAL DEFAULT 0' },
            { name: 'company_name', type: 'TEXT' },
            { name: 'city', type: 'TEXT' },
            { name: 'state', type: 'TEXT' },
            { name: 'gstin', type: 'TEXT' },
            { name: 'customer_type', type: 'TEXT' },
            { name: 'registered_at', type: 'TEXT' },
            { name: 'updated_at', type: 'TEXT' },
            { name: 'address', type: 'TEXT' }
        ];
        
        for (const col of customerColumns) {
            try {
                await new Promise((resolve, reject) => {
                    db.db.run(`ALTER TABLE customers ADD COLUMN ${col.name} ${col.type}`, (err) => {
                        if (err && !err.message.includes('duplicate column name')) {
                            reject(err);
                        } else {
                            resolve();
                        }
                    });
                });
                results.push(`✅ Added customer.${col.name}`);
            } catch (error) {
                if (error.message && error.message.includes('duplicate column name')) {
                    results.push(`⚠️ customer.${col.name} already exists`);
                } else {
                    results.push(`⚠️ customer.${col.name}: ${error.message}`);
                }
            }
        }
        
       // ALL columns needed for suppliers table
const supplierColumns = [
    { name: 'city', type: 'TEXT' },
    { name: 'state', type: 'TEXT' },
    { name: 'pincode', type: 'TEXT' },
    { name: 'outstanding', type: 'REAL DEFAULT 0' },
    { name: 'credit_limit', type: 'REAL DEFAULT 0' },
    { name: 'rating', type: 'REAL DEFAULT 0' },
    { name: 'updated_at', type: 'TEXT' },
    { name: 'contact_person', type: 'TEXT' },
    { name: 'contact_person_phone', type: 'TEXT' }
];
        
        for (const col of supplierColumns) {
            try {
                await new Promise((resolve, reject) => {
                    db.db.run(`ALTER TABLE suppliers ADD COLUMN ${col.name} ${col.type}`, (err) => {
                        if (err && !err.message.includes('duplicate column name')) {
                            reject(err);
                        } else {
                            resolve();
                        }
                    });
                });
                results.push(`✅ Added supplier.${col.name}`);
            } catch (error) {
                if (error.message && error.message.includes('duplicate column name')) {
                    results.push(`⚠️ supplier.${col.name} already exists`);
                } else {
                    results.push(`⚠️ supplier.${col.name}: ${error.message}`);
                }
            }
        }
        
        let reply = `🔧 *Column Fix Results*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        reply += results.join('\n');
        reply += `\n\n✅ Column fix complete!\n📝 Run "import backup" to import data.`;
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}
// ============================================================
// 📁 FILE WATCHER COMMANDS - ADD AFTER BRAND SUMMARY
// ============================================================

// 📊 File watcher status
if (msgLower === 'watcher status' || msgLower === 'file watcher') {
    const status = fileWatcher.getStatus ? fileWatcher.getStatus() : {};
    
    let reply = `🔍 *File Watcher Status*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
    reply += `🔄 Status: ${status.isWatching ? '✅ Active' : '❌ Stopped'}\n`;
    reply += `📁 Watching: ${status.rootDir || 'N/A'}\n`;
    reply += `⏱️ Scan Interval: ${status.config?.scanInterval / 1000 || 5}s\n`;
    reply += `📦 Processed: ${status.processedFiles || 0} files\n`;
    reply += `⏳ Processing: ${status.processingFiles || 0} files\n`;
    reply += `📥 Pending: ${status.pendingFiles || 0} files\n\n`;
    
    if (status.importHistory && status.importHistory.length > 0) {
        reply += `📋 *Recent Imports:*\n`;
        status.importHistory.slice(-5).forEach(item => {
            const statusIcon = item.success ? '✅' : '❌';
            reply += `   ${statusIcon} ${item.file}\n`;
            if (item.success) {
                reply += `      📦 ${item.rows} rows\n`;
            }
            reply += `      🕐 ${new Date(item.timestamp).toLocaleTimeString()}\n`;
        });
    }
    
    await sendWhatsAppMessage(from, reply);
    return;
}

// 📥 Force scan
if (msgLower === 'scan files' || msgLower === 'scan now') {
    await sendWhatsAppMessage(from, '🔍 Scanning for new files...');
    
    if (fileWatcher.scanDirectory) {
        fileWatcher.scanDirectory();
    }
    
    const status = fileWatcher.getStatus ? fileWatcher.getStatus() : {};
    await sendWhatsAppMessage(from,
        `✅ *Scan Complete!*\n\n` +
        `📦 Processed: ${status.processedFiles || 0} files\n` +
        `⏳ Processing: ${status.processingFiles || 0} files\n` +
        `📥 Pending: ${status.pendingFiles || 0} files\n\n` +
        `📋 "Watcher status" for details`
    );
    return;
}

// 📄 List processed files
if (msgLower === 'processed files' || msgLower === 'imported files') {
    const files = fileWatcher.getProcessedFiles ? fileWatcher.getProcessedFiles() : [];
    
    if (files.length === 0) {
        await sendWhatsAppMessage(from, '📋 No files have been processed yet.');
        return;
    }
    
    let reply = `📄 *Processed Files*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
    files.slice(-20).forEach((file, index) => {
        reply += `${index + 1}. ${file.filename}\n`;
        reply += `   🕐 ${file.timestamp ? new Date(file.timestamp).toLocaleString() : 'Unknown'}\n\n`;
    });
    
    reply += `📊 Total: ${files.length} files`;
    await sendWhatsAppMessage(from, reply);
    return;
}

// ⏹️ Stop watcher
if (msgLower === 'stop watcher') {
    if (fileWatcher.stopWatching) {
        fileWatcher.stopWatching();
    }
    await sendWhatsAppMessage(from, '🛑 File watcher stopped.');
    return;
}

// ▶️ Start watcher
if (msgLower === 'start watcher') {
    if (fileWatcher.startWatching) {
        fileWatcher.startWatching();
    }
    await sendWhatsAppMessage(from, '▶️ File watcher started.');
    return;
}

// 🔄 Reset watcher
if (msgLower === 'reset watcher') {
    if (fileWatcher.reset) {
        fileWatcher.reset();
    }
    if (fileWatcher.startWatching) {
        fileWatcher.startWatching();
    }
    await sendWhatsAppMessage(from, '🔄 File watcher reset and restarted.');
    return;
            }
        // ============================================================
// 📁 JSON IMPORT COMMANDS
// ============================================================

// 1️⃣ IMPORT FULL BACKUP
if (isAdmin(from) && (msgLower === 'import backup' || msgLower === 'import all')) {
    try {
        await sendWhatsAppMessage(from, '🔄 Starting full backup import... This may take a few minutes.');
        
        const result = await importFullBackup();
        
        if (result.success) {
            let reply = `✅ *Full Backup Import Complete!*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
            reply += `👤 Customers: ${result.results.customers}\n`;
            reply += `🏢 Suppliers: ${result.results.suppliers}\n`;
            reply += `📦 Products: ${result.results.products}\n`;
            reply += `📄 Invoices: ${result.results.invoices}\n`;
            reply += `📥 Purchase Invoices: ${result.results.purchaseInvoices}\n`;
            reply += `💰 Customer Payments: ${result.results.customerPayments}\n`;
            reply += `💰 Supplier Payments: ${result.results.supplierPayments}\n`;
            reply += `👥 Users: ${result.results.users}\n\n`;
            reply += `✅ All data imported successfully!`;
            
            await sendWhatsAppMessage(from, reply);
        } else {
            await sendWhatsAppMessage(from, `❌ Import failed: ${result.error || result.message}`);
        }
        return;
    } catch (error) {
        await sendWhatsAppMessage(from, `❌ Import failed: ${error.message}`);
        return;
    }
}

// 2️⃣ IMPORT CUSTOMERS ONLY
if (isAdmin(from) && msgLower === 'import customers') {
    try {
        await sendWhatsAppMessage(from, '🔄 Importing customers...');
        
        const data = fs.readFileSync(JSON_STORAGE.fullBackup, 'utf8');
        const backup = JSON.parse(data);
        const customers = JSON.parse(backup.customers || '[]');
        
        const result = await importCustomersArray(customers);
        
        await sendWhatsAppMessage(from,
            `✅ *Customers Imported!*\n\n` +
            `👤 ${result} customers imported/updated\n` +
            `🕐 ${new Date().toLocaleString()}`
        );
        return;
    } catch (error) {
        await sendWhatsAppMessage(from, `❌ Import failed: ${error.message}`);
        return;
    }
}

// 3️⃣ IMPORT SUPPLIERS ONLY
if (isAdmin(from) && msgLower === 'import suppliers') {
    try {
        await sendWhatsAppMessage(from, '🔄 Importing suppliers...');
        
        const data = fs.readFileSync(JSON_STORAGE.fullBackup, 'utf8');
        const backup = JSON.parse(data);
        const suppliers = JSON.parse(backup.suppliers || '[]');
        
        const result = await importSuppliersArray(suppliers);
        
        await sendWhatsAppMessage(from,
            `✅ *Suppliers Imported!*\n\n` +
            `🏢 ${result} suppliers imported/updated\n` +
            `🕐 ${new Date().toLocaleString()}`
        );
        return;
    } catch (error) {
        await sendWhatsAppMessage(from, `❌ Import failed: ${error.message}`);
        return;
    }
}

// 4️⃣ IMPORT PRODUCTS ONLY
if (isAdmin(from) && msgLower === 'import products') {
    try {
        await sendWhatsAppMessage(from, '🔄 Importing products...');
        
        const data = fs.readFileSync(JSON_STORAGE.fullBackup, 'utf8');
        const backup = JSON.parse(data);
        const products = JSON.parse(backup.products || '[]');
        
        const result = await importProductsArray(products);
        
        await sendWhatsAppMessage(from,
            `✅ *Products Imported!*\n\n` +
            `📦 ${result} products imported/updated\n` +
            `🕐 ${new Date().toLocaleString()}`
        );
        return;
    } catch (error) {
        await sendWhatsAppMessage(from, `❌ Import failed: ${error.message}`);
        return;
    }
}

// 5️⃣ EXPORT DATA TO JSON
if (isAdmin(from) && msgLower === 'export all') {
    try {
        await sendWhatsAppMessage(from, '🔄 Exporting all data to JSON...');
        
        const exports = {};
        
        // Export Customers from 'customers' table
        const customers = await new Promise((resolve) => {
            db.db.all(`SELECT * FROM customers`, [], (err, rows) => {
                if (err) {
                    console.error('❌ Export customers error:', err.message);
                    resolve([]);
                } else {
                    resolve(rows || []);
                }
            });
        });
        exports.customers = customers;
        fs.writeFileSync(JSON_STORAGE.customers, JSON.stringify(customers, null, 2));
        console.log(`👤 Exported ${customers.length} customers`);
        
        // Export Suppliers from 'suppliers' table
        const suppliers = await new Promise((resolve) => {
            db.db.all(`SELECT * FROM suppliers`, [], (err, rows) => {
                if (err) {
                    console.error('❌ Export suppliers error:', err.message);
                    resolve([]);
                } else {
                    resolve(rows || []);
                }
            });
        });
        exports.suppliers = suppliers;
        fs.writeFileSync(JSON_STORAGE.suppliers, JSON.stringify(suppliers, null, 2));
        console.log(`🏢 Exported ${suppliers.length} suppliers`);
        
        // Export Products
        const products = await new Promise((resolve) => {
            db.db.all(`SELECT * FROM products`, [], (err, rows) => {
                if (err) {
                    console.error('❌ Export products error:', err.message);
                    resolve([]);
                } else {
                    resolve(rows || []);
                }
            });
        });
        exports.products = products;
        fs.writeFileSync(JSON_STORAGE.products, JSON.stringify(products, null, 2));
        console.log(`📦 Exported ${products.length} products`);
        
        await sendWhatsAppMessage(from,
            `✅ *Data Exported!*\n\n` +
            `📁 Location: /data/\n` +
            `👤 Customers: ${customers.length}\n` +
            `🏢 Suppliers: ${suppliers.length}\n` +
            `📦 Products: ${products.length}\n\n` +
            `💡 Files saved to data directory.`
        );
        return;
    } catch (error) {
        console.error('❌ Export error:', error.message);
        await sendWhatsAppMessage(from, `❌ Export failed: ${error.message}`);
        return;
    }
}
// 6️⃣ CHECK IMPORT STATUS - FIXED
if (isAdmin(from) && (msgLower === 'import status' || msgLower === 'data status')) {
    try {
        const stats = await db.getStats();
        
        // Check customers table (not customer_master)
        const customerCount = await new Promise((resolve) => {
            db.db.get(`SELECT COUNT(*) as count FROM customers`, [], (err, row) => {
                if (err) {
                    console.error('❌ Customers count error:', err.message);
                    resolve(0);
                } else {
                    resolve(row?.count || 0);
                }
            });
        });
        
        // Check suppliers table (not supplier_master)
        const supplierCount = await new Promise((resolve) => {
            db.db.get(`SELECT COUNT(*) as count FROM suppliers`, [], (err, row) => {
                if (err) {
                    console.error('❌ Suppliers count error:', err.message);
                    resolve(0);
                } else {
                    resolve(row?.count || 0);
                }
            });
        });
        
        // Check sales_invoices table
        const invoiceCount = await new Promise((resolve) => {
            db.db.get(`SELECT COUNT(*) as count FROM sales_invoices`, [], (err, row) => {
                if (err) {
                    console.error('❌ Invoices count error:', err.message);
                    resolve(0);
                } else {
                    resolve(row?.count || 0);
                }
            });
        });
        
        // Check purchase_invoices table
        const purchaseCount = await new Promise((resolve) => {
            db.db.get(`SELECT COUNT(*) as count FROM purchase_invoices`, [], (err, row) => {
                if (err) {
                    console.error('❌ Purchase invoices count error:', err.message);
                    resolve(0);
                } else {
                    resolve(row?.count || 0);
                }
            });
        });
        
        // Check customer_payments table
        const paymentCount = await new Promise((resolve) => {
            db.db.get(`SELECT COUNT(*) as count FROM customer_payments`, [], (err, row) => {
                if (err) {
                    console.error('❌ Payments count error:', err.message);
                    resolve(0);
                } else {
                    resolve(row?.count || 0);
                }
            });
        });
        
        // Check supplier_payments table
        const supplierPaymentCount = await new Promise((resolve) => {
            db.db.get(`SELECT COUNT(*) as count FROM supplier_payments`, [], (err, row) => {
                if (err) {
                    console.error('❌ Supplier payments count error:', err.message);
                    resolve(0);
                } else {
                    resolve(row?.count || 0);
                }
            });
        });
        
        // Check if backup file exists
        const backupExists = fs.existsSync(JSON_STORAGE.fullBackup);
        const backupSize = backupExists ? (fs.statSync(JSON_STORAGE.fullBackup).size / 1024).toFixed(1) : 0;
        
        await sendWhatsAppMessage(from,
            `📊 *Import Status*\n━━━━━━━━━━━━━━━━━━━━\n\n` +
            `📦 Products: ${stats.total_products || 0}\n` +
            `👤 Customers: ${customerCount}\n` +
            `🏢 Suppliers: ${supplierCount}\n` +
            `📄 Sales Invoices: ${invoiceCount}\n` +
            `📥 Purchase Invoices: ${purchaseCount}\n` +
            `💰 Customer Payments: ${paymentCount}\n` +
            `💰 Supplier Payments: ${supplierPaymentCount}\n` +
            `📁 Backup File: ${backupExists ? '✅ Yes' : '❌ No'} (${backupSize}KB)\n` +
            `📁 Data Dir: ${dataDir}\n\n` +
            `📝 Commands:\n` +
            `   "import backup" - Full import\n` +
            `   "import customers" - Customers only\n` +
            `   "import suppliers" - Suppliers only\n` +
            `   "import products" - Products only\n` +
            `   "debug customers" - Debug customer data\n` +
            `   "export all" - Export to JSON`
        );
        return;
    } catch (error) {
        console.error('❌ Import status error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}
        // ============================================================
// 👤 CUSTOMER DETAILS COMMAND (Admin Only)
// ============================================================

if (isAdmin(from) && msgLower.startsWith('customer details')) {
    try {
        const phone = cleaned.replace(/customer details/i, '').trim();
        if (!phone) {
            await sendWhatsAppMessage(from, '📝 Format: "Customer details 9876543210"');
            return;
        }
        
        console.log(`🔍 Looking for customer: ${phone}`);
        const customer = await getCustomerByPhone(phone);
        
        if (!customer) {
            await sendWhatsAppMessage(from, `❌ No customer found with phone: ${phone}`);
            return;
        }
        
        const stats = await getCustomerStats(phone);
        const orders = await getCustomerOrderHistory(phone, 5);
        
        let reply = `👤 *Customer Profile*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        reply += `👤 Name: ${customer.name || 'N/A'}\n`;
        reply += `📞 Phone: ${customer.phone}\n`;
        reply += `📧 Email: ${customer.email || 'N/A'}\n`;
        reply += `🏢 Company: ${customer.company_name || customer.business || 'N/A'}\n`;
        reply += `📍 Address: ${customer.address || 'N/A'}\n`;
        reply += `🏙️ City: ${customer.city || customer.district || 'N/A'}\n`;
        reply += `📌 Pincode: ${customer.pincode || 'N/A'}\n`;
        reply += `📋 Type: ${customer.customer_type || customer.type || 'retail'}\n`;
        reply += `📊 Status: ${customer.status || 'Active'}\n\n`;
        reply += `📊 *Order Statistics*\n`;
        reply += `📦 Total Orders: ${stats.total_orders || 0}\n`;
        reply += `💰 Total Spent: ₹${(stats.total_spent || 0).toFixed(2)}\n`;
        reply += `💳 Avg Order: ₹${(stats.avg_order_value || 0).toFixed(2)}\n`;
        reply += `📅 Last Order: ${stats.last_order_date ? new Date(stats.last_order_date).toLocaleDateString() : 'Never'}\n`;
        
        if (orders && orders.length > 0) {
            reply += `\n📋 *Recent Orders:*\n`;
            orders.slice(0, 3).forEach((order, i) => {
                reply += `${i + 1}. ${order.order_id || order.id} - ₹${(order.total_amount || order.total || 0).toFixed(2)} (${order.order_status || order.status || 'N/A'})\n`;
            });
        }
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        console.error('❌ Customer details error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}

// ============================================================
// 📋 LIST CUSTOMERS COMMAND (Admin Only)
// ============================================================

if (isAdmin(from) && (msgLower === 'list customers' || msgLower === 'customers list')) {
    try {
        const customers = await getAllCustomers(20);
        
        if (customers.length === 0) {
            await sendWhatsAppMessage(from, '📋 No customers found.');
            return;
        }
        
        let reply = `👥 *Customer List (${customers.length})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        customers.forEach((c, i) => {
            reply += `${i + 1}. ${c.name || 'Unknown'} (${c.phone})\n`;
            reply += `   📍 ${c.city || 'N/A'} | 📌 ${c.pincode || 'N/A'}\n`;
            reply += `   📊 ${c.status || 'Active'} | 📦 ${c.total_orders || 0} orders\n\n`;
        });
        
        reply += `📝 To see details: "Customer details [phone]"`;
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        console.error('❌ List customers error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}

// ============================================================
// 📋 LIST SUPPLIERS COMMAND (Admin Only)
// ============================================================

if (isAdmin(from) && (msgLower === 'list suppliers' || msgLower === 'suppliers list')) {
    try {
        const suppliers = await getAllSuppliers();
        
        if (suppliers.length === 0) {
            await sendWhatsAppMessage(from, '📋 No suppliers found.');
            return;
        }
        
        let reply = `🏢 *Supplier List (${suppliers.length})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        suppliers.forEach((s, i) => {
            reply += `${i + 1}. ${s.name || 'Unknown'} (${s.phone})\n`;
            reply += `   📍 ${s.address || 'N/A'}\n`;
            reply += `   📊 ${s.status || 'Active'}\n\n`;
        });
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        console.error('❌ List suppliers error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}
        // ============================================================
// 📋 LIST CUSTOMER PAYMENTS COMMAND (Admin Only)
// ============================================================

if (isAdmin(from) && (msgLower === 'customer payments' || msgLower === 'payments list')) {
    try {
        const payments = await new Promise((resolve) => {
            db.db.all(
                `SELECT * FROM customer_payments ORDER BY payment_date DESC LIMIT 20`,
                [],
                (err, rows) => {
                    if (err) {
                        console.error('❌ Error fetching payments:', err.message);
                        resolve([]);
                    } else {
                        resolve(rows || []);
                    }
                }
            );
        });
        
        if (payments.length === 0) {
            await sendWhatsAppMessage(from, '📋 No customer payments found.');
            return;
        }
        
        let reply = `💰 *Customer Payments (${payments.length})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        payments.forEach((p, i) => {
            reply += `${i + 1}. ₹${(p.amount || 0).toFixed(2)} - ${p.customer_phone || 'N/A'}\n`;
            reply += `   📋 ${p.receipt_no || 'N/A'}\n`;
            reply += `   💳 ${p.payment_mode || 'Cash'}\n`;
            reply += `   🕐 ${p.payment_date ? new Date(p.payment_date).toLocaleDateString() : 'N/A'}\n\n`;
        });
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        console.error('❌ Customer payments error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}

// ============================================================
// 📋 LIST SUPPLIER PAYMENTS COMMAND (Admin Only)
// ============================================================

if (isAdmin(from) && (msgLower === 'supplier payments' || msgLower === 'payments to suppliers')) {
    try {
        const payments = await new Promise((resolve) => {
            db.db.all(
                `SELECT * FROM supplier_payments ORDER BY payment_date DESC LIMIT 20`,
                [],
                (err, rows) => {
                    if (err) {
                        console.error('❌ Error fetching supplier payments:', err.message);
                        resolve([]);
                    } else {
                        resolve(rows || []);
                    }
                }
            );
        });
        
        if (payments.length === 0) {
            await sendWhatsAppMessage(from, '📋 No supplier payments found.');
            return;
        }
        
        let reply = `💰 *Supplier Payments (${payments.length})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        payments.forEach((p, i) => {
            reply += `${i + 1}. ₹${(p.amount || 0).toFixed(2)} - ${p.supplier_name || 'N/A'}\n`;
            reply += `   📋 ${p.payment_id || 'N/A'}\n`;
            reply += `   📝 ${p.payment_reference || 'N/A'}\n`;
            reply += `   🕐 ${p.payment_date ? new Date(p.payment_date).toLocaleDateString() : 'N/A'}\n\n`;
        });
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        console.error('❌ Supplier payments error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}

// ============================================================
// 📋 LIST INVOICES COMMAND (Admin Only)
// ============================================================

if (isAdmin(from) && (msgLower === 'list invoices' || msgLower === 'invoices list')) {
    try {
        const invoices = await new Promise((resolve) => {
            db.db.all(
                `SELECT * FROM sales_invoices ORDER BY invoice_date DESC LIMIT 20`,
                [],
                (err, rows) => {
                    if (err) {
                        console.error('❌ Error fetching invoices:', err.message);
                        resolve([]);
                    } else {
                        resolve(rows || []);
                    }
                }
            );
        });
        
        if (invoices.length === 0) {
            await sendWhatsAppMessage(from, '📋 No invoices found.');
            return;
        }
        
        let reply = `📄 *Invoices (${invoices.length})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        invoices.forEach((inv, i) => {
            reply += `${i + 1}. ${inv.invoice_no || 'N/A'}\n`;
            reply += `   👤 ${inv.customer_name || 'N/A'}\n`;
            reply += `   💰 ₹${(inv.grand_total || 0).toFixed(2)}\n`;
            reply += `   📊 ${inv.status || 'Pending'}\n`;
            reply += `   🕐 ${inv.invoice_date ? new Date(inv.invoice_date).toLocaleDateString() : 'N/A'}\n\n`;
        });
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        console.error('❌ List invoices error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}

// ============================================================
// 📋 LIST PURCHASE INVOICES COMMAND (Admin Only)
// ============================================================

if (isAdmin(from) && (msgLower === 'purchase invoices' || msgLower === 'list purchase invoices')) {
    try {
        const invoices = await new Promise((resolve) => {
            db.db.all(
                `SELECT * FROM purchase_invoices ORDER BY invoice_date DESC LIMIT 20`,
                [],
                (err, rows) => {
                    if (err) {
                        console.error('❌ Error fetching purchase invoices:', err.message);
                        resolve([]);
                    } else {
                        resolve(rows || []);
                    }
                }
            );
        });
        
        if (invoices.length === 0) {
            await sendWhatsAppMessage(from, '📋 No purchase invoices found.');
            return;
        }
        
        let reply = `📥 *Purchase Invoices (${invoices.length})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        invoices.forEach((inv, i) => {
            reply += `${i + 1}. ${inv.invoice_no || 'N/A'}\n`;
            reply += `   🏢 ${inv.supplier_name || 'N/A'}\n`;
            reply += `   💰 ₹${(inv.total_amount || 0).toFixed(2)}\n`;
            reply += `   📊 ${inv.payment_status || 'Pending'}\n`;
            reply += `   🕐 ${inv.invoice_date ? new Date(inv.invoice_date).toLocaleDateString() : 'N/A'}\n\n`;
        });
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        console.error('❌ List purchase invoices error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}

// ============================================================
// 📋 LIST DELETED INVOICES COMMAND (Admin Only)
// ============================================================

if (isAdmin(from) && (msgLower === 'deleted invoices' || msgLower === 'list deleted invoices')) {
    try {
        const deleted = await new Promise((resolve) => {
            db.db.all(
                `SELECT * FROM deleted_invoice_numbers ORDER BY deleted_at DESC LIMIT 20`,
                [],
                (err, rows) => {
                    if (err) {
                        console.error('❌ Error fetching deleted invoices:', err.message);
                        resolve([]);
                    } else {
                        resolve(rows || []);
                    }
                }
            );
        });
        
        if (deleted.length === 0) {
            await sendWhatsAppMessage(from, '📋 No deleted invoices found.');
            return;
        }
        
        let reply = `🗑️ *Deleted Invoices (${deleted.length})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        deleted.forEach((d, i) => {
            reply += `${i + 1}. ${d.invoice_type || 'N/A'} - ${d.invoice_number || 'N/A'}\n`;
            reply += `   📅 ${d.fin_year || 'N/A'}\n`;
            reply += `   🕐 ${d.deleted_at ? new Date(d.deleted_at).toLocaleDateString() : 'N/A'}\n\n`;
        });
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        console.error('❌ List deleted invoices error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}

// ============================================================
// 📋 LIST USER PAYMENTS COMMAND (Admin Only)
// ============================================================

if (isAdmin(from) && (msgLower === 'all payments' || msgLower === 'payments summary')) {
    try {
        // Get customer payments
        const customerPayments = await new Promise((resolve) => {
            db.db.all(
                `SELECT COUNT(*) as count, SUM(amount) as total FROM customer_payments`,
                [],
                (err, rows) => resolve(rows[0] || { count: 0, total: 0 })
            );
        });
        
        // Get supplier payments
        const supplierPayments = await new Promise((resolve) => {
            db.db.all(
                `SELECT COUNT(*) as count, SUM(amount) as total FROM supplier_payments`,
                [],
                (err, rows) => resolve(rows[0] || { count: 0, total: 0 })
            );
        });
        
        let reply = `💰 *Payments Summary*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        reply += `👤 *Customer Payments*\n`;
        reply += `   📦 Count: ${customerPayments.count || 0}\n`;
        reply += `   💰 Total: ₹${(customerPayments.total || 0).toFixed(2)}\n\n`;
        reply += `🏢 *Supplier Payments*\n`;
        reply += `   📦 Count: ${supplierPayments.count || 0}\n`;
        reply += `   💰 Total: ₹${(supplierPayments.total || 0).toFixed(2)}\n\n`;
        reply += `📝 Commands:\n`;
        reply += `   "customer payments" - View customer payments\n`;
        reply += `   "supplier payments" - View supplier payments\n`;
        reply += `   "list invoices" - View sales invoices\n`;
        reply += `   "purchase invoices" - View purchase invoices\n`;
        reply += `   "deleted invoices" - View deleted invoices`;
        
        await sendWhatsAppMessage(from, reply);
        return;
    } catch (error) {
        console.error('❌ Payments summary error:', error.message);
        await sendWhatsAppMessage(from, `❌ Error: ${error.message}`);
        return;
    }
}
                // ============================================================
        // 🆕 SUPPLIER COMMANDS
        // ============================================================
        
        const supplierInfo = await db.db.get(
            `SELECT sa.*, s.id as supplier_id, s.name as supplier_name, s.phone
             FROM supplier_access sa
             JOIN suppliers s ON sa.supplier_id = s.id
             WHERE sa.phone = ? AND sa.status = 'active'`,
            [from]
        );
        
        if (supplierInfo) {
            console.log(`🏢 SUPPLIER DETECTED: ${supplierInfo.supplier_name}`);
            
                        const acceptMatch = text.match(/^accept\s+([A-Z0-9-]+)/i);
            if (acceptMatch) {
                const orderId = acceptMatch[1];
                await db.db.run(
                    `UPDATE supplier_order_notifications SET status = 'accepted', response_received = CURRENT_TIMESTAMP
                     WHERE order_id = ? AND supplier_id = ?`,
                    [orderId, supplierInfo.supplier_id]
                );
                
                const status = await getOrderStatusSummary(orderId);
                
                await sendWhatsAppMessage(from,
                    `✅ *Order Accepted!*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Order: ${orderId}\n📊 ${status.accepted}/${status.total_suppliers} suppliers accepted\n📞 Call: ${CONFIG.businessPhone}`
                );
                
                await notifyAllParties(orderId, 'supplier_accepted', {
                    supplier_name: supplierInfo.supplier_name,
                    trigger_phone: from,
                    accepted_count: status.accepted,
                    total_suppliers: status.total_suppliers
                });
                
                if (status.isComplete) {
                    await notifyAllParties(orderId, 'all_suppliers_accepted', {
                        total_suppliers: status.total_suppliers
                    });
                }
                return;
            }
            
            const rejectMatch = text.match(/^reject\s+([A-Z0-9-]+)(?:\s+(.+))?/i);
            if (rejectMatch) {
                const orderId = rejectMatch[1];
                const reason = rejectMatch[2] || 'No reason provided';
                await db.db.run(
                    `UPDATE supplier_order_notifications SET status = 'rejected', response_received = CURRENT_TIMESTAMP
                     WHERE order_id = ? AND supplier_id = ?`,
                    [orderId, supplierInfo.supplier_id]
                );
                await sendWhatsAppMessage(from,
                    `❌ *Order Rejected*\n━━━━━━━━━━━━━━━━━━━━\n\n💡 Reason: ${reason}\n📞 Call: ${CONFIG.businessPhone}`
                );
                return;
            }
            
            if (msgLower === 'my orders' || msgLower === 'pending orders') {
                const orders = await db.db.all(
                    `SELECT son.*, o.phone as customer_phone, o.total
                     FROM supplier_order_notifications son
                     JOIN orders o ON son.order_id = o.order_id
                     WHERE son.supplier_id = ? AND son.status IN ('pending', 'sent')
                     ORDER BY son.notification_sent DESC`,
                    [supplierInfo.supplier_id]
                );
                if (orders.length === 0) { await sendWhatsAppMessage(from, '📋 *No pending orders.*'); return; }
                let reply = `📋 *My Pending Orders (${orders.length})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
                orders.forEach((n, i) => {
                    reply += `${i + 1}. 📦 *${n.order_id}*\n   📦 ${n.product_part} x${n.quantity}\n   👤 Customer: ${n.customer_phone}\n\n`;
                });
                reply += `📝 *Accept:* "Accept [order_id]"\n📝 *Reject:* "Reject [order_id]"\n📞 Call: ${CONFIG.businessPhone}`;
                await sendWhatsAppMessage(from, reply);
                return;
            }
            
            if (msgLower === 'supplier help') {
                await sendWhatsAppMessage(from,
                    `📋 *Supplier Commands*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 *Order Management:*\n   "Accept ORD-123456" - Accept order\n   "Reject ORD-123456" - Reject order\n   "My Orders" - View pending orders\n\n📤 *Stock Management:*\n   "Upload Stock" - Upload Excel file\n\n📞 Call: ${CONFIG.businessPhone}`
                );
                return;
            }
        }
        
        // ============================================================
        // 🆕 DELIVERY BOY COMMANDS
        // ============================================================
        
        const deliveryBoy = await db.db.get(
            `SELECT * FROM delivery_boys WHERE phone = ? AND status = 'active'`,
            [from]
        );
        
        if (deliveryBoy) {
            console.log(`🚚 DELIVERY BOY DETECTED: ${deliveryBoy.name}`);
            
            const acceptDelMatch = text.match(/^accept\s+([A-Z0-9-]+)/i);
            if (acceptDelMatch) {
                const deliveryId = acceptDelMatch[1];
                await db.db.run(
                    `UPDATE deliveries SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP
                     WHERE delivery_id = ? AND delivery_boy_phone = ?`,
                    [deliveryId, from]
                );
                await sendWhatsAppMessage(from,
                    `✅ *Delivery Accepted!*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Delivery: ${deliveryId}\n📞 Call: ${CONFIG.businessPhone}`
                );
                return;
            }
            
            const pickedMatch = text.match(/^picked\s+up\s+([A-Z0-9-]+)/i);
            if (pickedMatch) {
                const deliveryId = pickedMatch[1];
                await db.db.run(
                    `UPDATE deliveries SET status = 'picked_up', picked_up_at = CURRENT_TIMESTAMP
                     WHERE delivery_id = ? AND delivery_boy_phone = ?`,
                    [deliveryId, from]
                );
                await sendWhatsAppMessage(from,
                    `✅ *Picked Up!*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Delivery: ${deliveryId}\n📞 Call: ${CONFIG.businessPhone}`
                );
                return;
            }
            
            const otpMatch = text.match(/^otp\s+(\d{6})/i);
            if (otpMatch) {
                const otp = otpMatch[1];
                const delivery = await db.db.get(
                    `SELECT * FROM deliveries WHERE delivery_boy_phone = ? AND otp = ? AND otp_verified = 0`,
                    [from, otp]
                );
                if (delivery) {
                    await db.db.run(
                        `UPDATE deliveries SET otp_verified = 1, otp_verified_by = ?, otp_verified_at = CURRENT_TIMESTAMP
                         WHERE delivery_id = ?`,
                        [from, delivery.delivery_id]
                    );
                    await sendWhatsAppMessage(from, `✅ *OTP Verified!*`);
                } else {
                    await sendWhatsAppMessage(from, `❌ *Invalid OTP*`);
                }
                return;
            }
            
            const deliveredMatch = text.match(/^delivered\s+([A-Z0-9-]+)(?:\s*[-:]\s*(.+))?/i);
            if (deliveredMatch) {
                const deliveryId = deliveredMatch[1];
                const notes = deliveredMatch[2] || 'Delivered successfully';
                const delivery = await db.db.get(
                    `SELECT * FROM deliveries WHERE delivery_id = ? AND delivery_boy_phone = ?`,
                    [deliveryId, from]
                );
                if (delivery && delivery.otp_verified) {
                    await db.db.run(
                        `UPDATE deliveries SET status = 'delivered', delivered_at = CURRENT_TIMESTAMP, feedback = ?
                         WHERE delivery_id = ?`,
                        [notes, deliveryId]
                    );
                    await db.db.run(
                        `UPDATE delivery_boys SET total_deliveries = total_deliveries + 1,
                             successful_deliveries = successful_deliveries + 1
                         WHERE phone = ?`,
                        [from]
                    );
                    await sendWhatsAppMessage(from,
                        `✅ *Delivery Completed!*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 Delivery: ${deliveryId}\n📝 Notes: ${notes}\n📞 Call: ${CONFIG.businessPhone}`
                    );
                } else {
                    await sendWhatsAppMessage(from, `❌ *OTP Not Verified*`);
                }
                return;
            }
            
            if (msgLower === 'my deliveries' || msgLower === 'my orders') {
                const deliveries = await db.db.all(
                    `SELECT * FROM deliveries WHERE delivery_boy_phone = ? 
                     AND status IN ('assigned', 'accepted', 'picked_up', 'out_for_delivery')`,
                    [from]
                );
                if (deliveries.length === 0) { await sendWhatsAppMessage(from, '📋 *No pending deliveries.*'); return; }
                let reply = `📋 *My Deliveries (${deliveries.length})*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
                deliveries.forEach((d, i) => {
                    reply += `${i + 1}. *${d.delivery_id}*\n   👤 ${d.customer_name}\n   📊 ${d.status.replace('_', ' ').toUpperCase()}\n   🔐 OTP: ${d.otp || 'N/A'}\n\n`;
                });
                await sendWhatsAppMessage(from, reply);
                return;
            }
            
            if (msgLower === 'delivery help') {
                await sendWhatsAppMessage(from,
                    `📋 *Delivery Boy Commands*\n━━━━━━━━━━━━━━━━━━━━\n\n📦 *Order Management:*\n   "Accept DEL-123456" - Accept delivery\n   "Picked Up DEL-123456" - Mark as picked\n   "Delivered DEL-123456" - Complete\n\n🔐 *OTP:*\n   "OTP 123456" - Verify OTP\n\n📊 *View:*\n   "My Deliveries" - View pending\n\n📞 Call: ${CONFIG.businessPhone}`
                );
                return;
            }
        }
        // ============================================================
        // 1️⃣ WELCOME / HELP
        // ============================================================
        if (['hi', 'hello', 'help', 'start', 'menu'].includes(msgLower)) {
            await sendWelcomeWithAllBrands(from);
            return;
        }
        // ============================================================
        // 🆕 CUSTOMER: BIRTHDAY & OCCASIONS
        // ============================================================
        
        const setBirthdayMatch = text.match(/^set\s+birthday\s+(\d{1,2})-(\d{1,2})/i);
        if (setBirthdayMatch) {
            const day = setBirthdayMatch[1].padStart(2, '0');
            const month = setBirthdayMatch[2].padStart(2, '0');
            const date = `${day}-${month}`;
            const result = await customerEngagement.addCustomerOccasion(from, 'birthday', date);
            await sendWhatsAppMessage(from,
                result.success ? `🎂 *Birthday Set!*\n\nWe'll wish you on ${date} every year!` : `❌ ${result.message}`
            );
            return;
        }
        
        if (msgLower === 'my occasions') {
            const occasions = await customerEngagement.getCustomerOccasions(from);
            if (occasions.length === 0) {
                await sendWhatsAppMessage(from,
                    `📋 *No Occasions Found*\n\n💡 Set your birthday: "set birthday 15-08"`
                );
                return;
            }
            let reply = `📋 *Your Occasions*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
            occasions.forEach(o => { reply += `📌 ${o.occasion_type.toUpperCase()}: ${o.occasion_date}\n`; });
            await sendWhatsAppMessage(from, reply);
            return;
        }
        
        if (msgLower === 'nearby stores' || msgLower === 'nearby suppliers') {
            const loc = await db.db.get(
                `SELECT * FROM customer_locations WHERE phone = ? ORDER BY updated_at DESC LIMIT 1`,
                [from]
            );
            if (!loc) {
                await sendWhatsAppMessage(from,
                    `📍 *Please share your location first!*\n\nSend your location using the 📍 pin attachment.`
                );
                return;
            }
            const suppliers = await db.db.all(`SELECT name, phone, address FROM suppliers WHERE status = 'active' LIMIT 10`);
            if (suppliers.length === 0) {
                await sendWhatsAppMessage(from, '📋 *No nearby suppliers found.*');
                return;
            }
            let reply = `📍 *Nearby Suppliers*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
            suppliers.forEach((s, i) => {
                reply += `${i + 1}. *${s.name}*\n   📞 ${s.phone}\n\n`;
            });
            await sendWhatsAppMessage(from, reply);
            return;
        }
        
        if (msgLower === 'track order' || msgLower === 'track delivery') {
            const order = await db.db.get(
                `SELECT * FROM orders WHERE phone = ? AND status IN ('pending', 'processing', 'shipped') ORDER BY created_at DESC LIMIT 1`,
                [from]
            );
            if (!order) {
                await sendWhatsAppMessage(from, '📋 *No active orders to track.*');
                return;
            }
            const delivery = await db.db.get(
                `SELECT * FROM deliveries WHERE order_id = ? ORDER BY assigned_at DESC LIMIT 1`,
                [order.order_id]
            );
            if (!delivery) {
                await sendWhatsAppMessage(from,
                    `📦 *Order ${order.order_id}*\n📊 Status: ${order.status.toUpperCase()}\n\n⏳ Waiting for delivery assignment.`
                );
                return;
            }
            let reply = `🚚 *Tracking: ${order.order_id}*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
            reply += `📊 Status: ${delivery.status.replace('_', ' ').toUpperCase()}\n`;
            reply += `👤 Boy: ${delivery.delivery_boy_name}\n`;
            reply += `📞 ${delivery.delivery_boy_phone}\n`;
            if (delivery.otp) reply += `🔐 OTP: ${delivery.otp}\n`;
            await sendWhatsAppMessage(from, reply);
            return;
        }
                // ============================================================
        // 2️⃣ CONFIRM ORDER — Dynamic admin discount / Option B
        // ============================================================
        if (msgLower === 'confirm order' || msgLower === 'confirm') {
            console.log(`🛒 Customer confirming order: ${from}`);

            const cart = await db.getCart(from);
            if (cart && cart.items) {
                const rawItems = JSON.parse(cart.items);

                if (rawItems.length === 0) {
                    await sendWhatsAppMessage(from, '🛒 Your cart is empty. Add items first!');
                    return;
                }

                // Refresh daily distributor stock/source
                const refreshedItems = [];
                const refreshedOutOfStock = [];
                const refreshedNotFound = [];

                for (const it of rawItems) {
                    const stockInfo = await resolvePartStockAndSource(it.part, it.source, it.stock);
                    const updated = { ...it, source: stockInfo.source };
                    if (stockInfo.isOutOfStock) {
                        updated.stock = 0;
                        refreshedOutOfStock.push(it.part);
                    }
                    if (!stockInfo.existsInDistributor) {
                        const prod = await db.getProductExact(it.part);
                        if (!prod) refreshedNotFound.push(it.part);
                    }
                    refreshedItems.push(updated);
                }

                const rawPhone = from;
                const cleanPhone = normalizePhone(from);
                const custRecord = await db.db.get(
                    `SELECT name FROM customers WHERE phone = ? OR phone = ? OR phone = ? OR phone LIKE ?`,
                    [rawPhone, cleanPhone, `+${from}`, `%${cleanPhone}%`]
                );
                const customerName = (custRecord && custRecord.name) ? custRecord.name : 'Guest Customer';
                const orderId = `ORD-${Date.now().toString().slice(-6)}`;

                // OPTION B: only when Admin explicitly set daily default
                                if (autoApprovePricing) {
                    await sendWhatsAppMessage(from, `⏳ Order Confirmed! Auto-generating your invoice...`);
                    await db.saveOrder(orderId, from, refreshedItems, cart.total);
                    await db.clearCart(from);

                    const customerPricing = { ...autoApprovePricing, isAdminCopy: false };
                    const adminPricing = { ...autoApprovePricing, isAdminCopy: true };

                    console.log('📊 Auto-approve generator:', {
                        orderId,
                        customerPricing,
                        adminPricing
                    });

                    const excelCustomer = await generateExcelSummary(
                        orderId, refreshedItems, cart.total,
                        customerName, from,
                        refreshedNotFound, refreshedOutOfStock,
                        customerPricing
                    );
                    const excelAdmin = await generateExcelSummary(
                        orderId, refreshedItems, cart.total,
                        customerName, from,
                        refreshedNotFound, refreshedOutOfStock,
                        adminPricing
                    );
                    const pdfCustomer = await generatePDFSummary(
                        orderId, refreshedItems, cart.total,
                        customerName, from,
                        refreshedNotFound, refreshedOutOfStock,
                        customerPricing
                    );
                    const pdfAdmin = await generatePDFSummary(
                        orderId, refreshedItems, cart.total,
                        customerName, from,
                        refreshedNotFound, refreshedOutOfStock,
                        adminPricing
                    );

                    if (excelCustomer) {
                        await sendDocumentMessage(from, excelCustomer, `${orderId}_Summary.xlsx`, `📊 Order Summary`);
                    }
                    if (excelAdmin) {
                        await sendDocumentMessage(ADMIN_PHONE, excelAdmin, `${orderId}_Admin.xlsx`, `👑 Admin Copy`);
                    }
                    if (pdfCustomer) {
                        await sendDocumentMessage(from, pdfCustomer, `${orderId}_Summary.pdf`, `📄 Order Summary`);
                    }
                    if (pdfAdmin) {
                        await sendDocumentMessage(ADMIN_PHONE, pdfAdmin, `${orderId}_Admin.pdf`, `👑 Admin Copy`);
                    }
                    return;
                }
                // OPTION A: Pause and ask Admin dynamically
                const newOrderAction = {
                    type: 'DISCOUNT_APPROVAL',
                    customerPhone: from,
                    customerName,
                    items: refreshedItems,
                    notFoundItems: refreshedNotFound,
                    outOfStockItems: refreshedOutOfStock,
                    total: cart.total,
                    orderId
                };

                const adminKey = normalizePhone(ADMIN_PHONE);

                if (adminActiveAction) {
                    adminOrderQueue.push(newOrderAction);
                    await sendWhatsAppMessage(from, `⏳ Order received! You are in line...`);
                    await sendWhatsAppMessage(ADMIN_PHONE, `📥 Order Queued (${adminOrderQueue.length})`);
                } else {
                    adminActiveAction = newOrderAction;
                    pendingAdminActions.set(adminKey, newOrderAction);
                    await sendWhatsAppMessage(from, `⏳ Order received! Waiting for Admin pricing approval...`);
                    await sendWhatsAppMessage(ADMIN_PHONE,
                        `🚨 *ORDER CONFIRMATION*\n` +
                        `👤 Customer: *${customerName}* (${cleanPhone})\n` +
                        `📦 Items: ${refreshedItems.length}\n` +
                        `💰 Total (Est): ₹${cart.total.toFixed(2)}\n\n` +
                        `Enter your dynamic discount:\n` +
                        `*Reply format:* \`LOCAL% OUT%\` (e.g. \`10 5\`)\n` +
                        `Or reply \`cancel\`.`
                    );
                }
                return;
            }
            await sendWhatsAppMessage(from, '🛒 Your cart is empty. Add items first!');
            return;
        }
        // ============================================================
        // 3️⃣ CLEAR CART
        // ============================================================
        if (msgLower === 'clear cart' || msgLower === 'clear') {
            await db.clearCart(from);
            await sendWhatsAppMessage(from, '🗑️ Cart cleared!');
            return;
        }

        // ============================================================
        // 4️⃣ DOWNLOAD EXCEL
        // ============================================================
        if (msgLower === 'download excel' || msgLower === 'excel') {
            try {
                const lastOrder = await db.getLastOrder(from);
                if (lastOrder) {
                    const items = JSON.parse(lastOrder.items);
                    const excelBuffer = await generateExcelSummary(lastOrder.order_id, items, lastOrder.total, from);
                    if (excelBuffer) {
                        await sendDocumentMessage(from, excelBuffer, `${lastOrder.order_id}_Summary.xlsx`, 
                            `📊 Order Summary - ${lastOrder.order_id}`);
                    } else {
                        await sendWhatsAppMessage(from, 
                            `⚠️ *Could not generate Excel.*\n\n` +
                            `💡 Please try again later.\n` +
                            `📞 Call: ${CONFIG.businessPhone}`
                        );
                    }
                } else {
                    await sendWhatsAppMessage(from, '⚠️ No recent order found.');
                }
            } catch (error) {
                console.error('❌ Excel download error:', error.message);
                await sendWhatsAppMessage(from, 
                    `⚠️ *Could not generate Excel.*\n\n` +
                    `Error: ${error.message}\n` +
                    `📞 Call: ${CONFIG.businessPhone}`
                );
            }
            return;
        }

        // ============================================================
        // 5️⃣ DOWNLOAD PDF
        // ============================================================
        if (msgLower === 'download pdf' || msgLower === 'pdf') {
            try {
                console.log(`📄 PDF download requested by ${from}`);
                const lastOrder = await db.getLastOrder(from);
                if (lastOrder) {
                    const items = JSON.parse(lastOrder.items);
                    const pdfBuffer = await generatePDFSummary(lastOrder.order_id, items, lastOrder.total, from);
                    if (pdfBuffer) {
                        await sendDocumentMessage(from, pdfBuffer, `${lastOrder.order_id}_Summary.pdf`,
                            `📄 Order Summary - ${lastOrder.order_id}`);
                    } else {
                        console.log(`📄 PDF generation failed, trying Excel fallback...`);
                        const excelBuffer = await generateExcelSummary(lastOrder.order_id, items, lastOrder.total, from);
                        if (excelBuffer) {
                            await sendWhatsAppMessage(from, 
                                `⚠️ *PDF generation failed, but Excel is available.*\n\n` +
                                `📊 Sending Excel instead...`
                            );
                            await sendDocumentMessage(from, excelBuffer, `${lastOrder.order_id}_Summary.xlsx`, 
                                `📊 Order Summary - ${lastOrder.order_id}`);
                        } else {
                            await sendWhatsAppMessage(from, 
                                `⚠️ *Could not generate PDF or Excel.*\n\n` +
                                `💡 Please try again later.\n` +
                                `📞 Call: ${CONFIG.businessPhone}`
                            );
                        }
                    }
                } else {
                    await sendWhatsAppMessage(from, '⚠️ No recent order found.');
                }
            } catch (error) {
                console.error('❌ PDF download error:', error.message);
                await sendWhatsAppMessage(from, 
                    `⚠️ *Could not generate PDF.*\n\n` +
                    `Error: ${error.message}\n` +
                    `💡 Please try "Download Excel" instead.\n` +
                    `📞 Call: ${CONFIG.businessPhone}`
                );
            }
            return;
        }

        // ============================================================
        // 🔍 STEP 2: PART NUMBER EXTRACTION
        // ============================================================
        
        // 6️⃣ Multi-product check
        const allParts = text.match(/\b[A-Z0-9]{5,20}\b/gi);
        const uniqueParts = allParts ? [...new Set(allParts.map(p => p.toUpperCase()))] : [];
        const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        const hasMultipleParts = uniqueParts.length > 1;
        const hasMultipleLines = lines.length > 1;
        const separatorParts = text.match(/[A-Z0-9]{5,20}\s*[-/xX:]\s*\d+/gi);
        const hasMultipleSeparatorParts = separatorParts && separatorParts.length > 1;
        const isMultiProduct = hasMultipleParts || hasMultipleLines || hasMultipleSeparatorParts;

        console.log(`📋 Multi-product check: parts=${uniqueParts.length}, lines=${lines.length}`);

        if (isMultiProduct) {
            console.log(`📋 Processing multi-product enquiry...`);
            
            const parsedResult = parseOrder(text);
            const items = parsedResult.items;
            
            console.log(`📦 Parsed ${items.length} items`);
            
            if (items.length === 0) {
                console.log(`⚠️ No items parsed from multi-product input`);
                await sendWhatsAppMessage(from, 
                    `⚠️ *Couldn't parse your order.*\n\n` +
                    `💡 Please use format: PART-QUANTITY\n` +
                    `📝 Example: 0801BA0285N-2\n` +
                    `📞 Call: ${CONFIG.businessPhone}`
                );
                return;
            }
            
            let foundItems = [];
            let notFound = [];
            let outOfStock = [];
            let total = 0;
            
            const searchPromises = items.map(async (item) => {
                let product = await db.getProductExact(item.part.toUpperCase());
                if (!product) {
                    const results = await db.searchProducts(item.part, 1);
                    if (results && results.length > 0) {
                        product = results[0];
                    }
                }
                return { item, product };
            });
            
            const results = await Promise.all(searchPromises);
            
                        for (const { item, product } of results) {
                if (product) {
                    const billingPrice = product.billing_price || product.list_price || 0;
                    const priceWithGST = billingPrice * 1.18;

                    // 🆕 CHECK DAILY DISTRIBUTOR STOCK FOR SOURCE + OUT OF STOCK
                    const stockInfo = await resolvePartStockAndSource(
                        product.part,
                        null,
                        product.stock
                    );

                    foundItems.push({
                        part: product.part,
                        requestedPart: item.part,
                        description: product.description,
                        qty: item.qty || 1,
                        price: priceWithGST,
                        list_price: product.list_price,
                        mrp: product.mrp,
                        billing_price: billingPrice,
                        stock: stockInfo.isOutOfStock ? 0 : product.stock,
                        source: stockInfo.source, // 🆕 LOCAL or OUTSTATION
                        brand: product.brand,
                        make: product.make,
                        model: product.model
                    });
                    
                    total += priceWithGST * (item.qty || 1);
                    
                    if (product.stock === 0 || stockInfo.isOutOfStock) {
                        outOfStock.push(product.part);
                        await alertSystem.sendOutOfStockAlert(from, product.part, product.description);
                        try {
                            await customerLog.trackOutOfStock(from, product.part, product.description, item.qty || 1);
                        } catch (trackError) {
                            console.error('⚠️ Track error (non-critical):', trackError.message);
                        }
                    }
                } else {
                    notFound.push(item.part);
                }
            }
            
            if (foundItems.length === 0) {
                let reply = `❌ *No products found*\n\n`;
                if (notFound.length > 0) {
                    reply += `Not found: ${notFound.join(', ')}\n\n`;
                }
                reply += `💡 Please check the part numbers.\n`;
                reply += `📞 Call: ${CONFIG.businessPhone}`;
                await sendWhatsAppMessage(from, reply);
                return;
            }
            
                       const cartItems = foundItems.map(item => ({
                part: item.part,
                description: item.description,
                qty: item.qty,
                price: item.price,
                list_price: item.list_price,
                mrp: item.mrp,
                billing_price: item.billing_price,
                stock: item.stock,
                requestedPart: item.requestedPart || item.part,
                source: item.source || 'LOCAL' // 🆕 SAVE SOURCE IN CART
            }));
            
            await db.saveCart(from, cartItems, total, total);
            
            let reply = `🛒 *ORDER SUMMARY*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
            
            for (const item of foundItems) {
                const itemTotal = item.price * item.qty;
                reply += `*${item.part}*`;
                if (item.requestedPart && item.requestedPart !== item.part) {
                    reply += ` (matched: ${item.requestedPart})`;
                }
                reply += ` x${item.qty}\n`;
                reply += `📝 ${item.description}\n`;
                if (item.list_price > 0) reply += `💰 LIST PRICE: ₹${item.list_price.toFixed(2)}\n`;
                if (item.mrp > 0) reply += `💰 MRP PRICE: ₹${item.mrp.toFixed(2)}\n`;
                reply += `💳 ₹${item.price.toFixed(2)} × ${item.qty} = ₹${itemTotal.toFixed(2)}\n`;
                reply += `📦 ${item.stock > 0 ? `✅ ${item.stock} pcs available` : '❌ Out of Stock'}\n\n`;
            }
            
            reply += `━━━━━━━━━━━━━━━━━━━━\n`;
            reply += `💰 *Total: ₹${total.toFixed(2)}* (incl. GST)\n`;
            reply += `━━━━━━━━━━━━━━━━━━━━\n\n`;
            
            if (outOfStock.length > 0) {
                reply += `⚠️ *Out of Stock:* ${outOfStock.join(', ')}\n`;
                reply += `🔔 We'll notify you when available.\n\n`;
            }
            
            if (notFound.length > 0) {
                reply += `❌ *Not found:* ${notFound.join(', ')}\n\n`;
            }
            
            reply += `✅ *Confirm order?* Reply "Confirm Order"\n`;
            reply += `🗑️ *Clear Cart* - Start fresh\n\n`;
            reply += `📞 Call: ${CONFIG.businessPhone}`;
            
            await sendWhatsAppMessage(from, reply);
            return;
        }

                      // 7️⃣ Part number with quantity
        const partWithQty = cleaned.match(/\b([A-Z0-9]{5,20})\s*(\d+)\b/);
        if (partWithQty) {
            const partNumber = partWithQty[1].toUpperCase();
            const quantity = parseInt(partWithQty[2]);
            console.log(`🔍 Part with quantity: ${partNumber} x${quantity}`);

            const exactProduct = await db.getProductExact(partNumber) || await db.getProduct(partNumber);
            const distStock = await getDistributorsForPart(partNumber);

            if (distStock.length > 1) {
                pendingAdminActions.set(normalizePhone(ADMIN_PHONE), {
                    type: 'DISTRIBUTOR_CHOICE',
                    customerPhone: from,
                    distributors: distStock,
                    pendingItem: { part: partNumber, qty: quantity }
                });
                await sendWhatsAppMessage(from, `⏳ Checking stock with suppliers...`);
                let adminMsg = `🚨 *DISTRIBUTOR CLASH*\nCustomer ${from} wants ${partNumber} x${quantity}.\n\nAvailable:\n`;
                distStock.forEach(d => adminMsg += `- ${d.distributor_name} (${d.location}) — Qty ${d.quantity}\n`);
                adminMsg += `\nReply with Distributor Name.`;
                await sendWhatsAppMessage(ADMIN_PHONE, adminMsg);
                return;
            }

            // 🆕 ONE resolver used for stock, source, GitHub fallback, out-of-stock
            const eff = await getEffectiveDistributorStock(partNumber, exactProduct?.stock);

            if (exactProduct) {
                const billingPrice = exactProduct.billing_price || exactProduct.list_price || 0;
                const priceWithGST = billingPrice * 1.18;
                const total = priceWithGST * quantity;

                const cart = await db.getCart(from);
                let cartItems = cart && cart.items ? JSON.parse(cart.items) : [];
                let cartTotal = cart && cart.total ? cart.total : 0;

                const newItem = {
                    part: exactProduct.part,
                    description: exactProduct.description,
                    qty: quantity,
                    price: priceWithGST,
                    list_price: exactProduct.list_price,
                    mrp: exactProduct.mrp,
                    billing_price: billingPrice,
                    stock: eff.availableQty,        // 🆕 accumulated distributor qty (0 if Out of Stock)
                    requestedPart: partNumber,
                    source: eff.source              // 🆕 LOCAL / OUTSTATION / GITHUB
                };

                cartItems.push(newItem);
                cartTotal += total;
                await db.saveCart(from, cartItems, cartTotal, cartTotal);

                // 🆕 Reply: keep as before, but use eff for out-of-stock / short-stock
                let reply = `🛒 *ADDED TO CART*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
                reply += `*${exactProduct.part}* x${quantity}\n`;
                reply += `📝 ${exactProduct.description}\n`;
                reply += `📍 Source: *${eff.source}*\n`;
                if (exactProduct.list_price > 0) reply += `💰 LIST PRICE: ₹${exactProduct.list_price.toFixed(2)}\n`;
                if (exactProduct.mrp > 0) reply += `💰 MRP PRICE: ₹${exactProduct.mrp.toFixed(2)}\n`;
                reply += `💳 ₹${priceWithGST.toFixed(2)} × ${quantity} = ₹${total.toFixed(2)}\n\n`;
                reply += `━━━━━━━━━━━━━━━━━━━━\n`;
                reply += `💰 *Cart Total: ₹${cartTotal.toFixed(2)}* (incl. GST)\n`;
                reply += `━━━━━━━━━━━━━━━━━━━━\n\n`;

                if (eff.isOutOfStock) {                                   // 🆕
                    reply += `⚠️ Out of Stock\n🔔 We'll notify you when available.\n\n`;
                    await alertSystem.sendOutOfStockAlert(from, exactProduct.part, exactProduct.description);
                } else if (eff.availableQty < quantity) {                 // 🆕
                    reply += `⚠️ Only ${eff.availableQty} available (requested ${quantity})\n\n`;
                }

                reply += `✅ *Confirm order?* Reply "Confirm Order"\n`;
                reply += `📞 Call: ${CONFIG.businessPhone}`;
                await sendWhatsAppMessage(from, reply);
                return;
            }
        }

               // 8️⃣ Exact part number only
        const exactPartMatch = cleaned.match(/^[A-Z0-9]{5,20}$/);
        if (exactPartMatch) {
            const partNumber = exactPartMatch[0];
            console.log(`🔍 Exact part number detected: ${partNumber}`);

            const exactProduct = await db.getProductExact(partNumber);
            if (exactProduct) {
                let imageUrl = null;
                try {
                    const productImageManager = require('./product-images');
                    imageUrl = await productImageManager.getProductImage(exactProduct.part);
                } catch (err) {}

                // 🆕 Distributor-based availability
                const eff = await getEffectiveDistributorStock(exactProduct.part, exactProduct.stock);

                let reply = `🔍 *Exact Match Found*\n\n`;

                if (imageUrl) {
                    reply += `📸 *Product Image:*\n${imageUrl}\n\n`;
                }

                // 🆕 Pass isAdmin flag
                reply += formatProductForWhatsApp(exactProduct, 0, isAdmin(from));

                // 🆕 Replace stock line with distributor-based availability
                reply += `\n📦 ${eff.isOutOfStock ? '❌ Out of Stock' : `✅ ${eff.availableQty} pcs available`}`;

                // 🆕 Admin-only extra info
                if (isAdmin(from)) {
                    reply += `\n📍 Source: *${eff.source}*`;
                    if (eff.distributorSummary) reply += `\n🏢 ${eff.distributorSummary}`;
                }

                reply += `\n🛒 To order: "${exactProduct.part} 2"\n`;
                reply += `📞 Call: ${CONFIG.businessPhone}`;
                await sendWhatsAppMessage(from, reply);
                return;
            }
        }
                // 9️⃣ Part number from text
        const partOnly = cleaned.match(/\b([A-Z0-9]{5,20})\b/);
        if (partOnly) {
            const partNumber = partOnly[1];
            console.log(`🔍 Part number only: ${partNumber}`);

            const exactProduct = await db.getProductExact(partNumber);
            if (exactProduct) {
                let imageUrl = null;
                try {
                    const productImageManager = require('./product-images');
                    imageUrl = await productImageManager.getProductImage(exactProduct.part);
                } catch (err) {}

                const eff = await getEffectiveDistributorStock(exactProduct.part, exactProduct.stock);

                let reply = `🔍 *Product Found*\n\n`;

                if (imageUrl) {
                    reply += `📸 *Product Image:*\n${imageUrl}\n\n`;
                }

                reply += formatProductForWhatsApp(exactProduct, 0, isAdmin(from));

                reply += `\n📦 ${eff.isOutOfStock ? '❌ Out of Stock' : `✅ ${eff.availableQty} pcs available`}`;

                if (isAdmin(from)) {
                    reply += `\n📍 Source: *${eff.source}*`;
                    if (eff.distributorSummary) reply += `\n🏢 ${eff.distributorSummary}`;
                }

                reply += `\n🛒 To order: "${exactProduct.part} 2"\n`;
                reply += `📞 Call: ${CONFIG.businessPhone}`;
                await sendWhatsAppMessage(from, reply);
                return;
            }
        }
        // 🔟 Price Check
        if (msgLower.includes('price') || msgLower.includes('cost') || msgLower.includes('rate')) {
            const partNumber = extractPartNumber(cleaned);
            if (partNumber) {
                let product = await db.getProductExact(partNumber);
                if (!product) product = await db.getProduct(partNumber);
                if (product) {
                    const listPrice = product.list_price || 0;
                    const mrpPrice = product.mrp || 0;
                    const billingPrice = product.billing_price || 0;
                    const priceWithGST = billingPrice * 1.18;
                    
                    let reply = `💰 *Price: ${product.part}*\n\n`;
                    reply += `📝 ${product.description || 'N/A'}\n`;
                    if (product.brand) reply += `🏷️ Brand: ${product.brand}\n`;
                    if (product.make) reply += `🚗 Make: ${product.make}\n`;
                    if (product.model) reply += `🎯 Model: ${product.model}\n`;
                    reply += `\n`;
                    if (listPrice > 0) reply += `💰 LIST PRICE: ₹${listPrice.toFixed(2)}\n`;
                    if (mrpPrice > 0) reply += `💰 MRP PRICE: ₹${mrpPrice.toFixed(2)}\n`;
                    if (billingPrice > 0) {
                        reply += `💳 Billing Price: ₹${billingPrice.toFixed(2)}\n`;
                        reply += `💳 Price incl. GST: ₹${priceWithGST.toFixed(2)}\n`;
                    }
                    reply += `\n📦 ${product.stock > 0 ? `✅ ${product.stock} pcs available` : '❌ Out of Stock'}`;
                    await sendWhatsAppMessage(from, reply);
                    return;
                }
            }
        }

        // 1️⃣1️⃣ Stock Check
        if (msgLower.includes('stock') || msgLower.includes('available')) {
            const partNumber = extractPartNumber(cleaned);
            if (partNumber) {
                let product = await db.getProductExact(partNumber);
                if (!product) product = await db.getProduct(partNumber);
                if (product) {
                    let reply = `📦 *Stock: ${product.part}*\n\n`;
                    reply += `📝 ${product.description || 'N/A'}\n`;
                    reply += `📦 ${product.stock > 0 ? `✅ ${product.stock} pcs available` : '❌ Out of Stock'}`;
                    await sendWhatsAppMessage(from, reply);
                    return;
                }
            }
        }

        // 1️⃣2️⃣ Search Products
        if (cleaned.length >= 2) {
            const commonWords = ['i', 'need', 'want', 'for', 'my', 'the', 'a', 'an', 'me', 'please', 'from', 'to', 'of', 'with', 'have', 'has', 'is', 'are', 'was', 'were', 'and', 'or', 'but'];
            let searchWords = cleaned.toLowerCase().split(' ').filter(w => !commonWords.includes(w) && w.length > 1).join(' ');
            if (!searchWords) searchWords = cleaned;

            console.log(`🔍 Searching for: "${searchWords}"`);
            // ============================================================
            // 🆕 ENHANCED SEARCH (NEW) - PASTE THIS ENTIRE BLOCK ⬇️
            // ============================================================
            // Add this check instead of replacing
if (cleaned.length >= 2) {
    try {
        // Try enhanced search first
        if (enhancedSearch && typeof enhancedSearch.searchProducts === 'function') {
    await enhancedSearch.searchProducts(cleaned, from, isAdmin(from));
    return;
}
        // Fallback to old search
        await searchProducts(cleaned, from);
        return;
    } catch (error) {
        console.log('⚠️ Enhanced search failed, falling back to old search:', error.message);
    }
}
            // ============================================================
            // 🆕 ENHANCED SEARCH ENDS HERE ⬆️
            // ============================================================
            let results = await optimizedSearch(searchWords, 10);

            if (results.length === 0) {
                console.log(`🔄 No results, trying word-by-word search...`);
                const words = cleaned.split(' ').filter(w => w.length > 2 && !commonWords.includes(w.toLowerCase()));
                const searchPromises = words.map(word => optimizedSearch(word, 3));
                const allResults = await Promise.all(searchPromises);
                for (const res of allResults) {
                    if (res.length > 0) {
                        results = res;
                        break;
                    }
                }
            }

            if (results.length > 0) {
                let reply = `🔍 Found ${results.length} result(s) for "${cleaned}"\n\n`;
                results.slice(0, 5).forEach((p, i) => {
                    reply += formatProductForWhatsApp(p, i, isAdmin(from));
                    reply += `\n`;
                });
                if (results.length > 5) {
                    reply += `... and ${results.length - 5} more\n\n`;
                }
                reply += `🛒 To order: Send part number with quantity\n`;
                reply += `📞 Call: ${CONFIG.businessPhone}`;
                await sendWhatsAppMessage(from, reply);
                return;
            }
        }

        // 1️⃣3️⃣ Gemini Fallback
        console.log(`🔄 No product found. Trying Gemini...`);
        const geminiReply = await withTimeout(
            getGeminiWebSearch(cleaned),
            10000,
            'Gemini web search timed out'
        );
        if (geminiReply) {
            await sendWhatsAppMessage(from, `🤖 ${geminiReply}`);
            return;
        }

        // 1️⃣4️⃣ No Results
        await sendWhatsAppMessage(from, 
            `🔍 No results for "${text}"\n\n` +
            `💡 Try sending a part number like "0801BA0285N"\n` +
            `💡 Or send a description like "clutch plate"\n` +
            `💡 Or send "Help" for options\n\n📞 Call: ${CONFIG.businessPhone}`
        );

    } catch (error) {
        console.error(`❌ Message handler error: ${error.message}`);
        console.error(error.stack);
        await sendWhatsAppMessage(from, '⚠️ Sorry, something went wrong. Please try again.');
    }
}

// ============================================================
// 📍 HANDLE LOCATION MESSAGE
// ============================================================

async function handleLocationMessage(message, from) {
    try {
        const location = message.location;
        console.log(`📍 Location received from ${from}: ${location.latitude}, ${location.longitude}`);
        await sendWhatsAppMessage(from, 
            `📍 *Location Received!*\n\n✅ Your location has been recorded.\n\n📞 Call: ${CONFIG.businessPhone}`
        );
    } catch (error) {
        console.error(`❌ Location handler error:`, error.message);
    }
}

// ============================================================
// 📄 DOCUMENT MESSAGE HANDLER
// ============================================================

async function handleDocumentMessage(message, from) {
    try {
        const doc = message.document;
        const filename = doc.filename || 'document.pdf';
        const mimeType = doc.mime_type || '';
        const docId = doc.id;
        const caption = doc.caption || '';

        console.log(`📁 Processing document from ${from}: ${filename}`);

        const isExcel = mimeType.includes('spreadsheet') ||
                        mimeType.includes('excel') ||
                        /\.(xlsx|xls|csv)$/i.test(filename);
        const isPDF = mimeType === 'application/pdf' || /\.pdf$/i.test(filename);
        const isImage = mimeType.startsWith('image/');

        const uploadMode = classifyAdminDocument(filename, caption, mimeType);

        // 📦 ADMIN DISTRIBUTOR STOCK UPLOAD — returns immediately
        if (isAdmin(from) && isExcel && uploadMode === 'DISTRIBUTOR_STOCK') {
            console.log(`📦 ADMIN DISTRIBUTOR STOCK UPLOAD DETECTED: ${filename}`);
            await sendWhatsAppMessage(from, `📥 Processing Distributor File: ${filename}...`);

            const distBuffer = await withTimeout(
                downloadMediaWithToken(docId),
                30000,
                'Distributor file download timed out'
            );

            const result = await processDistributorFile(distBuffer, filename);

            if (result.success) {
                await sendWhatsAppMessage(from,
                    `✅ *Distributor Stock Loaded!*\n` +
                    `━━━━━━━━━━━━━━━━━━━━\n` +
                    `🏢 Distributor: ${result.distName}\n` +
                    `📍 Location: ${result.location}\n` +
                    `📦 Products: ${result.imported}\n\n` +
                    `_Treated as DISTRIBUTOR STOCK, not customer order._`
                );
            } else {
                await sendWhatsAppMessage(from, `❌ Distributor upload error: ${result.error}`);
            }
            return;
        }

        if (!isExcel && !isPDF && !isImage) {
            await sendWhatsAppMessage(from,
                `📁 *Document Received!*\n\n` +
                `We process Excel, PDF, and Image files for bulk orders.\n\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            return;
        }

        if (isAdmin(from) && isExcel && uploadMode === 'CUSTOMER_ORDER') {
            await sendWhatsAppMessage(from,
                `🧾 Admin order file detected: ${filename}\nProcessing as CUSTOMER ORDER...`
            );
        }

        await sendWhatsAppMessage(from,
            `📄 *Processing Your Document...*\n\n` +
            `⏳ Please wait...\n\n` +
            `📁 File: ${filename}`
        );
        
        const fileBuffer = await withTimeout(
            downloadMediaWithToken(docId),
            15000,
            'Document download timed out'
        );
        console.log(`📥 File downloaded: ${fileBuffer.length} bytes`);
        
        let extractedItems = [];
        
        if (isExcel && XLSX) {
            console.log(`📊 Processing Excel file: ${filename}`);
            
            try {
                const workbook = XLSX.read(fileBuffer, { type: 'buffer' });
                const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
                const jsonData = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
                
                console.log(`📊 Found ${jsonData.length} rows in Excel`);
                
                let partCol = -1;
                let qtyCol = -1;
                let headerRow = -1;
                
                for (let i = 0; i < Math.min(jsonData.length, 20); i++) {
                    const row = jsonData[i];
                    if (!row || row.length === 0) continue;
                    
                    const rowStr = row.join(' ').toLowerCase();
                    if (rowStr.includes('prt') || rowStr.includes('part') || 
                        rowStr.includes('no') || rowStr.includes('code') ||
                        rowStr.includes('sku') || rowStr.includes('item') ||
                        rowStr.includes('qty') || rowStr.includes('quantity')) {
                        
                        headerRow = i;
                        for (let j = 0; j < row.length; j++) {
                            const cell = String(row[j] || '').toLowerCase();
                            if (cell.includes('prt') || cell.includes('part') || 
                                cell.includes('no') || cell.includes('code') || 
                                cell.includes('sku') || cell.includes('item') ||
                                cell.includes('material')) {
                                if (partCol === -1) partCol = j;
                            }
                            if (cell.includes('qty') || cell.includes('quantity') || 
                                cell.includes('req') || cell.includes('order') ||
                                cell.includes('need')) {
                                qtyCol = j;
                            }
                        }
                        break;
                    }
                }
                
                console.log(`📊 Part column: ${partCol}, Qty column: ${qtyCol}, Header row: ${headerRow}`);
                
                if (partCol === -1) {
                    for (let i = 0; i < jsonData.length; i++) {
                        const row = jsonData[i];
                        if (!row || row.length === 0) continue;
                        
                        for (let j = 0; j < row.length; j++) {
                            const cell = String(row[j] || '');
                            if (cell.match(/\b([A-Z0-9]{5,20})\b/)) {
                                partCol = j;
                                if (j + 1 < row.length) {
                                    const nextCell = String(row[j + 1] || '');
                                    if (nextCell.match(/^\d+$/) && parseInt(nextCell) > 0 && parseInt(nextCell) < 1000) {
                                        qtyCol = j + 1;
                                    }
                                }
                                break;
                            }
                        }
                        if (partCol !== -1) break;
                    }
                }
                
                console.log(`📊 Final - Part col: ${partCol}, Qty col: ${qtyCol}`);
                
                for (let i = 0; i < jsonData.length; i++) {
                    const row = jsonData[i];
                    if (!row || row.length === 0) continue;
                    
                    if (i === headerRow) continue;
                    
                    let partNumber = null;
                    if (partCol !== -1 && partCol < row.length) {
                        const cell = String(row[partCol] || '').trim();
                        const partMatch = cell.match(/\b([A-Z0-9]{5,20})\b/i);
                        if (partMatch) {
                            partNumber = partMatch[1].toUpperCase();
                        }
                    }
                    
                    if (!partNumber) continue;
                    
                    let qty = 1;
                    
                    if (qtyCol !== -1 && qtyCol < row.length) {
                        const qtyValue = row[qtyCol];
                        if (qtyValue !== undefined && qtyValue !== null && qtyValue !== '') {
                            if (typeof qtyValue === 'number') {
                                qty = Math.round(qtyValue);
                            } else if (typeof qtyValue === 'string') {
                                const parsed = parseFloat(qtyValue);
                                if (!isNaN(parsed) && parsed > 0 && parsed < 1000) {
                                    qty = Math.round(parsed);
                                }
                            }
                        }
                    }
                    
                    if (qty > 100) {
                        const rowNum = i + 1;
                        if (Math.abs(qty - rowNum) <= 2) {
                            console.log(`⚠️ Quantity ${qty} looks like row index ${rowNum}. Looking for real quantity...`);
                            
                            let foundQty = 1;
                            for (let j = 0; j < row.length; j++) {
                                if (j === partCol) continue;
                                const val = row[j];
                                if (typeof val === 'number' && val > 0 && val < 100 && Number.isInteger(val)) {
                                    foundQty = val;
                                    break;
                                }
                                if (typeof val === 'string') {
                                    const parsed = parseFloat(val);
                                    if (!isNaN(parsed) && parsed > 0 && parsed < 100 && Number.isInteger(parsed)) {
                                        foundQty = parsed;
                                        break;
                                    }
                                }
                            }
                            
                            if (foundQty !== qty) {
                                qty = foundQty;
                                console.log(`✅ Found real quantity: ${qty}`);
                            }
                        }
                    }
                    
                    if (qty > 1000) qty = 1;
                    if (qty < 1) qty = 1;
                    
                    if (!extractedItems.find(item => item.part === partNumber)) {
                        extractedItems.push({ part: partNumber, qty: qty });
                        console.log(`📊 Extracted: ${partNumber} x${qty}`);
                    }
                }
                
                console.log(`📊 Total extracted: ${extractedItems.length} items`);
                
            } catch (excelError) {
                console.error('❌ Excel processing error:', excelError.message);
            }
        }
        
        if (extractedItems.length === 0 && CONFIG.geminiKey) {
            console.log(`🤖 Using Gemini Vision for extraction`);
            
            try {
                const base64Data = fileBuffer.toString('base64');
                const mimeTypeForGemini = isPDF ? 'application/pdf' : 
                                         isExcel ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' :
                                         mimeType || 'image/jpeg';
                
                const prompt = `Extract ALL part numbers and quantities from this document.

CRITICAL RULES:
1. Look for PART NUMBERS (alphanumeric, 5-20 characters like 0801BA0285N)
2. Look for QUANTITIES (numbers after part numbers)
3. Extract EVERY part number you can find
4. If quantity is present, include it (format: PART_NUMBER QUANTITY)
5. If multiple parts, list each on new line

OUTPUT FORMAT:
PART_NUMBER1 QUANTITY1
PART_NUMBER2 QUANTITY2

Document: ${filename}`;

                const data = await geminiRateLimiter.request(prompt, base64Data, mimeTypeForGemini);
                
                if (data.candidates?.[0]?.content?.parts?.[0]?.text) {
                    const content = data.candidates[0].content.parts[0].text.trim();
                    console.log(`📝 Gemini extracted: "${content}"`);
                    
                    const lines = content.split('\n');
                    for (const line of lines) {
                        const trimmed = line.trim();
                        if (!trimmed) continue;
                        
                        const partMatch = trimmed.match(/\b([A-Z0-9]{5,20})\b/i);
                        if (partMatch) {
                            const partNumber = partMatch[1].toUpperCase();
                            const qtyMatch = trimmed.match(/(\d+)/);
                            const qty = qtyMatch ? parseInt(qtyMatch[1]) : 1;
                            
                            if (!extractedItems.find(item => item.part === partNumber)) {
                                extractedItems.push({ part: partNumber, qty: qty });
                            }
                        }
                    }
                }
            } catch (geminiError) {
                console.error('❌ Gemini extraction error:', geminiError.message);
            }
        }
        
        if (extractedItems.length === 0) {
            await sendWhatsAppMessage(from, 
                `📄 *Document Processed*\n\n` +
                `📁 File: ${filename}\n` +
                `📦 Size: ${(fileBuffer.length / 1024).toFixed(1)} KB\n\n` +
                `⚠️ *No part numbers found in this document.*\n\n` +
                `💡 Please ensure your document contains part numbers (5-20 alphanumeric characters).\n` +
                `📝 You can also type the part numbers directly.\n\n` +
                `📞 Call: ${CONFIG.businessPhone}`
            );
            return;
        }
        
        console.log(`📦 Processing ${extractedItems.length} extracted items from document`);
        
        let foundItems = [];
        let notFound = [];
        let outOfStock = [];
        let total = 0;
        
        const searchPromises = extractedItems.map(async (item) => {
            let product = await db.getProductExact(item.part.toUpperCase());
            if (!product) {
                const results = await db.searchProducts(item.part, 1);
                if (results && results.length > 0) {
                    product = results[0];
                }
            }
            return { item, product };
        });
        
        const results = await Promise.all(searchPromises);
        
                    for (const { item, product } of results) {
                if (product) {
                    const billingPrice = product.billing_price || product.list_price || 0;
                    const priceWithGST = billingPrice * 1.18;

                    // 🆕 Distributor-based availability
                    const eff = await getEffectiveDistributorStock(product.part, product.stock);

                    foundItems.push({
                        part: product.part,
                        requestedPart: item.part,
                        description: product.description,
                        qty: item.qty || 1,
                        price: priceWithGST,
                        list_price: product.list_price,
                        mrp: product.mrp,
                        billing_price: billingPrice,
                        stock: eff.availableQty,
                        source: eff.source,
                        brand: product.brand,
                        make: product.make,
                        model: product.model
                    });

                    total += priceWithGST * (item.qty || 1);

                    if (eff.isOutOfStock) {
                        outOfStock.push(product.part);
                        await alertSystem.sendOutOfStockAlert(from, product.part, product.description);
                    try {
                        await customerLog.trackOutOfStock(from, product.part, product.description, item.qty || 1);
                    } catch (trackError) {
                        console.error('⚠️ Track error (non-critical):', trackError.message);
                    }
                }
            } else {
                notFound.push(item.part);
            }
        }
        
        if (foundItems.length === 0) {
            let reply = `📄 *Document Processed*\n\n`;
            reply += `📁 File: ${filename}\n`;
            reply += `📦 ${extractedItems.length} items found\n\n`;
            reply += `❌ *No products found*\n\n`;
            if (notFound.length > 0) {
                reply += `Not found: ${notFound.join(', ')}\n\n`;
            }
            reply += `💡 Please check the part numbers.\n`;
            reply += `📞 Call: ${CONFIG.businessPhone}`;
            await sendWhatsAppMessage(from, reply);
            return;
        }
        
                const cartItems = foundItems.map(item => ({
            part: item.part,
            description: item.description,
            qty: item.qty,
            price: item.price,
            list_price: item.list_price,
            mrp: item.mrp,
            billing_price: item.billing_price,
            stock: item.stock,
            requestedPart: item.requestedPart || item.part,
            source: item.source || 'LOCAL'
        }));
        
        await db.saveCart(from, cartItems, total, total);
        
        let reply = `📄 *DOCUMENT ORDER SUMMARY*\n━━━━━━━━━━━━━━━━━━━━\n\n`;
        reply += `📁 File: ${filename}\n`;
        reply += `📦 Items: ${foundItems.length} valid products\n\n`;
        
        for (const item of foundItems) {
            const itemTotal = item.price * item.qty;
            reply += `*${item.part}*`;
            if (item.requestedPart && item.requestedPart !== item.part) {
                reply += ` (matched: ${item.requestedPart})`;
            }
            reply += ` x${item.qty}\n`;
            reply += `📝 ${item.description || 'N/A'}\n`;
            if (item.list_price > 0) reply += `💰 LIST PRICE: ₹${item.list_price.toFixed(2)}\n`;
            if (item.mrp > 0) reply += `💰 MRP PRICE: ₹${item.mrp.toFixed(2)}\n`;
            reply += `💳 ₹${item.price.toFixed(2)} × ${item.qty} = ₹${itemTotal.toFixed(2)}\n`;
            reply += `📦 ${item.stock > 0 ? `✅ ${item.stock} pcs available` : '❌ Out of Stock'}\n\n`;
        }
        
        reply += `━━━━━━━━━━━━━━━━━━━━\n`;
        reply += `💰 *Total: ₹${total.toFixed(2)}* (incl. GST)\n`;
        reply += `━━━━━━━━━━━━━━━━━━━━\n\n`;
        
        if (outOfStock.length > 0) {
            reply += `⚠️ *Out of Stock:* ${outOfStock.join(', ')}\n`;
            reply += `🔔 We'll notify you when available.\n\n`;
        }
        
        if (notFound.length > 0) {
            reply += `❌ *Not found:* ${notFound.join(', ')}\n\n`;
        }
        
        reply += `✅ *Confirm order?* Reply "Confirm Order"\n`;
        reply += `🗑️ *Clear Cart* - Start fresh\n\n`;
        reply += `📞 Call: ${CONFIG.businessPhone}`;
        
        await sendWhatsAppMessage(from, reply);
        
    } catch (error) {
        console.error(`❌ Document handler error:`, error.message);
        await sendWhatsAppMessage(from, 
            `❌ *Failed to process document.*\n\n` +
            `Error: ${error.message}\n\n` +
            `💡 Please check your file and try again.\n` +
            `📞 Call: ${CONFIG.businessPhone}`
        );
    }
}

// ============================================================
// 🤖 GEMINI WEB SEARCH
// ============================================================

const webSearchCache = new LRUCache({
    max: 1000,
    ttl: 15 * 60 * 1000
});

async function getGeminiWebSearch(query) {
    if (!CONFIG.geminiKey) return null;
    
    const cacheKey = query.toLowerCase().trim();
    if (webSearchCache.has(cacheKey)) {
        return webSearchCache.get(cacheKey);
    }

    try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${CONFIG.geminiKey}`;
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{
                    parts: [{
                        text: `You are an auto spares assistant for "Auto Spares Solution" in India.
Customer Enquiry: "${query}"
IMPORTANT RULES:
1. Help with useful information about auto parts
2. Suggest what they might need
3. ALWAYS include phone: ${CONFIG.businessPhone}
4. Reply in Hinglish
5. Keep response concise (max 3-4 sentences)`
                    }]
                }],
                generationConfig: { temperature: 0.7, maxOutputTokens: 200 }
            })
        });

        const data = await response.json();
        if (response.ok && data.candidates?.[0]?.content?.parts?.[0]?.text) {
            let content = data.candidates[0].content.parts[0].text;
            if (!content.includes(CONFIG.businessPhone)) content += `\n\n📞 Call: ${CONFIG.businessPhone}`;
            webSearchCache.set(cacheKey, content);
            return content;
        }
        return null;

    } catch (error) {
        console.error('❌ Gemini web search error:', error.message);
        return null;
    }
}

// ============================================================
// 📥 IMPORT CSV IN BACKGROUND
// ============================================================

let csvImportStarted = false;
let csvImportCompleted = false;

async function importCSVInBackground() {
    if (csvImportStarted) return;
    csvImportStarted = true;
    global.importStartTime = Date.now();
    
    await updateExpectedTotal();
    
    try {
        const csvPath = path.join(__dirname, 'prices.csv');
        if (fs.existsSync(csvPath)) {
            console.log('📥 Background CSV import started...');
            const result = await importCSV(csvPath);
            console.log(`✅ Background import completed: ${result.imported} products`);
            importProgress = result.imported;
            csvImportCompleted = true;
            isDbReady = true;
            dbReadyMessage = 'Database ready';
            
            console.log(`📨 Checking for pending customers to send welcome...`);
            
            const allKeys = messageCache.keys ? [...messageCache.keys()] : [];
            const pendingKeys = allKeys.filter(key => key.startsWith('pending_welcome_'));
            
            console.log(`📨 Found ${pendingKeys.length} customers waiting for welcome`);
            
            for (const key of pendingKeys) {
                const phone = key.replace('pending_welcome_', '');
                const welcomeKey = `welcome_sent_${phone}`;
                
                if (!messageCache.has(welcomeKey)) {
                    console.log(`👋 Auto-sending welcome to ${phone} (system just became ready)`);
                    
                    try {
                        await sendWelcomeWithAllBrands(phone);
                        messageCache.set(welcomeKey, true);
                        messageCache.delete(key);
                    } catch (sendError) {
                        console.error(`❌ Failed to send welcome to ${phone}:`, sendError.message);
                    }
                }
            }
            
            await alertSystem.sendImportCompleteAlert(result.imported);
            
        } else {
            console.log('⚠️ prices.csv not found, skipping import');
            csvImportCompleted = true;
            isDbReady = true;
            dbReadyMessage = 'Database ready (no import needed)';
        }
    } catch (error) {
        console.error('❌ Background import error:', error.message);
        csvImportCompleted = true;
        isDbReady = true;
        dbReadyMessage = 'Database ready (with errors)';
        
        await alertSystem.sendUserAlert(ADMIN_PHONE, 'systemError',
            `❌ *Import Failed*\n\n` +
            `Error: ${error.message}\n\n` +
            `💡 Please check the CSV file and restart.`
        );
    }
}  // ← FUNCTION ENDS HERE

// ============================================================
// 🚀 START SERVER
// ============================================================

async function startServer() {
    console.log('====================================');
    console.log('🚀 ASSIST WhatsApp Webhook v3.1 - COMPLETE INTEGRATED');
    console.log(`📞 Business Phone: ${CONFIG.businessPhone}`);
    console.log(`🗄️ Database: ${process.env.DB_PATH || './db/products.db'}`);
    console.log('====================================');
    
    try {
        await db.initDatabase();
        console.log('✅ Database initialized');

        await initAllTables();
        console.log('✅ All tables ready');
// ============================================================
// 🔐 MONGODB CONNECT-ONLY (AUTO-SYNC DISABLED)
// Syncs require admin approval via WhatsApp.
// ============================================================
if (process.env.MONGODB_URI) {
    const MONGO_START_DELAY = 7 * 60 * 1000;

    setTimeout(async () => {
        try {
            await mongoSync.connectMongo();
            console.log('✅ MongoDB connected');
            console.log('🔐 AUTO-SYNC DISABLED — syncs require WhatsApp approval');
            console.log('💡 Commands: "sync now" | "pending syncs" | "approve SYNC-0001"');
        } catch (err) {
            console.error('❌ MongoDB connect failed:', err.message);
        }
    }, MONGO_START_DELAY);

    const SYNC_REMINDER_INTERVAL = 30 * 24 * 60 * 60 * 1000;
    setInterval(async () => {
        try {
            if (syncApproval.list().length > 0) return;
            const stats = await db.getStats();
            await syncApproval.request(
                'MongoDB',
                'Periodic sync reminder',
                async () => await mongoSync.manualSync({ adminApproved: true, source: 'approved-via-whatsapp' }),
                {
                    source: 'reminder',
                    products: (stats?.total_products || 0).toLocaleString()
                }
            );
        } catch (err) {
            console.error('Sync reminder error:', err.message);
        }
    }, SYNC_REMINDER_INTERVAL);
} else {
    console.log('⚠️ MONGODB_URI not set, sync disabled');
}
        console.log('📥 Preloading brand logos...');
        const { preloadAllLogos } = require('./modules/brand-collage');
        await preloadAllLogos();
        console.log('✅ Brand logos preloaded');

        const stats = await db.getStats();
        TOTAL_PRODUCTS = stats.total_products || 0;
        if (stats.total_products === 0) {
            console.log('📦 No products found. Starting background import...');
            setImmediate(importCSVInBackground);
        } else {
            console.log(`📦 ${stats.total_products} products already in database`);
            importProgress = stats.total_products;
            isDbReady = true;
            dbReadyMessage = 'Database ready';
            await alertSystem.sendImportCompleteAlert(stats.total_products);
        }
// ============================================================
// 🆕 INITIALIZE ENHANCED MODULES
// ============================================================

// Initialize Customer Engagement
if (customerEngagement && typeof customerEngagement.initialize === 'function') {
    try {
        await customerEngagement.initialize();
        console.log('✅ Customer Engagement System initialized!');
    } catch (err) {
        console.error('❌ Engagement init error:', err.message);
    }
} else if (customerEngagement) {
    console.log('✅ Customer Engagement loaded (no initialization needed)');
} else {
    console.log('⚠️ Customer Engagement not available');
}

// Initialize Order Router
if (orderRouter && typeof orderRouter.initialize === 'function') {
    try {
        await orderRouter.initialize();
        console.log('✅ Order Router initialized!');
    } catch (err) {
        console.error('❌ Order Router init error:', err.message);
    }
} else if (orderRouter) {
    console.log('✅ Order Router loaded (no initialization needed)');
} else {
    console.log('⚠️ Order Router not available');
}

// Initialize Supplier Portal
if (supplierPortal && typeof supplierPortal.initialize === 'function') {
    try {
        await supplierPortal.initialize();
        console.log('✅ Supplier Portal initialized!');
    } catch (err) {
        console.error('❌ Supplier Portal init error:', err.message);
    }
} else if (supplierPortal) {
    console.log('✅ Supplier Portal loaded (no initialization needed)');
} else {
    console.log('⚠️ Supplier Portal not available');
}

// Initialize Product Coverage
if (productCoverage && typeof productCoverage.initialize === 'function') {
    try {
        await productCoverage.initialize();
        console.log('✅ Product Coverage initialized!');
    } catch (err) {
        console.error('❌ Product Coverage init error:', err.message);
    }
} else if (productCoverage) {
    console.log('✅ Product Coverage loaded (no initialization needed)');
} else {
    console.log('⚠️ Product Coverage not available');
}
        if (brandManager && brandManager.updateBrands) {
            try {
                await brandManager.updateBrands();
                console.log(`🎨 Brand Manager initialized: ${brandManager.getActiveBrands ? brandManager.getActiveBrands().length : 0} active brands`);
            } catch (err) {
                console.error('❌ Brand Manager init error:', err.message);
            }
        }

        if (dealerIntelligence && dealerIntelligence.init) {
            dealerIntelligence.init();
        }

      //  scheduler.startScheduler();
        
        console.log('✅ Scheduler started');

        if (fileWatcher && fileWatcher.startWatching) {
            console.log('🔄 Starting dynamic file watcher with fixes...');
            fileWatcher.startWatching({
                scanInterval: 60000,
                importBatchSize: 1000
            });
            console.log('✅ Dynamic file watcher started');
        }

        app.listen(PORT, '0.0.0.0', () => {
            console.log(`🚀 Server Running On Port ${PORT}`);
            console.log(`🔗 Health Check: /health`);
            console.log(`📱 Webhook: /webhook`);
            console.log(`📊 Admin Dashboard: /api/admin/dashboard`);
            console.log(`🎙️ Voice Processing: ✅ Active (with rate limiter)`);
            console.log(`📸 Image Processing: ✅ Active (with rate limiter)`);
            console.log(`🤖 Gemini Rate Limiter: ✅ Active (2s delay, 3 retries)`);
            console.log(`📢 Alert System: ✅ Active`);
            console.log(`👑 Admin Features: ✅ Active (${ADMIN_PHONE})`);
            console.log(`📊 Excel/PDF Export: ✅ Active`);
            console.log(`🎨 Dynamic Brands: ✅ Active (Auto-update every 5 min)`);
            console.log(`🎨 Brand Collage: ✅ Active (All brands in one image)`);
            console.log(`💾 Memory: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`);
            console.log(`⏱️ Response Timeout: ${CONFIG.responseTimeout}ms`);
            console.log(`⏱️ Gemini Timeout: ${CONFIG.geminiTimeout}ms`);
            console.log(`📦 Database Status: ${isDbReady ? '✅ Ready' : '⏳ Loading'}`);
            console.log('====================================');
                // 📦 Log module status
            console.log('📦 Module Status:');
            console.log(`   🔄 Order Router: ${orderRouter ? '✅ Loaded' : '❌ Not Loaded'}`);
            console.log(`   🏢 Supplier Portal: ${supplierPortal ? '✅ Loaded' : '❌ Not Loaded'}`);
            console.log(`   💬 Customer Engagement: ${customerEngagement ? '✅ Loaded' : '❌ Not Loaded'}`);
            console.log(`   📊 Product Coverage: ${productCoverage ? '✅ Loaded' : '❌ Not Loaded'}`);
            console.log(`   👤 Pending Registrations: ${pendingRegistration ? pendingRegistration.size : 0}`);
            console.log('====================================');
        });

    } catch (error) {
        console.error('❌ Startup error:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

process.on('SIGTERM', () => { console.log('🛑 Shutting down...'); process.exit(0); });
process.on('SIGINT', () => { console.log('🛑 Shutting down...'); process.exit(0); });
process.on('uncaughtException', (error) => { console.error('❌ Uncaught Exception:', error.message); });
process.on('unhandledRejection', (reason) => { console.error('❌ Unhandled Rejection:', reason); });

startServer();

module.exports = { app };
