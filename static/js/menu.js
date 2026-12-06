/**
 * Food Menu Page Controller
 */
(function (global) {
  "use strict";

  const store = global.CampusBiteStore;
  const ui = global.CampusBiteUI;

  const params = new URLSearchParams(global.location.search);
  const state = {
    category: "All",
    query: params.get("q") || "",
    vegOnly: false,
    sort: "popular"
  };

  const searchInput = document.getElementById("menu-search-input");
  const vegCheckbox = document.getElementById("menu-veg-only");
  const sortSelect = document.getElementById("menu-sort-select");
  const categoryPillsEl = document.getElementById("menu-category-pills");
  const popularStripEl = document.getElementById("menu-popular-strip");
  const gridEl = document.getElementById("menu-grid");
  const metaEl = document.getElementById("menu-results-meta");

  if (searchInput && state.query) searchInput.value = state.query;

  function renderCategories() {
    if (!categoryPillsEl) return;
    const cats = ["All", ...store.getCategories()];
    categoryPillsEl.innerHTML = cats
      .map(
        (cat) => `
      <button class="filter-pill ${state.category === cat ? "active" : ""}" type="button" data-cat="${ui.escapeHTML(cat)}">
        ${cat === "All" ? "All items" : ui.escapeHTML(cat)}
      </button>
    `
      )
      .join("");

    categoryPillsEl.querySelectorAll("[data-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.category = btn.dataset.cat;
        renderCategories();
        renderMenu();
      });
    });
  }

  function renderPopularStrip() {
    if (!popularStripEl) return;
    const popular = store.getMenu().filter((m) => m.popular && m.available).slice(0, 4);
    popularStripEl.innerHTML = popular
      .map(
        (item) => `
      <div class="popular-mini-card">
        <img src="${ui.escapeHTML(item.image)}" alt="${ui.escapeHTML(item.name)}" onerror="this.style.display='none'">
        <div class="popular-mini-info">
          <strong>${ui.escapeHTML(item.name)}</strong>
          <span>${ui.formatINR(item.price)}</span>
        </div>
        <button class="btn btn-soft btn-sm" type="button" data-pop-add="${ui.escapeHTML(item.id)}">+ Add</button>
      </div>
    `
      )
      .join("");

    popularStripEl.querySelectorAll("[data-pop-add]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const res = await store.addToCart(btn.dataset.popAdd, 1);
        if (res.ok) {
          ui.showToast(`${res.item.name} added to cart`, "success");
        } else {
          ui.showToast(res.message || "Could not add item", "error");
        }
      });
    });
  }

  function getFilteredItems() {
    let items = [...store.getMenu()];

    if (state.category !== "All") {
      items = items.filter((i) => i.category.toLowerCase() === state.category.toLowerCase());
    }
    if (state.vegOnly) {
      items = items.filter((i) => i.isVeg);
    }
    if (state.query.trim()) {
      const q = state.query.trim().toLowerCase();
      items = items.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q) ||
          i.category.toLowerCase().includes(q)
      );
    }

    items.sort((a, b) => {
      if (state.sort === "price-asc") return a.price - b.price;
      if (state.sort === "price-desc") return b.price - a.price;
      if (state.sort === "name-asc") return a.name.localeCompare(b.name);
      return Number(b.available) - Number(a.available) || Number(b.popular) - Number(a.popular);
    });

    return items;
  }

  function renderMenu() {
    if (!gridEl) return;
    const items = getFilteredItems();
    const cart = store.getCart();

    if (metaEl) {
      metaEl.textContent = `Showing ${items.length} dish${items.length === 1 ? "" : "es"}${state.category !== "All" ? ` in ${state.category}` : ""}`;
    }

    if (!items.length) {
      gridEl.innerHTML = `
        <div class="empty-state" style="grid-column:1 / -1;">
          <div class="empty-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          </div>
          <h3>No matching food items</h3>
          <p>Try clearing your search filter or switching to All items.</p>
          <button class="btn btn-primary btn-sm" type="button" id="reset-menu-filters">Show all dishes</button>
        </div>
      `;
      const resetBtn = document.getElementById("reset-menu-filters");
      if (resetBtn) {
        resetBtn.addEventListener("click", () => {
          state.category = "All";
          state.query = "";
          state.vegOnly = false;
          if (searchInput) searchInput.value = "";
          if (vegCheckbox) vegCheckbox.checked = false;
          renderCategories();
          renderMenu();
        });
      }
      return;
    }

    gridEl.innerHTML = items
      .map((item) => {
        const cartMatch = cart.find((c) => c.id === item.id);
        const soldOut = !item.available;
        const badgeText = item.special ? "SPECIAL" : item.popular ? "POPULAR" : "";
        const ratingLabel = item.reviewCount
          ? `★ ${item.avgRating} (${item.reviewCount})`
          : "No reviews";

        let actionHTML = "";
        if (soldOut) {
          actionHTML = `<button class="add-food-btn" type="button" disabled>Currently Sold Out</button>`;
        } else if (cartMatch) {
          actionHTML = `
            <div class="inline-qty-bar">
              <button type="button" data-menu-dec="${ui.escapeHTML(item.id)}" aria-label="Decrease quantity">−</button>
              <span>${cartMatch.qty} in cart</span>
              <button type="button" data-menu-inc="${ui.escapeHTML(item.id)}" aria-label="Increase quantity">+</button>
            </div>
          `;
        } else {
          actionHTML = `<button class="add-food-btn" type="button" data-menu-add="${ui.escapeHTML(item.id)}">＋ Add to cart</button>`;
        }

        return `
        <article class="food-card ${soldOut ? "is-sold-out" : ""}">
          <div class="food-media food-photo">
            <img src="${ui.escapeHTML(item.image)}" alt="${ui.escapeHTML(item.name)}" onerror="window.CampusBiteUI.handleImgError(this, '${ui.escapeHTML(item.name)}')">
            ${badgeText ? `<span class="food-badge">${badgeText}</span>` : ""}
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
              <div style="display:flex;align-items:center;gap:6px;">
                <button type="button" class="review-chip-btn" data-open-reviews="${ui.escapeHTML(item.id)}" data-item-name="${ui.escapeHTML(item.name)}">${ratingLabel}</button>
                <span class="badge ${soldOut ? "badge-danger" : "badge-success"}">${soldOut ? "Sold Out" : "Available"}</span>
              </div>
            </div>
            <div class="food-action-row">${actionHTML}</div>
          </div>
        </article>
      `;
      })
      .join("");

    gridEl.querySelectorAll("[data-menu-add]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const res = await store.addToCart(btn.dataset.menuAdd, 1);
        if (res.ok) {
          ui.showToast(`${res.item.name} added to cart`, "success");
        } else {
          ui.showToast(res.message || "Could not add item", "error");
        }
      });
    });

    gridEl.querySelectorAll("[data-menu-inc]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await store.updateCartQty(btn.dataset.menuInc, 1);
      });
    });

    gridEl.querySelectorAll("[data-menu-dec]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await store.updateCartQty(btn.dataset.menuDec, -1);
      });
    });

    gridEl.querySelectorAll("[data-open-reviews]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.openFoodReviewsModal(btn.dataset.openReviews, btn.dataset.itemName);
      });
    });
  }

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      state.query = searchInput.value;
      renderMenu();
    });
  }
  if (vegCheckbox) {
    vegCheckbox.addEventListener("change", () => {
      state.vegOnly = vegCheckbox.checked;
      renderMenu();
    });
  }
  if (sortSelect) {
    sortSelect.addEventListener("change", () => {
      state.sort = sortSelect.value;
      renderMenu();
    });
  }

  global.addEventListener("campusbite:cart-updated", renderMenu);
  global.addEventListener("campusbite:reviews-updated", renderMenu);

  store.ready().then(() => {
    renderCategories();
    renderPopularStrip();
    renderMenu();
  });
})(window);
