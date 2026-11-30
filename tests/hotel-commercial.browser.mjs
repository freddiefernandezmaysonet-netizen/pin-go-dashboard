import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = 'http://127.0.0.1:4192', apiHost = 'hotel-commercial.synthetic.invalid';
const server = await createServer({ root: process.cwd(), server: { host: '127.0.0.1', port: 4192, strictPort: true },
  define: { 'import.meta.env.VITE_API_BASE': JSON.stringify(`https://${apiHost}`) } });
const timestamp = '2026-11-30T12:00:00.000Z';
const hotel = { id: 'hotel-synthetic', organization: { id: 'org-hotel', name: 'Hotel de prueba · Cuenta', slug: 'synthetic-hotel' },
  profile: { name: 'Hotel Brisa · Demostración', address1: 'Calle de prueba 12', city: 'San Juan', region: 'PR', country: 'Puerto Rico', postalCode: '00901',
    timezone: 'America/Puerto_Rico', checkInTime: '15:00', checkOutTime: '11:00', ownerName: 'Persona de prueba', ownerEmail: 'owner@example.invalid' },
  categories: [{ key: '10000000-0000-4000-8000-000000000001', name: 'Habitación doble', capacity: 2 }],
  rooms: [{ key: '10000000-0000-4000-8000-000000000002', label: '101', categoryKey: '10000000-0000-4000-8000-000000000001', floor: '1' }],
  status: 'PENDING_CONNECTIONS', version: 3, createdAt: timestamp, updatedAt: timestamp, validationIssues: [], activity: [] };
let offer = { id: 'offer-synthetic', revision: 1, version: 1, status: 'DRAFT', currency: 'USD', interval: 'MONTH', pricingModel: 'FIXED',
  fixedAmountMinor: 27500, baseAmountMinor: 0, roomUnitAmountMinor: 0, roomAllowance: 12, recurringDiscountMinor: 2500,
  services: ['Administración de habitaciones', 'Check-in autónomo', 'Soporte de implementación'],
  oneTimeCharges: [{ label: 'Configuración inicial de demostración', amountMinor: 10000 }],
  termsText: 'Condiciones sintéticas para verificar la interfaz.\nLa cuota acordada cubre 12 habitaciones. Las conexiones se habilitan después de sus pruebas operativas.',
  validFrom: null, expiresAt: null, taxMode: 'NONE', taxBehavior: 'EXCLUSIVE', snapshotHash: null,
  recurringSubtotalMinor: 27500, recurringAmountMinor: 25000, oneTimeTotalMinor: 10000, initialSubtotalMinor: 35000,
  acceptedAt: null, publishedAt: null, createdAt: timestamp, updatedAt: timestamp };
let role = 'PLATFORM_ADMIN', contract = null, draft = true, published = false, accepted = false;
let structureWrites = 0, accepts = 0, checkouts = 0, draftWrites = 0, ownerDenied = false;
const errors = [], escapedRequests = [];
const brand = { kind: 'PIN_GO_STANDARD', displayName: 'Pin&Go', logoUrl: null, faviconUrl: null, primaryColor: null, onPrimaryColor: null, organizationSlug: null, version: null, poweredByPinGo: true };
function commercial(admin = false) {
  return { hotel: { id: hotel.id, name: hotel.profile.name, organizationId: hotel.organization.id },
    ...(admin ? { draftOffer: draft ? offer : null, history: [offer] } : {}), currentOffer: published ? offer : null, acceptedOffer: accepted ? offer : null,
    contract, capabilities: { canCreateDraft: admin && !draft, canEditDraft: admin && draft, canPublish: admin && draft, canWithdraw: admin && published,
      canAccept: !admin && published, canCheckout: !admin && accepted && contract?.status === 'AWAITING_PAYMENT',
      canPortal: !admin && contract?.status === 'ACTIVE', canReconcile: !admin && Boolean(contract?.latestCheckout),
      billingEnabled: true, automaticTaxReady: false, amendmentsSupported: false, blockReason: !admin && published ? 'ACCEPTANCE_REQUIRED' : null } };
}
function summary() { return { id: hotel.id, name: hotel.profile.name, organization: hotel.organization, status: hotel.status, version: hotel.version,
  categoryCount: 1, roomCount: 1, updatedAt: timestamp }; }
let browser, page;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
  page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, timezoneId: 'America/Puerto_Rico' });
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.hostname === '127.0.0.1') return route.continue();
    // The redirect target is a local response, never a real Stripe session.
    if (url.hostname === 'checkout.stripe.com' && url.pathname === '/c/pay/cs_test_synthetic') return route.fulfill({ contentType: 'text/html', body: '<title>Synthetic checkout</title><h1>Synthetic checkout only</h1>' });
    if (url.hostname !== apiHost) { escapedRequests.push(url.hostname); return route.abort(); }
    const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const reply = (body, status = 200) => route.fulfill({ status, json: body, headers });
    if (url.pathname === '/api/public/brand-context') return reply({ ok: true, data: brand });
    if (url.pathname === '/auth/me') return reply({ ok: true, user: { id: 'user-synthetic', email: 'owner@example.invalid', role,
      orgId: role === 'PLATFORM_ADMIN' ? 'org-platform' : hotel.organization.id, organizationName: hotel.organization.name,
      ...(role === 'ORG_ADMIN' ? { hotelWorkspace: { mode: 'HOTEL_ONLY', hotelCount: 1 } } : {}) } });
    if (url.pathname === '/auth/session/activity') return reply({ active: true, touched: false });
    if (url.pathname.endsWith("/guest-register")) return reply({ ok: true, organizationId: hotel.organization.id, hotelId: hotel.id, items: [], nextCursor: null });
    const admin = url.pathname.startsWith('/api/internal/admin/hotel-setups');
    const owner = url.pathname.startsWith('/api/dashboard/hotels');
    if (admin || owner) {
      if (owner && ownerDenied && url.pathname.endsWith('/commercial')) return reply({ ok: false, error: 'HOTEL_OWNER_REQUIRED' }, 403);
      if (url.pathname.endsWith('/commercial')) return reply({ ok: true, commercial: commercial(admin) });
      if (url.pathname.endsWith('/commercial/offers/offer-synthetic') && request.method() === 'PUT') {
        draftWrites++; const command = request.postDataJSON(); assert.equal(command.version, offer.version); assert.equal(command.offer.roomAllowance, 12);
        assert.equal(command.offer.fixedAmountMinor, 30000); assert.match(command.requestId, /^[a-f0-9-]{36}$/);
        offer = { ...offer, ...command.offer, version: offer.version + 1, recurringSubtotalMinor: 30000, recurringAmountMinor: 27500, initialSubtotalMinor: 37500 };
        return reply({ ok: true, commercial: commercial(true) });
      }
      if (url.pathname.endsWith('/publish')) { const command = request.postDataJSON(); assert.equal(command.version, offer.version);
        offer = { ...offer, status: 'PUBLISHED', version: offer.version + 1, snapshotHash: 'a'.repeat(64), publishedAt: timestamp };
        draft = false; published = true; return reply({ ok: true, commercial: commercial(true) }); }
      if (url.pathname.endsWith('/accept')) {
        const command = request.postDataJSON(); assert.equal(command.offerId, offer.id); assert.equal(command.version, offer.version); assert.equal(command.snapshotHash, offer.snapshotHash); assert.equal(command.accepted, true);
        assert.equal(Object.hasOwn(command, 'amount'), false); accepts++;
        accepted = true; published = false; offer = { ...offer, status: 'ACCEPTED', version: offer.version + 1, acceptedAt: timestamp };
        contract = { id: 'contract-synthetic', status: 'AWAITING_PAYMENT', stripeStatus: null, currentPeriodStart: null, currentPeriodEnd: null,
          cancelAtPeriodEnd: false, lastInvoiceStatus: null, latestCheckout: null };
        return reply({ ok: true, commercial: commercial() });
      }
      if (url.pathname.endsWith('/checkout')) {
        const command = request.postDataJSON(); assert.equal(command.offerId, offer.id); assert.equal(command.version, offer.version); assert.equal(command.snapshotHash, offer.snapshotHash);
        assert.equal(Object.hasOwn(command, 'organizationId'), false); checkouts++;
        contract = { ...contract, latestCheckout: { id: 'attempt-synthetic', requestId: command.requestId, status: 'OPEN', expiresAt: '2026-12-01T00:00:00.000Z' } };
        return reply({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_test_synthetic', attemptId: 'attempt-synthetic', replayed: false });
      }
      if (url.pathname.endsWith('/reconcile')) return reply({ ok: true, commercial: commercial() });
      if (url.pathname.endsWith('/owner-access')) return reply({ ok: true, access: { state: 'HAS_ACCESS', email: hotel.profile.ownerEmail } });
      if (url.pathname.endsWith(`/${hotel.id}`)) {
        if (request.method() !== 'GET') { structureWrites++; return reply({ ok: false }, 500); }
        if (admin) return reply({ ok: true, item: hotel });
        const { ownerName: _name, ownerEmail: _email, ...profile } = hotel.profile;
        return reply({ ok: true, item: { ...hotel, profile, organization: { id: hotel.organization.id, name: hotel.organization.name } } });
      }
      return reply({ ok: true, items: [summary()], nextCursor: null });
    }
    return reply({ ok: false, error: 'SYNTHETIC_UNUSED_ENDPOINT' }, 404);
  });

  await page.goto(`${origin}/admin/hotel-setups?lang=es`);
  await page.locator('.pg-hotel-list-item').click();
  const adminPanel = page.getByRole('region', { name: 'Oferta comercial', exact: true });
  await adminPanel.getByLabel('Cuota fija por período (USD)', { exact: true }).waitFor();
  assert.equal(await adminPanel.getByLabel('Habitaciones contratadas', { exact: false }).inputValue(), '12');
  await adminPanel.getByLabel('Cuota fija por período (USD)', { exact: true }).fill('300.00');
  await adminPanel.getByLabel('Cuota fija por período (USD)', { exact: true }).press('Enter');
  await adminPanel.getByText('Borrador guardado.', { exact: false }).waitFor();
  assert.equal(draftWrites, 1); assert.equal(structureWrites, 0, 'Enter in commercial form must never save hotel structure');
  await adminPanel.getByRole('button', { name: 'Revisar para publicar', exact: true }).click();
  await adminPanel.getByRole('button', { name: 'Publicar oferta revisada', exact: true }).click();
  await adminPanel.getByText('Oferta publicada para el propietario.', { exact: true }).waitFor();

  async function capture(name, panel) {
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      await panel.scrollIntoViewIfNeeded();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} fits ${width}px`);
      assert(await panel.locator('.pg-commercial-money').evaluateAll(elements => elements.every(element => {
        const range = document.createRange(); range.selectNodeContents(element);
        return new Set([...range.getClientRects()].filter(rect => rect.width > 0).map(rect => Math.round(rect.top))).size <= 1;
      })), `${name} monetary values stay on one line at ${width}px`);
      if (process.env.HOTEL_SCREENSHOT_DIR && width !== 320) {
        await mkdir(process.env.HOTEL_SCREENSHOT_DIR, { recursive: true });
        await panel.screenshot({ path: resolve(process.env.HOTEL_SCREENSHOT_DIR, `${name}-${width}.png`) });
      }
    }
  }
  await capture('commercial-admin', adminPanel);
  role = 'ORG_ADMIN';
  await page.goto(`${origin}/hotels/${hotel.id}?lang=es`);
  let billing = page.getByRole('region', { name: 'Plan y facturación', exact: true });
  const pay = billing.getByRole('button', { name: 'Aceptar y continuar a Stripe', exact: true });
  await pay.waitFor(); assert(await pay.isDisabled());
  await capture('commercial-owner', billing);
  await billing.getByRole('checkbox').check();
  await pay.click(); await page.waitForURL('https://checkout.stripe.com/c/pay/cs_test_synthetic');
  assert.equal(accepts, 1); assert.equal(checkouts, 1); assert.equal(structureWrites, 0);
  await page.goto(`${origin}/hotels/${hotel.id}?checkout=return&lang=es`);
  billing = page.getByRole('region', { name: 'Plan y facturación', exact: true });
  await billing.getByText('Pendiente de pago', { exact: true }).waitFor();
  assert.equal(await billing.getByText('Suscripción activa', { exact: true }).count(), 0, 'Redirect cannot prove payment');
  contract = { ...contract, status: 'ACTIVE', stripeStatus: 'active', currentPeriodStart: timestamp,
    currentPeriodEnd: '2026-12-30T12:00:00.000Z', lastInvoiceStatus: 'paid', latestCheckout: { ...contract.latestCheckout, status: 'COMPLETED' } };
  await billing.getByRole('button', { name: 'Actualizar estado', exact: true }).click();
  await billing.getByText('Suscripción activa', { exact: true }).waitFor();
  assert(await page.getByText('todavía no están activados', { exact: false }).isVisible());
  await page.goto(`${origin}/hotels/${hotel.id}?checkout=cancel&lang=en`);
  billing = page.getByRole('region', { name: 'Plan and billing', exact: true });
  await billing.getByText('Active subscription', { exact: true }).waitFor();
  assert.equal(await billing.getByText('Canceled subscription', { exact: true }).count(), 0, 'Cancel return cannot cancel a subscription');
  await capture('commercial-active-en', billing);
  ownerDenied = true;
  await billing.getByRole('button', { name: 'Refresh status', exact: true }).click();
  await billing.getByRole('alert').waitFor();
  assert.equal(await billing.getByText('Active subscription', { exact: true }).count(), 0, 'Denied refresh clears previous financial data');
  assert.deepEqual(errors, []); assert.deepEqual(escapedRequests, []);
  console.log(JSON.stringify({ result: 'PASS', widths: [1280, 390, 320], languages: ['es', 'en'], realStripeRequests: 0,
    structureWrites, draftWrites, accepts, checkouts, redirectProof: 'server-confirmed only' }));
} finally { await browser?.close(); await server.close(); }
