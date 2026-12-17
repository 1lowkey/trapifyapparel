import { router, json, error, storage, db, secrets } from '@appdeploy/sdk';

type FirebaseServiceAccount = {
  project_id: string;
  client_email: string;
  private_key: string;
};

type FirestoreValue = Record<string, unknown>;

let firebaseTokenCache: { token: string; expiresAt: number } | null = null;

const base64Url = (value: Uint8Array) => {
  let binary = '';
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
};

const encodeBase64Url = (value: string) =>
  base64Url(new TextEncoder().encode(value));

const firebaseAccessToken = async () => {
  if (firebaseTokenCache && firebaseTokenCache.expiresAt > Date.now() + 60_000) {
    return firebaseTokenCache.token;
  }

  const raw = await secrets.readSecret('FIREBASE_SERVICE_ACCOUNT_JSON');
  const account = JSON.parse(raw) as FirebaseServiceAccount;
  if (account.project_id !== 'trapify-apparel' || !account.client_email || !account.private_key) {
    throw new Error('Firebase service account does not match the Trapify Apparel project');
  }

  const now = Math.floor(Date.now() / 1000);
  const header = encodeBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = encodeBase64Url(JSON.stringify({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = header + '.' + claims;
  const pem = account.private_key
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s/g, '');
  const keyBytes = Uint8Array.from(atob(pem), (char) => char.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    'pkcs8',
    keyBytes,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned)
  );
  const assertion = unsigned + '.' + base64Url(new Uint8Array(signature));
  const form = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  const result = await response.json() as { access_token?: string; expires_in?: number };
  if (!response.ok || !result.access_token) {
    throw new Error('Firebase authentication failed');
  }
  firebaseTokenCache = {
    token: result.access_token,
    expiresAt: Date.now() + Number(result.expires_in || 3600) * 1000,
  };
  return result.access_token;
};

const firestoreValue = (value: unknown): FirestoreValue => {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) && Number.isSafeInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map(firestoreValue) } };
  }
  if (typeof value === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (entry !== undefined) fields[key] = firestoreValue(entry);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
};

const STANDARD_ORDER_SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
const ORDER_STATUS_OPTIONS = ['Received', 'Processing', 'On the way', 'Delivered'];

const firestoreBase = (projectId: string) =>
  'https://firestore.googleapis.com/v1/projects/' +
  encodeURIComponent(projectId) +
  '/databases/(default)/documents';

const firestoreRequest = async (path: string, init: RequestInit = {}) => {
  const token = await firebaseAccessToken();
  const response = await fetch(path, {
    ...init,
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({})) as {
    error?: { message?: string };
    documents?: Array<{ name: string }>;
    nextPageToken?: string;
  };
  if (!response.ok) {
    throw new Error(payload.error?.message || 'Firestore request failed');
  }
  return payload;
};

const writeFirestoreCollection = async (
  collection: string,
  records: Array<Record<string, unknown> & { id: string }>
) => {
  if (!records.length) return;
  const base = firestoreBase('trapify-apparel');
  const writes = records.map((record) => {
    const fields: Record<string, FirestoreValue> = {};
    for (const [key, value] of Object.entries(record)) {
      if (key !== 'id' && value !== undefined) fields[key] = firestoreValue(value);
    }
    return {
      update: {
        name: 'projects/trapify-apparel/databases/(default)/documents/' + collection + '/' + encodeURIComponent(record.id),
        fields,
      },
    };
  });
  await firestoreRequest(base + ':commit', {
    method: 'POST',
    body: JSON.stringify({ writes }),
  });
};

const firestoreCollectionCount = async (collection: string) => {
  const base = firestoreBase('trapify-apparel');
  let pageToken = '';
  let count = 0;
  for (let page = 0; page < 20; page++) {
    const url = base + '/' + collection + '?pageSize=100' +
      (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
    const result = await firestoreRequest(url);
    count += result.documents?.length || 0;
    if (!result.nextPageToken) return count;
    pageToken = result.nextPageToken;
  }
  throw new Error('Firestore collection has more than 2,000 records; verification was stopped safely');
};

const decodeFirestoreValue = (value: any): any => {
  if (!value || typeof value !== 'object') return null;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('timestampValue' in value) return value.timestampValue;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decodeFirestoreValue);
  if ('mapValue' in value) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([k, v]) => [k, decodeFirestoreValue(v)]));
  return null;
};
const decodeFirestoreDocument = (doc: any): Record<string, any> => ({
  id: String(doc.name || '').split('/').pop() || '',
  ...Object.fromEntries(Object.entries(doc.fields || {}).map(([k, v]) => [k, decodeFirestoreValue(v)])),
});
const listFirestoreRecords = async (collection: string) => {
  const base = firestoreBase('trapify-apparel');
  let pageToken = '';
  const items: Array<Record<string, any>> = [];
  for (let page = 0; page < 20; page++) {
    const result = await firestoreRequest(base + '/' + collection + '?pageSize=100' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''));
    items.push(...(result.documents || []).map(decodeFirestoreDocument));
    if (!result.nextPageToken) return items;
    pageToken = result.nextPageToken;
  }
  throw new Error('Firestore collection exceeds safe read limit');
};
const getFirestoreRecord = async (collection: string, id: string) => {
  const base = firestoreBase('trapify-apparel');
  try { return decodeFirestoreDocument(await firestoreRequest(base + '/' + collection + '/' + encodeURIComponent(id))); }
  catch (e) { if (e instanceof Error && /NOT_FOUND|not found/i.test(e.message)) return null; throw e; }
};
const saveFirestoreRecord = async (collection: string, id: string, record: Record<string, unknown>) => {
  const fields: Record<string, FirestoreValue> = {};
  for (const [key, value] of Object.entries(record)) if (key !== 'id' && value !== undefined) fields[key] = firestoreValue(value);
  const base = firestoreBase('trapify-apparel');
  await firestoreRequest(base + ':commit', { method: 'POST', body: JSON.stringify({ writes: [{
    update: { name: 'projects/trapify-apparel/databases/(default)/documents/' + collection + '/' + encodeURIComponent(id), fields }
  }] }) });
};
const removeFirestoreRecord = async (collection: string, id: string) => {
  await firestoreRequest(firestoreBase('trapify-apparel') + '/' + collection + '/' + encodeURIComponent(id), { method: 'DELETE' });
};



const CLOUD_NAME = 'jvmpte2s';
const CLOUDINARY_BASE = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}`;
const ADMIN_EMAIL = 'trapifyapparel@gmail.com';
const requireFirebaseAdmin = async ({ body }: { body: unknown }) => {
  const idToken = clean((body as { firebaseIdToken?: unknown } | null)?.firebaseIdToken);
  if (!idToken || idToken.length > 5000) return error('Firebase sign-in required', 401);
  try {
    const apiKey = await secrets.readSecret('FIREBASE_WEB_API_KEY');
    if (!apiKey) return error('Firebase admin verification is not configured yet.', 503);
    const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    const result = await response.json() as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = result.users?.[0];
    if (!response.ok || !user) return error('Your Firebase session is invalid or expired. Please sign in again.', 401);
    if (user.email?.toLowerCase() !== ADMIN_EMAIL || user.emailVerified !== true) {
      return error('This Firebase account is not authorised. Use the verified Trapify admin email.', 403);
    }
    return undefined;
  } catch {
    return error('Unable to verify your Firebase admin session. Please try again.', 503);
  }
};
const TABLE = 'trapify_products';
const GALLERY_TABLE = 'trapify_gallery';
type GalleryInput = { title?: string; image?: string; sortOrder?: number };
type ProductInput = { name?: string; description?: string; category?: string; sizes?: string[]; colours?: string[]; stockStatus?: string; images?: string[]; price?: number | string };
const clean = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const isCloudinaryImage = (value: unknown): value is string => typeof value === 'string' && /^https:\/\/res\.cloudinary\.com\/jvmpte2s\/image\/upload\//.test(value);
const isLegacyImage = (value: unknown): value is string => typeof value === 'string' && /^product-images\/[A-Za-z0-9._-]+$/.test(value);
const validGalleryImage = (value: unknown): string => isLegacyImage(value) || isCloudinaryImage(value) ? String(value) : '';
const validImages = (value: unknown): string[] => Array.isArray(value) ? value.filter((x): x is string => isLegacyImage(x) || isCloudinaryImage(x)).slice(0, 12) : [];
const stringArray = (value: unknown): string[] => Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean).slice(0, 30) : [];

const cloudinaryCredentials = async () => {
  const [apiKey, apiSecret] = await Promise.all([
    secrets.readSecret('CLOUDINARY_API_KEY'),
    secrets.readSecret('CLOUDINARY_API_SECRET'),
  ]);  if (!apiKey || !apiSecret) throw new Error('Cloudinary credentials are missing');
  return { apiKey, apiSecret };
};
const sha1 = async (value: string) => {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
};
const uploadToCloudinary = async (base64: string, contentType: string, folder: string) => {
  const { apiKey, apiSecret } = await cloudinaryCredentials();
  const timestamp = Math.floor(Date.now() / 1000);
  const publicId = crypto.randomUUID();
  const signature = await sha1(`folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`);
  const form = new FormData();
  form.set('file', `data:${contentType};base64,${base64}`);
  form.set('api_key', apiKey);
  form.set('timestamp', String(timestamp));
  form.set('folder', folder);
  form.set('public_id', publicId);
  form.set('signature', signature);
  const response = await fetch(`${CLOUDINARY_BASE}/image/upload`, { method: 'POST', body: form });
  const result = await response.json() as { secure_url?: string; error?: { message?: string } };
  if (!response.ok || !isCloudinaryImage(result.secure_url)) {
    throw new Error(result.error?.message || 'Cloudinary rejected the image upload');
  }
  return result.secure_url;
};
const mimeFromPath = (path: string) => {
  const ext = path.toLowerCase().split('.').pop();
  return ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : '';
};
const cloudifyLegacyImage = async (path: string) => {
  const [file] = await storage.read([path]);
  if (!file?.content) throw new Error(`Could not read existing image: ${path}`);
  const contentType = mimeFromPath(path);
  if (!contentType) throw new Error(`Unsupported existing image format: ${path}`);
  return uploadToCloudinary(file.content, contentType, 'trapify_apparel');
};

const normalise = (input: ProductInput) => ({
  name: clean(input.name).slice(0, 120),
  description: clean(input.description).slice(0, 2000),
  category: clean(input.category).slice(0, 80),
  sizes: stringArray(input.sizes),
  colours: stringArray(input.colours),
  stockStatus: ['In stock', 'Out of stock', 'Coming soon'].includes(input.stockStatus || '') ? input.stockStatus! : 'In stock',
  images: validImages(input.images),
  price: Number.isFinite(Number(input.price)) && Number(input.price) >= 0 ? Math.round(Number(input.price) * 100) / 100 : 0,
});
const imageUrlMap = async (paths: string[]) => {
  const legacy = paths.filter(isLegacyImage);
  const urls = legacy.length ? await storage.url(legacy) : [];
  const map = new Map(urls.map((x) => [x.path, x.url]));
  return new Map(paths.map((path) => [path, isCloudinaryImage(path) ? path : map.get(path) || '']));
};
const galleryList = async () => {
  const records = await listFirestoreRecords('gallery');
  const items = records.map((p) => ({ id: String(p.id || ''), title: clean(p.title) || 'Trapify Apparel Gallery', image: validGalleryImage(p.image), sortOrder: Number(p.sortOrder) || 0 }));
  const urlMap = await imageUrlMap(items.map((p) => p.image).filter(Boolean));
  return items.sort((a, b) => a.sortOrder - b.sortOrder).map((p) => ({ ...p, imageUrl: urlMap.get(p.image) || '' }));
};
const productList = async () => {
  const records = await listFirestoreRecords('products');
  const items = records.map((p) => ({
    ...p, id: String(p.id || ''), name: clean(p.name), description: clean(p.description), category: clean(p.category),
    sizes: stringArray(p.sizes), colours: stringArray(p.colours),
    stockStatus: clean(p.stockStatus) || 'In stock', images: validImages(p.images),
    price: Number.isFinite(Number(p.price)) && Number(p.price) >= 0 ? Number(p.price) : 0,
  }));
  const urlMap = await imageUrlMap(items.flatMap((p) => p.images));
  return items.map((p) => ({ ...p, imageUrls: p.images.map((path) => urlMap.get(path)).filter((url): url is string => Boolean(url)) }));
};
const migrateLegacyImages = async () => {
  let productsChanged = 0;
  let galleryChanged = 0;
  let imagesMoved = 0;
  const failures: string[] = [];
  const products = await db.list<Record<string, unknown>>(TABLE, { limit: 100 });
  for (const item of products.items) {
    const images = validImages(item.images);
    let changed = false;
    const nextImages: string[] = [];
    for (const image of images) {
      if (!isLegacyImage(image)) { nextImages.push(image); continue; }
      try { nextImages.push(await cloudifyLegacyImage(image)); imagesMoved++; changed = true; }
      catch (e) { nextImages.push(image); failures.push(e instanceof Error ? e.message : 'Product image migration failed'); }
    }
    if (changed) {
      const { id, ...record } = item;
      const [ok] = await db.update(TABLE, [{ id, record: { ...record, images: nextImages } }]);
      if (ok) productsChanged++; else failures.push(`Could not update product ${item.name || item.id}`);
    }
  }
  const gallery = await db.list<Record<string, unknown>>(GALLERY_TABLE, { limit: 100 });
  for (const item of gallery.items) {
    const image = validGalleryImage(item.image);
    if (!isLegacyImage(image)) continue;
    try {
      const nextImage = await cloudifyLegacyImage(image);
      const { id, ...record } = item;
      const [ok] = await db.update(GALLERY_TABLE, [{ id, record: { ...record, image: nextImage } }]);
      if (ok) { galleryChanged++; imagesMoved++; }
      else failures.push(`Could not update gallery photo ${item.title || item.id}`);
    } catch (e) { failures.push(e instanceof Error ? e.message : 'Gallery image migration failed'); }
  }
  return { productsChanged, galleryChanged, imagesMoved, failedCount: failures.length, failures: failures.slice(0, 10) };
};

export const handler = router({
  'POST /api/admin/firebase/status': [requireFirebaseAdmin, async () => {
    try {
      const token = await firebaseAccessToken();
      const base = firestoreBase('trapify-apparel');
      await firestoreRequest(base + '/products?pageSize=1');
      return json({ configured: true, connected: true, projectId: 'trapify-apparel' });
    } catch {
      return error('Firebase connection could not be verified. Check the service-account permissions and Firestore database.', 503);
    }
  }],
  'POST /api/admin/migrate-firebase': [requireFirebaseAdmin, async () => {
    try {
      await firebaseAccessToken();
      const [products, gallery] = await Promise.all([
        db.list<Record<string, unknown>>(TABLE, { limit: 100 }),
        db.list<Record<string, unknown>>(GALLERY_TABLE, { limit: 100 }),
      ]);
      const productRecords = products.items.map((item) => ({
        ...item,
        id: String(item.id),
      }));
      const galleryRecords = gallery.items.map((item) => ({
        ...item,
        id: String(item.id),
      }));
      await writeFirestoreCollection('products', productRecords);
      await writeFirestoreCollection('gallery', galleryRecords);
      const [verifiedProducts, verifiedGallery] = await Promise.all([
        firestoreCollectionCount('products'),
        firestoreCollectionCount('gallery'),
      ]);
      const verified = verifiedProducts >= productRecords.length &&
        verifiedGallery >= galleryRecords.length;
      return json({
        copiedProducts: productRecords.length,
        copiedGallery: galleryRecords.length,
        verifiedProducts,
        verifiedGallery,
        verified,
        sourcePreserved: true,
        imageStorage: 'Cloudinary URLs preserved',
      });
    } catch (e) {
      console.error('Firebase migration failed', e instanceof Error ? e.message : 'Unknown error');
      return error('Firebase copy could not be verified. Original AppDeploy records have been retained; no source records were deleted.', 502);
    }
  }],
  'GET /api/_healthcheck': [async () => json({ message: 'Success' })],

  'GET /api/payments/paystack/status': [async () => {
    try {
      const names = await secrets.listSecretNames();
      const configured = names.includes('PAYSTACK_LIVE_PUBLIC_KEY') && names.includes('PAYSTACK_LIVE_SECRET_KEY');
      if (!configured) return json({ configured: false, liveMode: false });
      const [publicKey, secretKey] = await Promise.all([secrets.readSecret('PAYSTACK_LIVE_PUBLIC_KEY'), secrets.readSecret('PAYSTACK_LIVE_SECRET_KEY')]);
      return json({ configured: true, liveMode: publicKey.startsWith('pk_live_') && secretKey.startsWith('sk_live_') });
    } catch { return error('Paystack live credentials could not be checked.', 503); }
  }],
  'POST /api/payments/paystack/initialize': [async ({ body }) => {
    const checkoutSessionId = clean((body as { checkoutSessionId?: unknown } | null)?.checkoutSessionId);
    if (!checkoutSessionId || checkoutSessionId.length > 128) return error('A valid checkout session is required before payment.', 400);
    try {
      const [publicKey, secretKey] = await Promise.all([secrets.readSecret('PAYSTACK_LIVE_PUBLIC_KEY'), secrets.readSecret('PAYSTACK_LIVE_SECRET_KEY')]);
      if (!publicKey.startsWith('pk_live_') || !secretKey.startsWith('sk_live_')) return error('Paystack Live Mode is not configured correctly. Check the live keys before accepting payment.', 503);
      const session = await getFirestoreRecord('checkoutSessions', checkoutSessionId);
      if (!session || session.paymentStatus === 'Paid') return error('This checkout is no longer available. Please return to your cart.', 404);
      const customer = (session.customer || {}) as Record<string, unknown>;
      const email = clean(customer.email);
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return error('A valid customer email is required for Paystack.', 400);
      const amount = Math.round(Number(session.subtotal) * 100);
      if (!Number.isSafeInteger(amount) || amount <= 0) return error('The checkout total could not be verified.', 400);
      const reference = 'TRP-' + crypto.randomUUID().replace(/-/g, '').toUpperCase();
      const response = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + secretKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, amount, currency: 'GHS', reference, callback_url: 'https://trapify-apparel-isbmiv.v2.appdeploy.ai/checkout', metadata: { checkoutSessionId } }),
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json() as { status?: boolean; message?: string; data?: { authorization_url?: string; reference?: string } };
      if (!response.ok || !result.status || !result.data?.authorization_url) {
        console.error('Paystack transaction initialization rejected', response.status, result.message || 'No provider message');
        return error('Paystack could not start this payment. Please check your details and try again.', 502);
      }
      await saveFirestoreRecord('checkoutSessions', checkoutSessionId, { ...session, paymentMethod: 'Paystack Live Mode', paymentStatus: 'Awaiting payment', paystackReference: result.data.reference || reference });
      return json({ authorizationUrl: result.data.authorization_url, reference: result.data.reference || reference });
    } catch (e) {
      console.error('Paystack initialization failed', e instanceof Error ? e.message : 'Unknown error');
      return error('Paystack is temporarily unavailable. Your cart has not been cleared; please try again.', 503);
    }
  }],
  'POST /api/payments/paystack/verify': [async ({ body }) => {
    const reference = clean((body as { reference?: unknown } | null)?.reference).slice(0, 100);
    if (!/^TRP-[A-F0-9]{32}$/.test(reference)) return error('Invalid Paystack transaction reference.', 400);
    try {
      const [publicKey, secretKey] = await Promise.all([secrets.readSecret('PAYSTACK_LIVE_PUBLIC_KEY'), secrets.readSecret('PAYSTACK_LIVE_SECRET_KEY')]);
      if (!publicKey.startsWith('pk_live_') || !secretKey.startsWith('sk_live_')) return error('Paystack Live Mode credentials are not configured correctly.', 503);
      const sessions = await listFirestoreRecords('checkoutSessions');
      const session = sessions.find((item) => String(item.paystackReference || '') === reference);
      if (!session) return error('No checkout matches this Paystack transaction.', 404);
      if (session.paymentStatus === 'Paid') {
        const existingOrder = await getFirestoreRecord('orders', String(session.orderId || session.id));
        if (!existingOrder) return error('The paid order could not be loaded. Please contact Trapify.', 500);
        return json({ verified: true, ...existingOrder, paymentStatus: 'Paid' });
      }
      const response = await fetch('https://api.paystack.co/transaction/verify/' + encodeURIComponent(reference), { headers: { Authorization: 'Bearer ' + secretKey }, signal: AbortSignal.timeout(15000) });
      const result = await response.json() as { status?: boolean; data?: { status?: string; amount?: number; currency?: string; reference?: string } };
      if (!response.ok || !result.status || !result.data) return error('Paystack could not verify this payment. Please try again.', 502);
      const expectedAmount = Math.round(Number(session.subtotal) * 100);
      const verified = result.data.status === 'success' && result.data.reference === reference && result.data.amount === expectedAmount && result.data.currency === 'GHS';
      if (!verified) return error('Payment is not yet confirmed. If you completed payment, wait a moment and check again.', 402);
      const paidAt = new Date().toISOString();
      const order = {
        orderReference: 'TRP-' + crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase(),
        customer: session.customer,
        delivery: session.delivery,
        items: session.items,
        subtotal: Number(session.subtotal || 0),
        currency: 'GHS',
        paymentMethod: 'Paystack Live Mode',
        paymentStatus: 'Paid',
        orderStatus: 'Received',
        paystackReference: reference,
        createdAt: paidAt,
        paidAt,
      };
      const orderId = String(session.id);
      await saveFirestoreRecord('orders', orderId, order);
      await saveFirestoreRecord('checkoutSessions', String(session.id), { ...session, paymentMethod: 'Paystack Live Mode', paymentStatus: 'Paid', orderId, paidAt });
      return json({ verified: true, id: orderId, ...order });
    } catch (e) {
      console.error('Paystack verification failed', e instanceof Error ? e.message : 'Unknown error');
      return error('Payment verification is temporarily unavailable. Please refresh the page to try again.', 503);
    }
  }],
  'POST /api/orders': [async ({ body }) => {
    const input = (body || {}) as {
      items?: Array<{ productId?: unknown; size?: unknown; colour?: unknown; quantity?: unknown }>;
      customer?: { name?: unknown; phone?: unknown; email?: unknown };
      delivery?: { region?: unknown; city?: unknown; address?: unknown; instructions?: unknown };
    };
    const name = clean(input.customer?.name).slice(0, 100);
    const phone = clean(input.customer?.phone).slice(0, 24);
    const email = clean(input.customer?.email).slice(0, 160);
    const region = clean(input.delivery?.region).slice(0, 80);
    const city = clean(input.delivery?.city).slice(0, 100);
    const address = clean(input.delivery?.address).slice(0, 500);
    const instructions = clean(input.delivery?.instructions).slice(0, 500);
    if (!name || !/^[+0-9()\s-]{7,24}$/.test(phone) || !region || !city || !address) {
      return error('Please provide your name, a valid phone number, region, town/city and delivery address.', 400);
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return error('Enter a valid email address to pay with Paystack.', 400);
    if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 20) {
      return error('Your cart must contain between 1 and 20 different items.', 400);
    }
    try {
      const orderItems: Array<Record<string, unknown>> = [];
      let subtotal = 0;
      for (const requested of input.items) {
        const productId = clean(requested.productId);
        const quantity = Number(requested.quantity);
        const size = clean(requested.size).slice(0, 40);
        const requestedColour = clean(requested.colour).slice(0, 60);
        if (!productId || productId.length > 128 || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
          return error('One of the cart items is invalid. Please review your cart.', 400);
        }
        const product = await getFirestoreRecord('products', productId);
        if (!product) return error('A product in your cart is no longer available. Please refresh the collection.', 409);
        if (clean(product.stockStatus) !== 'In stock') return error(clean(product.name) + ' is currently unavailable.', 409);
        const colours = stringArray(product.colours);
        if (!STANDARD_ORDER_SIZES.includes(size)) return error('Choose one of the available sizes: Small, Medium, Large, Extra Large, Extra Extra Large or Extra Extra Extra Large (3XL).', 400);
        const matchedColour = colours.find((availableColour) => availableColour.trim().toLowerCase() === requestedColour.toLowerCase());
        if ((colours.length && !matchedColour) || (!colours.length && requestedColour)) return error('The selected colour for ' + clean(product.name) + ' is no longer available. Please refresh the page and choose an available colour.', 409);
        const colour = matchedColour || '';
        const price = Number(product.price);
        if (!Number.isFinite(price) || price < 0) return error('A product price could not be verified. Please contact Trapify.', 409);
        const lineTotal = Math.round(price * quantity * 100) / 100;
        subtotal = Math.round((subtotal + lineTotal) * 100) / 100;
        orderItems.push({
          productId,
          name: clean(product.name),
          size,
          colour,
          quantity,
          unitPrice: price,
          lineTotal,
          image: validImages(product.images)[0] || '',
        });
      }
      const orderId = crypto.randomUUID();
      const orderReference = 'TRP-' + orderId.replace(/-/g, '').slice(0, 8).toUpperCase();
      const order = {
        orderReference,
        customer: { name, phone, email },
        delivery: { region, city, address, instructions },
        items: orderItems,
        subtotal,
        currency: 'GHS',
        paymentMethod: 'To be arranged with Trapify',
        paymentStatus: 'Not paid',
        orderStatus: 'Received',
        createdAt: new Date().toISOString(),
      };
      await saveFirestoreRecord('checkoutSessions', orderId, { ...order, paymentStatus: 'Awaiting payment' });
      return json({ checkoutSessionId: orderId, subtotal, currency: 'GHS', items: orderItems, customer: { name, phone, email }, delivery: { region, city, address, instructions } }, 201);
    } catch (e) {
      console.error('Guest checkout order save failed', e instanceof Error ? e.message : 'Unknown error');
      return error('We could not save your order right now. Your cart has not been cleared; please try again.', 503);
    }
  }],
  'POST /api/orders/lookup': [async ({ body }) => {
    const input = (body || {}) as { phone?: unknown; orderReference?: unknown };
    const phone = clean(input.phone).slice(0, 24);
    const orderReference = clean(input.orderReference).toUpperCase();
    if (!phone && !orderReference) return error('Enter either your checkout phone number or your order reference.', 400);
    if (phone && !/^[+0-9()\s-]{7,24}$/.test(phone)) return error('Enter a valid phone number.', 400);
    if (orderReference && !/^TRP-[A-F0-9]{8}$/.test(orderReference)) return error('Enter a valid order reference (TRP-XXXXXXXX).', 400);
    const normalisePhone = (value: unknown) => {
      let digits = String(value || '').replace(/\D/g, '');
      if (digits.startsWith('233')) digits = digits.slice(3);
      if (digits.startsWith('0')) digits = digits.slice(1);
      return digits;
    };
    try {
      const allOrders = await listFirestoreRecords('orders');
      const matches = allOrders.filter((order) => {
        if (String(order.paymentStatus || '').toLowerCase() !== 'paid') return false;
        const referenceMatches = !orderReference || String(order.orderReference || '').toUpperCase() === orderReference;
        const phoneMatches = !phone || normalisePhone((order.customer as Record<string, unknown> | undefined)?.phone) === normalisePhone(phone);
        return referenceMatches && phoneMatches;
      }).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      if (!matches.length) return error('No order matched the information provided. Check your phone number or order reference.', 404);
      const customerOrders = matches.slice(0, 50).map((match) => {
        const delivery = (match.delivery || {}) as Record<string, unknown>;
        return {
          id: match.id,
          orderReference: match.orderReference,
          items: Array.isArray(match.items) ? match.items : [],
          subtotal: Number(match.subtotal || 0),
          paymentStatus: String(match.paymentStatus || 'Not available'),
          orderStatus: String(match.orderStatus || 'Received'),
          createdAt: String(match.createdAt || ''),
          delivery: { city: String(delivery.city || ''), region: String(delivery.region || '') },
        };
      });
      return json({ orders: customerOrders });
    } catch (e) {
      console.error('Customer order lookup failed', e instanceof Error ? e.message : 'Unknown error');
      return error('Order history is temporarily unavailable. Please try again shortly.', 503);
    }
  }],
  'POST /api/admin/orders/list': [requireFirebaseAdmin, async () => {
    try {
      const orders = (await listFirestoreRecords('orders')).filter((order) => String(order.paymentStatus || '').toLowerCase() === 'paid');
      orders.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      return json({ orders });
    } catch {
      return error('Unable to load customer orders from Firebase.', 500);
    }
  }],
  'PUT /api/admin/orders/:id/status': [requireFirebaseAdmin, async ({ params, body }) => {
    const input = (body || {}) as { orderStatus?: unknown };
    const orderStatus = clean(input.orderStatus);
    if (!ORDER_STATUS_OPTIONS.includes(orderStatus)) return error('Choose a valid order status.', 400);
    try {
      const order = await getFirestoreRecord('orders', params.id);
      if (!order) return error('Customer order not found.', 404);
      await saveFirestoreRecord('orders', params.id, { ...order, orderStatus, updatedAt: new Date().toISOString() });
      return json({ updated: true, orderReference: String(order.orderReference || ''), orderStatus });
    } catch (e) {
      console.error('Customer order status update failed', e instanceof Error ? e.message : 'Unknown error');
      return error('Customer order status could not be updated.', 500);
    }
  }],
  'DELETE /api/admin/orders/:id': [requireFirebaseAdmin, async ({ params }) => {
    try {
      const order = await getFirestoreRecord('orders', params.id);
      if (!order) return error('Customer order not found.', 404);
      await removeFirestoreRecord('orders', params.id);
      return json({ deleted: true, orderReference: String(order.orderReference || '') });
    } catch {
      return error('Customer order could not be deleted from Firebase.', 500);
    }
  }],

  'GET /api/products': [async () => {
    try {
      const products = await productList();
      return json({ products: products.map((p) => ({ id: p.id, name: p.name, description: p.description, category: p.category, sizes: p.sizes, colours: p.colours, stockStatus: p.stockStatus, images: p.images, imageUrls: p.imageUrls, price: p.price })) });
    } catch { return error('Catalogue is temporarily unavailable', 500); }
  }],
  'GET /api/gallery': [async () => { try { return json({ photos: await galleryList() }); } catch { return error('Gallery is temporarily unavailable', 500); } }],
  'POST /api/admin/gallery/list': [requireFirebaseAdmin, async () => { try { return json({ photos: await galleryList() }); } catch { return error('Unable to load gallery', 500); } }],
  'POST /api/admin/gallery': [requireFirebaseAdmin, async ({ body }) => {
    const input = (body || {}) as GalleryInput; const title = clean(input.title).slice(0, 120); const image = validGalleryImage(input.image);
    if (!title || !image) return error('Gallery title and uploaded photo are required', 400);
    try { const existing = await listFirestoreRecords('gallery'); const id = crypto.randomUUID(); const record = { title, image, sortOrder: Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : existing.length, createdAt: new Date().toISOString() }; await saveFirestoreRecord('gallery', id, record); return json({ id, ...record }, 201); } catch { return error('Gallery slot could not be created in Firebase', 500); }
  }],
  'PUT /api/admin/gallery/:id': [requireFirebaseAdmin, async ({ params, body }) => {
    const input = (body || {}) as GalleryInput; const title = clean(input.title).slice(0, 120); const image = validGalleryImage(input.image);
    if (!title || !image) return error('Gallery title and uploaded photo are required', 400);
    try { const old = await getFirestoreRecord('gallery', params.id); if (!old) return error('Gallery slot not found', 404); await saveFirestoreRecord('gallery', params.id, { title, image, sortOrder: Number(old.sortOrder) || 0, createdAt: old.createdAt, updatedAt: new Date().toISOString() }); if (isLegacyImage(old.image) && old.image !== image) await storage.delete([String(old.image)]); return json({ id: params.id, title, image }); } catch { return error('Gallery slot could not be updated', 500); }
  }],
  'DELETE /api/admin/gallery/:id': [requireFirebaseAdmin, async ({ params }) => {
    try { const old = await getFirestoreRecord('gallery', params.id); if (!old) return error('Gallery slot not found', 404); await removeFirestoreRecord('gallery', params.id); const image = validGalleryImage(old.image); if (isLegacyImage(image)) await storage.delete([image]); return json({ deleted: true }); } catch { return error('Gallery slot could not be deleted', 500); }
  }],
  'POST /api/admin/products/list': [requireFirebaseAdmin, async () => {
    try { return json({ products: await productList() }); } catch { return error('Unable to load products', 500); }
  }],
  'POST /api/admin/uploads': [requireFirebaseAdmin, async ({ body }) => {
    const input = body as { filename?: string; contentType?: string; base64?: string };
    const contentType = clean(input.contentType);
    const base64 = clean(input.base64);
    if (!contentType.startsWith('image/') || !base64 || base64.length > 7_200_000) return error('Invalid image or file exceeds 5 MB', 400);
    if (!/^[A-Za-z0-9+/=]+$/.test(base64)) return error('Invalid image data', 400);
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(contentType)) return error('Use a JPG, PNG, WEBP, or GIF image', 400);
    try {
      const path = await uploadToCloudinary(base64, contentType, 'trapify_apparel');
      return json({ path, url: path });
    } catch (e) { console.error('Cloudinary image upload failed', e); return error('Photo upload to Cloudinary failed. Check the Cloudinary credentials and try again.', 502); }
  }],
  'POST /api/admin/cloudinary/status': [requireFirebaseAdmin, async () => {
    try {
      const names = await secrets.listSecretNames();
      const configured = names.includes('CLOUDINARY_API_KEY') && names.includes('CLOUDINARY_API_SECRET');
      return json({ configured, cloudName: CLOUD_NAME });
    } catch { return error('Could not check Cloudinary configuration', 500); }
  }],
  'POST /api/admin/migrate-cloudinary': [requireFirebaseAdmin, async () => {
    try { return json(await migrateLegacyImages()); }
    catch (e) { console.error('Cloudinary migration failed', e); return error('Image migration could not finish. Existing images have been retained; try again.', 500); }
  }],
  'POST /api/admin/products': [requireFirebaseAdmin, async ({ body }) => {
    const input = normalise((body || {}) as ProductInput);
    if (!input.name || !input.category) return error('Product name and category are required', 400);
    try { const id = crypto.randomUUID(); const record = { ...input, createdAt: new Date().toISOString() }; await saveFirestoreRecord('products', id, record); return json({ id, ...record }, 201); }
    catch { return error('Product could not be created in Firebase', 500); }
  }],
  'PUT /api/admin/products/:id': [requireFirebaseAdmin, async ({ params, body }) => {
    const input = normalise((body || {}) as ProductInput);
    if (!input.name || !input.category) return error('Product name and category are required', 400);
    try {
      const old = await getFirestoreRecord('products', params.id);
      if (!old) return error('Product not found', 404);
      await saveFirestoreRecord('products', params.id, { ...input, createdAt: old.createdAt, updatedAt: new Date().toISOString() });
      const removed = validImages(old.images).filter((path) => !input.images.includes(path) && isLegacyImage(path));
      if (removed.length) await storage.delete(removed);
      return json({ id: params.id, ...input });
    } catch { return error('Product could not be updated', 500); }
  }],
  'DELETE /api/admin/products/:id': [requireFirebaseAdmin, async ({ params }) => {
    try {
      const old = await getFirestoreRecord('products', params.id);
      if (!old) return error('Product not found', 404);
      await removeFirestoreRecord('products', params.id);
      const paths = validImages(old.images).filter(isLegacyImage);
      if (paths.length) await storage.delete(paths);
      return json({ deleted: true });
    } catch { return error('Product could not be deleted', 500); }
  }],
});