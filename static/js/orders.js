/**
 * Order Tracking & My Orders Controller
 */
(function (global) {
  "use strict";

  const store = global.CampusBiteStore;
  const ui = global.CampusBiteUI;

  // ----------------------------
  // 1. Order Tracking Page
  // ----------------------------
  const trackContainer = document.getElementById("track-order-container");
  const trackSelect = document.getElementById("track-order-select");

  function renderOrderTracker(selectedId) {
    if (!trackContainer) return;
    const studentOrders = store.getStudentOrders();
    const allOrders = studentOrders.length ? studentOrders : store.getOrders();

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
    const targetId = selectedId || urlId || allOrders.find((o) => o.status !== "Collected")?.id || allOrders[0].id;
    const order = allOrders.find((o) => o.id === targetId) || allOrders[0];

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

    const itemsHTML = order.items
      .map(
        (it) => `
      <div class="summary-row">
        <span>${ui.escapeHTML(it.name)} × ${it.qty}</span>
        <strong>${ui.formatINR(it.price * it.qty)}</strong>
      </div>
    `
      )
      .join("");

    const nextStage = store.ORDER_STAGES[Math.min(currentIdx + 1, store.ORDER_STAGES.length - 1)];
    const canAdvance = currentIdx < store.ORDER_STAGES.length - 1;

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
          <span class="badge ${ui.getStatusBadgeClass(order.status)}" style="font-size:12px;padding:6px 13px;">
            ${ui.escapeHTML(order.status)}
          </span>
        </div>

        <div class="tracker-steps" aria-label="Order progress stages">${stepsHTML}</div>

        <div style="margin-top:22px;padding-top:16px;border-top:1px solid var(--line-soft);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <small style="color:var(--muted);">
            <strong>Demo Simulator:</strong> Advance stages below or update them from the <a href="/admin/orders" class="text-link">Admin Order Desk</a>.
          </small>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" type="button" id="demo-advance-stage" ${canAdvance ? "" : "disabled"}>
              ${canAdvance ? `Advance to "${nextStage}" →` : "Order Collected ✓"}
            </button>
            <button class="btn btn-secondary btn-sm" type="button" id="demo-reset-stage">Reset to Placed</button>
          </div>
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
          <div class="summary-total"><span>Total Amount</span><span>${ui.formatINR(order.total)}</span></div>
        </article>

        <aside class="card cart-list-card">
          <h3 style="margin:0 0 8px;font:800 16px var(--font-heading);">Express Pickup Pass</h3>
          <p style="margin:0 0 14px;color:var(--muted);font-size:12px;">Present this token at Counter 1 once status reaches <strong>Ready for pickup</strong>.</p>
          <div style="padding:14px;border:1px dashed #d7bfa7;border-radius:10px;background:var(--panel-warm);display:flex;align-items:center;justify-content:space-between;gap:12px;">
            <div>
              <strong style="display:block;font-size:15px;">${ui.escapeHTML(order.id)}</strong>
              <small style="color:var(--muted);">${ui.escapeHTML(order.studentName)} · ${ui.escapeHTML(order.studentId)}</small>
            </div>
            <a class="btn btn-soft btn-sm" href="/orders">All Orders</a>
          </div>
        </aside>
      </div>
    `;

    const advBtn = document.getElementById("demo-advance-stage");
    if (advBtn && canAdvance) {
      advBtn.addEventListener("click", () => {
        store.updateOrderStatus(order.id, nextStage);
        ui.showToast(`Order ${order.id} moved to "${nextStage}"`, "success");
        renderOrderTracker(order.id);
      });
    }

    const resetBtn = document.getElementById("demo-reset-stage");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        store.updateOrderStatus(order.id, "Order placed");
        ui.showToast(`Order ${order.id} reset to "Order placed"`, "info");
        renderOrderTracker(order.id);
      });
    }
  }

  if (trackSelect) {
    trackSelect.addEventListener("change", () => {
      renderOrderTracker(trackSelect.value);
    });
  }

  if (trackContainer) renderOrderTracker();

  // ----------------------------
  // 2. My Orders Page
  // ----------------------------
  const myOrdersList = document.getElementById("my-orders-list");
  let activeTab = "all";

  function renderMyOrders() {
    if (!myOrdersList) return;
    let orders = store.getStudentOrders();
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
        const itemsSummary = order.items.map((i) => `${i.name} × ${i.qty}`).join(", ");
        return `
        <article class="card order-card">
          <div class="order-card-main">
            <div class="order-card-top">
              <strong>${ui.escapeHTML(order.id)}</strong>
              <span class="badge ${ui.getStatusBadgeClass(order.status)}">${ui.escapeHTML(order.status)}</span>
            </div>
            <div class="order-items-line">${ui.escapeHTML(itemsSummary)}</div>
            <div class="order-meta-line">
              Pickup: ${ui.formatFriendlyDate(order.pickupDate)} · ${ui.escapeHTML(order.pickupSlot)}
            </div>
          </div>

          <div class="order-card-right">
            <strong style="font:800 18px var(--font-heading);">${ui.formatINR(order.total)}</strong>
            <button class="btn btn-secondary btn-sm" type="button" data-view-order="${ui.escapeHTML(order.id)}">View details</button>
            <a class="btn btn-soft btn-sm" href="/track-order/${encodeURIComponent(order.id)}">Track</a>
            <button class="btn btn-primary btn-sm" type="button" data-reorder-id="${ui.escapeHTML(order.id)}">Reorder</button>
          </div>
        </article>
      `;
      })
      .join("");

    myOrdersList.querySelectorAll("[data-view-order]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const order = store.getOrders().find((o) => o.id === btn.dataset.viewOrder);
        if (!order) return;
        const rows = order.items
          .map(
            (i) =>
              `<div class="summary-row"><span>${ui.escapeHTML(i.name)} × ${i.qty}</span><strong>${ui.formatINR(i.price * i.qty)}</strong></div>`
          )
          .join("");
        ui.openModal({
          title: `Order ${order.id}`,
          bodyHTML: `
            <div style="margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;">
              <span><strong>Pickup:</strong> ${ui.formatFriendlyDate(order.pickupDate)} · ${ui.escapeHTML(order.pickupSlot)}</span>
              <span class="badge ${ui.getStatusBadgeClass(order.status)}">${ui.escapeHTML(order.status)}</span>
            </div>
            <div style="border-top:1px solid var(--line-soft);padding-top:12px;">${rows}</div>
            ${
              order.instructions
                ? `<p style="background:var(--panel-warm);padding:9px 11px;border-radius:8px;font-size:12px;"><strong>Note:</strong> ${ui.escapeHTML(order.instructions)}</p>`
                : ""
            }
            <div class="summary-total"><span>Total Paid (${ui.escapeHTML(order.paymentMethod)})</span><span>${ui.formatINR(order.total)}</span></div>
          `,
          footerHTML: `
            <button class="btn btn-secondary btn-sm" type="button" data-modal-dismiss>Close</button>
            <a class="btn btn-primary btn-sm" href="/track-order/${encodeURIComponent(order.id)}">Track Order →</a>
          `
        });
      });
    });

    myOrdersList.querySelectorAll("[data-reorder-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const res = store.reorderToCart(btn.dataset.reorderId);
        if (res.added > 0) {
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

  if (myOrdersList) renderMyOrders();
})(window);
