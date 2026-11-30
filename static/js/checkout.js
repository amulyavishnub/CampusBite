/**
 * Pre-Booking & Checkout Controller
 */
(function (global) {
  "use strict";

  const store = global.CampusBiteStore;
  const ui = global.CampusBiteUI;
  const container = document.getElementById("checkout-container");
  const headerEl = document.getElementById("checkout-header");

  let selectedSlot = store.PICKUP_SLOTS[2].label; // default peak lunch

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

    container.innerHTML = `
      <article class="card confirmation-card">
        <div class="confirmation-banner">
          <div class="confirm-check">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <div>
            <span class="badge badge-success" style="margin-bottom:6px;">PRE-BOOKING CONFIRMED</span>
            <h1 style="margin:0;font:800 24px var(--font-heading);">Your canteen slot is reserved!</h1>
            <p style="margin:4px 0 0;color:var(--muted);font-size:13px;">Show Order ID <strong>${ui.escapeHTML(order.id)}</strong> at Express Counter 1.</p>
          </div>
        </div>

        <div class="qr-pass-box">
          <div>
            <span class="section-kicker">PICKUP PASS</span>
            <div style="font:800 22px var(--font-heading);margin:4px 0;">${ui.escapeHTML(order.id)}</div>
            <div style="font-size:13px;color:var(--text-soft);">
              <strong>Pickup Date:</strong> ${ui.formatFriendlyDate(order.pickupDate)} (${ui.escapeHTML(order.pickupDate)})<br>
              <strong>Pickup Slot:</strong> ${ui.escapeHTML(order.pickupSlot)}<br>
              <strong>Student:</strong> ${ui.escapeHTML(order.studentName)} (${ui.escapeHTML(order.studentId)})
            </div>
          </div>
          <div style="padding:10px;border-radius:10px;background:#fff;border:1px solid var(--line);text-align:center;">
            <svg width="82" height="82" viewBox="0 0 80 80" fill="none" aria-label="Demo pickup QR code">
              <rect width="80" height="80" rx="6" fill="#fffdf9"/>
              <rect x="6" y="6" width="22" height="22" rx="3" stroke="#28251f" stroke-width="4"/>
              <rect x="12" y="12" width="10" height="10" fill="#e87942"/>
              <rect x="52" y="6" width="22" height="22" rx="3" stroke="#28251f" stroke-width="4"/>
              <rect x="58" y="12" width="10" height="10" fill="#28251f"/>
              <rect x="6" y="52" width="22" height="22" rx="3" stroke="#28251f" stroke-width="4"/>
              <rect x="12" y="58" width="10" height="10" fill="#28251f"/>
              <path d="M36 10h8v8h-8zm0 16h8v16h-8zm-24 12h16v8H12zm36 0h14v8H48zm8 16h18v8H56zm-18 8h10v12H38z" fill="#28251f"/>
            </svg>
            <div style="font-size:10px;color:var(--muted);font-weight:700;margin-top:4px;">DEMO QR PASS</div>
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

        <div class="demo-payment-notice">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
          <span><strong>Simulated Booking Confirmation:</strong> Payment was simulated for this frontend demonstration. No real transaction was processed.</span>
        </div>

        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:18px;">
          <a class="btn btn-primary" href="/track-order/${encodeURIComponent(order.id)}">View Order Status →</a>
          <a class="btn btn-secondary" href="/orders">Go to My Orders</a>
          <a class="btn btn-soft" href="/menu">Order More</a>
        </div>
      </article>
    `;
  }

  function renderCheckoutForm() {
    if (!container) return;
    const cart = store.getCart();
    const { count, subtotal, total } = store.getCartTotals();
    const today = store.getTodayISO();
    const tomorrow = getTomorrowISO();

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

    const slotsHTML = store.PICKUP_SLOTS.map(
      (slot) => `
      <button type="button" class="slot-option ${selectedSlot === slot.label ? "selected" : ""}" data-slot-label="${ui.escapeHTML(slot.label)}">
        <strong>${ui.escapeHTML(slot.label)}</strong>
        <small>${ui.escapeHTML(slot.tag)} · ${ui.escapeHTML(slot.status)}</small>
      </button>
    `
    ).join("");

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
            <div class="slot-grid" id="pickup-slot-grid">${slotsHTML}</div>
            <span class="field-error" id="pickup-slot-error"></span>
          </div>

          <div class="form-field" style="margin-bottom:18px;">
            <label for="special-instructions">Special instructions for kitchen (optional)</label>
            <textarea class="textarea-control" id="special-instructions" placeholder="e.g., Less spicy, no onions, pack chutney separately..."></textarea>
          </div>

          <h2 style="margin:18px 0 6px;font:800 18px var(--font-heading);">2. Payment Method (Simulated)</h2>
          <div class="payment-methods">
            <label class="pay-option">
              <input type="radio" name="pay-method" value="Campus Wallet (Demo)" checked>
              <span>Campus Wallet (Demo)</span>
            </label>
            <label class="pay-option">
              <input type="radio" name="pay-method" value="UPI Simulation">
              <span>UPI Simulation</span>
            </label>
          </div>

          <div class="demo-payment-notice">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
            <span><strong>Frontend Demo Notice:</strong> Payment is simulated because no payment gateway backend is connected. Clicking Confirm Booking generates a sample pre-booked order ID.</span>
          </div>
        </div>

        <aside class="card summary-card">
          <h2 style="margin:0 0 16px;font:800 18px var(--font-heading);">Order Summary (${count} items)</h2>
          <div style="margin-bottom:14px;">${summaryItems}</div>
          <div class="summary-row"><span>Subtotal</span><span>${ui.formatINR(subtotal)}</span></div>
          <div class="summary-row"><span>Booking fee</span><span style="color:var(--success);font-weight:700;">₹0</span></div>
          <div class="summary-row"><span>Selected slot</span><strong id="summary-selected-slot" style="font-size:12px;">${ui.escapeHTML(selectedSlot)}</strong></div>
          <div class="summary-total"><span>Total Payable</span><span>${ui.formatINR(total)}</span></div>

          <button class="btn btn-primary btn-block" type="submit" style="margin-top:20px;">Confirm Booking →</button>
          <p style="margin:10px 0 0;font-size:11px;color:var(--muted);text-align:center;">Instant demo confirmation &amp; QR pass</p>
        </aside>
      </form>
    `;

    const dateInput = document.getElementById("pickup-date");
    const presetSelect = document.getElementById("pickup-date-preset");
    if (dateInput && presetSelect) {
      presetSelect.addEventListener("change", () => {
        dateInput.value = presetSelect.value;
      });
      dateInput.addEventListener("change", () => {
        if (dateInput.value === today || dateInput.value === tomorrow) {
          presetSelect.value = dateInput.value;
        }
      });
    }

    container.querySelectorAll("[data-slot-label]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedSlot = btn.dataset.slotLabel;
        container.querySelectorAll("[data-slot-label]").forEach((el) => el.classList.remove("selected"));
        btn.classList.add("selected");
        const sumSlot = document.getElementById("summary-selected-slot");
        if (sumSlot) sumSlot.textContent = selectedSlot;
      });
    });

    const form = document.getElementById("checkout-form");
    form.addEventListener("submit", (e) => {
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

      const instructions = document.getElementById("special-instructions").value;
      const payMethodEl = form.querySelector('input[name="pay-method"]:checked');
      const paymentMethod = payMethodEl ? payMethodEl.value : "Campus Wallet (Demo)";

      const order = store.placeOrder({
        pickupDate,
        pickupSlot: selectedSlot,
        instructions,
        paymentMethod
      });

      if (order) {
        ui.showToast(`Booking ${order.id} confirmed!`, "success");
        renderConfirmation(order);
      }
    });
  }

  renderCheckoutForm();
})(window);
