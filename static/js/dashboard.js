/**
 * Student Dashboard Controller
 */
(function (global) {
  "use strict";

  const store = global.CampusBiteStore;
  const ui = global.CampusBiteUI;

  function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  }

  function renderHeader() {
    const user = store.getCurrentUser();
    const firstName = user.fullName.split(" ")[0];
    const welcomeEl = document.getElementById("welcome-heading");
    if (welcomeEl) welcomeEl.textContent = `${getGreeting()}, ${firstName}`;

    const todayLabel = document.getElementById("today-label");
    if (todayLabel) {
      todayLabel.textContent = new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
      })
        .format(new Date())
        .toUpperCase();
    }

    const searchForm = document.getElementById("dashboard-search-form");
    const searchInput = document.getElementById("dashboard-search-input");
    if (searchForm && searchInput) {
      searchForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const q = searchInput.value.trim();
        window.location.href = q ? `/menu?q=${encodeURIComponent(q)}` : "/menu";
      });
    }
  }

  function renderStatusCards() {
    const crowd = store.getCrowd();
    const levelEl = document.getElementById("dash-crowd-level");
    const badgeEl = document.getElementById("dash-crowd-badge");
    const noteEl = document.getElementById("dash-crowd-note");
    const meterEl = document.getElementById("dash-crowd-meter");
    const waitEl = document.getElementById("dash-wait-mins");
    const countersEl = document.getElementById("dash-counters-badge");
    const barEl = document.getElementById("dash-wait-bar");

    if (levelEl) levelEl.textContent = crowd.level;
    if (noteEl) noteEl.textContent = crowd.note || "";
    if (waitEl) waitEl.textContent = String(crowd.waitMinutes);
    if (countersEl) countersEl.textContent = (crowd.activeCounters || "3 counters").toUpperCase();

    const lower = (crowd.level || "Moderate").toLowerCase();
    if (badgeEl) {
      badgeEl.textContent = lower.toUpperCase();
      badgeEl.className = "badge " + (lower === "quiet" ? "badge-success" : lower === "busy" ? "badge-danger" : "badge-warning");
    }
    if (meterEl) {
      meterEl.className = `crowd-meter ${lower}`;
    }
    if (barEl) {
      const pct = Math.min(100, Math.max(12, Math.round((Number(crowd.waitMinutes) / 25) * 100)));
      barEl.style.width = `${pct}%`;
    }

    const orders = store.getStudentOrders();
    const activeOrder = orders.find((o) => o.status !== "Collected") || orders[0];
    const activeIdEl = document.getElementById("dash-active-id");
    const activeStatusEl = document.getElementById("dash-active-status");
    const activeSummaryEl = document.getElementById("dash-active-summary");
    const activeLinkEl = document.getElementById("dash-active-link");

    if (!activeOrder) {
      if (activeIdEl) activeIdEl.textContent = "No active order";
      if (activeStatusEl) {
        activeStatusEl.textContent = "IDLE";
        activeStatusEl.className = "badge badge-neutral";
      }
      if (activeSummaryEl) activeSummaryEl.textContent = "Pre-book a dish to avoid waiting in line.";
      if (activeLinkEl) {
        activeLinkEl.textContent = "Browse canteen menu →";
        activeLinkEl.href = "/menu";
      }
    } else {
      if (activeIdEl) activeIdEl.textContent = activeOrder.id;
      if (activeStatusEl) {
        activeStatusEl.textContent = activeOrder.status.toUpperCase();
        activeStatusEl.className = `badge ${ui.getStatusBadgeClass(activeOrder.status)}`;
      }
      if (activeSummaryEl) {
        const count = activeOrder.items.reduce((s, i) => s + i.qty, 0);
        activeSummaryEl.textContent = `${count} item${count > 1 ? "s" : ""} · ${ui.formatINR(activeOrder.total)} · Slot ${activeOrder.pickupSlot}`;
      }
      if (activeLinkEl) {
        activeLinkEl.textContent = "Track order progress →";
        activeLinkEl.href = `/track-order/${encodeURIComponent(activeOrder.id)}`;
      }
    }
  }

  function buildFoodCardHTML(item, badgeLabel) {
    const cartItem = store.getCart().find((c) => c.id === item.id);
    const soldOut = !item.available;
    const tag = badgeLabel || (item.special ? "TODAY'S SPECIAL" : item.popular ? "POPULAR" : "");

    let actionHTML = "";
    if (soldOut) {
      actionHTML = `<button class="add-food-btn" type="button" disabled>Sold Out</button>`;
    } else if (cartItem) {
      actionHTML = `
        <div class="inline-qty-bar">
          <button type="button" data-dash-dec="${ui.escapeHTML(item.id)}" aria-label="Decrease quantity">−</button>
          <span>${cartItem.qty} in cart</span>
          <button type="button" data-dash-inc="${ui.escapeHTML(item.id)}" aria-label="Increase quantity">+</button>
        </div>
      `;
    } else {
      actionHTML = `<button class="add-food-btn" type="button" data-dash-add="${ui.escapeHTML(item.id)}">＋ Add to cart</button>`;
    }

    return `
      <article class="food-card ${soldOut ? "is-sold-out" : ""}">
        <div class="food-media food-photo">
          <img src="${ui.escapeHTML(item.image)}" alt="${ui.escapeHTML(item.name)}" onerror="window.CampusBiteUI.handleImgError(this, '${ui.escapeHTML(item.name)}')">
          ${tag ? `<span class="food-badge">${ui.escapeHTML(tag)}</span>` : ""}
          ${soldOut ? `<div class="food-sold-overlay"><span>SOLD OUT</span></div>` : ""}
        </div>
        <div class="food-body">
          <div class="food-title-row">
            <div class="food-title-wrap">
              <span class="diet-badge ${item.isVeg ? "" : "nonveg"}" title="${item.isVeg ? "Vegetarian" : "Non-Vegetarian"}"></span>
              <h3>${ui.escapeHTML(item.name)}</h3>
            </div>
            <span class="food-price">${ui.formatINR(item.price)}</span>
          </div>
          <p class="food-desc">${ui.escapeHTML(item.description)}</p>
          <div class="food-action-row">${actionHTML}</div>
        </div>
      </article>
    `;
  }

  function wireFoodActions(container) {
    if (!container) return;
    container.querySelectorAll("[data-dash-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const res = store.addToCart(btn.dataset.dashAdd, 1);
        if (res.ok) {
          ui.showToast(`${res.item.name} added to cart`, "success");
          renderFoodSections();
        }
      });
    });
    container.querySelectorAll("[data-dash-inc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        store.updateCartQty(btn.dataset.dashInc, 1);
        renderFoodSections();
      });
    });
    container.querySelectorAll("[data-dash-dec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        store.updateCartQty(btn.dataset.dashDec, -1);
        renderFoodSections();
      });
    });
  }

  function renderFoodSections() {
    const menu = store.getMenu();
    const specials = menu.filter((m) => (m.special || m.featured) && m.available).slice(0, 3);
    const popular = menu.filter((m) => m.popular && m.available).slice(0, 3);

    const specialsGrid = document.getElementById("dash-specials-grid");
    const popularGrid = document.getElementById("dash-popular-grid");

    if (specialsGrid) {
      specialsGrid.innerHTML = specials.map((item) => buildFoodCardHTML(item, item.special ? "TODAY'S SPECIAL" : "FEATURED")).join("");
      wireFoodActions(specialsGrid);
    }
    if (popularGrid) {
      popularGrid.innerHTML = popular.map((item) => buildFoodCardHTML(item, "POPULAR")).join("");
      wireFoodActions(popularGrid);
    }
  }

  function renderRecentOrders() {
    const container = document.getElementById("dash-recent-orders");
    if (!container) return;

    const orders = store.getStudentOrders().slice(0, 3);
    if (!orders.length) {
      container.innerHTML = `<p style="color:var(--muted);font-size:13px;margin:8px 0 0;">No orders yet. Explore the menu to book your first meal!</p>`;
      return;
    }

    container.innerHTML = orders
      .map((order) => {
        const summary = order.items.map((i) => `${i.name} ×${i.qty}`).join(", ");
        return `
        <div class="activity-row">
          <div class="activity-meta">
            <strong>${ui.escapeHTML(order.id)} · ${ui.formatINR(order.total)}</strong>
            <small>${ui.escapeHTML(summary)} · ${ui.formatFriendlyDate(order.pickupDate)}</small>
          </div>
          <div class="activity-actions">
            <span class="badge ${ui.getStatusBadgeClass(order.status)}">${ui.escapeHTML(order.status)}</span>
            <button class="btn btn-soft btn-sm" type="button" data-quick-reorder="${ui.escapeHTML(order.id)}">Reorder</button>
          </div>
        </div>
      `;
      })
      .join("");

    container.querySelectorAll("[data-quick-reorder]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const res = store.reorderToCart(btn.dataset.quickReorder);
        if (res.added > 0) {
          ui.showToast(`Added ${res.added} item(s) from ${btn.dataset.quickReorder} to your cart.`, "success");
          ui.openCartDrawer();
          renderFoodSections();
        } else {
          ui.showToast("Those items are currently sold out.", "error");
        }
      });
    });
  }

  global.addEventListener("campusbite:cart-updated", renderFoodSections);

  renderHeader();
  renderStatusCards();
  renderFoodSections();
  renderRecentOrders();
})(window);
