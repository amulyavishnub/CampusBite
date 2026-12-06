/**
 * Campus Dashboard Controller
 */
(function (global) {
  "use strict";

  const store = global.CampusBiteStore;
  const ui = global.CampusBiteUI;

  let topFoodsChart = null;
  let cachedTopFoods = null;
  let chartMode = "campus";

  function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  }

  function renderHeader() {
    const user = store.getCurrentUser();
    const firstName = (user.fullName || "Welcome").split(" ")[0];
    const roleTag = user.role ? ` (${user.role.charAt(0).toUpperCase() + user.role.slice(1)})` : "";
    const welcomeEl = document.getElementById("welcome-heading");
    if (welcomeEl) welcomeEl.textContent = `${getGreeting()}, ${firstName}${roleTag}`;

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
        global.location.href = q ? `/menu?q=${encodeURIComponent(q)}` : "/menu";
      });
    }
  }

  function renderStatusCards(orders) {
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
    if (meterEl) meterEl.className = `crowd-meter ${lower}`;
    if (barEl) {
      const pct = Math.min(100, Math.max(12, Math.round((Number(crowd.waitMinutes) / 25) * 100)));
      barEl.style.width = `${pct}%`;
    }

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

    const ratingLabel = item.reviewCount
      ? `★ ${item.avgRating} (${item.reviewCount})`
      : "No reviews";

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
          <div class="food-meta-row">
            <span>${ui.escapeHTML(item.category)} · ~${item.prepMins || 6} min</span>
            <button type="button" class="review-chip-btn" data-open-reviews="${ui.escapeHTML(item.id)}" data-item-name="${ui.escapeHTML(item.name)}">${ratingLabel}</button>
          </div>
          <div class="food-action-row">${actionHTML}</div>
        </div>
      </article>
    `;
  }

  function wireFoodActions(container) {
    if (!container) return;
    container.querySelectorAll("[data-dash-add]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const res = await store.addToCart(btn.dataset.dashAdd, 1);
        if (res.ok) {
          ui.showToast(`${res.item.name} added to cart`, "success");
        } else {
          ui.showToast(res.message || "Could not add item", "error");
        }
      });
    });
    container.querySelectorAll("[data-dash-inc]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await store.updateCartQty(btn.dataset.dashInc, 1);
      });
    });
    container.querySelectorAll("[data-dash-dec]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await store.updateCartQty(btn.dataset.dashDec, -1);
      });
    });
    container.querySelectorAll("[data-open-reviews]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.openFoodReviewsModal(btn.dataset.openReviews, btn.dataset.itemName);
      });
    });
  }

  function renderFoodSections() {
    const menu = store.getMenu();
    const available = menu.filter((m) => m.available);

    const usedIds = new Set();
    const usedImages = new Set();

    const pickUnique = (candidates, limit) => {
      const picked = [];
      for (const item of candidates) {
        if (picked.length >= limit) break;
        if (usedIds.has(item.id) || usedImages.has(item.image)) continue;
        usedIds.add(item.id);
        usedImages.add(item.image);
        picked.push(item);
      }
      return picked;
    };

    // Prioritize distinct featured/special items first, then popular items that were NOT already shown above
    const specialCandidates = available.filter((m) => m.special || m.featured);
    const specials = pickUnique(specialCandidates, 3);
    if (specials.length < 3) {
      specials.push(...pickUnique(available, 3 - specials.length));
    }

    const popularCandidates = available.filter((m) => m.popular);
    const popular = pickUnique(popularCandidates, 3);
    if (popular.length < 3) {
      popular.push(...pickUnique(available, 3 - popular.length));
    }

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

    const promoImg = document.getElementById("dash-promo-img");
    if (promoImg) {
      const unusedItem = available.find((m) => !usedIds.has(m.id) && !usedImages.has(m.image)) || menu.find((m) => !usedImages.has(m.image));
      if (unusedItem) {
        promoImg.src = unusedItem.image;
        promoImg.alt = unusedItem.name;
      }
    }
  }

  function renderTopFoodsChart() {
    const wrapEl = document.getElementById("dash-top-foods-wrap");
    const listEl = document.getElementById("dash-top-foods-list");
    if (!wrapEl || !listEl || !cachedTopFoods) return;

    const items = chartMode === "mine" ? (cachedTopFoods.myTop || []) : (cachedTopFoods.campusTop || []);

    if (!items.length) {
      if (topFoodsChart) {
        topFoodsChart.destroy();
        topFoodsChart = null;
      }
      wrapEl.innerHTML = `
        <div class="empty-state" style="padding:28px 16px;">
          <h3 style="margin:0 0 6px;">No ${chartMode === "mine" ? "personal" : "campus"} orders yet</h3>
          <p style="margin:0 0 12px;">Order your favorite dish from the menu to see the most-ordered food chart live.</p>
          <a class="btn btn-primary btn-sm" href="/menu">Browse Menu</a>
        </div>
      `;
      listEl.innerHTML = `<p style="color:var(--muted);font-size:12px;margin:0;">Most-ordered food rankings appear here once orders are placed.</p>`;
      return;
    }

    if (!document.getElementById("dash-top-foods-chart")) {
      wrapEl.innerHTML = `<canvas id="dash-top-foods-chart"></canvas>`;
    }

    const palette = [
      "#e87942",
      "#4d7830",
      "#426885",
      "#b06616",
      "#8c5a9e",
      "#c95f2d",
      "#6b8e4e",
      "#7e6b5a"
    ];

    const canvas = document.getElementById("dash-top-foods-chart");
    if (typeof global.Chart !== "undefined" && canvas) {
      if (topFoodsChart) topFoodsChart.destroy();
      topFoodsChart = new global.Chart(canvas, {
        type: "bar",
        data: {
          labels: items.map((i) => i.name),
          datasets: [
            {
              label: "Plates / Qty Ordered",
              data: items.map((i) => i.qty),
              backgroundColor: items.map((_, idx) => palette[idx % palette.length]),
              borderRadius: 8,
              maxBarThickness: 32
            }
          ]
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const row = items[ctx.dataIndex];
                  return ` ${row.qty} ordered (${row.orders} order${row.orders === 1 ? "" : "s"} · ${ui.formatINR(row.sales)})`;
                }
              }
            }
          },
          scales: {
            x: {
              beginAtZero: true,
              ticks: { precision: 0 },
              title: { display: true, text: "Quantity Ordered" }
            }
          }
        }
      });
    } else {
      const maxQty = Math.max(1, ...items.map((i) => i.qty));
      wrapEl.innerHTML = `
        <div class="status-breakdown">
          ${items
            .map(
              (item) => `
            <div class="status-bar-row" style="grid-template-columns:140px 1fr 48px;">
              <span>${ui.escapeHTML(item.name)}</span>
              <div class="status-bar-track"><div class="status-bar-fill" style="width:${Math.round((item.qty / maxQty) * 100)}%"></div></div>
              <strong style="text-align:right;">${item.qty}×</strong>
            </div>
          `
            )
            .join("")}
        </div>
      `;
    }

    listEl.innerHTML = `
      <div style="font-size:11px;font-weight:700;letter-spacing:0.6px;color:var(--muted);text-transform:uppercase;margin-bottom:8px;">
        ${chartMode === "mine" ? "Your Top Picks" : "Top Ranked Dishes"}
      </div>
      ${items
        .slice(0, 5)
        .map(
          (item, idx) => `
        <div class="top-food-rank-row">
          <span class="top-food-rank-num">#${idx + 1}</span>
          <img src="${ui.escapeHTML(item.image)}" alt="${ui.escapeHTML(item.name)}" class="top-food-thumb" onerror="this.style.display='none'">
          <div style="flex:1;min-width:0;">
            <strong style="display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${ui.escapeHTML(item.name)}</strong>
            <small style="color:var(--muted);font-size:11px;">${item.orders} order${item.orders === 1 ? "" : "s"} · ${ui.formatINR(item.sales)}</small>
          </div>
          <span class="badge badge-accent">${item.qty}×</span>
        </div>
      `
        )
        .join("")}
    `;
  }

  function renderRecentOrders(allOrders) {
    const container = document.getElementById("dash-recent-orders");
    if (!container) return;

    const orders = allOrders.slice(0, 3);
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
      btn.addEventListener("click", async () => {
        const res = await store.reorderToCart(btn.dataset.quickReorder);
        if (res.ok && res.added > 0) {
          ui.showToast(`Added ${res.added} item(s) from ${btn.dataset.quickReorder} to your cart.`, "success");
          ui.openCartDrawer();
        } else {
          ui.showToast("Those items are currently sold out.", "error");
        }
      });
    });
  }

  document.querySelectorAll("[data-chart-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      chartMode = btn.dataset.chartMode;
      document.querySelectorAll("[data-chart-mode]").forEach((b) => b.classList.toggle("active", b === btn));
      renderTopFoodsChart();
    });
  });

  global.addEventListener("campusbite:cart-updated", renderFoodSections);
  global.addEventListener("campusbite:reviews-updated", renderFoodSections);

  store.ready().then(async () => {
    renderHeader();
    renderFoodSections();
    const [orders, topFoods] = await Promise.all([
      store.fetchOrders(),
      store.fetchTopFoodsAnalytics()
    ]);
    cachedTopFoods = topFoods && topFoods.ok ? topFoods : { campusTop: [], myTop: [] };
    renderStatusCards(orders);
    renderTopFoodsChart();
    renderRecentOrders(orders);
  });
})(window);
