// ============================================================
// 🔐 SYNC APPROVAL MODULE
// Every auto-sync must be approved by admin via WhatsApp
// ============================================================

const pending = new Map();
let counter = 0;
let notifyFn = null;
let timeoutMs = 15 * 60 * 1000; // 15 min default

function setNotifier(fn) { notifyFn = fn; }
function setTimeoutMs(ms) { timeoutMs = ms; }

async function request(type, description, executeFn, metadata = {}) {
    const id = `SYNC-${String(++counter).padStart(4, '0')}`;
    const requestedAt = new Date();

    const req = { id, type, description, executeFn, metadata, requestedAt, status: 'pending', timeoutId: null };

    req.timeoutId = setTimeout(async () => {
        if (!pending.has(id)) return;
        pending.delete(id);
        req.status = 'expired';
        if (notifyFn) {
            try {
                await notifyFn(
                    `⏱️ *Sync Request Expired*\n\n` +
                    `🆔 ${id}\n` +
                    `📋 ${description}\n\n` +
                    `No response in ${Math.round(timeoutMs / 60000)} min — sync will NOT run.`
                );
            } catch (_) {}
        }
    }, timeoutMs);

    pending.set(id, req);

    if (notifyFn) {
        try {
            const metaLines = Object.entries(metadata)
                .map(([k, v]) => `   • ${k}: ${v}`)
                .join('\n');
            await notifyFn(
                `🔔 *SYNC APPROVAL REQUIRED*\n` +
                `━━━━━━━━━━━━━━━━━━━━\n\n` +
                `🆔 ID: *${id}*\n` +
                `📋 Type: ${type}\n` +
                `📝 ${description}\n` +
                (metaLines ? `\n${metaLines}\n` : '') +
                `\n⏱️ Expires in ${Math.round(timeoutMs / 60000)} min\n\n` +
                `✅ Reply: *approve ${id}*\n` +
                `❌ Reply: *reject ${id}*`
            );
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
