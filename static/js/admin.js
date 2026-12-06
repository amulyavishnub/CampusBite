/**
 * Admin Portal Controller
 * Handles Admin Dashboard + Chart.js Analytics, Food & Category Management,
 * Order Status & QR Pass Verification, and Live Crowd Control.
 */
(function (global) {
  "use strict";

  const store = global.CampusBiteStore;
  const ui = global.CampusBiteUI;

  const PRESET_IMAGES = [
    "/static/images/masala_dosa.jpg",
    "/static/images/idli_vada.jpg",
    "/static/images/poori_bhaji.jpg",
    "/static/images/south_indian_meal.jpg",
    "/static/images/veg_fried_rice.jpg",
    "/static/images/paneer_pulao.jpg",
    "/static/images/rajma_chawal.jpg",
    "/static/images/veg_noodles.jpg",
    "/static/images/grilled_sandwich.jpg",
    "/static/images/samosa.jpg",
    "/static/images/masala_maggi.jpg",
    "/static/images/filter_coffee.jpg",
    "/static/images/masala_chai.jpg",
    "/static/images/cold_coffee.jpg",
    "/static/images/mango_lassi.jpg"
  ];

  let revenueChart = null;
  let statusChart = null;
  let topItemsChart = null;

  // ----------------------------
  // 1. Admin Dashboard & Chart.js Analytics
  // ----------------------------
  const kpiTotal = document.getElementById("kpi-total-orders");

  function renderCharts(analytics) {
    if (typeof global.Chart === "undefined" || !analytics) return;

    const revCanvas = document.getElementById("chart-revenue-orders");
    if (revCanvas && analytics.dailySeries) {
      if (revenueChart) revenueChart.destroy();
      const labels = analytics.dailySeries.map((d) => d.label);
      const revenues = analytics.dailySeries.map((d) => d.revenue);
      const orderCounts = analytics.dailySeries.map((d) => d.orders);

      revenueChart = new global.Chart(revCanvas, {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: "Revenue (₹)",
              data: revenues,
              backgroundColor: "rgba(232, 121, 66, 0.78)",
              borderColor: "#c95f2d",
              borderWidth: 1,
              borderRadius: 6,
              yAxisID: "y"
            },
            {
              label: "Orders",
              data: orderCounts,
              type: "line",
              borderColor: "#4d7830",
              backgroundColor: "rgba(77, 120, 48, 0.16)",
              borderWidth: 2.5,
              tension: 0.35,
              pointRadius: 4,
              yAxisID: "y1"
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: "bottom" }
          },
          scales: {
            y: {
              beginAtZero: true,
              title: { display: true, text: "Revenue (₹)" }
            },
            y1: {
              beginAtZero: true,
              position: "right",
              grid: { drawOnChartArea: false },
              ticks: { precision: 0 },
              title: { display: true, text: "Orders" }
            }
          }
        }
      });
    }

    const statusCanvas = document.getElementById("chart-order-status");
    if (statusCanvas && analytics.statusCounts) {
      if (statusChart) statusChart.destroy();
      const labels = analytics.statusCounts.map((s) => s.stage);
      const counts = analytics.statusCounts.map((s) => s.count);
      const total = counts.reduce((a, b) => a + b, 0);

      statusChart = new global.Chart(statusCanvas, {
        type: "doughnut",
        data: {
          labels: total ? labels : ["No Orders Yet"],
          datasets: [
            {
              data: total ? counts : [1],
              backgroundColor: total
                ? ["#82796d", "#426885", "#b06616", "#e87942", "#4d7830"]
                : ["#efe8dd"],
              borderWidth: 2,
              borderColor: "#fffdf9"
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "62%",
          plugins: {
            legend: { position: "bottom" }
          }
        }
      });
    }

    const topCanvas = document.getElementById("chart-top-items");
    if (topCanvas && analytics.topItems) {
      if (topItemsChart) topItemsChart.destroy();
      const items = analytics.topItems;
      topItemsChart = new global.Chart(topCanvas, {
        type: "bar",
        data: {
          labels: items.length ? items.map((i) => i.name) : ["No orders placed yet"],
          datasets: [
            {
              label: "Quantity Ordered",
              data: items.length ? items.map((i) => i.qty) : [0],
              backgroundColor: "rgba(232, 121, 66, 0.85)",
              borderRadius: 6
            }
          ]
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { beginAtZero: true, ticks: { precision: 0 } }
          }
        }
      });
    }
  }

  async function renderAdminDashboard() {
    const [orders, analytics] = await Promise.all([
      store.fetchOrders(),
      store.fetchAdminAnalytics()
    ]);
    const menu = store.getMenu();
    const crowd = store.getCrowd();

    if (analytics && analytics.ok && analytics.kpis) {
      const k = analytics.kpis;
      document.getElementById("kpi-total-orders").textContent = String(k.totalOrders);
      document.getElementById("kpi-pending-orders").textContent = String(k.pendingOrders);
      document.getElementById("kpi-completed-orders").textContent = String(k.completedOrders);
      document.getElementById("kpi-today-revenue").textContent = ui.formatINR(k.todayRevenue);
      const usersSub = document.getElementById("kpi-users-sub");
      if (usersSub) {
        usersSub.textContent = `${k.studentCount} student${k.studentCount === 1 ? "" : "s"} · ${k.staffCount} staff registered`;
      }
      renderCharts(analytics);
    }

    const recentBody = document.getElementById("admin-recent-orders-body");
    if (recentBody) {
      if (!orders.length) {
        recentBody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:24px;color:var(--muted);">No pre-booked orders yet.</td></tr>`;
      } else {
        recentBody.innerHTML = orders
          .slice(0, 6)
          .map(
            (o) => `
          <tr>
            <td data-label="Order ID"><strong>${ui.escapeHTML(o.id)}</strong></td>
            <td data-label="Customer">${ui.escapeHTML(o.customerName)}<br><small style="color:var(--muted);">${ui.escapeHTML((o.userType || "student").toUpperCase())} · ${ui.escapeHTML(o.email)}</small></td>
            <td data-label="Pickup Slot">${ui.escapeHTML(o.pickupSlot)}</td>
            <td data-label="Total">
              <strong>${ui.formatINR(o.total)}</strong>
              <div style="margin-top:4px;display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                <span class="badge ${ui.getPaymentBadgeClass(o.paymentStatus)}">${ui.escapeHTML(o.paymentStatus)}</span>
                ${
                  o.paymentMethod === "UPI Payment" && o.paymentStatus !== "Paid"
                    ? `<button type="button" class="btn btn-soft btn-sm" style="height:24px;padding:0 8px;font-size:10px;" data-order-confirm-paid="${ui.escapeHTML(o.id)}">Confirm Paid</button>`
                    : ""
                }
              </div>
              ${o.utrNumber ? `<small style="display:block;color:var(--muted);font-size:10px;margin-top:2px;">UTR: ${ui.escapeHTML(o.utrNumber)}</small>` : ""}
            </td>
            <td data-label="Status"><span class="badge ${ui.getStatusBadgeClass(o.status)}">${ui.escapeHTML(o.status)}</span></td>
          </tr>
        `
          )
          .join("");

        recentBody.querySelectorAll("[data-order-confirm-paid]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const res = await store.updateOrderPaymentStatus(btn.dataset.orderConfirmPaid, "Paid");
            if (res.ok) {
              ui.showToast(`Payment for ${btn.dataset.orderConfirmPaid} marked Paid.`, "success");
              renderAdminDashboard();
            } else {
              ui.showToast(res.message || "Could not update payment status.", "error");
            }
          });
        });
      }
    }

    const breakdownEl = document.getElementById("admin-status-breakdown");
    if (breakdownEl) {
      const total = Math.max(1, orders.length);
      breakdownEl.innerHTML = store.ORDER_STAGES.map((stage) => {
        const count = orders.filter((o) => o.status === stage).length;
        const pct = Math.round((count / total) * 100);
        return `
          <div class="status-bar-row">
            <span>${ui.escapeHTML(stage)}</span>
            <div class="status-bar-track"><div class="status-bar-fill" style="width:${pct}%"></div></div>
            <strong style="text-align:right;">${count}</strong>
          </div>
        `;
      }).join("");
    }

    const crowdEl = document.getElementById("admin-crowd-summary");
    if (crowdEl) {
      crowdEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="font-size:18px;">${ui.escapeHTML(crowd.level)}</strong>
          <span class="badge badge-accent">${crowd.waitMinutes} min wait</span>
        </div>
        <div style="font-size:12px;color:var(--muted);">${ui.escapeHTML(crowd.activeCounters)} · ${ui.escapeHTML(crowd.note)}</div>
      `;
    }

    const popEl = document.getElementById("admin-popular-items");
    if (popEl) {
      const popular = menu.filter((m) => m.popular).slice(0, 4);
      popEl.innerHTML = popular
        .map(
          (item) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--line-soft);">
          <div class="table-item-cell">
            <img class="table-thumb" src="${ui.escapeHTML(item.image)}" alt="${ui.escapeHTML(item.name)}" style="width:36px;height:36px;" onerror="this.style.display='none'">
            <div>
              <strong style="font-size:13px;">${ui.escapeHTML(item.name)}</strong>
              <small style="display:block;color:var(--muted);font-size:11px;">${ui.escapeHTML(item.category)}${item.reviewCount ? ` · ★ ${item.avgRating} (${item.reviewCount})` : ""}</small>
            </div>
          </div>
          <strong>${ui.formatINR(item.price)}</strong>
        </div>
      `
        )
        .join("");
    }

    const revEl = document.getElementById("admin-recent-reviews");
    if (revEl) {
      const reviews = (analytics && analytics.recentReviews) || [];
      if (!reviews.length) {
        revEl.innerHTML = `<p style="color:var(--muted);font-size:12px;margin:0;">No customer food reviews submitted yet.</p>`;
      } else {
        revEl.innerHTML = reviews
          .slice(0, 5)
          .map(
            (r) => `
          <div style="padding:8px 0;border-bottom:1px solid var(--line-soft);">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <strong style="font-size:13px;">${ui.escapeHTML(r.itemName)}</strong>
              <span style="color:#d9822b;font-size:12px;">${ui.renderStars ? ui.renderStars(r.rating) : `${r.rating}/5`}</span>
            </div>
            ${r.comment ? `<div style="font-size:12px;color:var(--text-soft);margin-top:2px;">"${ui.escapeHTML(r.comment)}"</div>` : ""}
            <small style="color:var(--muted);font-size:11px;">${ui.escapeHTML(r.reviewerName)} (${ui.escapeHTML((r.reviewerRole || "student").toUpperCase())}) · ${ui.escapeHTML(r.orderId)}</small>
          </div>
        `
          )
          .join("");
      }
    }
  }

  // ----------------------------
  // 2. Admin Food & Category Management
  // ----------------------------
  const foodTableBody = document.getElementById("admin-food-table-body");
  function initFoodManagement() {
    if (!foodTableBody) return;
    const foodFilterState = { category: "All", query: "" };
    const catPillsEl = document.getElementById("admin-menu-category-pills");
    const searchEl = document.getElementById("admin-menu-search");
    const addFoodBtn = document.getElementById("open-add-food-btn");
    const addCatBtn = document.getElementById("open-add-category-btn");

    const renderAdminCategories = () => {
      const cats = ["All", ...store.getCategories()];
      catPillsEl.innerHTML = cats
        .map(
          (c) =>
            `<button type="button" class="filter-pill ${foodFilterState.category === c ? "active" : ""}" data-admin-cat="${ui.escapeHTML(c)}">${c === "All" ? "All items" : ui.escapeHTML(c)}</button>`
        )
        .join("");
      catPillsEl.querySelectorAll("[data-admin-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
          foodFilterState.category = btn.dataset.adminCat;
          renderAdminCategories();
          renderFoodTable();
        });
      });
    };

    const openFoodModal = (existingItem) => {
      const isEdit = Boolean(existingItem);
      const item = existingItem || {
        id: "",
        name: "",
        description: "",
        price: 50,
        category: store.getCategories()[0] || "Snacks",
        isVeg: true,
        available: true,
        popular: false,
        special: false,
        prepMins: 6,
        image: PRESET_IMAGES[0]
      };

      const catOptions = store
        .getCategories()
        .map(
          (c) => `<option value="${ui.escapeHTML(c)}" ${c === item.category ? "selected" : ""}>${ui.escapeHTML(c)}</option>`
        )
        .join("");

      const presetButtons = PRESET_IMAGES
        .map(
          (src) => `
        <button type="button" class="image-preset-btn ${item.image === src ? "selected" : ""}" data-preset-img="${src}">
          <img src="${src}" alt="Food preset">
        </button>
      `
        )
        .join("");

      ui.openModal({
        title: isEdit ? `Edit: ${item.name}` : "Add New Food Item",
        bodyHTML: `
          <form id="admin-food-form" class="auth-form" novalidate>
            <div class="form-grid-2">
              <div class="form-field">
                <label for="food-name-input">Dish name</label>
                <div class="input-wrap"><input id="food-name-input" type="text" value="${ui.escapeHTML(item.name)}" placeholder="e.g., Cheese Masala Dosa" required></div>
              </div>
              <div class="form-field">
                <label for="food-price-input">Price (₹)</label>
                <div class="input-wrap"><input id="food-price-input" type="number" min="1" value="${item.price}" required></div>
              </div>
            </div>

            <div class="form-grid-2">
              <div class="form-field">
                <label for="food-cat-input">Category</label>
                <div class="input-wrap"><select id="food-cat-input">${catOptions}</select></div>
              </div>
              <div class="form-field">
                <label for="food-prep-input">Prep time (min)</label>
                <div class="input-wrap"><input id="food-prep-input" type="number" min="1" max="45" value="${item.prepMins || 6}"></div>
              </div>
            </div>

            <div class="form-field">
              <label for="food-desc-input">Description</label>
              <textarea class="textarea-control" id="food-desc-input" placeholder="Short appetite-friendly description...">${ui.escapeHTML(item.description)}</textarea>
            </div>

            <div class="form-field">
              <label for="food-img-url">Food image (choose preset, upload file, or paste URL)</label>
              <div class="input-wrap"><input id="food-img-url" type="text" value="${ui.escapeHTML(item.image)}"></div>
              <input id="food-img-file" type="file" accept="image/*" style="margin-top:6px;font-size:12px;">
              <div class="image-preset-grid" id="food-preset-grid">${presetButtons}</div>
            </div>

            <div style="display:flex;gap:14px;flex-wrap:wrap;padding-top:4px;">
              <label class="checkbox-row"><input type="checkbox" id="food-veg-check" ${item.isVeg ? "checked" : ""}><span>Vegetarian</span></label>
              <label class="checkbox-row"><input type="checkbox" id="food-avail-check" ${item.available ? "checked" : ""}><span>Available</span></label>
              <label class="checkbox-row"><input type="checkbox" id="food-pop-check" ${item.popular ? "checked" : ""}><span>Popular</span></label>
              <label class="checkbox-row"><input type="checkbox" id="food-spec-check" ${item.special ? "checked" : ""}><span>Today's Special</span></label>
            </div>
          </form>
        `,
        footerHTML: `
          <button class="btn btn-secondary btn-sm" type="button" data-modal-dismiss>Cancel</button>
          <button class="btn btn-primary btn-sm" type="button" id="save-food-item-btn">${isEdit ? "Save Changes" : "Add Dish"}</button>
        `
      });

      const urlInput = document.getElementById("food-img-url");
      const fileInput = document.getElementById("food-img-file");

      document.querySelectorAll("[data-preset-img]").forEach((btn) => {
        btn.addEventListener("click", () => {
          urlInput.value = btn.dataset.presetImg;
          document.querySelectorAll("[data-preset-img]").forEach((b) => b.classList.remove("selected"));
          btn.classList.add("selected");
        });
      });

      if (fileInput) {
        fileInput.addEventListener("change", async () => {
          const file = fileInput.files[0];
          if (!file) return;
          const res = await store.uploadFoodImage(file);
          if (res.ok && res.imageUrl) {
            urlInput.value = res.imageUrl;
            ui.showToast("Image uploaded to server.", "success");
          } else {
            ui.showToast(res.message || "Failed to upload image.", "error");
          }
        });
      }

      document.getElementById("save-food-item-btn").addEventListener("click", async () => {
        const name = document.getElementById("food-name-input").value.trim();
        const price = Number(document.getElementById("food-price-input").value);
        const category = document.getElementById("food-cat-input").value;
        const prepMins = Number(document.getElementById("food-prep-input").value) || 6;
        const description = document.getElementById("food-desc-input").value.trim();
        const image = urlInput.value.trim() || PRESET_IMAGES[0];
        const isVeg = document.getElementById("food-veg-check").checked;
        const available = document.getElementById("food-avail-check").checked;
        const popular = document.getElementById("food-pop-check").checked;
        const special = document.getElementById("food-spec-check").checked;

        if (!name || price <= 0) {
          ui.showToast("Please provide a valid dish name and price.", "error");
          return;
        }

        const payload = {
          name,
          description: description || "Freshly prepared campus canteen dish.",
          price,
          category,
          prepMins,
          image,
          isVeg,
          available,
          popular,
          special,
          featured: special
        };

        const res = isEdit
          ? await store.updateMenuItem(item.id, payload)
          : await store.createMenuItem(payload);

        if (!res.ok) {
          ui.showToast(res.message || "Could not save food item.", "error");
          return;
        }

        ui.closeModal();
        ui.showToast(isEdit ? `${name} updated.` : `${name} added to menu.`, "success");
        renderFoodTable();
      });
    };

    const renderFoodTable = () => {
      let items = store.getMenu();
      if (foodFilterState.category !== "All") {
        items = items.filter((i) => i.category === foodFilterState.category);
      }
      if (foodFilterState.query.trim()) {
        const q = foodFilterState.query.trim().toLowerCase();
        items = items.filter((i) => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q));
      }

      if (!items.length) {
        foodTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:28px;color:var(--muted);">No menu items match this filter.</td></tr>`;
        return;
      }

      foodTableBody.innerHTML = items
        .map(
          (item) => `
        <tr>
          <td data-label="Food Item">
            <div class="table-item-cell">
              <img class="table-thumb" src="${ui.escapeHTML(item.image)}" alt="${ui.escapeHTML(item.name)}" onerror="this.style.display='none'">
              <div>
                <strong>${ui.escapeHTML(item.name)}</strong>
                <small style="display:block;color:var(--muted);font-size:11px;">${item.isVeg ? "Veg" : "Non-Veg"}${item.special ? " · Special" : ""}${item.popular ? " · Popular" : ""}</small>
              </div>
            </div>
          </td>
          <td data-label="Category">${ui.escapeHTML(item.category)}</td>
          <td data-label="Price (₹)">
            <input type="number" min="1" value="${item.price}" data-inline-price="${ui.escapeHTML(item.id)}" aria-label="Price for ${ui.escapeHTML(item.name)}" style="width:76px;height:32px;padding:0 8px;border:1px solid var(--line);border-radius:7px;background:var(--panel-warm);font-weight:700;">
          </td>
          <td data-label="Status">
            <span class="badge ${item.available ? "badge-success" : "badge-danger"}">${item.available ? "Available" : "Sold Out"}</span>
          </td>
          <td data-label="Available">
            <label class="switch">
              <input type="checkbox" ${item.available ? "checked" : ""} data-toggle-avail="${ui.escapeHTML(item.id)}">
              <span class="switch-slider"></span>
            </label>
          </td>
          <td data-label="Actions">
            <div style="display:flex;gap:8px;justify-content:flex-end;">
              <button class="btn btn-secondary btn-sm" type="button" data-edit-food="${ui.escapeHTML(item.id)}">Edit</button>
              <button class="btn btn-danger btn-sm" type="button" data-delete-food="${ui.escapeHTML(item.id)}">Delete</button>
            </div>
          </td>
        </tr>
      `
        )
        .join("");

      foodTableBody.querySelectorAll("[data-inline-price]").forEach((input) => {
        input.addEventListener("change", async () => {
          const val = Number(input.value);
          if (val <= 0) return;
          const res = await store.updateMenuItem(input.dataset.inlinePrice, { price: val });
          if (res.ok) {
            ui.showToast(`Updated ${res.item.name} price to ${ui.formatINR(val)}`, "success");
          }
        });
      });

      foodTableBody.querySelectorAll("[data-toggle-avail]").forEach((chk) => {
        chk.addEventListener("change", async () => {
          const res = await store.updateMenuItem(chk.dataset.toggleAvail, { available: chk.checked });
          if (res.ok) {
            ui.showToast(`${res.item.name} marked ${res.item.available ? "Available" : "Sold Out"}`, "info");
            renderFoodTable();
          }
        });
      });

      foodTableBody.querySelectorAll("[data-edit-food]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const target = store.getMenu().find((m) => m.id === btn.dataset.editFood);
          if (target) openFoodModal(target);
        });
      });

      foodTableBody.querySelectorAll("[data-delete-food]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const target = store.getMenu().find((m) => m.id === btn.dataset.deleteFood);
          if (!target) return;
          ui.openModal({
            title: "Delete Food Item?",
            bodyHTML: `<p>Are you sure you want to remove <strong>${ui.escapeHTML(target.name)}</strong> from the menu?</p>`,
            footerHTML: `
              <button class="btn btn-secondary btn-sm" type="button" data-modal-dismiss>Cancel</button>
              <button class="btn btn-danger btn-sm" type="button" id="confirm-delete-food">Delete Dish</button>
            `
          });
          document.getElementById("confirm-delete-food").addEventListener("click", async () => {
            const res = await store.deleteMenuItem(target.id);
            ui.closeModal();
            if (res.ok) {
              ui.showToast(`${target.name} removed from menu.`, "info");
              renderFoodTable();
            } else {
              ui.showToast(res.message || "Could not delete item.", "error");
            }
          });
        });
      });
    };

    if (searchEl) {
      searchEl.addEventListener("input", () => {
        foodFilterState.query = searchEl.value;
        renderFoodTable();
      });
    }
    if (addFoodBtn) {
      addFoodBtn.addEventListener("click", () => openFoodModal(null));
    }
    if (addCatBtn) {
      addCatBtn.addEventListener("click", () => {
        ui.openModal({
          title: "Add Food Category",
          bodyHTML: `
            <div class="form-field">
              <label for="new-cat-name">Category name</label>
              <div class="input-wrap"><input id="new-cat-name" type="text" placeholder="e.g., Combos, Desserts, Fresh Juices"></div>
            </div>
          `,
          footerHTML: `
            <button class="btn btn-secondary btn-sm" type="button" data-modal-dismiss>Cancel</button>
            <button class="btn btn-primary btn-sm" type="button" id="save-new-cat-btn">Add Category</button>
          `
        });
        document.getElementById("save-new-cat-btn").addEventListener("click", async () => {
          const val = document.getElementById("new-cat-name").value.trim();
          if (!val) {
            ui.showToast("Enter a category name.", "error");
            return;
          }
          const res = await store.addCategory(val);
          if (!res.ok) {
            ui.showToast(res.message || "Could not add category.", "error");
            return;
          }
          ui.closeModal();
          ui.showToast(`Category "${val}" added.`, "success");
          renderAdminCategories();
        });
      });
    }

    renderAdminCategories();
    renderFoodTable();
  }

  // ----------------------------
  // 3. Admin Order Management & QR Verification
  // ----------------------------
  const ordersTableBody = document.getElementById("admin-orders-table-body");
  function initOrderManagement() {
    if (!ordersTableBody) return;
    const orderFilterState = { status: "All", query: "" };
    const statusPillsEl = document.getElementById("admin-order-status-pills");
    const orderSearchEl = document.getElementById("admin-order-search");
    const verifyQrForm = document.getElementById("verify-qr-form");
    const verifyQrInput = document.getElementById("verify-qr-input");

    const renderStatusPills = () => {
      const statuses = ["All", ...store.ORDER_STAGES];
      statusPillsEl.innerHTML = statuses
        .map(
          (st) =>
            `<button type="button" class="filter-pill ${orderFilterState.status === st ? "active" : ""}" data-order-filter="${ui.escapeHTML(st)}">${ui.escapeHTML(st)}</button>`
        )
        .join("");
      statusPillsEl.querySelectorAll("[data-order-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          orderFilterState.status = btn.dataset.orderFilter;
          renderStatusPills();
          renderAdminOrdersTable();
        });
      });
    };

    const renderAdminOrdersTable = async () => {
      const orders = await store.fetchOrders({
        status: orderFilterState.status,
        q: orderFilterState.query
      });

      if (!orders.length) {
        ordersTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:28px;color:var(--muted);">No orders match the selected filter.</td></tr>`;
        return;
      }

      ordersTableBody.innerHTML = orders
        .map((o) => {
          const itemsLine = o.items.map((i) => `${i.name} × ${i.qty}`).join(", ");
          const stageOptions = store.ORDER_STAGES.map(
            (st) => `<option value="${ui.escapeHTML(st)}" ${o.status === st ? "selected" : ""}>${ui.escapeHTML(st)}</option>`
          ).join("");

          return `
          <tr>
            <td data-label="Order ID">
              <strong>${ui.escapeHTML(o.id)}</strong>
              <small style="display:block;color:var(--muted);font-size:11px;">${ui.escapeHTML(o.qrToken)}</small>
            </td>
            <td data-label="Customer Details">
              <strong>${ui.escapeHTML(o.customerName)}</strong>
              <small style="display:block;color:var(--muted);">${ui.escapeHTML((o.userType || "student").toUpperCase())} · ${ui.escapeHTML(o.email)} · ${ui.escapeHTML(o.phone || "")}</small>
            </td>
            <td data-label="Ordered Items">
              <span>${ui.escapeHTML(itemsLine)}</span>
              ${o.instructions ? `<small style="display:block;color:var(--accent-dark);">Note: ${ui.escapeHTML(o.instructions)}</small>` : ""}
            </td>
            <td data-label="Pickup Slot">
              ${ui.formatFriendlyDate(o.pickupDate)}<br>
              <small style="color:var(--muted);">${ui.escapeHTML(o.pickupSlot)}</small>
            </td>
            <td data-label="Total">
              <strong>${ui.formatINR(o.total)}</strong>
              <div style="margin-top:4px;display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                <span class="badge ${ui.getPaymentBadgeClass(o.paymentStatus)}">${ui.escapeHTML(o.paymentStatus)}</span>
                ${
                  o.paymentMethod === "UPI Payment" && o.paymentStatus !== "Paid"
                    ? `<button type="button" class="btn btn-soft btn-sm" style="height:24px;padding:0 8px;font-size:10px;" data-order-confirm-paid="${ui.escapeHTML(o.id)}">Confirm Paid</button>`
                    : ""
                }
              </div>
              ${o.utrNumber ? `<small style="display:block;color:var(--muted);font-size:10px;margin-top:2px;">UTR: ${ui.escapeHTML(o.utrNumber)}</small>` : ""}
            </td>
            <td data-label="Update Status">
              <select class="select-control" data-status-select="${ui.escapeHTML(o.id)}" aria-label="Order status for ${ui.escapeHTML(o.id)}">
                ${stageOptions}
              </select>
            </td>
          </tr>
        `;
        })
        .join("");

      ordersTableBody.querySelectorAll("[data-status-select]").forEach((sel) => {
        sel.addEventListener("change", async () => {
          const res = await store.updateOrderStatus(sel.dataset.statusSelect, sel.value);
          if (res.ok && res.order) {
            ui.showToast(`Order ${res.order.id} updated to "${res.order.status}"`, "success");
          } else {
            ui.showToast(res.message || "Could not update status.", "error");
          }
        });
      });

      ordersTableBody.querySelectorAll("[data-order-confirm-paid]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const res = await store.updateOrderPaymentStatus(btn.dataset.orderConfirmPaid, "Paid");
          if (res.ok) {
            ui.showToast(`Payment for ${btn.dataset.orderConfirmPaid} marked Paid.`, "success");
            renderAdminOrdersTable();
          } else {
            ui.showToast(res.message || "Could not update payment status.", "error");
          }
        });
      });
    };

    if (orderSearchEl) {
      orderSearchEl.addEventListener("input", () => {
        orderFilterState.query = orderSearchEl.value;
        renderAdminOrdersTable();
      });
    }

    if (verifyQrForm && verifyQrInput) {
      verifyQrForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const code = verifyQrInput.value.trim();
        if (!code) return;
        const res = await store.verifyQr(code, false);
        if (!res.ok || !res.order) {
          ui.showToast(res.message || "Order / QR pass not found.", "error");
          return;
        }
        const o = res.order;
        const itemsHTML = o.items
          .map((i) => `<div class="summary-row"><span>${ui.escapeHTML(i.name)} × ${i.qty}</span><strong>${ui.formatINR(i.price * i.qty)}</strong></div>`)
          .join("");

        ui.openModal({
          title: `Verified Pickup Pass · ${o.id}`,
          bodyHTML: `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <div>
                <strong>${ui.escapeHTML(o.customerName)}</strong>
                <div style="font-size:12px;color:var(--muted);">${ui.escapeHTML((o.userType || "student").toUpperCase())} · ${ui.escapeHTML(o.email)}</div>
              </div>
              <span class="badge ${ui.getStatusBadgeClass(o.status)}">${ui.escapeHTML(o.status)}</span>
            </div>
            <div style="font-size:12px;margin-bottom:10px;">
              <strong>Slot:</strong> ${ui.formatFriendlyDate(o.pickupDate)} · ${ui.escapeHTML(o.pickupSlot)}
            </div>
            <div style="border-top:1px solid var(--line-soft);padding-top:10px;">${itemsHTML}</div>
            <div class="summary-total"><span>Total (${ui.escapeHTML(o.paymentMethod)})</span><span>${ui.formatINR(o.total)}</span></div>
          `,
          footerHTML: `
            <button class="btn btn-secondary btn-sm" type="button" data-modal-dismiss>Close</button>
            ${
              o.status !== "Collected"
                ? `<button class="btn btn-primary btn-sm" type="button" id="mark-qr-collected-btn">Mark as Collected ✓</button>`
                : ""
            }
          `
        });

        const collectBtn = document.getElementById("mark-qr-collected-btn");
        if (collectBtn) {
          collectBtn.addEventListener("click", async () => {
            const done = await store.verifyQr(o.id, true);
            ui.closeModal();
            if (done.ok) {
              verifyQrInput.value = "";
              ui.showToast(`Order ${o.id} marked Collected!`, "success");
              renderAdminOrdersTable();
            }
          });
        }
      });
    }

    renderStatusPills();
    renderAdminOrdersTable();
  }

  // ----------------------------
  // 4. Admin Crowd & Quick Availability
  // ----------------------------
  const crowdForm = document.getElementById("admin-crowd-form");
  function initCrowdControl() {
    if (!crowdForm) return;
    const crowdState = { ...store.getCrowd() };
    const waitInput = document.getElementById("crowd-wait-input");
    const countersInput = document.getElementById("crowd-counters-input");
    const noteInput = document.getElementById("crowd-note-input");
    const livePill = document.getElementById("crowd-live-pill");
    const quickMenuEl = document.getElementById("crowd-quick-menu-list");

    const syncCrowdUI = () => {
      waitInput.value = crowdState.waitMinutes;
      countersInput.value = crowdState.activeCounters || "";
      noteInput.value = crowdState.note || "";
      if (livePill) livePill.textContent = `${crowdState.level} · ${crowdState.waitMinutes} min`;
      document.querySelectorAll("[data-crowd-choice]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.crowdChoice === crowdState.level);
      });
    };

    document.querySelectorAll("[data-crowd-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        crowdState.level = btn.dataset.crowdChoice;
        if (crowdState.level === "Quiet") crowdState.waitMinutes = 5;
        if (crowdState.level === "Moderate") crowdState.waitMinutes = 12;
        if (crowdState.level === "Busy") crowdState.waitMinutes = 22;
        syncCrowdUI();
      });
    });

    crowdForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      crowdState.waitMinutes = Math.max(1, Number(waitInput.value) || 10);
      crowdState.activeCounters = countersInput.value.trim() || "3 of 4 counters open";
      crowdState.note = noteInput.value.trim();
      const res = await store.saveCrowd(crowdState);
      if (res.ok) {
        syncCrowdUI();
        ui.showToast("Live canteen crowd & wait time updated.", "success");
      } else {
        ui.showToast(res.message || "Could not update crowd status.", "error");
      }
    });

    const renderQuickMenu = () => {
      if (!quickMenuEl) return;
      const menu = store.getMenu();
      quickMenuEl.innerHTML = menu
        .map(
          (item) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--line-soft);gap:10px;">
          <div>
            <strong style="font-size:13px;">${ui.escapeHTML(item.name)}</strong>
            <small style="display:block;color:var(--muted);font-size:11px;">${ui.escapeHTML(item.category)} · ${ui.formatINR(item.price)}</small>
          </div>
          <label class="switch">
            <input type="checkbox" ${item.available ? "checked" : ""} data-quick-avail="${ui.escapeHTML(item.id)}">
            <span class="switch-slider"></span>
          </label>
        </div>
      `
        )
        .join("");

      quickMenuEl.querySelectorAll("[data-quick-avail]").forEach((chk) => {
        chk.addEventListener("change", async () => {
          const res = await store.updateMenuItem(chk.dataset.quickAvail, { available: chk.checked });
          if (res.ok) {
            ui.showToast(`${res.item.name} marked ${res.item.available ? "Available" : "Sold Out"}`, "info");
          }
        });
      });
    };

    syncCrowdUI();
    renderQuickMenu();
  }

  // ----------------------------
  // 5. Admin UPI & Payment Gateway Setup
  // ----------------------------
  const paySettingsForm = document.getElementById("admin-payment-settings-form");
  function initPaymentSettings() {
    if (!paySettingsForm) return;
    const upiInput = document.getElementById("pay-upi-id");
    const merchantInput = document.getElementById("pay-merchant-name");
    const rzpKeyInput = document.getElementById("pay-rzp-key");
    const rzpSecretInput = document.getElementById("pay-rzp-secret");
    const upiBadge = document.getElementById("upi-status-badge");
    const rzpBadge = document.getElementById("rzp-status-badge");
    const previewBox = document.getElementById("admin-upi-preview-box");
    const upiOrdersBody = document.getElementById("admin-upi-orders-body");

    const renderPreview = (settings) => {
      if (upiBadge) {
        upiBadge.textContent = settings.upiConfigured ? `UPI Active: ${settings.upiId}` : "UPI Not Configured";
        upiBadge.className = `badge ${settings.upiConfigured ? "badge-success" : "badge-warning"}`;
      }
      if (rzpBadge) {
        rzpBadge.textContent = settings.razorpayConfigured ? "Razorpay Connected" : "Not Configured";
        rzpBadge.className = `badge ${settings.razorpayConfigured ? "badge-success" : "badge-neutral"}`;
      }
      if (previewBox) {
        if (settings.upiConfigured) {
          previewBox.innerHTML = `
            <img src="/api/admin/upi-preview-qr?t=${Date.now()}" alt="UPI Preview QR" width="168" height="168" style="margin:0 auto 10px;border-radius:10px;border:1px solid var(--line);padding:6px;background:#fff;">
            <div style="font-weight:700;font-size:13px;">${ui.escapeHTML(settings.merchantName)}</div>
            <small style="color:var(--muted);">UPI ID: ${ui.escapeHTML(settings.upiId)}</small>
          `;
        } else {
          previewBox.innerHTML = `<p style="color:var(--muted);font-size:13px;">Save a Merchant UPI ID to preview the scannable NPCI UPI QR code.</p>`;
        }
      }
    };

    const loadSettings = async () => {
      const res = await store.fetchAdminPaymentSettings();
      if (res.ok && res.settings) {
        upiInput.value = res.settings.upiId || "";
        merchantInput.value = res.settings.merchantName || "CampusBite Canteen";
        rzpKeyInput.value = res.settings.razorpayKeyId || "";
        rzpSecretInput.placeholder = res.settings.hasRazorpaySecret
          ? "Secret saved (leave blank to keep)"
          : "Enter Razorpay Key Secret";
        renderPreview(res.settings);
      }
    };

    const renderUpiOrders = async () => {
      if (!upiOrdersBody) return;
      const allOrders = await store.fetchOrders();
      const upiOrders = allOrders.filter((o) => o.paymentMethod === "UPI Payment");

      if (!upiOrders.length) {
        upiOrdersBody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--muted);">No UPI orders yet.</td></tr>`;
        return;
      }

      upiOrdersBody.innerHTML = upiOrders
        .map(
          (o) => `
        <tr>
          <td data-label="Order ID"><strong>${ui.escapeHTML(o.id)}</strong></td>
          <td data-label="Customer">
            <strong>${ui.escapeHTML(o.customerName)}</strong>
            <small style="display:block;color:var(--muted);">${ui.escapeHTML(o.email)}</small>
          </td>
          <td data-label="Amount"><strong>${ui.formatINR(o.total)}</strong></td>
          <td data-label="UPI Ref / UTR">
            <code>${ui.escapeHTML(o.utrNumber || "Not submitted yet")}</code>
            <small style="display:block;color:var(--muted);font-size:10px;">Ref: ${ui.escapeHTML(o.upiTxnRef || o.id)}</small>
          </td>
          <td data-label="Payment Status">
            <span class="badge ${ui.getPaymentBadgeClass(o.paymentStatus)}">${ui.escapeHTML(o.paymentStatus)}</span>
          </td>
          <td data-label="Action">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${
                o.paymentStatus !== "Paid"
                  ? `<button type="button" class="btn btn-primary btn-sm" data-verify-paid="${ui.escapeHTML(o.id)}">Confirm Paid</button>`
                  : ""
              }
              ${
                o.paymentStatus !== "Failed" && o.paymentStatus !== "Paid"
                  ? `<button type="button" class="btn btn-danger btn-sm" data-mark-failed="${ui.escapeHTML(o.id)}">Reject</button>`
                  : ""
              }
            </div>
          </td>
        </tr>
      `
        )
        .join("");

      upiOrdersBody.querySelectorAll("[data-verify-paid]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const res = await store.updateOrderPaymentStatus(btn.dataset.verifyPaid, "Paid");
          if (res.ok) {
            ui.showToast(`Payment for ${btn.dataset.verifyPaid} marked Paid.`, "success");
            renderUpiOrders();
          }
        });
      });

      upiOrdersBody.querySelectorAll("[data-mark-failed]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const res = await store.updateOrderPaymentStatus(btn.dataset.markFailed, "Failed");
          if (res.ok) {
            ui.showToast(`Payment for ${btn.dataset.markFailed} marked Failed.`, "info");
            renderUpiOrders();
          }
        });
      });
    };

    paySettingsForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const res = await store.saveAdminPaymentSettings({
        upiId: upiInput.value.trim(),
        merchantName: merchantInput.value.trim() || "CampusBite Canteen",
        razorpayKeyId: rzpKeyInput.value.trim(),
        razorpayKeySecret: rzpSecretInput.value.trim()
      });
      if (!res.ok) {
        ui.showToast(res.message || "Could not save payment settings.", "error");
        return;
      }
      rzpSecretInput.value = "";
      ui.showToast("UPI & payment gateway settings saved.", "success");
      renderPreview(res.settings);
    });

    loadSettings();
    renderUpiOrders();
  }

  store.ready().then(() => {
    if (kpiTotal) renderAdminDashboard();
    initFoodManagement();
    initOrderManagement();
    initCrowdControl();
    initPaymentSettings();
  });
})(window);
