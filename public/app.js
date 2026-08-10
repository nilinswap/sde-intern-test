/**
 * Corner Store UI.
 *
 * Plain browser JS, no build step, no framework.
 *
 * The server returns the whole recomputed cart from every cart endpoint, so
 * the client never patches state by hand — it just re-renders whatever came
 * back. That keeps the displayed totals and the server's totals in lockstep.
 */

(function () {
  'use strict';

  // -------------------------------------------------------------------
  // HTTP
  // -------------------------------------------------------------------

  /**
   * Wraps fetch with the two things that are easy to forget and painful to
   * debug: an explicit JSON content type on writes, and an ok-check so a 4xx
   * becomes a thrown error instead of silently parsing into nonsense.
   */
  function request(method, url, body) {
    var options = { method: method, headers: { Accept: 'application/json' } };

    if (body !== undefined) {
      // Without this header express.json() will not parse the body at all,
      // and the server will reject the request as missing every field.
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }

    return fetch(url, options).then(function (response) {
      return response.json().then(function (payload) {
        if (!response.ok) {
          var error = new Error(describeError(payload, response.status));
          error.status = response.status;
          error.payload = payload;
          throw error;
        }
        return payload;
      });
    });
  }

  function describeError(payload, status) {
    if (payload && payload.error) {
      var base = payload.error.message || payload.error.code || 'Request failed';
      if (Array.isArray(payload.error.details) && payload.error.details.length > 0) {
        return (
          base +
          ' — ' +
          payload.error.details
            .map(function (issue) {
              return (issue.path || 'body') + ' ' + issue.message;
            })
            .join('; ')
        );
      }
      return base;
    }
    return 'Request failed with status ' + status;
  }

  // -------------------------------------------------------------------
  // DOM helpers
  // -------------------------------------------------------------------

  function el(id) {
    return document.getElementById(id);
  }

  function node(tag, className, textContent) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (textContent !== undefined && textContent !== null) {
      element.appendChild(document.createTextNode(String(textContent)));
    }
    return element;
  }

  function show(element, message) {
    element.textContent = message;
    element.hidden = false;
  }

  function hide(element) {
    element.hidden = true;
    element.textContent = '';
  }

  function flashError(message) {
    hide(el('cart-success'));
    show(el('cart-error'), message);
  }

  function flashSuccess(message) {
    hide(el('cart-error'));
    show(el('cart-success'), message);
  }

  // -------------------------------------------------------------------
  // Products
  // -------------------------------------------------------------------

  function loadProducts() {
    var params = new URLSearchParams();

    var category = el('category-filter').value;
    if (category) params.set('category', category);

    var search = el('search').value.trim();
    if (search) params.set('search', search);

    return request('GET', '/api/products?' + params.toString())
      .then(function (payload) {
        var grid = el('product-grid');
        grid.textContent = '';

        if (payload.items.length === 0) {
          grid.appendChild(node('p', 'muted', 'No products match that.'));
          return;
        }

        payload.items.forEach(function (product) {
          grid.appendChild(buildProductCard(product));
        });
      })
      .catch(function (error) {
        console.error('[store] could not load products', error);
        el('product-grid').textContent = '';
        el('product-grid').appendChild(node('p', 'muted', 'Could not load products.'));
      });
  }

  function buildProductCard(product) {
    var card = node('article', 'product');

    card.appendChild(node('div', 'product-emoji', product.emoji));
    card.appendChild(node('h3', 'product-name', product.name));
    card.appendChild(node('div', 'product-price', product.price));

    if (product.inStock) {
      card.appendChild(node('div', 'stock ok', product.stock + ' in stock'));
    } else {
      card.appendChild(node('div', 'stock out', 'Out of stock'));
    }

    var add = node('button', 'add-button', 'Add to cart');
    add.type = 'button';
    add.onclick = function () {
      add.disabled = true;
      request('POST', '/api/cart/items', { productId: product.id, quantity: 1 })
        .then(function (cart) {
          renderCart(cart);
          hide(el('cart-error'));
          hide(el('cart-success'));
        })
        .catch(function (error) {
          flashError(error.message);
          console.error('[store] add to cart failed', error);
        })
        .finally(function () {
          add.disabled = false;
        });
    };
    card.appendChild(add);

    return card;
  }

  // -------------------------------------------------------------------
  // Cart
  // -------------------------------------------------------------------

  function loadCart() {
    return request('GET', '/api/cart')
      .then(renderCart)
      .catch(function (error) {
        console.error('[store] could not load cart', error);
      });
  }

  function renderCart(cart) {
    var container = el('cart-lines');
    container.textContent = '';

    if (cart.lines.length === 0) {
      container.appendChild(node('p', 'muted empty-cart', 'Your cart is empty.'));
    } else {
      cart.lines.forEach(function (line) {
        container.appendChild(buildCartLine(line));
      });
    }

    el('t-subtotal').textContent = cart.totals.subtotal;
    el('t-shipping').textContent = cart.totals.shipping;
    el('t-tax').textContent = cart.totals.tax;
    el('t-total').textContent = cart.totals.total;

    var discountRow = el('row-discount');
    if (cart.totals.discountCents > 0) {
      el('t-discount').textContent = '-' + cart.totals.discount;
      discountRow.hidden = false;
    } else {
      discountRow.hidden = true;
    }

    el('pill-count').textContent =
      cart.itemCount === 1 ? '1 item' : cart.itemCount + ' items';
    el('pill-total').textContent = cart.totals.total;

    var couponNote = el('coupon-note');
    if (cart.coupon) {
      el('coupon-code').value = cart.coupon.code;
      show(
        couponNote,
        cart.coupon.applied
          ? cart.coupon.code + ' applied — ' + cart.coupon.description
          : cart.coupon.code + ' will apply once you reach the minimum spend',
      );
      couponNote.className = 'coupon-note ' + (cart.coupon.applied ? 'ok' : 'pending');
    } else {
      hide(couponNote);
    }

    var hint = el('shipping-hint');
    if (cart.freeShipping.qualified) {
      show(hint, 'You have free shipping.');
    } else if (cart.itemCount > 0) {
      show(hint, 'Spend ' + cart.freeShipping.remaining + ' more for free shipping.');
    } else {
      hide(hint);
    }

    el('checkout').disabled = cart.lines.length === 0;
  }

  function buildCartLine(line) {
    var row = node('div', 'cart-line');
    row.setAttribute('data-product-id', line.productId);

    row.appendChild(node('span', 'line-emoji', line.emoji));

    var details = node('div', 'line-details');
    details.appendChild(node('div', 'line-name', line.name));
    details.appendChild(node('div', 'line-unit', line.unitPrice + ' each'));
    row.appendChild(details);

    var stepper = node('div', 'stepper');

    var minus = node('button', 'step', '−');
    minus.type = 'button';
    minus.title = 'Decrease quantity';
    minus.onclick = function () {
      if (line.quantity <= 1) {
        removeLine(line.productId);
      } else {
        setQuantity(line.productId, line.quantity - 1);
      }
    };

    var plus = node('button', 'step', '+');
    plus.type = 'button';
    plus.title = 'Increase quantity';
    plus.onclick = function () {
      setQuantity(line.productId, line.quantity + 1);
    };

    stepper.appendChild(minus);
    stepper.appendChild(node('span', 'qty', line.quantity));
    stepper.appendChild(plus);
    row.appendChild(stepper);

    row.appendChild(node('span', 'line-total', line.lineTotal));

    var remove = node('button', 'remove', '×');
    remove.type = 'button';
    remove.title = 'Remove from cart';
    remove.onclick = function () {
      removeLine(line.productId);
    };
    row.appendChild(remove);

    return row;
  }

  /** The stepper sends the quantity it wants the line to end up at. */
  function setQuantity(productId, quantity) {
    request('PATCH', '/api/cart/items/' + encodeURIComponent(productId), { quantity: quantity })
      .then(renderCart)
      .catch(function (error) {
        flashError(error.message);
        console.error('[store] could not change quantity', error);
      });
  }

  function removeLine(productId) {
    request('DELETE', '/api/cart/items/' + encodeURIComponent(productId))
      .then(renderCart)
      .catch(function (error) {
        flashError(error.message);
        console.error('[store] could not remove item', error);
      });
  }

  // -------------------------------------------------------------------
  // Coupons, checkout, orders
  // -------------------------------------------------------------------

  function applyCoupon() {
    var code = el('coupon-code').value.trim();
    if (!code) {
      request('DELETE', '/api/cart/coupon').then(renderCart);
      return;
    }

    request('POST', '/api/cart/coupon', { code: code })
      .then(function (cart) {
        renderCart(cart);
        hide(el('cart-error'));
      })
      .catch(function (error) {
        flashError(error.message);
        console.error('[store] coupon failed', error);
      });
  }

  function doCheckout() {
    var button = el('checkout');
    button.disabled = true;

    request('POST', '/api/checkout', {})
      .then(function (payload) {
        flashSuccess(
          'Order ' + payload.order.id + ' placed — ' + payload.order.totals.total + '. Thank you!',
        );
        return Promise.all([loadCart(), loadProducts(), loadOrders()]);
      })
      .catch(function (error) {
        flashError(error.message);
        console.error('[store] checkout failed', error);
        return loadCart();
      })
      .finally(function () {
        button.disabled = false;
      });
  }

  function loadOrders() {
    return request('GET', '/api/orders')
      .then(function (payload) {
        var section = el('orders-section');
        var list = el('order-list');
        list.textContent = '';

        if (payload.items.length === 0) {
          section.hidden = true;
          return;
        }
        section.hidden = false;

        payload.items.slice(0, 5).forEach(function (order) {
          var row = node('div', 'order');
          row.appendChild(node('strong', null, order.id));
          row.appendChild(
            node('span', 'muted', order.itemCount + (order.itemCount === 1 ? ' item' : ' items')),
          );
          row.appendChild(
            node(
              'span',
              'muted',
              order.lines
                .map(function (line) {
                  return line.quantity + '× ' + line.name;
                })
                .join(', '),
            ),
          );
          row.appendChild(node('strong', 'order-total', order.totals.total));
          list.appendChild(row);
        });
      })
      .catch(function (error) {
        console.error('[store] could not load orders', error);
      });
  }

  // -------------------------------------------------------------------
  // Boot
  // -------------------------------------------------------------------

  function init() {
    el('category-filter').addEventListener('change', loadProducts);

    var searchTimer = null;
    el('search').addEventListener('input', function () {
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(loadProducts, 200);
    });

    el('apply-coupon').addEventListener('click', applyCoupon);
    el('coupon-code').addEventListener('keydown', function (event) {
      if (event.key === 'Enter') applyCoupon();
    });

    el('checkout').addEventListener('click', doCheckout);

    el('clear-cart').addEventListener('click', function () {
      request('DELETE', '/api/cart')
        .then(function (cart) {
          renderCart(cart);
          hide(el('cart-error'));
          hide(el('cart-success'));
        })
        .catch(function (error) {
          console.error('[store] could not empty cart', error);
        });
    });

    loadProducts();
    loadCart();
    loadOrders();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
