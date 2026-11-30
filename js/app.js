// Composition root: instantiates each feature slice's adapters/use cases and
// wires them to the DOM. No feature module imports another feature's
// infrastructure or UI directly — only this file crosses slice boundaries.

import { LoginUseCase } from './features/auth/application/LoginUseCase.js';
import { FirebaseUserRepository } from './features/auth/infrastructure/FirebaseUserRepository.js';
import { FirebaseSessionStore } from './features/auth/infrastructure/FirebaseSessionStore.js';
import { LoginView } from './features/auth/ui/LoginView.js';
import { LocalStorageLoginThrottle } from './features/auth/infrastructure/LocalStorageLoginThrottle.js';
import { RequestPasswordResetUseCase } from './features/auth/application/RequestPasswordResetUseCase.js';
import { PasswordResetView } from './features/auth/ui/PasswordResetView.js';

import { WatchCatalogUseCase } from './features/catalog/application/WatchCatalogUseCase.js';
import { FirestoreProductRepository } from './features/catalog/infrastructure/FirestoreProductRepository.js';
import { ProductSelectorView } from './features/catalog/ui/ProductSelectorView.js';
import { ListAllProductsUseCase } from './features/catalog/application/ListAllProductsUseCase.js';
import { SaveProductUseCase } from './features/catalog/application/SaveProductUseCase.js';
import { DeleteProductUseCase } from './features/catalog/application/DeleteProductUseCase.js';
import { ProductsAdminView } from './features/catalog/ui/ProductsAdminView.js';

import { CreateInvoiceUseCase } from './features/invoice/application/CreateInvoiceUseCase.js';
import { AddProductToInvoiceUseCase } from './features/invoice/application/AddProductToInvoiceUseCase.js';
import { RemoveLineUseCase } from './features/invoice/application/RemoveLineUseCase.js';
import { UpdateQuantityUseCase } from './features/invoice/application/UpdateQuantityUseCase.js';
import { SequentialInvoiceIdGenerator } from './features/invoice/infrastructure/SequentialInvoiceIdGenerator.js';
import { LocalStorageInvoiceDraftStore } from './features/invoice/infrastructure/LocalStorageInvoiceDraftStore.js';
import { InvoiceTableView } from './features/invoice/ui/InvoiceTableView.js';

import { SearchAccountsUseCase } from './features/accounts/application/SearchAccountsUseCase.js';
import { CreateAccountUseCase } from './features/accounts/application/CreateAccountUseCase.js';
import { DeleteAccountUseCase } from './features/accounts/application/DeleteAccountUseCase.js';
import { FirebaseAccountRepository } from './features/accounts/infrastructure/FirebaseAccountRepository.js';
import { AccountsView } from './features/accounts/ui/AccountsView.js';

import { PlaceOrderUseCase } from './features/orders/application/PlaceOrderUseCase.js';
import { FirestoreOrderRepository } from './features/orders/infrastructure/FirestoreOrderRepository.js';
import { StockShortageError } from './features/orders/domain/StockShortageError.js';
import { orderCode } from './features/orders/domain/Order.js';
import { WatchPendingOrdersUseCase } from './features/orders/application/WatchPendingOrdersUseCase.js';
import { ConfirmOrderUseCase } from './features/orders/application/ConfirmOrderUseCase.js';
import { CancelOrderUseCase } from './features/orders/application/CancelOrderUseCase.js';
import { PendingOrdersView } from './features/orders/ui/PendingOrdersView.js';

import { confirmDialog } from './core/confirmDialog.js';
import { withFeedback } from './core/buttonFeedback.js';
import { WHATSAPP_NUMBER } from './config.js';

import { SendInvoiceUseCase } from './features/whatsapp/application/SendInvoiceUseCase.js';
import { AskAvailabilityUseCase } from './features/whatsapp/application/AskAvailabilityUseCase.js';
import { WhatsAppWebSender } from './features/whatsapp/infrastructure/WhatsAppWebSender.js';
import { SendInvoiceView } from './features/whatsapp/ui/SendInvoiceView.js';

const userRepository = new FirebaseUserRepository();
const sessionStore = new FirebaseSessionStore();
const loginUseCase = new LoginUseCase(userRepository, new LocalStorageLoginThrottle());

const loginScreen = document.getElementById('login-screen');
const appScreen = document.getElementById('app-screen');
const userDisplayNameEl = document.getElementById('user-display-name');

function showApp(user) {
  loginScreen.hidden = true;
  appScreen.hidden = false;
  userDisplayNameEl.textContent = user.displayName;
  // Hiding the tab is only cosmetic; firestore.rules block non-admins anyway.
  document.getElementById('orders-tab').hidden = !user.isAdmin;
  document.getElementById('products-tab').hidden = !user.isAdmin;
  document.getElementById('accounts-tab').hidden = !user.isAdmin;
  currentUser = user;
  bootstrapApp();
  // Started right away so the tab shows how many orders are waiting.
  bootstrapOrders();
}

function showLogin() {
  appScreen.hidden = true;
  loginScreen.hidden = false;
}

// Reload after signing out so nothing from this session (catalog, admin
// section) is left in memory for whoever signs in next.
document.getElementById('logout-btn').addEventListener('click', async (event) => {
  try {
    await withFeedback(event.currentTarget, async () => {
      await sessionStore.clear();
      LocalStorageInvoiceDraftStore.clearAll();
    });
  } catch {
    return; // the button is back to normal; the session is still open
  }
  location.reload();
});

let currentUser = null;
let accountsBootstrapped = false;
let productsAdminBootstrapped = false;
let ordersBootstrapped = false;

document.querySelectorAll('.tabbar .tab').forEach((tabEl) => {
  tabEl.addEventListener('click', () => {
    document.querySelectorAll('.tabbar .tab').forEach((t) => {
      t.classList.toggle('tab-active', t === tabEl);
      document.getElementById(t.dataset.tab).hidden = t !== tabEl;
    });
    if (tabEl.dataset.tab === 'accounts-section') bootstrapAccounts();
    if (tabEl.dataset.tab === 'products-section') bootstrapProductsAdmin();
  });
});

function bootstrapOrders() {
  if (ordersBootstrapped || !currentUser?.isAdmin) return;
  ordersBootstrapped = true;
  const orderRepository = new FirestoreOrderRepository();
  const countEl = document.getElementById('orders-count');
  new PendingOrdersView(
    new WatchPendingOrdersUseCase(orderRepository),
    new ConfirmOrderUseCase(orderRepository),
    new CancelOrderUseCase(orderRepository),
    (count) => {
      countEl.textContent = String(count);
      countEl.hidden = count === 0;
    }
  ).mount({
    listEl: document.getElementById('orders-list'),
    statusEl: document.getElementById('orders-status'),
    errorEl: document.getElementById('orders-error'),
    expireButtonEl: document.getElementById('expire-orders-btn'),
  });
}

function bootstrapProductsAdmin() {
  if (productsAdminBootstrapped || !currentUser?.isAdmin) return;
  productsAdminBootstrapped = true;
  const productRepository = new FirestoreProductRepository();
  new ProductsAdminView(
    new ListAllProductsUseCase(productRepository),
    new SaveProductUseCase(productRepository),
    new DeleteProductUseCase(productRepository)
  ).mount({
    newButtonEl: document.getElementById('new-product-btn'),
    filterEl: document.getElementById('products-filter'),
    statusEl: document.getElementById('products-status'),
    listEl: document.getElementById('products-list'),
    errorEl: document.getElementById('products-error'),
  });
}

function bootstrapAccounts() {
  if (accountsBootstrapped || !currentUser?.isAdmin) return;
  accountsBootstrapped = true;
  const accountRepository = new FirebaseAccountRepository();
  new AccountsView(
    new SearchAccountsUseCase(accountRepository),
    new CreateAccountUseCase(accountRepository),
    new DeleteAccountUseCase(accountRepository),
    currentUser.uid
  ).mount({
    formEl: document.getElementById('account-form'),
    formErrorEl: document.getElementById('account-form-error'),
    formSuccessEl: document.getElementById('account-form-success'),
    searchEl: document.getElementById('accounts-search'),
    statusEl: document.getElementById('accounts-status'),
    listEl: document.getElementById('accounts-list'),
    listErrorEl: document.getElementById('accounts-error'),
  });
}

new LoginView(loginUseCase, sessionStore, showApp).mount({
  formEl: document.getElementById('login-form'),
  errorEl: document.getElementById('login-error'),
});

new PasswordResetView(new RequestPasswordResetUseCase(userRepository)).mount({
  formEl: document.getElementById('reset-form'),
  errorEl: document.getElementById('reset-error'),
  successEl: document.getElementById('reset-success'),
});

// Toggle between the login and password-reset views inside the login card.
const loginView = document.getElementById('login-view');
const resetView = document.getElementById('reset-view');
document.getElementById('show-reset-link').addEventListener('click', (event) => {
  event.preventDefault();
  // Carry over whatever was typed as the email so it isn't retyped.
  document.getElementById('reset-email').value = document.getElementById('email').value;
  loginView.hidden = true;
  resetView.hidden = false;
});
document.getElementById('show-login-link').addEventListener('click', (event) => {
  event.preventDefault();
  resetView.hidden = true;
  loginView.hidden = false;
});

let appBootstrapped = false;

// Both screens start hidden until Firebase tells us whether a session exists.
sessionStore
  .load()
  .then((existingUser) => (existingUser ? showApp(existingUser) : showLogin()))
  .catch(showLogin);

async function bootstrapApp() {
  if (appBootstrapped) return;
  appBootstrapped = true;

  const productRepository = new FirestoreProductRepository();
  const watchCatalogUseCase = new WatchCatalogUseCase(productRepository);

  let products;
  try {
    // The catalog stays live: other customers' orders and admin edits show up
    // here (stock, prices, hidden products) without reloading the page.
    products = await watchCatalogUseCase.execute((freshProducts) => applyCatalog(freshProducts));
  } catch (err) {
    document.getElementById('add-product-error').textContent = err.message;
    document.getElementById('add-product-error').hidden = false;
    return;
  }

  const productSelector = new ProductSelectorView(products);
  productSelector.mount({ containerEl: document.getElementById('product-select') });

  const invoiceIdGenerator = new SequentialInvoiceIdGenerator();
  const createInvoiceUseCase = new CreateInvoiceUseCase(invoiceIdGenerator);
  const draftStore = new LocalStorageInvoiceDraftStore(currentUser.uid);

  // Resume the invoice left in progress on the last visit, if any.
  let currentInvoice = draftStore.load() || createInvoiceUseCase.execute();
  currentInvoice.syncWithCatalog(products);

  const addProductUseCase = new AddProductToInvoiceUseCase();
  const removeLineUseCase = new RemoveLineUseCase();
  const updateQuantityUseCase = new UpdateQuantityUseCase();

  const invoiceTableView = new InvoiceTableView(
    currentInvoice,
    updateQuantityUseCase,
    removeLineUseCase,
    (invoice) => draftStore.save(invoice)
  );
  invoiceTableView.mount({
    idEl: document.getElementById('invoice-id'),
    dateEl: document.getElementById('invoice-date'),
    bodyEl: document.getElementById('invoice-body'),
    subtotalEl: document.getElementById('invoice-subtotal'),
    totalEl: document.getElementById('invoice-total'),
    emptyEl: document.getElementById('invoice-empty'),
  });

  function applyCatalog(freshProducts) {
    productSelector.setProducts(freshProducts);
    currentInvoice.syncWithCatalog(freshProducts);
    invoiceTableView.render();
    draftStore.save(currentInvoice);
  }

  const addProductErrorEl = document.getElementById('add-product-error');
  document.getElementById('add-product-btn').addEventListener('click', () => {
    addProductErrorEl.hidden = true;
    const product = productSelector.getSelectedProduct();
    const quantity = parseInt(document.getElementById('product-qty').value, 10);
    try {
      addProductUseCase.execute(currentInvoice, product, quantity);
      invoiceTableView.render();
      draftStore.save(currentInvoice);
      // Ready for the next product.
      productSelector.clear();
      document.getElementById('product-qty').value = '1';
    } catch (err) {
      addProductErrorEl.textContent = err.message;
      addProductErrorEl.hidden = false;
    }
  });

  document.getElementById('clear-invoice-btn').addEventListener('click', async () => {
    if (currentInvoice.isEmpty) return;
    const count = currentInvoice.lines.length;
    const confirmed = await confirmDialog({
      title: 'Vaciar factura',
      message: '¿Quieres vaciar la factura?',
      detail: `Se quitarán ${count === 1 ? 'el producto agregado' : `los ${count} productos agregados`} y empezarás una factura nueva. Esta acción no se puede deshacer.`,
      confirmText: 'Vaciar',
      danger: true,
    });
    if (!confirmed) return;
    draftStore.clear();
    currentInvoice = createInvoiceUseCase.execute();
    invoiceTableView.setInvoice(currentInvoice);
  });

  const whatsAppSender = new WhatsAppWebSender();
  const sendInvoiceUseCase = new SendInvoiceUseCase(whatsAppSender, WHATSAPP_NUMBER);
  const askAvailabilityUseCase = new AskAvailabilityUseCase(whatsAppSender, WHATSAPP_NUMBER);
  const placeOrderUseCase = new PlaceOrderUseCase(new FirestoreOrderRepository());

  // Second validation right before sending: reserves the stock in the database
  // or, if someone else ordered first, adjusts the invoice and explains why.
  async function reserveStock(invoice) {
    try {
      const orderId = await placeOrderUseCase.execute(invoice, currentUser);
      // The code goes in the WhatsApp message so the admin can match it in Pedidos.
      return { orderCode: orderCode(orderId) };
    } catch (err) {
      if (!(err instanceof StockShortageError)) throw err;
      const changes = invoice.limitToStock(err.availableById);
      invoiceTableView.render();
      draftStore.save(invoice);
      const summary = changes
        .map((c) =>
          c.available
            ? `• ${c.name}: pediste ${c.requested}, solo quedan ${c.available}. Ajustamos la cantidad a ${c.available}.`
            : `• ${c.name}: pediste ${c.requested}, ya no quedan. Lo retiramos de la factura.`
        )
        .join('\n');
      const askOnWhatsApp = await confirmDialog({
        title: 'Cambió la disponibilidad',
        message: 'Mientras llenabas la factura, otros pedidos usaron parte del stock. Tu pedido no se envió y ajustamos la factura:',
        detail: `${summary}\n\nRevísala y vuelve a enviarla. Si necesitas las unidades que faltan, consúltanos por WhatsApp y te confirmamos si te las podemos conseguir.`,
        confirmText: 'Consultar por WhatsApp',
        cancelText: 'Revisar factura',
      });
      if (askOnWhatsApp) askAvailabilityUseCase.execute(currentUser.displayName, changes);
      return null;
    }
  }

  new SendInvoiceView(
    sendInvoiceUseCase,
    () => currentInvoice,
    () => {
      draftStore.clear();
      currentInvoice = createInvoiceUseCase.execute();
      invoiceTableView.setInvoice(currentInvoice);
    },
    reserveStock
  ).mount({
    buttonEl: document.getElementById('send-whatsapp-btn'),
    errorEl: document.getElementById('send-error'),
  });
}
