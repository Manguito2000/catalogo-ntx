// Holded v2 simulado para las pruebas del receptor (GET y PUT de invoices). Guarda el precio que se le manda y, como el real, deja las fechas de los pagos en texto en la v1.
module.exports = (H, opts) => (metodo, ruta, b) => {
  const n = H.notas[ruta.split("/")[1]], es = x => Number(x || 0).toFixed(2).replace(".", ","); if (!n) return { codigo: 404, datos: null };
  if (opts.v2Falla) return { codigo: 403, datos: null };
  if (metodo === "get") return { codigo: 200, datos: { id: n.id, document_number: n.docNumber, contact_id: n.contact, description: n.desc, notes: n.notes, date: n.date, due_date: n.dueDate, discount: es(n.discount), tags: n.tags, currency: n.currency, currency_change: "1.00", custom_fields: [],
    lines: n.products.map(l => ({ name: l.name, type: "product", description: l.desc || "", price: es(l.price), units: es(l.units), discount: es(l.discount), tax: String(l.tax || 0), taxes: ["s_tax_0"], tags: [], product_id: l.productId || null, variant_id: l.variantId || null, account: l.account || null, cost_price: "1,06" })) } };
  H.puts.push(b); n.contact = b.contact_id; n.desc = b.description; n.notes = b.notes; n.date = b.date; n.dueDate = b.due_date; n.currency = b.currency; n.tags = b.tags || []; n.discount = b.discount || 0;
  n.products = b.items.map(i => ({ name: i.name, desc: i.description, price: Number(i.price), units: i.units, discount: i.discount || 0, tax: 0, sku: i.sku || "", productId: i.product_id || null, variantId: i.variant_id || null, account: i.account || null }));
  if (opts.itemsRompe && !H.rompio) { n.products[0].price += 1; H.rompio = 1; }
  n.subtotal = Math.round(n.products.reduce((s, l) => s + Math.round(l.price * l.units * (100 - l.discount)) / 100, 0) * 100) / 100;
  n.total = Math.round(n.subtotal * (100 - n.discount)) / 100; n.paymentsPending = Math.round((n.total - (n.paymentsTotal || 0)) * 100) / 100;
  (n.paymentsDetail || []).forEach(p => { if (typeof p.date === "number") p.date = new Date(p.date * 1000).toISOString().replace(".000Z", "+00:00"); });
  return { codigo: 200, datos: { id: n.id } };
};
