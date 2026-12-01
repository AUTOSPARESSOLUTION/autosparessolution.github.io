// modules/mongo-sync.js  —  COMPLETE REPLACEMENT
// 🔐 Auto-sync is disabled unless MONGO_AUTO_SYNC=true
// ✅ Admin WhatsApp approval bypasses the guard
// ✅ Incremental sync — only changed rows go up

const { MongoClient } = require('mongodb');
const path = require('path');
const fs = require('fs');
const db = require('./database');

// ============================================================
// 🔐 AUTO-SYNC GUARD
// ============================================================
const AUTO_SYNC_ENABLED = process.env.MONGO_AUTO_SYNC === 'true';

const STATE_FILE = path.join(__dirname, '..', 'data', 'mongo-sync-state.json');

let client = null;
let mongoDb = null;
let syncInterval = null;
let isRunning = false;
let lastSyncAt = loadState().lastSyncAt || null;
let lastSyncResult = null;

function loadState() {
    try {
        if (fs.existsSync(STATE_FILE)) return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    } catch (_) {}
    return {};
}

function saveState(state) {
    try {
        const dir = path.dirname(STATE_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
    } catch (err) {
        console.error('mongo-sync: saveState failed:', err.message);
    }
}

async function connectMongo() {
    if (client && mongoDb) return { alreadyConnected: true };
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI not set');

    client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 15000,
        socketTimeoutMS: 120000,
        connectTimeoutMS: 15000,
        maxPoolSize: 5,
        retryWrites: true,
        retryReads: true
    });

    await client.connect();
    mongoDb = client.db(process.env.MONGODB_DB || 'assist');
    console.log('✅ MongoDB connected');
    return { connected: true };
}

function startAutoSync(interval) {
    if (!AUTO_SYNC_ENABLED) {
        console.log('🔐 startAutoSync() blocked — set MONGO_AUTO_SYNC=true to enable');
        return false;
    }
    if (syncInterval) clearInterval(syncInterval);
    syncInterval = setInterval(async () => {
        if (!AUTO_SYNC_ENABLED) return;
        try { await manualSync({ adminApproved: false, source: 'auto' }); }
        catch (err) { console.error('auto-sync error:', err.message); }
    }, interval);
    console.log(`✅ Auto-sync started (${interval}ms)`);
    return true;
}

function stopAutoSync() {
    if (syncInterval) { clearInterval(syncInterval); syncInterval = null; }
}

async function manualSync(opts = {}) {
    if (!opts.adminApproved && !AUTO_SYNC_ENABLED) {
        console.log('🔐 manualSync() blocked — not admin-approved');
        return { blocked: true, reason: 'auto-sync-disabled' };
    }
    if (isRunning) {
        console.log('⏳ Sync already in progress');
        return { skipped: true, reason: 'already-running' };
    }

    isRunning = true;
    const startedAt = Date.now();
    const result = { tables: {}, failed: {} };

    try {
        if (!mongoDb) await connectMongo();

        const tables = [
            { name: 'customers', ts: 'updated_at' },
            { name: 'suppliers', ts: 'updated_at' },
            { name: 'supplier_access', ts: 'created_at' },
            { name: 'delivery_boys', ts: 'updated_at' },
            { name: 'carts', ts: 'updated_at' },
            { name: 'orders', ts: 'updated_at' },
            { name: 'sales_invoices', ts: 'updated_at' },
            { name: 'purchase_invoices', ts: 'updated_at' },
            { name: 'customer_payments', ts: 'payment_date' },
            { name: 'supplier_payments', ts: 'payment_date' },
            { name: 'deliveries', ts: 'updated_at' },
            { name: 'products', ts: 'updated_at' }
        ];

        console.log(`🔄 Starting ${opts.source || 'manual'} sync (incremental)`);

        for (const t of tables) {
            try {
                const rows = await fetchChanged(t.name, t.ts);
                if (rows.length === 0) {
                    console.log(`⏭️ No changes in ${t.name}`);
                    continue;
                }
                console.log(`📤 Syncing ${rows.length} rows from ${t.name}...`);
                await bulkUpsert(t.name, rows);
                result.tables[t.name] = rows.length;
                console.log(`✅ Synced ${rows.length} records to ${t.name}`);
            } catch (err) {
                result.failed[t.name] = err.message;
                console.error(`❌ Sync failed for ${t.name}:`, err.message);
            }
        }

        lastSyncAt = new Date().toISOString();
        saveState({ lastSyncAt });
        lastSyncResult = { ...result, finishedAt: lastSyncAt, durationMs: Date.now() - startedAt };

        const count = Object.keys(result.tables).length;
        console.log(`✅ Sync complete: ${count}/${tables.length} tables in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`);
        return { success: true, ...result, lastSyncAt };
    } catch (err) {
        console.error('❌ Sync failed:', err.message);
        return { success: false, error: err.message };
    } finally {
        isRunning = false;
    }
}

async function fetchChanged(tableName, timestampCol) {
    const exists = await new Promise(r => {
        db.db.get(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`, [tableName], (e, row) => r(!!row));
    });
    if (!exists) return [];

    const cols = await new Promise(r => {
        db.db.all(`PRAGMA table_info(${tableName})`, [], (e, rows) => r(e ? [] : rows.map(x => x.name)));
    });

    const hasTs = cols.includes(timestampCol);
    const query = (hasTs && lastSyncAt)
        ? `SELECT * FROM ${tableName} WHERE ${timestampCol} > ? OR ${timestampCol} IS NULL`
        : `SELECT * FROM ${tableName}`;
    const params = (hasTs && lastSyncAt) ? [lastSyncAt] : [];

    return await new Promise(r => {
        db.db.all(query, params, (e, rows) => r(e ? [] : (rows || [])));
    });
}

async function bulkUpsert(name, rows) {
    const col = mongoDb.collection(name);
    const BATCH = 500;
    for (let i = 0; i < rows.length; i += BATCH) {
        const batch = rows.slice(i, i + BATCH);
        const ops = batch.map(row => ({
            updateOne: {
                filter: { _id: primaryKey(name, row) },
                update: { $set: row },
                upsert: true
            }
        }));
        try {
            await col.bulkWrite(ops, { ordered: false });
        } catch (err) {
            console.log(`⚠️ Bulk write failed (${err.message}), reconnecting...`);
            await connectMongo();
            await col.bulkWrite(ops, { ordered: false });
        }
    }
}

function primaryKey(name, row) {
    if (name === 'products') return row.part;
    if (name === 'customers' || name === 'suppliers') return row.phone || row.id;
    if (name === 'orders') return row.order_id || row.id;
    if (name === 'sales_invoices' || name === 'purchase_invoices') return row.invoice_no || row.id;
    if (name === 'customer_payments') return row.receipt_no || row.id;
    if (name === 'supplier_payments') return row.payment_id || row.id;
    if (name === 'deliveries') return row.delivery_id || row.id;
    return row.id;
}

async function forceSyncProductsNow() {
    if (!mongoDb) await connectMongo();
    try {
        const rows = await new Promise(r => {
            db.db.all(`SELECT * FROM products`, [], (e, x) => r(e ? [] : (x || [])));
        });
        console.log(`📤 Force-syncing ${rows.length} products...`);
        await bulkUpsert('products', rows);
        console.log(`✅ Force-synced ${rows.length} products`);
        return true;
    } catch (err) {
        console.error('❌ Force sync failed:', err.message);
        return false;
    }
}

function getSyncStatus() {
    return {
        isConnected: !!mongoDb,
        isRunning,
        isEnabled: !!syncInterval,
        autoSyncEnabled: AUTO_SYNC_ENABLED,
        interval: syncInterval ? 'active' : 'inactive',
        lastSyncAt,
        lastResult: lastSyncResult
    };
}

async function searchProductsInMongo(query, limit = 10) {
    if (!mongoDb) { try { await connectMongo(); } catch (_) { return []; } }
    try {
        const col = mongoDb.collection('products');
        const safeLimit = Math.min(parseInt(limit) || 10, 50);
        const regex = new RegExp(escapeRegex(query), 'i');
        return await col.find({
            $or: [{ part: regex }, { description: regex }, { brand: regex }]
        }).limit(safeLimit).toArray();
    } catch (err) {
        console.error('mongo search error:', err.message);
        return [];
    }
}

function escapeRegex(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

module.exports = {
    connectMongo,
    startAutoSync,
    stopAutoSync,
    manualSync,
    forceSyncProductsNow,
    getSyncStatus,
    searchProductsInMongo,
    isAutoSyncEnabled: () => AUTO_SYNC_ENABLED
};
