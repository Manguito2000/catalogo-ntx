/*FASE0*/
/* formato venezolano: 1.234,56 (punto de miles, coma decimal) */
const nVE = (n, d) => { d = d == null ? 2 : d; const x = Math.round(Math.abs(Number(n) || 0) * Math.pow(10, d)) / Math.pow(10, d); const [e, f] = x.toFixed(d).split("."); return (Number(n) < 0 && x > 0 ? "−" : "") + e.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (f ? "," + f : ""); };
const NI = (() => { const s = p => `<svg class="ni" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`; return {
  nota: s('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>'), pin: s('<path d="M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>'),
  ok: s('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), recibo: s('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
  chat: s('<path d="M4 5h16v11H9l-5 4z"/>'), campana: s('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>') }; })();
const ntxBadge = n => { try{ if(navigator.setAppBadge){ if(n > 0) navigator.setAppBadge(n); else navigator.clearAppBadge(); } }catch(_){} };
/*FIN-FASE0*/
