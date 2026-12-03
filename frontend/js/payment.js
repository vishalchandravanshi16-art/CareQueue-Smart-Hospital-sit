// CareQueue payment UI module (demo mode; no live UPI verification)
window.CareQueuePayment = {
  qrFor(amount) {
    return amount >= 500 ? "assets/payment_emergency_500_qr.webp" : "assets/payment_normal_100_qr.webp";
  },
  markup(amount, title, includeProof = false) {
    const qr = this.qrFor(amount);
    return `<h3>${title}</h3>
      <p class="muted">Scan this UPI QR using any UPI app.</p>
      <div class="payment-amount">₹${amount}</div>
      <img class="payment-qr" src="${qr}" alt="UPI payment QR for ₹${amount}">
      <p class="upi-payee"><b>Vishal Singh</b><br>UPI ID: vishalchandravanshi16@oksbi</p><p class="muted">Pay the exact amount shown. Keep your UTR / UPI transaction reference number.</p>
      ${includeProof ? `<form id="paymentProofForm">
        <label class="field"><span>UTR / TRANSACTION ID</span><input name="utr_number" required minlength="6" maxlength="40" placeholder="Enter UPI transaction reference"></label>
        <label class="field"><span>PAYMENT SUCCESS SCREENSHOT</span><input name="payment_proof" type="file" accept="image/*" required></label>
        <p class="muted">Demo mode: uploaded proof will be checked by hospital Admin. This website cannot verify UPI payment automatically.</p>
        <div class="modal-actions"><button type="button" class="mini-btn" data-action="close-modal">Cancel</button><button class="btn btn-primary">Submit payment proof & get token</button></div>
      </form>` : `<div class="modal-actions"><button class="mini-btn" data-action="close-modal">Cancel</button><button class="btn btn-primary" id="demoPaidBtn">I have paid </button></div>`}`;
  }
};
