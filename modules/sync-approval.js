// ============================================================
// 🔐 SYNC APPROVAL MODULE (SPAM-PROOF)
// ============================================================

const pending = new Map();
let counter = 0;
let notifyFn = null;
let timeoutMs = 15 * 60 * 1000; // 15 min

// 🛡️ HARD COOLDOWN: minimum gap between WhatsApp approval prompts
const NOTIFY_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours (change to 30 days if needed)
let lastNotifyTime = 0;

function setNotifier(fn) { notifyFn = fn; }
function setTimeoutMs(ms) { timeoutMs = ms; }

async function request(type, description, executeFn, metadata = {}) {
    // 🛡️ Prevent stacking
    if (pending.size > 0) {
        const existingId = Array.from(pending.keys())[0];
        console.log(`⏭️ Sync request already pending (${existingId}) — skipping duplicate`);
        return existingId;
    }

    const id = `SYNC-${String(++counter).padStart(4, '0')}`;
    const requestedAt = new Date();
    const req = { id, type, description, executeFn, metadata, requestedAt, status: 'pending', timeoutId: null };

    // Silent expiry
    req.timeoutId = setTimeout(() => {
        if (pending.has(id)) {
            pending.delete(id);
            req.status = 'expired';
            console.log(`⏱️ Sync request ${id} expired silently (no WhatsApp message sent)`);
        }
    }, timeoutMs);

    pending.set(id, req);

    // 🛡️ COOLDOWN CHECK: Do not send WhatsApp prompt if recently sent
    const now = Date.now();
    if (now - lastNotifyTime < NOTIFY_COOLDOWN_MS) {
        console.log(`🔕 Sync prompt suppressed by cooldown (next allowed in ${Math.round((NOTIFY_COOLDOWN_MS - (now - lastNotifyTime)) / 60000)} min)`);
        return id;
    }

    if (notifyFn) {
        try {
            await notifyFn(
                `🔔 *SYNC APPROVAL REQUIRED*\n` +
                `━━━━━━━━━━━━━━━━━━━━\n\n` +
                `🆔 ID: *${id}*\n` +
                `📋 Type: ${type}\n` +
                `📝 ${description}\n\n` +
                `⏱️ Expires in ${Math.round(timeoutMs / 60000)} min\n\n` +
                `✅ Reply: *approve ${id}*\n` +
                `❌ Reply: *reject ${id}*`
            );
            lastNotifyTime = Date.now();
        } catch (e) {
            console.error('sync-approval notify error:', e.message);
        }
    }
    return id;
}

async function approve(id) {
    const req = pending.get(id);
    if (!req) return { success: false, reason: 'not_found', message: `❌ No pending sync with ID ${id}` };
    if (req.status !== 'pending') return { success: false, reason: 'not_pending', message: `❌ Sync ${id} is ${req.status}` };
    clearTimeout(req.timeoutId);
    req.status = 'approved';
    pending.delete(id);
    try {
        const result = await req.executeFn();
        return { success: true, message: `✅ Sync ${id} completed successfully`, result };
    } catch (err) {
        return { success: false, reason: 'execution_failed', message: `❌ Sync ${id} failed: ${err.message}`, error: err };
    }
}

function reject(id) {
    const req = pending.get(id);
    if (!req) return { success: false, reason: 'not_found', message: `❌ No pending sync with ID ${id}` };
    if (req.status !== 'pending') return { success: false, reason: 'not_pending', message: `❌ Sync ${id} is ${req.status}` };
    clearTimeout(req.timeoutId);
    req.status = 'rejected';
    pending.delete(id);
    return { success: true, message: `✅ Sync ${id} rejected — will NOT run` };
}

function list() {
    return Array.from(pending.values()).map(r => ({
        id: r.id, type: r.type, description: r.description, requestedAt: r.requestedAt
    }));
}

module.exports = { setNotifier, setTimeoutMs, request, approve, reject, list };
