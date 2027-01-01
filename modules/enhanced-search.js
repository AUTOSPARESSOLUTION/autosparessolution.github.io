// ============================================================
// 🔍 ENHANCED PRODUCT SEARCH - WITH IMAGES
// ============================================================

const db = require('./database');
const { resolvePartStockAndSource } = require('./distributor-stock');

// ============================================================
// 🛠️ HELPER FUNCTIONS
// ============================================================

const CONFIG = {
    businessPhone: process.env.PHONE || "9830300193",
    phoneNumberId: process.env.ID,
    accessToken: process.env.TOKEN
};

const ADMIN_PHONE = process.env.ADMIN_PHONE || "9830300193";

function isAdmin(phone) {
    if (!phone) return false;
    const normalizedFrom = phone.replace(/\D/g, '');
    const normalizedAdmin = ADMIN_PHONE.replace(/\D/g, '');
    return normalizedFrom === normalizedAdmin;
}

async function sendWhatsAppMessage(to, message) {
    const maxRetries = 3;
    let retries = 0;

    while (retries < maxRetries) {
        try {
            const normalizedPhone = to.replace(/\D/g, '');
            const url = `https://graph.facebook.com/v23.0/${CONFIG.phoneNumberId}/messages`;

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
                await new Promise(resolve => setTimeout(resolve, delay));
            } else {
                throw error;
            }
        }
    }
}

// ============================================================
// 📸 SEND IMAGE AS ACTUAL IMAGE (Not Link)
// ============================================================

async function sendImageMessage(to, imageUrl, caption) {
    try {
        const normalizedPhone = to.replace(/\D/g, '');

        console.log(`📸 Downloading image from: ${imageUrl}`);

        const response = await fetch(imageUrl);
        if (!response.ok) throw new Error(`Download failed: ${response.status}`);
        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        const ext = imageUrl.split('.').pop().toLowerCase();
        let mimeType = 'image/png';
        if (ext === 'jpg' || ext === 'jpeg') mimeType = 'image/jpeg';
        else if (ext === 'gif') mimeType = 'image/gif';
        else if (ext === 'webp') mimeType = 'image/webp';

        console.log(`📸 Uploading image to WhatsApp (${buffer.length} bytes)`);

        const formData = new FormData();
        const blob = new Blob([buffer], { type: mimeType });
        formData.append('file', blob, `product.${ext}`);
        formData.append('messaging_product', 'whatsapp');
        formData.append('type', mimeType);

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
            throw new Error('Failed to upload image');
        }

        console.log(`📸 Image uploaded, ID: ${uploadResult.id}`);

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
            const errorText = await sendResponse.text();
            throw new Error(`Send failed: ${sendResponse.status} - ${errorText}`);
        }

        const result = await sendResponse.json();
        console.log(`📸 Image sent to ${normalizedPhone}`);
        return result;

    } catch (error) {
        console.error('❌ Image send error:', error.message);
        await sendWhatsAppMessage(to,
            `📸 *Product Image:*\n${imageUrl}\n\n${caption || ''}`
        );
        return null;
    }
}

// ============================================================
// 📦 DISTRIBUTOR AVAILABILITY HELPER
// ============================================================

async function getDistributorAvailability(part, systemStock) {
    try {
        const info = await resolvePartStockAndSource(part, null, systemStock);
        const hasDist =
            info.existsInDistributor &&
            !info.isOutOfStock &&
            Number(info.availableQty || 0) > 0;

        return {
            isOutOfStock: !hasDist,
            availableQty: hasDist ? Number(info.availableQty || 0) : 0,
            source: info.source || 'LOCAL',
            sourceName: info.sourceName || '',
            distributorSummary: info.distributorSummary || '',
            existsInDistributor: !!info.existsInDistributor
        };
    } catch (err) {
        console.log(`⚠️ Distributor availability error: ${err.message}`);
        return {
            isOutOfStock: true,
            availableQty: 0,
            source: 'LOCAL',
            sourceName: '',
            distributorSummary: '',
            existsInDistributor: false
        };
    }
}

// ============================================================
// 🔍 ENHANCED SEARCH - WITH IMAGES
// ============================================================

async function searchProducts(text, from) {
    try {
        const query = text.trim();
        console.log(`🔍 Enhanced search: "${query}"`);

        const isAdminUser = isAdmin(from);

        const partMatch = query.match(/\b([A-Z0-9]{5,20})\b/i);
        if (!partMatch) {
            await searchByDescription(query, from);
            return;
        }

        const partNumber = partMatch[1].toUpperCase();
        console.log(`🔍 Looking for part: "${partNumber}"`);

        let master = null;

        try {
            master = await db.getProductExact(partNumber);
            console.log(`📊 Method 1 (getProductExact): ${master ? 'Found ' + master.part : 'Not found'}`);
        } catch (err) {
            console.log(`⚠️ Method 1 failed: ${err.message}`);
        }

        if (!master) {
            try {
                master = await db.db.get(
                    `SELECT * FROM products WHERE part = ?`,
                    [partNumber]
                );
                console.log(`📊 Method 2 (raw query): ${master ? 'Found ' + master.part : 'Not found'}`);
            } catch (err) {
                console.log(`⚠️ Method 2 failed: ${err.message}`);
            }
        }

        if (!master) {
            try {
                master = await db.db.get(
                    `SELECT * FROM products WHERE part COLLATE NOCASE = ?`,
                    [partNumber]
                );
                console.log(`📊 Method 3 (COLLATE NOCASE): ${master ? 'Found ' + master.part : 'Not found'}`);
            } catch (err) {
                console.log(`⚠️ Method 3 failed: ${err.message}`);
            }
        }

        if (!master) {
            try {
                const results = await db.db.all(
                    `SELECT * FROM products WHERE part LIKE ? LIMIT 1`,
                    [`%${partNumber}%`]
                );
                if (results && results.length > 0) {
                    master = results[0];
                    console.log(`📊 Method 4 (LIKE): Found ${master.part}`);
                } else {
                    console.log(`📊 Method 4 (LIKE): Not found`);
                }
            } catch (err) {
                console.log(`⚠️ Method 4 failed: ${err.message}`);
            }
        }

        if (!master) {
            console.log(`❌ Product NOT found: ${partNumber}`);
            await handleProductNotFound(from, partNumber, query);
            return;
        }

        console.log(`✅ Product FOUND: ${master.part} - ${master.description}`);

        // 🆕 Distributor-based availability
        const distAvail = await getDistributorAvailability(master.part, master.stock);

        let suppliers = [];
        try {
            suppliers = await db.db.all(`
                SELECT s.id as supplier_id, s.name as supplier_name, s.phone,
                       si.quantity, si.price, si.last_updated
                FROM supplier_inventory si
                JOIN suppliers s ON si.supplier_id = s.id
                WHERE si.part = ? AND si.is_active = 1 AND si.quantity > 0
                ORDER BY si.price ASC, si.quantity DESC
            `, [partNumber]);
        } catch (err) {
            console.log(`⚠️ Supplier query failed: ${err.message}`);
            suppliers = [];
        }

        if (!suppliers) suppliers = [];
        if (!Array.isArray(suppliers)) suppliers = [suppliers];

        const totalSupplierStock = suppliers.reduce((sum, s) => sum + (parseInt(s.quantity) || 0), 0);

        // 🆕 Use distributor stock as "company" stock
        const masterStock = distAvail.availableQty;
        const totalAvailable = masterStock + totalSupplierStock;
        const hasMasterStock = masterStock > 0;
        const hasSupplierStock = suppliers.length > 0;

        let bestPrice = null;
        let bestSupplierName = null;
        if (suppliers.length > 0) {
            const best = suppliers.reduce((min, s) => ((parseFloat(s.price) || 0) < (parseFloat(min.price) || 0) ? s : min), suppliers[0]);
            bestPrice = parseFloat(best.price) || null;
            bestSupplierName = best.supplier_name || null;
        }

        // ✅ Build response with image
        let reply = `🔍 *Product Details*\n━━━━━━━━━━━━━━━━━━━━\n\n`;

        let imageUrl = null;
        try {
            const productImageManager = require('./product-images');
            imageUrl = await productImageManager.getProductImage(master.part);
        } catch (err) {}

        if (imageUrl) {
            try {
                const imageResult = await sendImageMessage(from, imageUrl, `📸 ${master.part} - ${master.description || 'Product Image'}`);
                if (imageResult) {
                    console.log(`📸 Product image sent to ${from}`);
                }
            } catch (imgErr) {
                console.error('❌ Failed to send image:', imgErr.message);
                reply += `📸 *Product Image:*\n${imageUrl}\n\n`;
            }
        }

        if (master && master.part) {
            reply += `1. *${master.part}*\n`;
            reply += `📝 ${master.description || 'N/A'}\n`;
            if (master.brand) reply += `🏷️ Brand: ${master.brand}\n`;
            if (master.make) reply += `🚗 Make: ${master.make}\n`;
            if (master.model) reply += `🎯 Model: ${master.model}\n`;

            const listPrice = parseFloat(master.list_price) || 0;
            const mrpPrice = parseFloat(master.mrp) || 0;
            const billingPrice = parseFloat(master.billing_price) || 0;
            const priceWithGST = billingPrice * 1.18;

            if (listPrice > 0) reply += `💰 LIST PRICE: ₹${listPrice.toFixed(2)}\n`;
            if (mrpPrice > 0) reply += `💰 MRP PRICE: ₹${mrpPrice.toFixed(2)}\n`;

            // 🔒 Billing / incl. GST only for Admin
            if (isAdminUser && billingPrice > 0) {
                reply += `💳 Billing Price: ₹${billingPrice.toFixed(2)}\n`;
                reply += `💳 Price incl. GST: ₹${priceWithGST.toFixed(2)}\n`;
            }

            // 🆕 Distributor availability
            reply += `📦 ${distAvail.isOutOfStock ? '❌ Out of Stock' : `✅ ${distAvail.availableQty} pcs available`}`;

            if (isAdminUser && distAvail.distributorSummary) {
                reply += `\n📍 Source: *${distAvail.source}*`;
                reply += `\n🏢 ${distAvail.distributorSummary}`;
            }

            reply += `\n\n━━━━━━━━━━━━━━━━━━━━\n`;
            reply += `🏢 *PARTNER NETWORK AVAILABILITY*\n`;
            reply += `━━━━━━━━━━━━━━━━━━━━\n\n`;

            if (hasSupplierStock) {
                if (isAdminUser) {
                    reply += `📋 *Partner Details:*\n\n`;
                    suppliers.forEach((s, i) => {
                        reply += `${i + 1}. *${s.supplier_name || 'Unknown'}*\n`;
                        reply += `   📞 ${s.phone || 'N/A'}\n`;
                        reply += `   📦 ${parseInt(s.quantity) || 0} pcs available\n`;
                        if (s.price > 0) reply += `   💰 Price: ₹${parseFloat(s.price).toFixed(2)}\n`;
                        reply += `   🕐 ${s.last_updated ? new Date(s.last_updated).toLocaleString() : 'N/A'}\n\n`;
                    });
                } else {
                    reply += `👥 *Multiple Partners Available*\n`;
                    reply += `   📦 Total Stock: ${totalSupplierStock} pcs\n`;
                    if (bestPrice) reply += `   💰 Best Price: ₹${bestPrice.toFixed(2)}\n`;
                    if (bestSupplierName) reply += `   🏢 Best Partner: ${bestSupplierName}\n`;
                    reply += `   🔗 ${suppliers.length} partner(s) can fulfill this order\n`;
                    reply += `   🕐 Stock updated: ${new Date().toLocaleDateString()}\n\n`;
                }

                reply += `📊 *TOTAL AVAILABLE: ${totalAvailable} pcs*\n`;
                if (!isAdminUser && bestPrice) {
                    reply += `   💰 Best Partner Price: ₹${bestPrice.toFixed(2)}\n`;
                }
                reply += `   📦 Company Stock: ${masterStock} pcs\n`;
                reply += `   🏢 Partner Stock: ${totalSupplierStock} pcs\n`;
                reply += `   🔗 ${suppliers.length} partner(s)\n`;

                if (!isAdminUser) {
                    reply += `\n💡 *Note:* Order will be fulfilled by our partner network.\n`;
                }
            } else {
                reply += `❌ *Not available from partners*\n`;
                reply += `   💡 Only company stock available\n`;
                reply += `   📦 Total Stock: ${masterStock} pcs\n`;
            }

        } else {
            reply += `❌ *${partNumber}*\n📝 Product not found in database\n`;
        }

        reply += `\n━━━━━━━━━━━━━━━━━━━━\n`;
        reply += `🛒 *To Order:*\n`;
        reply += `   Send "${master?.part || partNumber} 2" to add to cart\n`;
        if (hasSupplierStock && !isAdminUser) {
            reply += `   (Will be fulfilled by our partner network)\n`;
        }
        reply += `\n📞 Call: ${CONFIG.businessPhone}`;

        await sendWhatsAppMessage(from, reply);

    } catch (error) {
        console.error('❌ Search error:', error.message);
        console.error('❌ Stack:', error.stack);
        await sendWhatsAppMessage(from, `⚠️ *Search Error*\n\nSomething went wrong. Please try again.\n📞 Call: ${CONFIG.businessPhone}`);
    }
}

async function searchByDescription(query, from) {
    try {
        const isAdminUser = isAdmin(from);

        const results = await db.db.all(`
            SELECT p.part, p.description, p.brand, p.make, p.model,
                   p.stock, p.list_price, p.mrp, p.billing_price,
                   COALESCE(SUM(si.quantity), 0) as supplier_stock,
                   COUNT(DISTINCT si.supplier_id) as supplier_count,
                   MIN(si.price) as best_price
            FROM products p
            LEFT JOIN supplier_inventory si ON p.part = si.part AND si.is_active = 1 AND si.quantity > 0
            WHERE p.description LIKE ?
               OR p.brand LIKE ?
               OR p.make LIKE ?
               OR p.model LIKE ?
               OR p.part LIKE ?
            GROUP BY p.part
            ORDER BY (p.stock + COALESCE(SUM(si.quantity), 0)) DESC
            LIMIT 10
        `, [`%${query}%`, `%${query}%`, `%${query}%`, `%${query}%`, `%${query.toUpperCase()}%`]);

        if (results.length === 0) {
            await sendWhatsAppMessage(from,
                `🔍 *No Results for "${query}"*\n\n💡 Try:\n   • Part number: "0801BA0285N"\n   • Brand: "RANE"\n   • Vehicle: "Maruti 800"\n\n📞 Call: ${CONFIG.businessPhone}`
            );
            return;
        }

        let reply = `🔍 *Search Results for "${query}"*\n━━━━━━━━━━━━━━━━━━━━\n\nFound ${results.length} result(s)\n\n`;

        let i = 0;
        for (const p of results) {
            i++;
            const distAvail = await getDistributorAvailability(p.part, p.stock);
            const supplierStock = parseInt(p.supplier_stock) || 0;
            const total = distAvail.availableQty + supplierStock;

            reply += `${i}. *${p.part}*\n`;
            reply += `📝 ${p.description || 'N/A'}\n`;
            if (p.brand) reply += `🏷️ Brand: ${p.brand}\n`;
            if (p.make) reply += `🚗 Make: ${p.make}\n`;
            if (p.model) reply += `🎯 Model: ${p.model}\n`;

            const billingPrice = parseFloat(p.billing_price) || 0;
            const priceWithGST = billingPrice * 1.18;

            // 🔒 Hide billing/incl GST from non-admin
            if (isAdminUser && billingPrice > 0) {
                reply += `💳 Price: ₹${priceWithGST.toFixed(2)} (incl. GST)\n`;
            }

            if (total > 0) {
                reply += `📦 ${total} pcs available`;
            } else {
                reply += `📦 ❌ Out of Stock`;
            }

            if (p.supplier_count > 0) {
                if (!isAdminUser) {
                    reply += ` (Partner Network)`;
                    if (p.best_price) {
                        reply += `\n   💰 Best Partner Price: ₹${parseFloat(p.best_price).toFixed(2)}`;
                    }
                } else {
                    reply += ` (${p.supplier_count} partner${p.supplier_count > 1 ? 's' : ''})`;
                    if (p.best_price) {
                        reply += `\n   💰 Best Partner Price: ₹${parseFloat(p.best_price).toFixed(2)}`;
                    }
                }
            }
            reply += `\n\n`;
        }

        reply += `━━━━━━━━━━━━━━━━━━━━\n🛒 To order: Send part number with quantity\n📞 Call: ${CONFIG.businessPhone}`;
        await sendWhatsAppMessage(from, reply);

    } catch (error) {
        console.error('❌ Description search error:', error.message);
        await sendWhatsAppMessage(from, `⚠️ *Search Error*\n\nPlease try again.\n📞 Call: ${CONFIG.businessPhone}`);
    }
}

async function handleProductNotFound(from, partNumber, query) {
    const similar = await db.db.all(`
        SELECT part, description, brand FROM products
        WHERE part LIKE ? OR description LIKE ?
        LIMIT 5
    `, [`${partNumber.slice(0, 8)}%`, `%${partNumber.slice(0, 6)}%`]);

    let reply = `🔍 *Product Not Found*\n━━━━━━━━━━━━━━━━━━━━\n\n❌ *${partNumber}*\n   Not found in our inventory\n\n`;
    if (similar.length > 0) {
        reply += `💡 *Similar Parts:*\n`;
        similar.forEach((p, i) => {
            reply += `   ${i + 1}. ${p.part} - ${p.description || 'N/A'}\n`;
        });
        reply += `\n`;
    }
    reply += `💡 *Suggestions:*\n   1️⃣ Check the part number spelling\n   2️⃣ Try a partial search\n   3️⃣ Describe the part\n\n📞 Call: ${CONFIG.businessPhone}`;
    await sendWhatsAppMessage(from, reply);
}

module.exports = {
    searchProducts,
    searchByDescription,
    handleProductNotFound
};
