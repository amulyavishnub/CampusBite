/**
 * Admin Portal Controller
 * Handles Admin Dashboard, Food & Category Management, Order Status Updates, and Crowd Control.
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

  // ----------------------------
  // 1. Admin Dashboard Page
  // ----------------------------
  const kpiTotal = document.getElementById("kpi-total-orders");
  if (kpiTotal) {
    renderAdminDashboard();
  }

  function renderAdminDashboard() {
    const orders = store.getOrders();
    const menu = store.getMenu();
    const crowd = store.getCrowd();
    const today = store.getTodayISO();

    const pending = orders.filter((o) => o.status !== "Collected").length;
    const completed = orders.filter((o) => o.status === "Collected").length;
    const todayRevenue = orders
      .filter((o) => o.pickupDate === today)
      .reduce((sum, o) => sum + Number(o.total || 0), 0);

    document.getElementById("kpi-total-orders").textContent = String(orders.length);
    document.getElementById("kpi-pending-orders").textContent = String(pending);
    document.getElementById("kpi-completed-orders").textContent = String(completed);
    document.getElementById("kpi-today-revenue").textContent = ui.formatINR(todayRevenue);

    // Recent orders
    const recentBody = document.getElementById("admin-recent-orders-body");
    if (recentBody) {
      recentBody.innerHTML = orders
        .slice(0, 6)
        .map(
          (o) => `
        <tr>
          <td data-label="Order ID"><strong>${ui.escapeHTML(o.id)}</strong></td>
          <td data-label="Student">${ui.escapeHTML(o.studentName)}<br><small style="color:var(--muted);">${ui.escapeHTML(o.studentId)}</small></td>
          <td data-label="Pickup Slot">${ui.escapeHTML(o.pickupSlot)}</td>
          <td data-label="Total"><strong>${ui.formatINR(o.total)}</strong></td>
          <td data-label="Status"><span class="badge ${ui.getStatusBadgeClass(o.status)}">${ui.escapeHTML(o.status)}</span></td>
        </tr>
      `
        )
        .join("");
    }

    // Status breakdown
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

    // Crowd summary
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

    // Popular items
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
              <small style="display:block;color:var(--muted);font-size:11px;">${ui.escapeHTML(item.category)}</small>
            </div>
          </div>
          <strong>${ui.formatINR(item.price)}</strong>
        </div>
      `
        )
        .join("");
    }
  }

  // ----------------------------
  // 2. Admin Food & Category Management
  // ----------------------------
  const foodTableBody = document.getElementById("admin-food-table-body");
  if (foodTableBody) {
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
        id: `item-${Date.now()}`,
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

      const presetButtons = PRESET_IMAGES.slice(0, 10)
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
        fileInput.addEventListener("change", () => {
          const file = fileInput.files[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            urlInput.value = String(reader.result);
            ui.showToast("Image loaded for preview.", "info");
          };
          reader.readAsDataURL(file);
        });
      }

      document.getElementById("save-food-item-btn").addEventListener("click", () => {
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

        const menu = store.getMenu();
        const updatedObj = {
          id: item.id,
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

        if (isEdit) {
          const idx = menu.findIndex((m) => m.id === item.id);
          if (idx !== -1) menu[idx] = updatedObj;
        } else {
          menu.unshift(updatedObj);
        }

        store.saveMenu(menu);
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
        input.addEventListener("change", () => {
          const val = Number(input.value);
          if (val <= 0) return;
          const menu = store.getMenu();
          const target = menu.find((m) => m.id === input.dataset.inlinePrice);
          if (target) {
            target.price = val;
            store.saveMenu(menu);
            ui.showToast(`Updated ${target.name} price to ${ui.formatINR(val)}`, "success");
          }
        });
      });

      foodTableBody.querySelectorAll("[data-toggle-avail]").forEach((chk) => {
        chk.addEventListener("change", () => {
          const menu = store.getMenu();
          const target = menu.find((m) => m.id === chk.dataset.toggleAvail);
          if (target) {
            target.available = chk.checked;
            store.saveMenu(menu);
            ui.showToast(`${target.name} marked ${target.available ? "Available" : "Sold Out"}`, "info");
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
          document.getElementById("confirm-delete-food").addEventListener("click", () => {
            const next = store.getMenu().filter((m) => m.id !== target.id);
            store.saveMenu(next);
            ui.closeModal();
            ui.showToast(`${target.name} removed from menu.`, "info");
            renderFoodTable();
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
        document.getElementById("save-new-cat-btn").addEventListener("click", () => {
          const val = document.getElementById("new-cat-name").value.trim();
          if (!val) {
            ui.showToast("Enter a category name.", "error");
            return;
          }
          store.addCategory(val);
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
  // 3. Admin Order Management
  // ----------------------------
  const ordersTableBody = document.getElementById("admin-orders-table-body");
  if (ordersTableBody) {
    const orderFilterState = { status: "All", query: "" };
    const statusPillsEl = document.getElementById("admin-order-status-pills");
    const orderSearchEl = document.getElementById("admin-order-search");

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

    const renderAdminOrdersTable = () => {
      let orders = store.getOrders();
      if (orderFilterState.status !== "All") {
        orders = orders.filter((o) => o.status === orderFilterState.status);
      }
      if (orderFilterState.query.trim()) {
        const q = orderFilterState.query.trim().toLowerCase();
        orders = orders.filter(
          (o) =>
            o.id.toLowerCase().includes(q) ||
            o.studentName.toLowerCase().includes(q) ||
            o.studentId.toLowerCase().includes(q)
        );
      }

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
            <td data-label="Order ID"><strong>${ui.escapeHTML(o.id)}</strong></td>
            <td data-label="Student Details">
              <strong>${ui.escapeHTML(o.studentName)}</strong>
              <small style="display:block;color:var(--muted);">${ui.escapeHTML(o.studentId)} · ${ui.escapeHTML(o.studentPhone || "")}</small>
            </td>
            <td data-label="Ordered Items">
              <span>${ui.escapeHTML(itemsLine)}</span>
              ${o.instructions ? `<small style="display:block;color:var(--accent-dark);">Note: ${ui.escapeHTML(o.instructions)}</small>` : ""}
            </td>
            <td data-label="Pickup Slot">
              ${ui.formatFriendlyDate(o.pickupDate)}<br>
              <small style="color:var(--muted);">${ui.escapeHTML(o.pickupSlot)}</small>
            </td>
            <td data-label="Total"><strong>${ui.formatINR(o.total)}</strong></td>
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
        sel.addEventListener("change", () => {
          const updated = store.updateOrderStatus(sel.dataset.statusSelect, sel.value);
          if (updated) {
            ui.showToast(`Order ${updated.id} updated to "${updated.status}"`, "success");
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

    renderStatusPills();
    renderAdminOrdersTable();
  }

  // ----------------------------
  // 4. Admin Crowd & Quick Availability
  // ----------------------------
  const crowdForm = document.getElementById("admin-crowd-form");
  if (crowdForm) {
    let crowdState = store.getCrowd();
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

    crowdForm.addEventListener("submit", (e) => {
      e.preventDefault();
      crowdState.waitMinutes = Math.max(1, Number(waitInput.value) || 10);
      crowdState.activeCounters = countersInput.value.trim() || "3 of 4 counters open";
      crowdState.note = noteInput.value.trim();
      store.saveCrowd(crowdState);
      syncCrowdUI();
      ui.showToast("Live canteen crowd & wait time updated.", "success");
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
        chk.addEventListener("change", () => {
          const menuList = store.getMenu();
          const target = menuList.find((m) => m.id === chk.dataset.quickAvail);
          if (target) {
            target.available = chk.checked;
            store.saveMenu(menuList);
            ui.showToast(`${target.name} marked ${target.available ? "Available" : "Sold Out"}`, "info");
          }
        });
      });
    };

    syncCrowdUI();
    renderQuickMenu();
  }
})(window);
