/**
 * Order Tracking & My Orders Controller
 */
(function (global) {
  "use strict";

  const store = global.CampusBiteStore;
  const ui = global.CampusBiteUI;

  // ----------------------------
  // Shared Food Item Review Modal
  // ----------------------------
  function openRateItemModal(order, item, onSaved) {
    const existing = item.review || {};
    let selectedRating = Number(existing.rating || 5);
    const existingComment = existing.comment || "";

    const buildStarsHTML = (val) =>
      [1, 2, 3, 4, 5]
        .map(
          (n) =>
            `<button type="button" class="star-rate-btn ${n <= val ? "active" : ""}" data-star-val="${n}" aria-label="Rate ${n} star${n > 1 ? "s" : ""}">★</button>`
        )
        .join("");

    ui.openModal({
      title: `Review ${item.name}`,
      bodyHTML: `
        <div style="display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:10px;background:var(--panel-warm);margin-bottom:14px;">
          <img src="${ui.escapeHTML(item.image)}" alt="${ui.escapeHTML(item.name)}" width="48" height="48" style="border-radius:8px;object-fit:cover;" onerror="this.style.display='none'">
          <div>
            <strong style="display:block;font-size:14px;">${ui.escapeHTML(item.name)}</strong>
            <small style="color:var(--muted);font-size:11px;">Order ${ui.escapeHTML(order.id)} · Qty ${item.qty}</small>
          </div>
        </div>

        <form id="food-review-form" class="auth-form" novalidate>
          <div class="form-field">
            <label>Your rating</label>
            <div class="star-rating-picker" id="star-rating-picker">${buildStarsHTML(selectedRating)}</div>
          </div>

          <div class="form-field">
            <label for="food-review-comment">Your review (optional)</label>
            <textarea class="textarea-control" id="food-review-comment" maxlength="500" placeholder="Share how the taste, spice level, portion, or freshness was...">${ui.escapeHTML(existingComment)}</textarea>
          </div>
          <span class="field-error" id="food-review-error"></span>
        </form>
      `,
      footerHTML: `
        <button class="btn btn-secondary btn-sm" type="button" data-modal-dismiss>Cancel</button>
        <button class="btn btn-primary btn-sm" type="button" id="save-food-review-btn">${existing.rating ? "Update Review" : "Submit Review"}</button>
      `
    });

    const picker = document.getElementById("star-rating-picker");
    if (picker) {
      picker.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-star-val]");
        if (!btn) return;
        selectedRating = Number(btn.dataset.starVal);
        picker.querySelectorAll("[data-star-val]").forEach((el) => {
          el.classList.toggle("active", Number(el.dataset.starVal) <= selectedRating);
        });
      });
    }

    const saveBtn = document.getElementById("save-food-review-btn");
    if (saveBtn) {
      saveBtn.addEventListener("click", async () => {
        const errEl = document.getElementById("food-review-error");
        const comment = (document.getElementById("food-review-comment")?.value || "").trim();
        if (selectedRating < 1 || selectedRating > 5) {
          if (errEl) errEl.textContent = "Select a rating from 1 to 5 stars.";
          return;
        }
        saveBtn.disabled = true;
        const res = await store.submitFoodReview(order.id, {
          menuItemId: item.id,
          rating: selectedRating,
          comment
        });
        if (!res.ok) {
          saveBtn.disabled = false;
          if (errEl) errEl.textContent = res.message || "Could not save review.";
          return;
        }
        ui.closeModal();
        ui.showToast(`Review saved for ${item.name}!`, "success");
        if (typeof onSaved === "function") onSaved(res.order);
      });
    }
  }

  function renderItemReviewRowHTML(order, it, compact = false) {
    const rev = it.review;
    const stars = rev ? ui.renderStars(rev.rating) : "";
    return `
      <div class="order-item-review-row ${compact ? "is-compact" : ""}">
        <div class="order-item-review-left">
          <img src="${ui.escapeHTML(it.image)}" alt="${ui.escapeHTML(it.name)}" class="order-item-mini-img" onerror="this.style.display='none'">
          <div>
            <strong>${ui.escapeHTML(it.name)} × ${it.qty}</strong>
            <small>${ui.formatINR(it.price * it.qty)}${rev ? ` · <span style="color:#d9822b;font-weight:700;">${stars}</span>` : ""}</small>
            ${rev && rev.comment ? `<div class="order-item-review-quote">"${ui.escapeHTML(rev.comment)}"</div>` : ""}
          </div>
        </div>
        <button type="button" class="btn ${rev ? "btn-secondary" : "btn-soft"} btn-sm" data-rate-order="${ui.escapeHTML(order.id)}" data-rate-item="${ui.escapeHTML(it.id)}">
          ${rev ? "Edit review" : "★ Rate food"}
        </button>
      </div>
    `;
  }

  // ----------------------------
  // 1. Order Tracking Page
  // ----------------------------
  const trackContainer = document.getElementById("track-order-container");
  const trackSelect = document.getElementById("track-order-select");
  let cachedOrders = [];
  let activeTrackOrderId = "";

  async function renderOrderTracker(selectedId) {
    if (!trackContainer) return;
    cachedOrders = await store.fetchOrders();
    const allOrders = cachedOrders;

    if (!allOrders.length) {
      if (trackSelect) trackSelect.innerHTML = '<option value="">No orders</option>';
      trackContainer.innerHTML = `
        <div class="empty-state">
          <h3>No orders to track yet</h3>
          <p>Pre-book a meal from the menu to see the live 5-stage kitchen &amp; pickup progress.</p>
          <a class="btn btn-primary" href="/menu">Browse Menu</a>
        </div>
      `;
      return;
    }

    const urlId = trackContainer.dataset.initialOrderId;
    const targetId =
      selectedId ||
      activeTrackOrderId ||
      urlId ||
      (allOrders.find((o) => o.status !== "Collected") || allOrders[0]).id;
    const order = allOrders.find((o) => o.id === targetId) || allOrders[0];
    activeTrackOrderId = order.id;

    if (trackSelect) {
      trackSelect.innerHTML = allOrders
        .map(
          (o) =>
            `<option value="${ui.escapeHTML(o.id)}" ${o.id === order.id ? "selected" : ""}>${ui.escapeHTML(o.id)} (${ui.escapeHTML(o.status)})</option>`
        )
        .join("");
    }

    const currentIdx = store.ORDER_STAGES.indexOf(order.status);
    const stepsHTML = store.ORDER_STAGES.map((stage, idx) => {
      const stateClass = idx < currentIdx ? "completed" : idx === currentIdx ? "current" : "pending";
      const iconContent = idx < currentIdx ? "✓" : String(idx + 1);
      const subLabel =
        idx < currentIdx ? "Completed" : idx === currentIdx ? "In progress" : "Pending";

      return `
        <div class="tracker-step ${stateClass}">
          <div class="step-node">${iconContent}</div>
          <div>
            <strong>${ui.escapeHTML(stage)}</strong>
            <small>${subLabel}</small>
          </div>
        </div>
      `;
    }).join("");

    const itemsHTML = order.items.map((it) => renderItemReviewRowHTML(order, it)).join("");
    const needsOnlinePay =
      order.paymentMethod === "UPI Payment" &&
      (order.paymentStatus === "Awaiting UPI" || order.paymentStatus === "Failed");

    trackContainer.innerHTML = `
      <article class="card tracker-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap;">
          <div>
            <span class="section-kicker">ORDER ID</span>
            <h2 style="margin:4px 0;font:800 24px var(--font-heading);">${ui.escapeHTML(order.id)}</h2>
            <p style="margin:0;color:var(--muted);font-size:13px;">
              Pickup: <strong>${ui.formatFriendlyDate(order.pickupDate)}</strong> · <strong>${ui.escapeHTML(order.pickupSlot)}</strong>
            </p>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="badge ${ui.getPaymentBadgeClass(order.paymentStatus)}" style="font-size:11px;">
              ${ui.escapeHTML(order.paymentStatus)}
            </span>
            <span class="badge ${ui.getStatusBadgeClass(order.status)}" style="font-size:12px;padding:6px 13px;">
              ${ui.escapeHTML(order.status)}
            </span>
            <button class="btn btn-secondary btn-sm" type="button" id="refresh-track-status">Refresh</button>
          </div>
        </div>

        ${
          needsOnlinePay
            ? `
          <div style="margin-top:16px;padding:14px;border-radius:10px;border:1px solid #ecc6ad;background:var(--panel-warm);display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
            <div style="flex:1;min-width:220px;">
              <strong style="display:block;font-size:14px;margin-bottom:4px;">Complete Your Online Payment (${ui.formatINR(order.total)})</strong>
              <small style="display:block;color:var(--muted);margin-bottom:8px;">Pay instantly online, scan the UPI QR code, or submit your 12-digit UTR below.</small>
              <form id="track-upi-utr-form" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                <a class="btn btn-primary btn-sm" href="/checkout?pay=${encodeURIComponent(order.id)}">Complete Online Payment →</a>
                ${
                  order.upiQrUrl
                    ? `
                  <input id="track-upi-utr-input" type="text" placeholder="Enter 12-digit UTR" maxlength="35" required style="height:34px;padding:0 10px;border:1px solid var(--line);border-radius:8px;background:#fff;min-width:165px;">
                  <button class="btn btn-secondary btn-sm" type="submit">Submit UTR</button>
                `
                    : ""
                }
                ${order.upiIntentUri ? `<a class="btn btn-soft btn-sm" href="${ui.escapeHTML(order.upiIntentUri)}">Open UPI App ↗</a>` : ""}
              </form>
            </div>
            ${order.upiQrUrl ? `<img src="${ui.escapeHTML(order.upiQrUrl)}" alt="UPI QR" width="96" height="96" style="border-radius:8px;border:1px solid var(--line);background:#fff;padding:4px;">` : ""}
          </div>
        `
            : ""
        }

        <div class="tracker-steps" aria-label="Order progress stages">${stepsHTML}</div>

        <div style="margin-top:20px;padding-top:14px;border-top:1px solid var(--line-soft);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <small style="color:var(--muted);">
            Live status synced from Canteen Kitchen Desk · Last updated ${ui.escapeHTML(order.updatedAt || order.createdAt)}
          </small>
          <a class="btn btn-soft btn-sm" href="/orders">View All Orders</a>
        </div>
      </article>

      <div class="two-col-layout">
        <article class="card cart-list-card">
          <h3 style="margin:0 0 14px;font:800 16px var(--font-heading);">Ordered Items</h3>
          ${itemsHTML}
          ${
            order.instructions
              ? `<div style="margin-top:12px;padding:10px 12px;border-radius:8px;background:var(--panel-warm);font-size:12px;"><strong>Instructions:</strong> ${ui.escapeHTML(order.instructions)}</div>`
              : ""
          }
          <div class="summary-total"><span>Total (${ui.escapeHTML(order.paymentMethod)})</span><span>${ui.formatINR(order.total)}</span></div>
        </article>

        <aside class="card cart-list-card">
          <h3 style="margin:0 0 8px;font:800 16px var(--font-heading);">Express QR Pickup Pass</h3>
          <p style="margin:0 0 14px;color:var(--muted);font-size:12px;">Present this QR pass at Counter 1 once status reaches <strong>Ready for pickup</strong>.</p>
          <div style="padding:14px;border:1px dashed #d7bfa7;border-radius:10px;background:var(--panel-warm);display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
            <div>
              <strong style="display:block;font-size:15px;">${ui.escapeHTML(order.id)}</strong>
              <small style="display:block;color:var(--muted);margin-top:2px;">${ui.escapeHTML(order.customerName)} · ${ui.escapeHTML(order.email)}</small>
              <small style="display:block;color:var(--accent-dark);margin-top:4px;font-weight:700;">Token: ${ui.escapeHTML(order.qrToken)}</small>
              <a class="text-btn" href="${ui.escapeHTML(order.qrUrl)}" download="${ui.escapeHTML(order.id)}_qr.png" style="display:inline-block;margin-top:8px;">Download QR Pass ↓</a>
            </div>
            <img src="${ui.escapeHTML(order.qrUrl)}" alt="QR Code for ${ui.escapeHTML(order.id)}" width="104" height="104" style="border-radius:8px;border:1px solid var(--line);background:#fff;padding:4px;">
          </div>
        </aside>
      </div>
    `;

    const refreshBtn = document.getElementById("refresh-track-status");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => renderOrderTracker(order.id));
    }

    const trackUtrForm = document.getElementById("track-upi-utr-form");
    if (trackUtrForm) {
      trackUtrForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const utrInput = document.getElementById("track-upi-utr-input");
        if (!utrInput) return;
        const utr = utrInput.value.trim();
        const res = await store.submitUpiUtr(order.id, utr);
        if (res.ok) {
          ui.showToast("UPI UTR submitted for verification.", "success");
          renderOrderTracker(order.id);
        } else {
          ui.showToast(res.message || "Invalid UTR.", "error");
        }
      });
    }

    trackContainer.querySelectorAll("[data-rate-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = order.items.find((i) => i.id === btn.dataset.rateItem);
        if (item) {
          openRateItemModal(order, item, () => renderOrderTracker(order.id));
        }
      });
    });
  }

  if (trackSelect) {
    trackSelect.addEventListener("change", () => {
      renderOrderTracker(trackSelect.value);
    });
  }

  // ----------------------------
  // 2. My Orders Page
  // ----------------------------
  const myOrdersList = document.getElementById("my-orders-list");
  let activeTab = "all";

  async function renderMyOrders() {
    if (!myOrdersList) return;
    let orders = await store.fetchOrders();
    if (activeTab === "current") {
      orders = orders.filter((o) => o.status !== "Collected");
    } else if (activeTab === "previous") {
      orders = orders.filter((o) => o.status === "Collected");
    }

    if (!orders.length) {
      myOrdersList.innerHTML = `
        <div class="empty-state">
          <h3>No ${activeTab === "all" ? "" : activeTab} orders found</h3>
          <p>Browse our warm campus menu and reserve a quick pickup slot.</p>
          <a class="btn btn-primary btn-sm" href="/menu">Browse Menu</a>
        </div>
      `;
      return;
    }

    myOrdersList.innerHTML = orders
      .map((order) => {
        const needsPay =
          order.paymentMethod === "UPI Payment" &&
          (order.paymentStatus === "Awaiting UPI" || order.paymentStatus === "Failed");
        const itemReviewsHTML = order.items.map((it) => renderItemReviewRowHTML(order, it, true)).join("");
        return `
        <article class="card order-card order-card-expanded">
          <div class="order-card-head">
            <div class="order-card-main">
              <div class="order-card-top">
                <strong>${ui.escapeHTML(order.id)}</strong>
                <span class="badge ${ui.getStatusBadgeClass(order.status)}">${ui.escapeHTML(order.status)}</span>
                <span class="badge ${ui.getPaymentBadgeClass(order.paymentStatus)}">${ui.escapeHTML(order.paymentStatus)}</span>
              </div>
              <div class="order-meta-line">
                Pickup: ${ui.formatFriendlyDate(order.pickupDate)} · ${ui.escapeHTML(order.pickupSlot)} · ${ui.escapeHTML(order.paymentMethod)}
              </div>
            </div>

            <div class="order-card-right">
              <strong style="font:800 18px var(--font-heading);">${ui.formatINR(order.total)}</strong>
              ${
                needsPay
                  ? `<a class="btn btn-primary btn-sm" href="/checkout?pay=${encodeURIComponent(order.id)}">Pay Now →</a>`
                  : ""
              }
              <button class="btn btn-secondary btn-sm" type="button" data-view-order="${ui.escapeHTML(order.id)}">View details</button>
              <a class="btn btn-soft btn-sm" href="/track-order/${encodeURIComponent(order.id)}">Track</a>
              <button class="btn btn-primary btn-sm" type="button" data-reorder-id="${ui.escapeHTML(order.id)}">Reorder</button>
            </div>
          </div>

          <div class="order-items-reviews-list">
            ${itemReviewsHTML}
          </div>
        </article>
      `;
      })
      .join("");

    myOrdersList.querySelectorAll("[data-rate-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const order = orders.find((o) => o.id === btn.dataset.rateOrder);
        if (!order) return;
        const item = order.items.find((i) => i.id === btn.dataset.rateItem);
        if (!item) return;
        openRateItemModal(order, item, () => renderMyOrders());
      });
    });

    myOrdersList.querySelectorAll("[data-view-order]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const order = orders.find((o) => o.id === btn.dataset.viewOrder);
        if (!order) return;
        const rows = order.items.map((i) => renderItemReviewRowHTML(order, i, true)).join("");
        ui.openModal({
          title: `Order ${order.id}`,
          bodyHTML: `
            <div style="margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <span><strong>Pickup:</strong> ${ui.formatFriendlyDate(order.pickupDate)} · ${ui.escapeHTML(order.pickupSlot)}</span>
              <span class="badge ${ui.getStatusBadgeClass(order.status)}">${ui.escapeHTML(order.status)}</span>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border-radius:10px;background:var(--panel-warm);margin-bottom:12px;">
              <div>
                <div style="font-size:11px;font-weight:700;color:var(--muted);">EXPRESS QR PASS</div>
                <strong style="font-size:13px;">${ui.escapeHTML(order.qrToken)}</strong>
              </div>
              <img src="${ui.escapeHTML(order.qrUrl)}" alt="Order QR Pass" width="76" height="76" style="border-radius:6px;background:#fff;padding:3px;border:1px solid var(--line);">
            </div>
            <div style="border-top:1px solid var(--line-soft);padding-top:12px;display:grid;gap:8px;" id="modal-order-items-reviews">${rows}</div>
            ${
              order.instructions
                ? `<p style="background:var(--panel-warm);padding:9px 11px;border-radius:8px;font-size:12px;"><strong>Note:</strong> ${ui.escapeHTML(order.instructions)}</p>`
                : ""
            }
            <div class="summary-total"><span>Total (${ui.escapeHTML(order.paymentMethod)} · ${ui.escapeHTML(order.paymentStatus)})</span><span>${ui.formatINR(order.total)}</span></div>
          `,
          footerHTML: `
            <button class="btn btn-secondary btn-sm" type="button" data-modal-dismiss>Close</button>
            ${
              order.paymentMethod === "UPI Payment" && (order.paymentStatus === "Awaiting UPI" || order.paymentStatus === "Failed")
                ? `<a class="btn btn-primary btn-sm" href="/checkout?pay=${encodeURIComponent(order.id)}">Pay Now →</a>`
                : `<a class="btn btn-primary btn-sm" href="/track-order/${encodeURIComponent(order.id)}">Track Order →</a>`
            }
          `
        });

        const modalItemsWrap = document.getElementById("modal-order-items-reviews");
        if (modalItemsWrap) {
          modalItemsWrap.querySelectorAll("[data-rate-item]").forEach((rateBtn) => {
            rateBtn.addEventListener("click", () => {
              const item = order.items.find((i) => i.id === rateBtn.dataset.rateItem);
              if (item) openRateItemModal(order, item, () => renderMyOrders());
            });
          });
        }
      });
    });

    myOrdersList.querySelectorAll("[data-reorder-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const res = await store.reorderToCart(btn.dataset.reorderId);
        if (res.ok && res.added > 0) {
          ui.showToast(`Added ${res.added} item(s) to your cart.`, "success");
          ui.openCartDrawer();
        } else {
          ui.showToast("Items from that order are currently sold out.", "error");
        }
      });
    });
  }

  document.querySelectorAll("[data-order-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      activeTab = tab.dataset.orderTab;
      document.querySelectorAll("[data-order-tab]").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      renderMyOrders();
    });
  });

  store.ready().then(() => {
    if (trackContainer) {
      renderOrderTracker();
      setInterval(() => {
        if (activeTrackOrderId) renderOrderTracker(activeTrackOrderId);
      }, 15000);
    }
    if (myOrdersList) {
      renderMyOrders();
    }
  });
})(window);
