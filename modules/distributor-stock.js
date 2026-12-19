const db = require('./database');
const XLSX = require('xlsx');

function normalizePart(p) {
    return String(p || '').trim().toUpperCase().replace(/\s+/g, '');
}

async function ensureDistributorTable() {
    await new Promise((resolve) => {
        db.db.run(`
            CREATE TABLE IF NOT EXISTS distributor_stock (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                part TEXT NOT NULL,
                distributor_name TEXT NOT NULL,
                location TEXT NOT NULL,
                quantity INTEGER DEFAULT 0,
                description TEXT,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(part, distributor_name, location)
            )
        `, [], () => resolve());
    });
}

async function processDistributorFile(fileBuffer, filename) {
    try {
        await ensureDistributorTable();

        const cleanName = String(filename || '').replace(/\.(xlsx|xls|csv)$/i, '').trim();
        const location = /out|outstation|outside/i.test(cleanName) ? 'OUTSTATION' : 'LOCAL';
        const distName = cleanName
            .replace(/local|outstation|outside|out/gi, '')
            .replace(/[-_]+/g, ' ')
            .trim() || 'Default Distributor';

        // Replace only this distributor + location stock
        await new Promise((resolve) => {
            db.db.run(
                `DELETE FROM distributor_stock
                 WHERE UPPER(TRIM(distributor_name)) = UPPER(TRIM(?))
                   AND UPPER(TRIM(location)) = ?`,
                [distName, location],
                () => resolve()
            );
        });

        const workbook = XLSX.read(fileBuffer, { type: 'buffer' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonData = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

        let partCol = -1, descCol = -1, qtyCol = -1, headerRow = -1;

        for (let i = 0; i < Math.min(jsonData.length, 15); i++) {
            const row = jsonData[i] || [];
            const rowText = row.join(' ').toLowerCase();
            if (/(part|prt|sku|code|material|item)/.test(rowText) && /(qty|quantity|stock)/.test(rowText)) {
                headerRow = i;
                for (let j = 0; j < row.length; j++) {
                    const cell = String(row[j] || '').toLowerCase().trim();
                    if (/(part|prt|sku|code|material|item)/.test(cell) && partCol === -1) partCol = j;
                    if (/(desc|description|name|particular)/.test(cell) && descCol === -1) descCol = j;
                    if (/(qty|quantity|stock)/.test(cell) && qtyCol === -1) qtyCol = j;
                }
                break;
            }
        }

        // Fallback: A=Part, B=Description, C=Qty
        if (partCol === -1) {
            partCol = 0;
            descCol = 1;
            qtyCol = 2;
            headerRow = -1;
        }

        let imported = 0;

        for (let i = 0; i < jsonData.length; i++) {
            if (i === headerRow) continue;
            const row = jsonData[i];
            if (!row || row.length === 0) continue;

            const rawPart = row[partCol] !== undefined ? row[partCol] : row[0];
            const part = normalizePart(rawPart);
            if (!part || part.length < 3) continue;
            if (/^(part|prt|sku|code|material|item)/i.test(part)) continue;

            const desc = descCol !== -1 && row[descCol] !== undefined
                ? String(row[descCol]).trim()
                : (row[1] !== undefined ? String(row[1]).trim() : '');

            const qtyRaw = qtyCol !== -1 && row[qtyCol] !== undefined ? row[qtyCol] : row[2];
            let qty = 0;
            if (typeof qtyRaw === 'number') {
                qty = Math.max(0, Math.round(qtyRaw));
            } else if (typeof qtyRaw === 'string') {
                const parsed = parseFloat(qtyRaw.replace(/,/g, '').trim());
                if (!isNaN(parsed)) qty = Math.max(0, Math.round(parsed));
            }

            await new Promise((resolve) => {
                db.db.run(
                    `INSERT INTO distributor_stock
                     (part, distributor_name, location, quantity, description, updated_at)
                     VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                     ON CONFLICT(part, distributor_name, location) DO UPDATE SET
                        quantity = excluded.quantity,
                        description = excluded.description,
                        updated_at = CURRENT_TIMESTAMP`,
                    [part, distName, location, qty, desc],
                    () => resolve()
                );
            });

            imported++;
        }

        return { success: true, distName, location, imported };
    } catch (err) {
        console.error('Distributor Upload Error:', err.message);
        return { success: false, error: err.message };
    }
}

async function getDistributorRowsForPart(part) {
    try {
        await ensureDistributorTable();
        const norm = normalizePart(part);
        if (!norm) return [];

        return await new Promise((resolve) => {
            db.db.all(
                `SELECT distributor_name, location, quantity, description
                 FROM distributor_stock
                 WHERE REPLACE(UPPER(TRIM(part)), ' ', '') = ?`,
                [norm],
                (err, rows) => resolve(rows || [])
            );
        });
    } catch (err) {
        return [];
    }
}

async function getDistributorsForPart(part) {
    const rows = await getDistributorRowsForPart(part);
    return rows.filter(r => Number(r.quantity) > 0);
}

/**
 * Daily stock + source resolver
 * - If part exists in distributor Excel:
 *      qty>0 in OUT only -> OUTSTATION
 *      qty>0 in LOCAL only -> LOCAL
 *      qty>0 in both -> preferred source or LOCAL
 *      all qty<=0 -> Out of Stock
 * - If not in any distributor Excel: fallback to prices.csv stock, default LOCAL.
 */
async function resolvePartStockAndSource(part, preferredSource = null, systemStock = null) {
    const rows = await getDistributorRowsForPart(part);
    const existsInDistributor = rows.length > 0;

    const localRows = rows.filter(r => String(r.location).toUpperCase() !== 'OUTSTATION');
    const outRows = rows.filter(r => String(r.location).toUpperCase() === 'OUTSTATION');

    const localQty = localRows.reduce((sum, r) => sum + Number(r.quantity || 0), 0);
    const outQty = outRows.reduce((sum, r) => sum + Number(r.quantity || 0), 0);

    const pref = String(preferredSource || '').toUpperCase();
    const prefIsOut = pref.includes('OUT');

    if (existsInDistributor) {
        if (localQty <= 0 && outQty <= 0) {
            const source = (prefIsOut && outRows.length > 0)
                ? 'OUTSTATION'
                : (localRows.length > 0 ? 'LOCAL' : (outRows.length > 0 ? 'OUTSTATION' : 'LOCAL'));
            return { source, isOutOfStock: true, existsInDistributor: true, localQty, outQty, rows };
        }

        let source;
        if (prefIsOut && outQty > 0) source = 'OUTSTATION';
        else if (pref === 'LOCAL' && localQty > 0) source = 'LOCAL';
        else if (outQty > 0 && localQty <= 0) source = 'OUTSTATION';
        else if (localQty > 0 && outQty <= 0) source = 'LOCAL';
        else source = prefIsOut ? 'OUTSTATION' : 'LOCAL';

        return { source, isOutOfStock: false, existsInDistributor: true, localQty, outQty, rows };
    }

    const sysStock = systemStock !== null && systemStock !== undefined ? Number(systemStock) : null;
    return {
        source: prefIsOut ? 'OUTSTATION' : 'LOCAL',
        isOutOfStock: sysStock !== null ? sysStock <= 0 : false,
        existsInDistributor: false,
        localQty: 0,
        outQty: 0,
        rows: []
    };
}

module.exports = {
    processDistributorFile,
    getDistributorsForPart,
    getDistributorRowsForPart,
    resolvePartStockAndSource,
    ensureDistributorTable,
    normalizePart
};123
