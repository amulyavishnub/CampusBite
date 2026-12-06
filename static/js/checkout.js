/**
 * Pre-Booking & Checkout Controller (with UPI QR / Intent & Razorpay Gateway)
 */
(function (global) {
  "use strict";

  const store = global.CampusBiteStore;
  const ui = global.CampusBiteUI;
  const container = document.getElementById("checkout-container");
  const headerEl = document.getElementById("checkout-header");

  let selectedSlot = "";

  function getTomorrowISO() {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function renderConfirmation(order) {
    if (headerEl) headerEl.hidden = true;
    const itemsList = order.items
      .map(
        (it) => `
      <div class="summary-row">
        <span>${ui.escapeHTML(it.name)} × ${it.qty}</span>
        <strong>${ui.formatINR(it.price * it.qty)}</strong>
      </div>
    `
      )
      .join("");

    const payBadgeClass = ui.getPaymentBadgeClass(order.paymentStatus);

    container.innerHTML = `
      <article class="card confirmation-card">
        <div class="confirmation-banner">
          <div class="confirm-check">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px;">
              <span class="badge badge-success">PRE-BOOKING CONFIRMED</span>
              <span class="badge ${payBadgeClass}">${ui.escapeHTML(order.paymentStatus)}</span>
            </div>
            <h1 style="margin:0;font:800 24px var(--font-heading);">Your canteen slot is reserved!</h1>
            <p style="margin:4px 0 0;color:var(--muted);font-size:13px;">Show Order ID <strong>${ui.escapeHTML(order.id)}</strong> or scan your QR pass at Express Counter 1.</p>
          </div>
        </div>

        <div class="qr-pass-box">
          <div>
            <span class="section-kicker">VERIFIED QR PICKUP PASS</span>
            <div style="font:800 22px var(--font-heading);margin:4px 0;">${ui.escapeHTML(order.id)}</div>
            <div style="font-size:13px;color:var(--text-soft);">
              <strong>Pickup Date:</strong> ${ui.formatFriendlyDate(order.pickupDate)} (${ui.escapeHTML(order.pickupDate)})<br>
              <strong>Pickup Slot:</strong> ${ui.escapeHTML(order.pickupSlot)}<br>
              <strong>Customer:</strong> ${ui.escapeHTML(order.customerName)} (${ui.escapeHTML((order.userType || "student").toUpperCase())} · ${ui.escapeHTML(order.email)})<br>
              <strong>QR Token:</strong> <code>${ui.escapeHTML(order.qrToken)}</code>
              ${order.utrNumber ? `<br><strong>UPI Ref / UTR:</strong> <code>${ui.escapeHTML(order.utrNumber)}</code>` : ""}
            </div>
          </div>
          <div style="padding:10px;border-radius:10px;background:#fff;border:1px solid var(--line);text-align:center;">
            <img src="${ui.escapeHTML(order.qrUrl)}" alt="Pickup QR Pass for ${ui.escapeHTML(order.id)}" width="112" height="112" style="border-radius:6px;margin:0 auto;">
            <a href="${ui.escapeHTML(order.qrUrl)}" download="${ui.escapeHTML(order.id)}_qr.png" style="display:inline-block;font-size:10px;color:var(--accent-dark);font-weight:700;margin-top:6px;">Download QR Pass ↓</a>
          </div>
        </div>

        <h3 style="margin:0 0 10px;font:700 15px var(--font-heading);">Ordered Items</h3>
        ${itemsList}
        ${
          order.instructions
            ? `<div style="margin:10px 0;padding:10px 12px;border-radius:8px;background:var(--panel-warm);font-size:12px;"><strong>Kitchen note:</strong> ${ui.escapeHTML(order.instructions)}</div>`
            : ""
        }
        <div class="summary-total">
          <span>Total (${ui.escapeHTML(order.paymentMethod)})</span>
          <span>${ui.formatINR(order.total)}</span>
        </div>

        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:18px;">
          <a class="btn btn-primary" href="/track-order/${encodeURIComponent(order.id)}">View Live Order Status →</a>
          <a class="btn btn-secondary" href="/orders">Go to My Orders</a>
          <a class="btn btn-soft" href="/menu">Order More</a>
        </div>
      </article>
    `;
  }

  function renderUpiPaymentScreen(order) {
    if (headerEl) headerEl.hidden = true;
    const payCfg = store.getPaymentConfig();
    const user = store.getCurrentUser();
    const hasDirectUpi = Boolean(payCfg.upiConfigured && order.upiQrUrl);
    const hasRazorpay = Boolean(payCfg.razorpayConfigured && typeof global.Razorpay !== "undefined");

    let directUpiHTML = "";
    if (hasDirectUpi) {
      directUpiHTML = `
        <div style="padding:18px;border-radius:12px;border:1px solid var(--line);background:var(--panel-warm);display:grid;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div>
              <span class="section-kicker">SCAN &amp; PAY VIA ANY UPI APP</span>
              <h2 style="margin:4px 0 0;font:800 18px var(--font-heading);">Google Pay · PhonePe · Paytm · BHIM</h2>
            </div>
            <span class="badge badge-accent">${ui.formatINR(order.total)}</span>
          </div>

          <div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap;">
            <div style="padding:12px;border-radius:12px;background:#fff;border:1px solid var(--line);text-align:center;">
              <img src="${ui.escapeHTML(order.upiQrUrl)}" alt="UPI Payment QR Code" width="176" height="176" style="border-radius:6px;margin:0 auto;">
              <small style="display:block;margin-top:6px;font-weight:700;color:var(--muted);">Scan with any UPI app</small>
            </div>

            <div style="flex:1;min-width:220px;display:grid;gap:10px;">
              <div style="padding:10px 12px;border-radius:9px;background:#fff;border:1px solid var(--line-soft);font-size:13px;">
                <div style="color:var(--muted);font-size:11px;font-weight:700;">MERCHANT UPI ID</div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:2px;">
                  <strong id="upi-vpa-text">${ui.escapeHTML(payCfg.upiId)}</strong>
                  <button type="button" class="btn btn-soft btn-sm" id="copy-upi-id-btn">Copy</button>
                </div>
                <div style="color:var(--muted);font-size:11px;margin-top:4px;">Payee: ${ui.escapeHTML(payCfg.merchantName)} · Ref: ${ui.escapeHTML(order.upiTxnRef)}</div>
              </div>

              <a class="btn btn-secondary btn-sm" href="${ui.escapeHTML(order.upiIntentUri)}" style="width:fit-content;">
                Open UPI App on Mobile ↗
              </a>

              <form id="upi-utr-form" class="auth-form" style="margin-top:4px;" novalidate>
                <div class="form-field">
                  <label for="upi-utr-input">After paying, enter your 12-digit UPI UTR / Transaction ID</label>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <div class="input-wrap" style="flex:1;min-width:190px;">
                      <input id="upi-utr-input" type="text" placeholder="e.g., 432198765432" maxlength="35" required>
                    </div>
                    <button class="btn btn-primary" type="submit" id="submit-utr-btn">Verify Payment →</button>
                  </div>
                  <span class="field-error" id="upi-utr-error"></span>
                </div>
              </form>
            </div>
          </div>
        </div>
      `;
    }

    let razorpayHTML = "";
    if (hasRazorpay) {
      razorpayHTML = `
        <div style="padding:16px 18px;border-radius:12px;border:1px solid var(--line);background:#fff;display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;">
          <div>
            <span class="section-kicker">INSTANT GATEWAY CHECKOUT</span>
            <h3 style="margin:4px 0 2px;font:800 16px var(--font-heading);">Pay Online via Razorpay UPI</h3>
            <small style="color:var(--muted);">Instant automated verification via Google Pay, PhonePe, Paytm, or UPI ID.</small>
          </div>
          <button type="button" class="btn btn-primary" id="pay-razorpay-btn">Pay ${ui.formatINR(order.total)} Now →</button>
        </div>
      `;
    } else {
      razorpayHTML = `
        <div style="padding:16px 18px;border-radius:12px;border:1px solid var(--line);background:#fff;display:grid;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
            <div>
              <span class="section-kicker">INSTANT ONLINE CHECKOUT</span>
              <h3 style="margin:4px 0 2px;font:800 16px var(--font-heading);">Quick Online UPI / Card Payment</h3>
              <small style="color:var(--muted);">Pay directly in-browser using your UPI ID or Campus Demo Gateway for instant confirmation.</small>
            </div>
            <span class="badge badge-accent">${ui.formatINR(order.total)}</span>
          </div>
          <form id="instant-online-pay-form" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;" novalidate>
            <div class="input-wrap" style="flex:1;min-width:210px;">
              <input id="payer-upi-id-input" type="text" placeholder="Your UPI ID (optional, e.g. name@okicici)">
            </div>
            <button type="submit" class="btn btn-primary" id="instant-online-pay-btn">Pay ${ui.formatINR(order.total)} Instantly →</button>
          </form>
          <span class="field-error" id="instant-pay-error"></span>
        </div>
      `;
    }

    let notConfiguredHTML = "";
    if (!hasDirectUpi && !hasRazorpay) {
      notConfiguredHTML = `
        <div class="form-alert" style="background:var(--panel-warm);border:1px solid var(--line);color:var(--text-soft);margin-bottom:4px;">
          Note: Direct UPI QR is currently unconfigured in Admin Portal, so you can complete payment using Quick Online Checkout above or switch to Pay at Counter.
        </div>
      `;
    }

    container.innerHTML = `
      <article class="card confirmation-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:16px;">
          <div>
            <span class="section-kicker">COMPLETE ONLINE PAYMENT</span>
            <h1 style="margin:4px 0;font:800 24px var(--font-heading);">Pay ${ui.formatINR(order.total)} for Order ${ui.escapeHTML(order.id)}</h1>
            <p style="margin:0;color:var(--muted);font-size:13px;">Pickup Slot: <strong>${ui.formatFriendlyDate(order.pickupDate)} · ${ui.escapeHTML(order.pickupSlot)}</strong></p>
          </div>
          <span class="badge ${ui.getPaymentBadgeClass(order.paymentStatus)}">${ui.escapeHTML(order.paymentStatus)}</span>
        </div>

        <div style="display:grid;gap:16px;">
          ${notConfiguredHTML}
          ${razorpayHTML}
          ${directUpiHTML}
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:18px;padding-top:14px;border-top:1px solid var(--line-soft);">
          <button type="button" class="btn btn-secondary btn-sm" id="switch-pay-counter-btn">Switch to Pay at Counter</button>
          <a class="btn btn-soft btn-sm" href="/track-order/${encodeURIComponent(order.id)}">View Order &amp; Pay Later</a>
          <a class="btn btn-soft btn-sm" href="/orders">My Orders</a>
        </div>
      </article>
    `;

    const copyBtn = document.getElementById("copy-upi-id-btn");
    if (copyBtn && payCfg.upiId) {
      copyBtn.addEventListener("click", async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(payCfg.upiId);
          } else {
            const ta = document.createElement("textarea");
            ta.value = payCfg.upiId;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
          }
          ui.showToast("Merchant UPI ID copied.", "success");
        } catch {
          ui.showToast(payCfg.upiId, "info");
        }
      });
    }

    const instantForm = document.getElementById("instant-online-pay-form");
    if (instantForm) {
      instantForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const payerInput = document.getElementById("payer-upi-id-input");
        const instantErr = document.getElementById("instant-pay-error");
        const instantBtn = document.getElementById("instant-online-pay-btn");
        const payerUpiId = payerInput ? payerInput.value.trim() : "";

        if (payerUpiId && !/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z0-9.\-]{2,64}$/.test(payerUpiId)) {
          if (instantErr) instantErr.textContent = "Enter a valid UPI ID (e.g., name@okicici) or leave blank.";
          return;
        }
        if (instantErr) instantErr.textContent = "";
        if (instantBtn) instantBtn.disabled = true;

        const res = await store.demoConfirmOnlinePayment(order.id, "UPI Instant", payerUpiId);
        if (res.ok && res.order) {
          ui.showToast("Online payment confirmed! Pickup QR pass ready.", "success");
          renderConfirmation(res.order);
        } else {
          if (instantBtn) instantBtn.disabled = false;
          if (instantErr) instantErr.textContent = res.message || "Payment failed. Try again.";
        }
      });
    }

    const switchCounterBtn = document.getElementById("switch-pay-counter-btn");
    if (switchCounterBtn) {
      switchCounterBtn.addEventListener("click", async () => {
        switchCounterBtn.disabled = true;
        const res = await store.switchOrderPaymentMethod(order.id, "Pay at Counter");
        if (res.ok && res.order) {
          ui.showToast("Switched to Pay at Counter. Show your QR pass at Counter 1.", "info");
          renderConfirmation(res.order);
        } else {
          switchCounterBtn.disabled = false;
          ui.showToast(res.message || "Could not switch payment method.", "error");
        }
      });
    }

    const utrForm = document.getElementById("upi-utr-form");
    if (utrForm) {
      utrForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const utrInput = document.getElementById("upi-utr-input");
        const utrErr = document.getElementById("upi-utr-error");
        const submitBtn = document.getElementById("submit-utr-btn");
        const utr = utrInput.value.trim();

        if (!/^[A-Za-z0-9]{10,35}$/.test(utr)) {
          utrErr.textContent = "Enter a valid 10–35 character UPI UTR / Transaction ID.";
          return;
        }
        utrErr.textContent = "";
        submitBtn.disabled = true;

        const res = await store.submitUpiUtr(order.id, utr);
        if (res.ok && res.order) {
          ui.showToast("UPI UTR submitted! Pickup pass generated.", "success");
          renderConfirmation(res.order);
        } else {
          submitBtn.disabled = false;
          utrErr.textContent = res.message || "Could not submit UTR.";
        }
      });
    }

    const rzpBtn = document.getElementById("pay-razorpay-btn");
    if (rzpBtn) {
      rzpBtn.addEventListener("click", async () => {
        rzpBtn.disabled = true;
        const initRes = await store.createRazorpayOrder(order.id);
        if (!initRes.ok) {
          rzpBtn.disabled = false;
          ui.showToast(initRes.message || "Could not start Razorpay checkout.", "error");
          return;
        }

        const rzp = new global.Razorpay({
          key: initRes.keyId,
          amount: initRes.amount,
          currency: initRes.currency,
          name: initRes.merchantName || "CampusBite Canteen",
          description: `Pre-Book Order ${order.id} (${order.pickupSlot})`,
          order_id: initRes.razorpayOrderId,
          prefill: {
            name: user.fullName || order.customerName,
            email: user.email || order.email,
            contact: user.phone || order.phone
          },
          theme: { color: "#e87942" },
          handler: async function (response) {
            const verifyRes = await store.verifyRazorpayPayment({
              orderId: order.id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature
            });
            if (verifyRes.ok && verifyRes.order) {
              ui.showToast("UPI payment verified successfully!", "success");
              renderConfirmation(verifyRes.order);
            } else {
              rzpBtn.disabled = false;
              ui.showToast(verifyRes.message || "Payment verification failed.", "error");
            }
          },
          modal: {
            ondismiss: function () {
              rzpBtn.disabled = false;
            }
          }
        });
        rzp.open();
      });
    }
  }

  function renderSlotButtons(slots) {
    const slotGrid = document.getElementById("pickup-slot-grid");
    if (!slotGrid) return;
    if (!selectedSlot && slots.length) {
      selectedSlot = (slots[2] || slots[0]).label;
    }

    slotGrid.innerHTML = slots
      .map(
        (slot) => `
      <button type="button" class="slot-option ${selectedSlot === slot.label ? "selected" : ""}" data-slot-label="${ui.escapeHTML(slot.label)}">
        <strong>${ui.escapeHTML(slot.label)}</strong>
        <small>${ui.escapeHTML(slot.tag)} · ${ui.escapeHTML(slot.status)}</small>
      </button>
    `
      )
      .join("");

    const sumSlot = document.getElementById("summary-selected-slot");
    if (sumSlot) sumSlot.textContent = selectedSlot;

    slotGrid.querySelectorAll("[data-slot-label]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedSlot = btn.dataset.slotLabel;
        slotGrid.querySelectorAll("[data-slot-label]").forEach((el) => el.classList.remove("selected"));
        btn.classList.add("selected");
        if (sumSlot) sumSlot.textContent = selectedSlot;
      });
    });
  }

  function renderCheckoutForm() {
    if (!container) return;
    const cart = store.getCart();
    const { count, subtotal, total } = store.getCartTotals();
    const today = store.getTodayISO();
    const tomorrow = getTomorrowISO();
    const slots = store.PICKUP_SLOTS;
    const payCfg = store.getPaymentConfig();

    if (!selectedSlot && slots.length) {
      selectedSlot = (slots[2] || slots[0]).label;
    }

    if (!cart.length) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/></svg>
          </div>
          <h3>Nothing to pre-book yet</h3>
          <p>Add dishes to your cart first, then return here to pick your canteen pickup time slot.</p>
          <a class="btn btn-primary" href="/menu">Browse Canteen Menu</a>
        </div>
      `;
      return;
    }

    const summaryItems = cart
      .map(
        (item) => `
      <div class="summary-row">
        <span>${ui.escapeHTML(item.name)} × ${item.qty}</span>
        <strong>${ui.formatINR(item.price * item.qty)}</strong>
      </div>
    `
      )
      .join("");

    const upiSubtitle = payCfg.razorpayConfigured
      ? "Razorpay Instant UPI &amp; Scan QR (GPay / PhonePe / Paytm)"
      : payCfg.upiConfigured
        ? `Scan Dynamic UPI QR (${ui.escapeHTML(payCfg.upiId)}) or Instant Online Pay`
        : "Instant Online Checkout (UPI ID / Card)";

    container.innerHTML = `
      <form class="two-col-layout" id="checkout-form" novalidate>
        <div class="card cart-list-card">
          <h2 style="margin:0 0 16px;font:800 18px var(--font-heading);">1. Select Pickup Date &amp; Time Slot</h2>

          <div class="form-grid-2" style="margin-bottom:18px;">
            <div class="form-field">
              <label for="pickup-date">Pickup date</label>
              <div class="input-wrap">
                <input id="pickup-date" type="date" value="${today}" min="${today}" max="${tomorrow}" required>
              </div>
              <span class="field-error" id="pickup-date-error"></span>
            </div>

            <div class="form-field">
              <label for="pickup-date-preset">Quick day select</label>
              <div class="input-wrap">
                <select id="pickup-date-preset">
                  <option value="${today}">Today (${ui.formatFriendlyDate(today)})</option>
                  <option value="${tomorrow}">Tomorrow</option>
                </select>
              </div>
            </div>
          </div>

          <div class="form-field" style="margin-bottom:20px;">
            <label>Available 15-minute pickup slots</label>
            <div class="slot-grid" id="pickup-slot-grid"></div>
            <span class="field-error" id="pickup-slot-error"></span>
          </div>

          <div class="form-field" style="margin-bottom:18px;">
            <label for="special-instructions">Special instructions for kitchen (optional)</label>
            <textarea class="textarea-control" id="special-instructions" placeholder="e.g., Less spicy, no onions, pack chutney separately..."></textarea>
          </div>

          <h2 style="margin:18px 0 8px;font:800 18px var(--font-heading);">2. Payment Method</h2>
          <div class="payment-methods" style="display:grid;gap:10px;">
            <label class="pay-option">
              <input type="radio" name="pay-method" value="UPI Payment" checked>
              <div>
                <strong>UPI Payment (Online)</strong>
                <small style="display:block;color:var(--muted);font-size:11px;">${upiSubtitle}</small>
              </div>
            </label>
            <label class="pay-option">
              <input type="radio" name="pay-method" value="Pay at Counter">
              <div>
                <strong>Pay at Counter</strong>
                <small style="display:block;color:var(--muted);font-size:11px;">Pay by cash or UPI when collecting at Counter 1</small>
              </div>
            </label>
            <label class="pay-option">
              <input type="radio" name="pay-method" value="Campus Card / Wallet">
              <div>
                <strong>Campus Card / Wallet</strong>
                <small style="display:block;color:var(--muted);font-size:11px;">Student / Staff Campus ID prepaid wallet</small>
              </div>
            </label>
          </div>
        </div>

        <aside class="card summary-card">
          <h2 style="margin:0 0 16px;font:800 18px var(--font-heading);">Order Summary (${count} items)</h2>
          <div style="margin-bottom:14px;">${summaryItems}</div>
          <div class="summary-row"><span>Subtotal</span><span>${ui.formatINR(subtotal)}</span></div>
          <div class="summary-row"><span>Booking fee</span><span style="color:var(--success);font-weight:700;">₹0</span></div>
          <div class="summary-row"><span>Selected slot</span><strong id="summary-selected-slot" style="font-size:12px;">${ui.escapeHTML(selectedSlot)}</strong></div>
          <div class="summary-total"><span>Total Payable</span><span>${ui.formatINR(total)}</span></div>

          <button class="btn btn-primary btn-block" id="confirm-booking-btn" type="submit" style="margin-top:20px;">Proceed to UPI Payment →</button>
          <p style="margin:10px 0 0;font-size:11px;color:var(--muted);text-align:center;">Instant SQLite booking &amp; QR pickup pass</p>
        </aside>
      </form>
    `;

    renderSlotButtons(slots);

    const submitBtn = document.getElementById("confirm-booking-btn");
    const form = document.getElementById("checkout-form");
    form.querySelectorAll('input[name="pay-method"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        if (!submitBtn) return;
        submitBtn.textContent =
          radio.value === "UPI Payment" ? "Proceed to UPI Payment →" : "Confirm Booking →";
      });
    });

    const dateInput = document.getElementById("pickup-date");
    const presetSelect = document.getElementById("pickup-date-preset");
    if (dateInput && presetSelect) {
      presetSelect.addEventListener("change", async () => {
        dateInput.value = presetSelect.value;
        const freshSlots = await store.fetchSlots(dateInput.value);
        renderSlotButtons(freshSlots);
      });
      dateInput.addEventListener("change", async () => {
        if (dateInput.value === today || dateInput.value === tomorrow) {
          presetSelect.value = dateInput.value;
        }
        const freshSlots = await store.fetchSlots(dateInput.value);
        renderSlotButtons(freshSlots);
      });
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const pickupDate = dateInput.value;
      if (!pickupDate) {
        document.getElementById("pickup-date-error").textContent = "Please choose a pickup date.";
        return;
      }
      if (!selectedSlot) {
        document.getElementById("pickup-slot-error").textContent = "Please select a pickup time slot.";
        return;
      }

      if (submitBtn) submitBtn.disabled = true;

      const instructions = document.getElementById("special-instructions").value;
      const payMethodEl = form.querySelector('input[name="pay-method"]:checked');
      const paymentMethod = payMethodEl ? payMethodEl.value : "UPI Payment";

      const res = await store.placeOrder({
        pickupDate,
        pickupSlot: selectedSlot,
        instructions,
        paymentMethod
      });

      if (res.ok && res.order) {
        if (res.order.paymentMethod === "UPI Payment" && res.order.paymentStatus === "Awaiting UPI") {
          ui.showToast(`Order ${res.order.id} created. Complete UPI payment below.`, "info");
          renderUpiPaymentScreen(res.order);
        } else {
          ui.showToast(`Booking ${res.order.id} confirmed!`, "success");
          renderConfirmation(res.order);
        }
      } else {
        if (submitBtn) submitBtn.disabled = false;
        ui.showToast(res.message || "Could not place order.", "error");
      }
    });
  }

  store.ready().then(async () => {
    const params = new URLSearchParams(global.location.search);
    const payOrderId = params.get("pay");
    if (payOrderId) {
      const order = await store.fetchOrder(payOrderId);
      if (order) {
        if (order.paymentStatus === "Paid") {
          renderConfirmation(order);
        } else {
          renderUpiPaymentScreen(order);
        }
        return;
      }
    }
    renderCheckoutForm();
  });
})(window);
