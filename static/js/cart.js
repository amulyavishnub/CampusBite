/**
 * Shopping Cart Page Controller
 */
(function (global) {
  "use strict";

  const store = global.CampusBiteStore;
  const ui = global.CampusBiteUI;
  const container = document.getElementById("cart-page-container");

  function renderCartPage() {
    if (!container) return;
    const cart = store.getCart();
    const { count, subtotal, total } = store.getCartTotals();

    if (!cart.length) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>
          </div>
          <h3>Your cart is empty</h3>
          <p>Looks like you haven't added any dishes yet. Browse today's canteen menu to pre-book a pickup slot.</p>
          <a class="btn btn-primary" href="/menu">Browse Canteen Menu</a>
        </div>
      `;
      return;
    }

    const itemsHTML = cart
      .map(
        (item) => `
      <div class="cart-row">
        <img class="cart-row-img" src="${ui.escapeHTML(item.image)}" alt="${ui.escapeHTML(item.name)}" onerror="window.CampusBiteUI.handleImgError(this, '${ui.escapeHTML(item.name)}')">
        <div class="cart-row-info">
          <h3>${ui.escapeHTML(item.name)}</h3>
          <small>${ui.formatINR(item.price)} per serving</small>
        </div>
        <div class="cart-row-controls">
          <div class="qty-stepper">
            <button type="button" data-cart-dec="${ui.escapeHTML(item.id)}" aria-label="Decrease quantity">−</button>
            <span>${item.qty}</span>
            <button type="button" data-cart-inc="${ui.escapeHTML(item.id)}" aria-label="Increase quantity">+</button>
          </div>
          <strong style="min-width:56px;text-align:right;font:800 15px var(--font-heading);">${ui.formatINR(item.price * item.qty)}</strong>
          <button class="remove-item-btn" type="button" data-cart-remove="${ui.escapeHTML(item.id)}">Remove</button>
        </div>
      </div>
    `
      )
      .join("");

    container.innerHTML = `
      <div class="two-col-layout">
        <div class="card cart-list-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h2 style="margin:0;font:800 17px var(--font-heading);">Selected Dishes (${count})</h2>
            <button class="text-btn" type="button" id="clear-cart-btn">Clear cart</button>
          </div>
          ${itemsHTML}
        </div>

        <aside class="card summary-card">
          <h2 style="margin:0 0 16px;font:800 17px var(--font-heading);">Order Summary</h2>
          <div class="summary-row"><span>Items (${count})</span><span>${ui.formatINR(subtotal)}</span></div>
          <div class="summary-row"><span>Pre-booking fee</span><span style="color:var(--success);font-weight:700;">FREE</span></div>
          <div class="summary-row"><span>Estimated counter wait</span><span>~2 min (Express lane)</span></div>
          <div class="summary-total"><span>Total Amount</span><span>${ui.formatINR(total)}</span></div>

          <div style="display:grid;gap:10px;margin-top:20px;">
            <a class="btn btn-primary btn-block" href="/checkout">Proceed to Checkout →</a>
            <a class="btn btn-secondary btn-block" href="/menu">Continue Shopping</a>
          </div>
        </aside>
      </div>
    `;

    container.querySelectorAll("[data-cart-inc]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await store.updateCartQty(btn.dataset.cartInc, 1);
      });
    });

    container.querySelectorAll("[data-cart-dec]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await store.updateCartQty(btn.dataset.cartDec, -1);
      });
    });

    container.querySelectorAll("[data-cart-remove]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await store.removeFromCart(btn.dataset.cartRemove);
        ui.showToast("Item removed from cart.", "info");
      });
    });

    const clearBtn = document.getElementById("clear-cart-btn");
    if (clearBtn) {
      clearBtn.addEventListener("click", async () => {
        await store.clearCart();
        ui.showToast("Shopping cart cleared.", "info");
      });
    }
  }

  global.addEventListener("campusbite:cart-updated", renderCartPage);
  store.ready().then(renderCartPage);
})(window);
