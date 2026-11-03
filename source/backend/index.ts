import { router, json, error, requireAuth, requireAdminEmailAllowlist, storage, db } from '@appdeploy/sdk';

const ADMIN_EMAILS = ['trapifyapparel@gmail.com'];
const TABLE = 'trapify_products';
const GALLERY_TABLE = 'trapify_gallery';
type GalleryInput = { title?: string; image?: string; sortOrder?: number };
const validGalleryImage = (value: unknown): string => typeof value === 'string' && /^product-images\/[A-Za-z0-9._-]+$/.test(value) ? value : '';
const galleryList = async () => {
  const result = await db.list<Record<string, unknown>>(GALLERY_TABLE, { limit: 100 });
  const items = result.items.map((p) => ({ id: String(p.id || ''), title: clean(p.title) || 'Trapify Apparel Gallery', image: validGalleryImage(p.image), sortOrder: Number(p.sortOrder) || 0 }));
  const paths = items.map((p) => p.image).filter(Boolean);
  const urls = paths.length ? await storage.url(paths) : [];
  const urlMap = new Map(urls.map((x) => [x.path, x.url]));
  return items.sort((a, b) => a.sortOrder - b.sortOrder).map((p) => ({ ...p, imageUrl: urlMap.get(p.image) || '' }));
};
type ProductInput = { name?: string; description?: string; category?: string; sizes?: string[]; colours?: string[]; stockStatus?: string; images?: string[]; price?: number | string };
const clean = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const validImages = (value: unknown): string[] => Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string' && /^product-images\/[A-Za-z0-9._-]+$/.test(x)).slice(0, 12) : [];
const stringArray = (value: unknown): string[] => Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean).slice(0, 30) : [];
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
const productList = async () => {
  const result = await db.list<Record<string, unknown>>(TABLE, { limit: 100 });
  const items = result.items.map((p) => ({
    ...p,
    name: clean(p.name),
    description: clean(p.description),
    category: clean(p.category),
    sizes: stringArray(p.sizes),
    colours: stringArray(p.colours),
    stockStatus: clean(p.stockStatus) || 'In stock',
    images: validImages(p.images),
    price: Number.isFinite(Number(p.price)) && Number(p.price) >= 0 ? Number(p.price) : 0,
  }));
  const allPaths = items.flatMap((p) => p.images);
  const urls = allPaths.length ? await storage.url(allPaths) : [];
  const urlMap = new Map(urls.map((x) => [x.path, x.url]));
  return items.map((p) => ({ ...p, imageUrls: p.images.map((path) => urlMap.get(path)).filter((url): url is string => Boolean(url)) }));
};
export const handler = router({
  'GET /api/_healthcheck': [async () => json({ message: 'Success' })],
  'GET /api/products': [async () => {
    try {
      const products = await productList();
      return json({ products: products.map((p) => ({ id: p.id, name: p.name, description: p.description, category: p.category, sizes: p.sizes, colours: p.colours, stockStatus: p.stockStatus, images: p.images, imageUrls: p.imageUrls, price: p.price })) });
    } catch { return error('Catalogue is temporarily unavailable', 500); }
  }],
  'GET /api/gallery': [async () => { try { return json({ photos: await galleryList() }); } catch { return error('Gallery is temporarily unavailable', 500); } }],
  'GET /api/admin/gallery': [requireAuth(), requireAdminEmailAllowlist(ADMIN_EMAILS), async () => { try { return json({ photos: await galleryList() }); } catch { return error('Unable to load gallery', 500); } }],
  'POST /api/admin/gallery': [requireAuth(), requireAdminEmailAllowlist(ADMIN_EMAILS), async ({ body }) => {
    const input = (body || {}) as GalleryInput; const title = clean(input.title).slice(0, 120); const image = validGalleryImage(input.image);
    if (!title || !image) return error('Gallery title and uploaded photo are required', 400);
    try { const existing = await db.list<Record<string, unknown>>(GALLERY_TABLE, { limit: 100 }); const [id] = await db.add(GALLERY_TABLE, [{ title, image, sortOrder: Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : existing.items.length, createdAt: new Date().toISOString() }]); if (!id) return error('Gallery slot could not be created', 500); return json({ id, title, image }, 201); } catch { return error('Gallery slot could not be created', 500); }
  }],
  'PUT /api/admin/gallery/:id': [requireAuth(), requireAdminEmailAllowlist(ADMIN_EMAILS), async ({ params, body }) => {
    const input = (body || {}) as GalleryInput; const title = clean(input.title).slice(0, 120); const image = validGalleryImage(input.image);
    if (!title || !image) return error('Gallery title and uploaded photo are required', 400);
    try { const [old] = await db.get<Record<string, unknown>>(GALLERY_TABLE, [params.id], { consistent: true }); if (!old) return error('Gallery slot not found', 404); const [ok] = await db.update(GALLERY_TABLE, [{ id: params.id, record: { title, image, sortOrder: Number(old.sortOrder) || 0, updatedAt: new Date().toISOString() } }]); if (!ok) return error('Gallery slot could not be updated', 500); if (validGalleryImage(old.image) && old.image !== image) await storage.delete([String(old.image)]); return json({ id: params.id, title, image }); } catch { return error('Gallery slot could not be updated', 500); }
  }],
  'DELETE /api/admin/gallery/:id': [requireAuth(), requireAdminEmailAllowlist(ADMIN_EMAILS), async ({ params }) => {
    try { const [old] = await db.get<Record<string, unknown>>(GALLERY_TABLE, [params.id], { consistent: true }); if (!old) return error('Gallery slot not found', 404); const [ok] = await db.delete(GALLERY_TABLE, [params.id]); if (!ok) return error('Gallery slot could not be deleted', 500); const image = validGalleryImage(old.image); if (image) await storage.delete([image]); return json({ deleted: true }); } catch { return error('Gallery slot could not be deleted', 500); }
  }],
  'GET /api/admin/products': [requireAuth(), requireAdminEmailAllowlist(ADMIN_EMAILS), async () => {
    try { return json({ products: await productList() }); } catch { return error('Unable to load products', 500); }
  }],
  'POST /api/admin/uploads': [requireAuth(), requireAdminEmailAllowlist(ADMIN_EMAILS), async ({ body }) => {
    const input = body as { filename?: string; contentType?: string; base64?: string };
    const contentType = clean(input.contentType);
    const base64 = clean(input.base64);
    if (!contentType.startsWith('image/') || !base64 || base64.length > 7_200_000) return error('Invalid image or file exceeds 5 MB', 400);
    if (!/^[A-Za-z0-9+/=]+$/.test(base64)) return error('Invalid image data', 400);
    const ext = contentType === 'image/jpeg' ? 'jpg' : contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : contentType === 'image/gif' ? 'gif' : '';
    if (!ext) return error('Use a JPG, PNG, WEBP, or GIF image', 400);
    const path = 'product-images/' + crypto.randomUUID() + '.' + ext;
    try {
      const [ok] = await storage.write([{ path, content: base64, contentType }]);
      if (!ok) return error('Photo upload failed', 500);
      return json({ path });
    } catch { return error('Photo upload failed', 500); }
  }],
  'POST /api/admin/products': [requireAuth(), requireAdminEmailAllowlist(ADMIN_EMAILS), async ({ body }) => {
    const input = normalise((body || {}) as ProductInput);
    if (!input.name || !input.category) return error('Product name and category are required', 400);
    try {
      const [id] = await db.add(TABLE, [{ ...input, createdAt: new Date().toISOString() }]);
      if (!id) return error('Product could not be created', 500);
      return json({ id, ...input }, 201);
    } catch { return error('Product could not be created', 500); }
  }],
  'PUT /api/admin/products/:id': [requireAuth(), requireAdminEmailAllowlist(ADMIN_EMAILS), async ({ params, body }) => {
    const input = normalise((body || {}) as ProductInput);
    if (!input.name || !input.category) return error('Product name and category are required', 400);
    try {
      const [old] = await db.get<Record<string, unknown>>(TABLE, [params.id], { consistent: true });
      if (!old) return error('Product not found', 404);
      const [ok] = await db.update(TABLE, [{ id: params.id, record: { ...input, createdAt: old.createdAt, updatedAt: new Date().toISOString() } }]);
      if (!ok) return error('Product could not be updated', 500);
      const removed = validImages(old.images).filter((path) => !input.images.includes(path));
      if (removed.length) await storage.delete(removed);
      return json({ id: params.id, ...input });
    } catch { return error('Product could not be updated', 500); }
  }],
  'DELETE /api/admin/products/:id': [requireAuth(), requireAdminEmailAllowlist(ADMIN_EMAILS), async ({ params }) => {
    try {
      const [old] = await db.get<Record<string, unknown>>(TABLE, [params.id], { consistent: true });
      if (!old) return error('Product not found', 404);
      const [ok] = await db.delete(TABLE, [params.id]);
      if (!ok) return error('Product could not be deleted', 500);
      const paths = validImages(old.images);
      if (paths.length) await storage.delete(paths);
      return json({ deleted: true });
    } catch { return error('Product could not be deleted', 500); }
  }],
});