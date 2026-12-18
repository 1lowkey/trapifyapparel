import { ArrowUpRight, Instagram, Mail, Menu, Phone, X, ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Package, LogOut, Upload, ShieldCheck, ShoppingBag, Minus } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://hxtscjaoehfqcsdpvsee.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_xWBbEWN33oYao2tWJj6R6w_2NG_Q3Dx';
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const ADMIN_EMAIL = 'trapifyapparel@gmail.com';
const getRecoveryRedirectUrl = () => window.location.origin + '/admin-login?recovery=1';

const cleanApiPath = (url: string) => url.startsWith('/api') ? url.slice(4) : url;
const request = async (path: string, method = 'GET', body?: Record<string, unknown>) => {
  const { data: { session } } = await supabase.auth.getSession();
  const headers: Record<string, string> = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    'Content-Type': 'application/json',
  };
  if (session?.access_token) headers.Authorization = 'Bearer ' + session.access_token;
  const response = await fetch(SUPABASE_URL + '/functions/v1/trapify-api' + path, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'The request could not be completed.') as Error & { response?: { data?: unknown } };
    error.response = { data };
    throw error;
  }
  return { data };
};
const api = {
  get: (url: string) => request(cleanApiPath(url)),
  post: (url: string, body: Record<string, unknown> = {}) => request(cleanApiPath(url), 'POST', body),
};
const adminApi = {
  get: (url: string) => api.post(cleanApiPath(url) + '/list'),
  post: (url: string, body: Record<string, unknown> = {}) => request(cleanApiPath(url), 'POST', body),
  put: (url: string, body: Record<string, unknown> = {}) => request(cleanApiPath(url), 'PUT', body),
  delete: (url: string) => request(cleanApiPath(url), 'DELETE'),
};

type Product = { id: string; name: string; description: string; category: string; sizes: string[]; colours: string[]; stockStatus: 'In stock' | 'Out of stock'; images: string[]; imageUrls?: string[]; price: number };
const normalizeAdminProduct = (value: Record<string, any>): Product => {
  const images = Array.isArray(value.images) ? value.images.filter((item: unknown): item is string => typeof item === 'string') : [];
  const imageUrls = Array.isArray(value.imageUrls) ? value.imageUrls.filter((item: unknown): item is string => typeof item === 'string') : images;
  return {
    id: String(value.id || ''),
    name: String(value.name || ''),
    description: String(value.description || ''),
    category: String(value.category || ''),
    sizes: Array.isArray(value.sizes) ? value.sizes : [],
    colours: Array.isArray(value.colours) ? value.colours : [],
    stockStatus: value.stockStatus || value.stock_status || 'In stock',
    images: images.length ? images : imageUrls,
    imageUrls,
    price: Number(value.price || 0),
  };
};
type GalleryPhoto = { id?: string; src: string; title: string; category: string; image?: string; imageUrl?: string; sortOrder?: number };
type CartItem = { key: string; productId: string; name: string; price: number; size: string; colour: string; image: string; quantity: number; sizes?: string[]; colours?: string[] };
type StoreOrder = {
  id: string;
  orderReference: string;
  paymentReference?: string;
  customer: { name: string; phone: string; email?: string };
  delivery: { region: string; city: string; address: string; instructions?: string };
  items: Array<{ name: string; size: string; colour: string; quantity: number; unitPrice: number; lineTotal: number }>;
  subtotal: number;
  paymentStatus: string;
  orderStatus: string;
  createdAt: string;
};

const instagram = 'https://www.instagram.com/trapify_apparel?mdxt=MXhlNWVnZmlhc3d3NQ==';
const tiktok = 'https://www.tiktok.com/@trapify.apparel?_r=1&_t=ZS-9AiYZzMiBRn';
const whatsapp = 'https://wa.me/233540912850';
const STANDARD_SIZES = ['S', 'M', 'L', 'XL', 'XXL', '3XL'];
const STANDARD_SIZE_LABELS: Record<string, string> = { S: 'Small', M: 'Medium', L: 'Large', XL: 'Extra Large', XXL: 'Extra Extra Large', '3XL': 'Extra Extra Extra Large (3XL)' };
const ORDER_STATUS_OPTIONS = ['Received', 'Processing', 'On the way', 'Delivered'];
const ORDER_STATUS_MESSAGES: Record<string, string> = { Received: 'Your order has been placed and received by Trapify.', Processing: 'Your order is being prepared.', 'On the way': 'Your order has been dispatched and is on its way to you.', Delivered: 'Your order has been delivered. Thank you for shopping with Trapify.' };

// ---- SEO ----
const SITE_URL = 'https://www.trapifyapparel.com';
const DEFAULT_TITLE = 'Trapify Apparel | Streetwear Brand in Ghana – Tees, Tanks & Caps';
const DEFAULT_DESCRIPTION = 'Trapify Apparel is a Ghanaian streetwear brand. Shop Trap SZN graphic tees, tank tops, ladies tops and caps online, pay securely in cedis with Paystack, and get delivery anywhere in Ghana.';
type PageSeo = { title: string; description: string; path: string; index: boolean };
const PAGE_SEO: Record<string, PageSeo> = {
  '': { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, path: '/', index: true },
  '/order-status': { title: 'Track Your Order | Trapify Apparel', description: 'Check the status of your Trapify Apparel order with your phone number or TRP- order reference: Received, Processing, On the way or Delivered.', path: '/order-status', index: true },
  '/checkout': { title: 'Checkout | Trapify Apparel', description: 'Secure Trapify Apparel checkout. Pay in Ghana cedis with Paystack.', path: '/checkout', index: false },
  '/admin-login': { title: 'Admin | Trapify Apparel', description: 'Private store management.', path: '/admin-login', index: false },
};
const NOT_FOUND_SEO: PageSeo = { title: 'Page not found | Trapify Apparel', description: DEFAULT_DESCRIPTION, path: '/', index: false };
const setHeadTag = (selector: string, create: () => HTMLElement, attr: string, value: string) => {
  let el = document.head.querySelector(selector) as HTMLElement | null;
  if (!el) { el = create(); document.head.appendChild(el); }
  el.setAttribute(attr, value);
};
const metaByName = (name: string, content: string) => setHeadTag(`meta[name="${name}"]`, () => Object.assign(document.createElement('meta'), { name }), 'content', content);
const metaByProperty = (property: string, content: string) => setHeadTag(`meta[property="${property}"]`, () => { const m = document.createElement('meta'); m.setAttribute('property', property); return m; }, 'content', content);
const applyPageSeo = (pathname: string) => {
  const seo = PAGE_SEO[pathname.replace(/\/+$/, '')] ?? NOT_FOUND_SEO;
  const url = SITE_URL + seo.path;
  document.title = seo.title;
  metaByName('description', seo.description);
  metaByName('robots', seo.index ? 'index, follow, max-image-preview:large' : 'noindex, nofollow');
  setHeadTag('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' }), 'href', url);
  metaByProperty('og:url', url);
  metaByProperty('og:title', seo.title);
  metaByProperty('og:description', seo.description);
  metaByName('twitter:title', seo.title);
  metaByName('twitter:description', seo.description);
};
const absoluteUrl = (src: string) => /^https?:\/\//.test(src) ? src : SITE_URL + (src.startsWith('/') ? src : '/' + src);
const setProductsJsonLd = (items: Product[]) => {
  const id = 'trapify-products-jsonld';
  document.getElementById(id)?.remove();
  if (!items.length) return;
  const script = document.createElement('script');
  script.type = 'application/ld+json';
  script.id = id;
  script.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Trapify Apparel collection',
    itemListElement: items.map((p, index) => {
      const images = (p.imageUrls?.length ? p.imageUrls : p.images || []).map(absoluteUrl);
      return {
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'Product',
          name: p.name,
          sku: p.id,
          ...(p.description ? { description: p.description } : {}),
          ...(p.category ? { category: p.category } : {}),
          ...(images.length ? { image: images } : {}),
          brand: { '@type': 'Brand', name: 'Trapify Apparel' },
          offers: {
            '@type': 'Offer',
            url: SITE_URL + '/#products',
            priceCurrency: 'GHS',
            price: Number(p.price || 0).toFixed(2),
            availability: p.stockStatus === 'In stock' ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            itemCondition: 'https://schema.org/NewCondition',
            seller: { '@id': SITE_URL + '/#organization' },
          },
        },
      };
    }),
  });
  document.head.appendChild(script);
};
// Keep these answers in step with the FAQPage JSON-LD in index.html.
const FAQS: Array<{ q: string; a: string }> = [
  { q: 'What does Trapify Apparel sell?', a: 'Trapify Apparel is a Ghanaian streetwear brand. The collection includes Trap SZN graphic tees, SZN tank tops, ladies basic tops and Trapify caps.' },
  { q: 'Do you deliver across Ghana?', a: 'Yes. Trapify delivers to all 16 regions of Ghana. Enter your region, town and delivery address at checkout. The delivery fee is confirmed separately after you order.' },
  { q: 'How do I pay for my order?', a: 'Pay securely online through Paystack at checkout. All prices and payments are in Ghana cedis (GH₵).' },
  { q: 'What sizes are available?', a: 'Tops come in Small, Medium, Large, XL, XXL and 3XL. You choose your size and colour at checkout.' },
  { q: 'How do I track my order?', a: 'Visit the Order Status page at trapifyapparel.com/order-status and enter your checkout phone number or your order reference (it starts with TRP-). You will see whether your order is Received, Processing, On the way or Delivered.' },
  { q: 'How can I contact Trapify Apparel?', a: 'Call or WhatsApp 054 091 2850 (+233 54 091 2850), email trapifyapparel@gmail.com, or message @trapify_apparel on Instagram or @trapify.apparel on TikTok.' },
];

function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const lookbookVideoRef = useRef<HTMLVideoElement | null>(null);
  const paymentReturnHandled = useRef(false);
  const [lookbookSoundOn, setLookbookSoundOn] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutPage, setCheckoutPage] = useState(window.location.pathname.replace(/\/+$/, '') === '/checkout');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [paymentVerifying, setPaymentVerifying] = useState(false);
  const [checkoutResult, setCheckoutResult] = useState<{ orderReference: string; paymentReference: string; subtotal: number; orderStatus: string; paymentStatus: string } | null>(null);
  const [notificationMessage, setNotificationMessage] = useState('');
  const [orderLookupPhone, setOrderLookupPhone] = useState('');
  const [orderLookupReference, setOrderLookupReference] = useState('');
  const [orderLookupBusy, setOrderLookupBusy] = useState(false);
  const [orderLookupError, setOrderLookupError] = useState('');
  const [orderLookupResult, setOrderLookupResult] = useState<StoreOrder[]>([]);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [orderStatusDrafts, setOrderStatusDrafts] = useState<Record<string, string>>({});
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try { return JSON.parse(localStorage.getItem('trapify-cart-v1') || '[]') as CartItem[]; } catch { return []; }
  });
  const [activePhoto, setActivePhoto] = useState<{ src: string; title: string; index: number; category: string } | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhoto[]>([]);
  const [galleryFile, setGalleryFile] = useState<File | null>(null);
  const [gallerySaving, setGallerySaving] = useState(false);
  const [productPhotoIndex, setProductPhotoIndex] = useState<Record<string, number>>({});
  const [productLightbox, setProductLightbox] = useState<{ productId: string; index: number } | null>(null);
  const productTouchStart = useRef<Record<string, number>>({});
  const productLightboxTouchStart = useRef<number | null>(null);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [adminMode, setAdminMode] = useState(window.location.pathname.replace(/\/+$/, '') === '/admin-login');
  const [adminSession, setAdminSession] = useState('');
  const [username, setUsername] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState('');
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({ name: '', description: '', category: 'TRAPIFY TRAP SZN TEES', sizes: '', colours: '', stockStatus: 'In stock' as Product['stockStatus'], images: [] as string[], price: '' });
  const loadGallery = async (admin = false) => {
    try {
      const result = admin ? await adminApi.get('/api/admin/gallery') : await api.get('/api/gallery');
      const items = (result.data.photos || []) as Array<Record<string, any>>;
      const normalized = items.map((p) => {
        const imageUrl = [p.imageUrl, p.image_url, p.image, p.mediaUrl, p.media_url, p.url, p.src]
          .find((value) => typeof value === 'string' && value.trim().length > 0) || '';
        return {
          id: p.id ? String(p.id) : undefined,
          src: imageUrl,
          image: imageUrl,
          imageUrl,
          title: String(p.title || p.caption || 'Trapify Apparel Gallery'),
          category: 'TRAPIFY APPAREL GALLERY',
          sortOrder: Number(p.sortOrder ?? p.sort_order ?? p.position ?? 0),
        } as GalleryPhoto;
      });
      setGalleryPhotos(normalized.length ? normalized : admin ? [] : [
        { src: '/resources/trapify-gallery-1.jpeg', title: 'Trapify Apparel Gallery 1 — Front & Back Tee', category: 'TRAPIFY APPAREL GALLERY' },
        { src: '/resources/trapify-gallery-2.jpeg', title: 'Trapify Apparel Gallery 2 — Black Tee Outdoors', category: 'TRAPIFY APPAREL GALLERY' },
        { src: '/resources/trapify-gallery-3.jpeg', title: 'Trapify Apparel Gallery 3 — Tee Collection Display', category: 'TRAPIFY APPAREL GALLERY' },
        { src: '/resources/trapify-cap-1.jpg', title: 'Trapify Apparel Gallery 4 — Trapify Cap', category: 'TRAPIFY APPAREL GALLERY' },
      ]);
    } catch { setNotice('The gallery could not load right now.'); }
  };
  const allPhotos = galleryPhotos;
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const closeMenu = () => setMenuOpen(false);
  const addToCart = (product: Product) => {
    if (product.stockStatus !== 'In stock') return;
    const key = [product.id, 'pending', Date.now()].join('::');
    setCart((items) => [...items, { key, productId: product.id, name: product.name, price: Number(product.price || 0), size: '', colour: '', image: product.imageUrls?.[0] || '/resources/trapify-logo.png', quantity: 1, sizes: STANDARD_SIZES, colours: product.colours || [] }]);
    setNotice('');
    setCartOpen(false);
    window.history.pushState({}, '', '/checkout');
    setCheckoutPage(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const changeCartQuantity = (key: string, amount: number) => setCart((items) => items.map((item) => item.key === key ? { ...item, quantity: Math.max(1, item.quantity + amount) } : item));
  const removeCartItem = (key: string) => setCart((items) => items.filter((item) => item.key !== key));
  const loadOrders = async () => {
    try {
      const result = await adminApi.get('/api/admin/orders');
      const rows = (result.data.orders || []) as Array<Record<string, any>>;
      setOrders(rows.map((row) => ({
        id: String(row.id || ''),
        orderReference: String(row.order_reference || row.orderReference || ''),
        paymentReference: String(row.payment_reference || row.paystack_reference || row.paymentReference || ''),
        customer: row.customer || {
          name: String(row.customer_name || ''),
          phone: String(row.phone || ''),
          email: String(row.email || ''),
        },
        delivery: row.delivery || {
          region: '',
          city: '',
          address: String(row.delivery_address || ''),
          instructions: '',
        },
        items: Array.isArray(row.items) ? row.items : [],
        subtotal: Number(row.subtotal ?? row.total ?? 0),
        paymentStatus: String(row.payment_status || row.paymentStatus || ''),
        orderStatus: String(row.order_status || row.status || 'Received'),
        createdAt: String(row.created_at || row.createdAt || ''),
      })));
    } catch {
      setNotice('Customer orders could not be loaded. Please try again.');
    }
  };
  const updateOrderStatus = async (order: StoreOrder) => {
    const orderStatus = orderStatusDrafts[order.id] || order.orderStatus || 'Received';
    if (!ORDER_STATUS_OPTIONS.includes(orderStatus) || orderStatus === order.orderStatus) return;
    setUpdatingOrderId(order.id);
    setNotice('');
    try {
      const result = await adminApi.put('/api/admin/orders/' + encodeURIComponent(order.id) + '/status', { orderStatus });
      setOrders((current) => current.map((item) => item.id === order.id ? { ...item, orderStatus: result.data.orderStatus || orderStatus } : item));
      setOrderStatusDrafts((current) => ({ ...current, [order.id]: result.data.orderStatus || orderStatus }));
      setNotice('Order ' + order.orderReference + ' updated to ' + orderStatus + '. The customer can now see this status using their order reference and phone number.');
    } catch (e) {
      const message = (e as { response?: { data?: { error?: string } } }).response?.data?.error;
      setNotice(message || 'The order status could not be updated. Please try again.');
    } finally { setUpdatingOrderId(null); }
  };
  const deleteOrder = async (order: StoreOrder) => {
    if (!window.confirm('Delete order ' + order.orderReference + ' for ' + order.customer.name + '? This cannot be undone.')) return;
    setDeletingOrderId(order.id);
    setNotice('');
    try {
      await adminApi.delete('/api/admin/orders/' + encodeURIComponent(order.id));
      setOrders((current) => current.filter((item) => item.id !== order.id));
      setExpandedOrderId((current) => current === order.id ? null : current);
      setNotice('Order ' + order.orderReference + ' deleted.');
    } catch (e) {
      const message = (e as { response?: { data?: { error?: string } } }).response?.data?.error;
      setNotice(message || 'The order could not be deleted. Please try again.');
    } finally {
      setDeletingOrderId(null);
    }
  };
  const lookupCustomerOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (orderLookupBusy) return;
    setOrderLookupBusy(true);
    setOrderLookupError('');
    setOrderLookupResult([]);
    try {
      const result = await api.post('/api/orders/lookup', {
        phone: orderLookupPhone.trim(),
        orderReference: orderLookupReference.trim().toUpperCase(),
      });
      setOrderLookupResult((result.data.orders || []) as StoreOrder[]);
    } catch (e) {
      const message = (e as { response?: { data?: { error?: string } } }).response?.data?.error;
      setOrderLookupError(message || 'We could not find a matching order. Check your details and try again.');
    } finally {
      setOrderLookupBusy(false);
    }
  };
  const submitCheckout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!cart.length || checkoutBusy) return;
    const form = new FormData(event.currentTarget);
    const orderItems = cart.map((item) => ({ ...item, size: String(form.get('size-' + item.key) || item.size || '').trim(), colour: String(form.get('colour-' + item.key) || '').trim() }));
    const customer = {
      name: String(form.get('customerName') || '').trim(),
      phone: String(form.get('phone') || '').trim(),
      email: String(form.get('email') || '').trim(),
    };
    const delivery = {
      region: String(form.get('region') || '').trim(),
      city: String(form.get('city') || '').trim(),
      address: String(form.get('address') || '').trim(),
      instructions: String(form.get('instructions') || '').trim(),
    };
    setCheckoutBusy(true);
    try {
      const result = await api.post('/api/orders', {
        customer,
        delivery,
        items: orderItems.map((item) => ({
          productId: item.productId,
          size: item.size,
          colour: item.colour,
          quantity: item.quantity,
        })),
      });
      const payment = await api.post('/api/payments/paystack/initialize', { checkoutSessionId: result.data.checkoutSessionId });
      setNotificationMessage('Your cart is saved. Complete payment securely to place your order.');
      window.location.assign(payment.data.authorizationUrl);
    } catch (e) {
      const message = (e as { response?: { data?: { error?: string } } }).response?.data?.error;
      setNotice(message || 'Your order could not be submitted. Your cart is still saved; please try again.');
    } finally {
      setCheckoutBusy(false);
    }
  };
  const refreshProducts = async () => {
    try { const result = await api.get('/api/products'); setProducts(result.data.products || []); }
    catch { setNotice('The catalogue could not load right now. Please refresh to try again.'); }
    finally { setCatalogueLoading(false); }
  };

  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get('reference');
    if (reference && !paymentReturnHandled.current) {
      paymentReturnHandled.current = true;
      setPaymentVerifying(true);
      api.post('/api/payments/paystack/verify', { reference })
        .then(({ data }) => {
          if (!data.verified) throw new Error('Paystack has not confirmed this payment. Please try again or contact Trapify.');
          const order = data.order || data;
          const orderReference = String(order.order_reference || order.orderReference || data.orderReference || '');
          const paymentReference = String(order.payment_reference || order.paystack_reference || order.paymentReference || data.paymentReference || reference);
          const notificationSent = data.emailNotification?.sent === true;
          setCheckoutResult({
            orderReference,
            paymentReference,
            subtotal: Number(order.subtotal ?? data.subtotal ?? 0),
            orderStatus: String(order.order_status || order.orderStatus || data.orderStatus || 'Received'),
            paymentStatus: String(order.payment_status || order.paymentStatus || 'Paid'),
          });
          setCart([]);
          setNotificationMessage(notificationSent
            ? 'Payment confirmed. Trapify has been notified of your paid order.'
            : 'Payment confirmed. Your order is saved, but the email notification could not be sent.');
          window.history.replaceState({}, '', '/checkout');
        })
        .catch((e) => {
          const message = (e as { response?: { data?: { error?: string } } }).response?.data?.error;
          setNotice(message || (e instanceof Error ? e.message : 'Payment verification failed. Please contact Trapify.'));
          window.history.replaceState({}, '', '/checkout');
        })
        .finally(() => setPaymentVerifying(false));
    }
    try { localStorage.setItem('trapify-cart-v1', JSON.stringify(cart)); } catch { /* Cart remains usable for this visit if storage is unavailable. */ }
  }, [cart]);
  useEffect(() => {
    void refreshProducts();
    void loadGallery(false);
    const onPathChange = () => { const path = window.location.pathname.replace(/\/+$/, ''); setAdminMode(path === '/admin-login'); setCheckoutPage(path === '/checkout'); };
    window.addEventListener('popstate', onPathChange);
    return () => window.removeEventListener('popstate', onPathChange);
  }, []);
  useEffect(() => {
    applyPageSeo(window.location.pathname);
  }, [checkoutPage, adminMode]);
  useEffect(() => {
    const onHome = !adminMode && !checkoutPage && window.location.pathname.replace(/\/+$/, '') === '';
    setProductsJsonLd(onHome ? products : []);
  }, [products, adminMode, checkoutPage]);
  useEffect(() => {
    const video = lookbookVideoRef.current;
    if (!video || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
        void video.play().catch(() => undefined);
      } else {
        video.pause();
        setLookbookSoundOn(false);
      }
    }, { threshold: [0, 0.35, 0.6] });
    observer.observe(video);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user;
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryMode(true);
        setAdminSession('');
        setNotice('Choose a new password for your Trapify admin account.');
        return;
      }
      if (user?.email?.toLowerCase() === ADMIN_EMAIL && user.email_confirmed_at) setAdminSession(user.email);
      else setAdminSession('');
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!adminMode || !adminSession) return;
    setAdminLoading(true);
    Promise.all([adminApi.get('/api/admin/products'), loadGallery(true), loadOrders()]).then(([r]) => setProducts((r.data.products || []).map(normalizeAdminProduct))).catch(() => setNotice('Could not load admin data. Please sign in again.')).finally(() => setAdminLoading(false));
  }, [adminMode, adminSession]);
  const openPhoto = (photo: typeof allPhotos[number]) => setActivePhoto({ ...photo, index: allPhotos.findIndex((item) => item.src === photo.src) });
  const selectedLightboxProduct = productLightbox ? products.find((product) => product.id === productLightbox.productId) : null;
  const productLightboxPhotos = selectedLightboxProduct?.imageUrls || [];
  const moveProductLightbox = (step: number) => setProductLightbox((current) => {
    if (!current) return null;
    const product = products.find((item) => item.id === current.productId);
    const count = product?.imageUrls?.length || 0;
    return count ? { ...current, index: (current.index + step + count) % count } : null;
  });
  const uploadGalleryFile = async (file: File) => {
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) throw new Error('Choose an image no larger than 5 MB.');
    const base64 = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1] || ''); reader.onerror = () => reject(new Error('Could not read photo.')); reader.readAsDataURL(file); });
    const uploaded = await adminApi.post('/api/admin/uploads', { filename: file.name, contentType: file.type, base64, bucket: 'gallery-media' });
    return uploaded.data.url as string;
  };
  const saveGallerySlot = async () => {
    if (!galleryFile) { setNotice('Choose a photo first.'); return; }
    setGallerySaving(true); setNotice('');
    try { const image = await uploadGalleryFile(galleryFile); const uploadedName = galleryFile.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim(); const title = uploadedName || 'New gallery photo'; await adminApi.post('/api/admin/gallery', { title, image, sortOrder: galleryPhotos.length }); setGalleryFile(null); const fileInput = document.getElementById('gallery-photo-upload') as HTMLInputElement | null; if (fileInput) fileInput.value = ''; await loadGallery(true); await loadGallery(false); setNotice('Gallery photo added and named from the uploaded file.'); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Could not add gallery slot.'); } finally { setGallerySaving(false); }
  };
  const replaceGalleryPhoto = async (photo: GalleryPhoto, file: File | null) => {
    if (!photo.id || !file) return; setGallerySaving(true); setNotice('');
    try { const image = await uploadGalleryFile(file); await adminApi.put('/api/admin/gallery/' + encodeURIComponent(photo.id), { title: photo.title, image }); await loadGallery(true); await loadGallery(false); setNotice('Gallery photo replaced and published.'); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Could not replace gallery photo.'); } finally { setGallerySaving(false); }
  };
  const deleteGallerySlot = async (photo: GalleryPhoto) => {
    if (!photo.id || !window.confirm('Delete gallery slot "' + photo.title + '"? This cannot be undone.')) return;
    setGallerySaving(true); try { await adminApi.delete('/api/admin/gallery/' + encodeURIComponent(photo.id)); await loadGallery(true); await loadGallery(false); setNotice('Gallery slot deleted.'); } catch { setNotice('Could not delete gallery slot.'); } finally { setGallerySaving(false); }
  };
  const changePhoto = (step: number) => setActivePhoto((current) => current ? { ...allPhotos[(current.index + step + allPhotos.length) % allPhotos.length], index: (current.index + step + allPhotos.length) % allPhotos.length } : null);
  const signIn = async (event: FormEvent) => {
    event.preventDefault(); setAuthLoading(true); setNotice('');
    try {
      const email = username.trim().toLowerCase();
      if (email !== ADMIN_EMAIL) throw new Error('Use trapifyapparel@gmail.com for the Trapify admin account.');
      if (!password) throw new Error('Enter your password to continue.');
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.user?.email?.toLowerCase() !== ADMIN_EMAIL || !data.user.email_confirmed_at) {
        await supabase.auth.signOut();
        throw new Error('This account is not authorised or its email is not verified.');
      }
      setPassword('');
      setAdminSession(data.user.email);
      setNotice('You are signed in to Trapify Apparel.');
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not sign in. Please try again.';
      setNotice(message.toLowerCase().includes('invalid login credentials')
        ? 'The email or password is incorrect. Check your details or use Forgot password.'
        : message);
    } finally { setAuthLoading(false); }
  };
  const resetPassword = async () => {
    setAuthLoading(true); setNotice('');
    try {
      const email = username.trim().toLowerCase();
      if (email !== ADMIN_EMAIL) throw new Error('Use trapifyapparel@gmail.com for the Trapify admin account.');
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: getRecoveryRedirectUrl() });
      if (error) throw error;
      setNotice('A secure password reset link has been sent to trapifyapparel@gmail.com.');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not send the password reset email.');
    } finally { setAuthLoading(false); }
  };
  const updateAdminPassword = async (event: FormEvent) => {
    event.preventDefault();
    setNotice('');
    if (newPassword.length < 8) { setNotice('Choose a password with at least 8 characters.'); return; }
    if (newPassword !== confirmNewPassword) { setNotice('The new passwords do not match.'); return; }
    setAuthLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      await supabase.auth.signOut();
      setRecoveryMode(false);
      setNewPassword('');
      setConfirmNewPassword('');
      setPassword('');
      setAdminSession('');
      window.history.replaceState({}, '', '/admin-login');
      setNotice('Your admin password has been updated. Sign in with your new password.');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not update your password. Please reopen the reset link and try again.');
    } finally { setAuthLoading(false); }
  };
  const signOut = async () => {
    try { await supabase.auth.signOut(); } catch { /* The session will expire safely. */ }
    setAdminSession('');
    setNotice('You have signed out.');
  };
  const startNew = () => { setEditing(null); setDraft({ name: '', description: '', category: 'TRAPIFY TRAP SZN TEES', sizes: '', colours: '', stockStatus: 'In stock', images: [], price: '' }); setFormOpen(true); };
  const startEdit = (p: Product) => { setEditing(p); setDraft({ name: p.name, description: p.description, category: p.category, sizes: p.sizes.join(', '), colours: p.colours.join(', '), stockStatus: p.stockStatus, images: p.images || [], price: String(p.price ?? 0) }); setFormOpen(true); };
  const uploadPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true); setNotice('');
    try {
      const additions: string[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) throw new Error('Please select image files only.');
        if (file.size > 5 * 1024 * 1024) throw new Error('Each photo must be 5 MB or less.');
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1] || ''); reader.onerror = () => reject(new Error('Could not read a photo.'));
          reader.readAsDataURL(file);
        });
        const response = await adminApi.post('/api/admin/uploads', { filename: file.name, contentType: file.type, base64 });
        additions.push(response.data.url);
      }
      setDraft((d) => ({ ...d, images: [...d.images, ...additions] }));
      setNotice(`${additions.length} photo(s) uploaded.`);
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Photo upload failed.'); }
    finally { setBusy(false); }
  };
  const saveProduct = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.name.trim() || !draft.category.trim()) { setNotice('Product name and category are required.'); return; }
    setBusy(true); setNotice('');
    const payload = { name: draft.name.trim(), description: draft.description.trim(), category: draft.category.trim(), sizes: draft.sizes.split(',').map((x) => x.trim()).filter(Boolean), colours: draft.colours.split(',').map((x) => x.trim()).filter(Boolean), stockStatus: draft.stockStatus, images: draft.images, price: Number(draft.price || 0) };
    try {
      if (editing) await adminApi.put(`/api/admin/products/${encodeURIComponent(editing.id)}`, payload);
      else await adminApi.post('/api/admin/products', payload);
      setNotice(editing ? 'Product updated.' : 'Product created.');
      setFormOpen(false); await refreshProducts();
      const updated = await adminApi.get('/api/admin/products'); setProducts((updated.data.products || []).map(normalizeAdminProduct));
    } catch { setNotice('Could not save the product. Please check your sign-in and try again.'); }
    finally { setBusy(false); }
  };
  const deleteProduct = async (p: Product) => {
    if (!window.confirm(`Delete “${p.name}”? This cannot be undone.`)) return;
    setBusy(true); setNotice('');
    try { await adminApi.delete(`/api/admin/products/${encodeURIComponent(p.id)}`); setProducts((items) => items.filter((item) => item.id !== p.id)); setNotice('Product deleted.'); }
    catch { setNotice('Product could not be deleted. Please try again.'); }
    finally { setBusy(false); }
  };

  if (checkoutPage) return <main className="site-shell checkout-page-shell"><header className="topbar checkout-page-topbar"><a className="brand" href="/" aria-label="Trapify Apparel home"><img src="/resources/trapify-logo.png" alt="Trapify Apparel logo" /><span className="brand-wordmark"><strong>TRAPIFY</strong><b>APPAREL</b></span></a><a className="admin-back" href="/">← Back to store</a></header><section className="checkout-page"><div className="checkout-page-heading"><p className="eyebrow"><span /> TRAPIFY / SECURE ORDER</p><h1>YOUR<br /><em>ORDER.</em></h1><p>Choose your fit and delivery details below, then pay securely through Paystack Live Mode.</p></div>{paymentVerifying ? <section className="checkout-page-success"><p className="category-kicker">TRAPIFY / PAYMENT CHECK</p><h2>Verifying payment…</h2><p>Please wait while we confirm your Paystack transaction securely.</p></section> : checkoutResult ? <section className="checkout-page-success"><span className="checkout-success-mark">✓</span><p className="category-kicker">THANK YOU FOR SHOPPING TRAPIFY</p><h2>Payment confirmed.</h2><p>Your Paystack Live Mode payment has been verified and your order is saved.</p><p className="checkout-notification-status">{notificationMessage}</p><div className="checkout-reference"><small>ORDER REFERENCE</small><strong>{checkoutResult.orderReference}</strong></div><div className="checkout-reference"><small>PAYSTACK PAYMENT REFERENCE</small><strong>{checkoutResult.paymentReference}</strong></div><div className="checkout-order-summary"><div><span>Order subtotal</span><strong>GH₵ {checkoutResult.subtotal.toFixed(2)}</strong></div><small>Payment status: {checkoutResult.paymentStatus}. Your payment was processed securely through Paystack Live Mode.</small></div><button className="add-cart-button" type="button" onClick={() => { window.history.pushState({}, '', '/'); setCheckoutPage(false); setCheckoutResult(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Continue shopping</button></section> : cart.length ? <form className="checkout-page-form" onSubmit={submitCheckout}><section className="checkout-page-items"><div className="checkout-page-section-heading"><span>01 / YOUR ITEMS</span><strong>{cartCount} item(s)</strong></div>{cart.map((item) => { const sizes = STANDARD_SIZES; const currentProduct = products.find((product) => product.id === item.productId); const colours = currentProduct ? currentProduct.colours : (item.colours || []); return <article className="checkout-page-item" key={item.key}><img src={item.image} alt={item.name} /><div className="checkout-page-item-details"><h3>{item.name}</h3><strong>GH₵ {(item.price * item.quantity).toFixed(2)}</strong><div className="checkout-page-variants">{sizes.length > 0 && <label>Size<select name={'size-' + item.key} value={item.size} required onChange={(event) => setCart((items) => items.map((entry) => entry.key === item.key ? { ...entry, size: event.target.value } : entry))}><option value="">Choose size</option>{sizes.map((size) => <option key={size} value={size}>{STANDARD_SIZE_LABELS[size] || size}</option>)}</select></label>}{colours.length > 0 && <label>Colour<select name={'colour-' + item.key} value={item.colour} required onChange={(event) => setCart((items) => items.map((entry) => entry.key === item.key ? { ...entry, colour: event.target.value } : entry))}><option value="">Choose colour</option>{colours.map((colour) => <option key={colour} value={colour}>{colour}</option>)}</select></label>}</div><div className="cart-quantity"><button type="button" onClick={() => changeCartQuantity(item.key, -1)} aria-label={'Decrease ' + item.name + ' quantity'}><Minus size={13} /></button><span>{item.quantity}</span><button type="button" onClick={() => changeCartQuantity(item.key, 1)} aria-label={'Increase ' + item.name + ' quantity'}><Plus size={13} /></button><button type="button" className="cart-remove" onClick={() => removeCartItem(item.key)}>Remove</button></div></div></article>})}<div className="checkout-page-total"><span>Order subtotal</span><strong>GH₵ {cartSubtotal.toFixed(2)}</strong></div></section><section className="checkout-page-customer"><div className="checkout-page-section-heading"><span>02 / CUSTOMER & DELIVERY</span></div><label>Full name<input name="customerName" autoComplete="name" required maxLength={100} placeholder="Your full name" /></label><label>Phone number<input name="phone" type="tel" autoComplete="tel" required maxLength={24} placeholder="+233 ..." /></label><label>Email address <small>Required for Paystack</small><input name="email" type="email" autoComplete="email" required maxLength={160} placeholder="you@example.com" /></label><label>Region<select name="region" required defaultValue=""><option value="" disabled>Select your region</option>{['Ahafo','Ashanti','Bono','Bono East','Central','Eastern','Greater Accra','North East','Northern','Oti','Savannah','Upper East','Upper West','Volta','Western','Western North'].map((region) => <option key={region}>{region}</option>)}</select></label><label>Town / city<input name="city" autoComplete="address-level2" required maxLength={100} placeholder="e.g. Accra" /></label><label>Delivery address<input name="address" autoComplete="street-address" required maxLength={500} placeholder="House number, street, area or landmark" /></label><label>Delivery instructions <small>Optional</small><textarea name="instructions" rows={3} maxLength={500} placeholder="Any directions to help us find you" /></label><div className="checkout-page-total"><span>Total before delivery</span><strong>GH₵ {cartSubtotal.toFixed(2)}</strong></div>{notice && <p className="checkout-payment-error" role="alert">{notice}</p>}<p className="checkout-page-payment-note">Delivery fee will be confirmed separately. Pay securely through Paystack Live Mode. Your payment will be charged in Ghana cedis (GHS).</p><button className="add-cart-button" type="submit" disabled={checkoutBusy}>{checkoutBusy ? 'Preparing secure payment…' : 'Continue to Paystack'}</button></section></form> : <div className="checkout-page-empty"><ShoppingBag size={34} /><h2>Your cart is empty.</h2><p>Choose a product from the collection to start your order.</p><a className="button button-red" href="/#products">Explore products <ArrowUpRight size={16} /></a></div>}</section><footer className="footer"><a className="footer-brand" href="/"><img src="/resources/trapify-logo.png" alt="" /><span className="brand-wordmark"><strong>TRAPIFY</strong><b>APPAREL</b></span></a><span>TRAPIFY / ORDER DESK</span><a href="/">BACK TO STORE</a></footer></main>;

  if (window.location.pathname.replace(/\/+$/, '') === '/order-status') return <main className="site-shell"><header className="topbar order-status-topbar"><a className="brand" href="/" aria-label="Trapify Apparel home"><img src="/resources/trapify-logo.png" alt="Trapify Apparel logo" /><span className="brand-wordmark"><strong>TRAPIFY</strong><b>APPAREL</b></span></a><a className="admin-back" href="/">← Back to website</a></header><section className="order-lookup-section"><div className="order-lookup-inner"><div className="order-lookup-heading"><p className="eyebrow"><span /> TRAPIFY / ORDER DESK</p><h1>CHECK YOUR<br /><em>ORDER STATUS.</em></h1><p>Enter either your checkout phone number or your order reference. You do not need both.</p></div><form className="order-lookup-form" onSubmit={lookupCustomerOrder}><label>Phone number <small>Optional — use this OR the reference below</small><input type="tel" autoComplete="tel" value={orderLookupPhone} onChange={(e) => setOrderLookupPhone(e.target.value)} placeholder="e.g. 024 123 4567" maxLength={24} /></label><label>Order reference <small>Optional — use this OR your phone number</small><input type="text" value={orderLookupReference} onChange={(e) => setOrderLookupReference(e.target.value.toUpperCase())} placeholder="TRP-XXXXXXXX" maxLength={12} /></label><button className="add-cart-button" type="submit" disabled={orderLookupBusy}>{orderLookupBusy ? 'Checking order…' : 'Check order status'}</button>{orderLookupError && <p className="order-lookup-error" role="alert">{orderLookupError}</p>}</form>{orderLookupResult.map((order) => <article className="order-lookup-result" key={order.id}><div className="order-lookup-result-head"><div><small>ORDER REFERENCE</small><strong>{order.orderReference}</strong></div><span>{order.orderStatus}</span></div><div className="order-lookup-meta"><span>Placed {new Date(order.createdAt).toLocaleString()}</span><span>Payment: {order.paymentStatus}</span></div><div className="customer-order-progress"><strong>{order.orderStatus}</strong><p>{ORDER_STATUS_MESSAGES[order.orderStatus] || 'Your order status has been updated by Trapify.'}</p><div className="customer-order-steps">{ORDER_STATUS_OPTIONS.map((status) => <span key={status} className={ORDER_STATUS_OPTIONS.indexOf(order.orderStatus) >= ORDER_STATUS_OPTIONS.indexOf(status) ? 'is-complete' : ''}>{status}</span>)}</div></div><div className="order-lookup-lines">{order.items.map((item, index) => <div key={order.id + '-' + index}><span>{item.name} × {item.quantity}{item.size ? ' · ' + item.size : ''}{item.colour ? ' · ' + item.colour : ''}</span><strong>GH₵ {Number(item.lineTotal || 0).toFixed(2)}</strong></div>)}</div><div className="order-lookup-total"><span>Order total</span><strong>GH₵ {Number(order.subtotal || 0).toFixed(2)}</strong></div><p className="order-lookup-delivery">Delivery destination: {order.delivery.city}, {order.delivery.region}</p></article>)}</div></section><footer className="footer"><a className="footer-brand" href="/"><img src="/resources/trapify-logo.png" alt="" /><span className="brand-wordmark"><strong>TRAPIFY</strong><b>APPAREL</b></span></a><span>ORDER STATUS · CUSTOMER PORTAL</span><a href="/">BACK TO STORE</a></footer></main>;

  if (adminMode) return <main className="admin-shell">
    <header className="admin-top"><a className="brand" href="/" aria-label="Trapify Apparel home"><img src="/resources/trapify-logo.png" alt="Trapify Apparel logo" /><span className="brand-wordmark"><strong>TRAPIFY</strong><b>APPAREL</b></span></a><a className="admin-back" href="/">← Back to website</a></header>
    <section className="admin-panel">
      <p className="eyebrow"><span /> PRIVATE STORE MANAGEMENT</p><h1 className="admin-title">PRODUCT<br /><em>CONTROL.</em></h1>
      {recoveryMode ? <form className="admin-login" onSubmit={updateAdminPassword}><ShieldCheck size={35} /><h2>Set a new password</h2><p>Create a new password for the authorised Trapify admin account.</p><label>New password<input type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required /></label><label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} required /></label><button className="button button-red" type="submit" disabled={authLoading}>{authLoading ? 'Updating password…' : 'Save new password'} <ArrowUpRight size={17} /></button><small>Use at least 8 characters. Your existing admin account and orders will remain unchanged.</small></form>
      : !adminSession ? <form className="admin-login" onSubmit={signIn}><ShieldCheck size={35} /><h2>Admin sign-in</h2><p>Sign in with your authorised Trapify email and password.</p><label>Admin email<input type="email" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required /></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label><button className="button button-red" type="submit" disabled={authLoading}>{authLoading ? 'Signing in…' : 'Sign in'} <ArrowUpRight size={17} /></button><button className="admin-reset-password" type="button" onClick={() => void resetPassword()} disabled={authLoading}>Forgot password? Send a reset link</button><small>Only the authorised Trapify admin account can access store management.</small></form>
      : <><div className="admin-toolbar admin-account-toolbar"><div><span className="admin-section-kicker">TRAPIFY / STORE DESK</span><h2>Store overview</h2><p>Manage your products, customer purchases and gallery from one place.</p></div><div className="admin-account-actions"><button className="admin-reset-password" type="button" onClick={() => void resetPassword()} disabled={authLoading}>Change password</button><button className="admin-logout" onClick={signOut}><LogOut size={16} /> Sign out</button></div></div><nav className="admin-section-nav" aria-label="Private store management sections"><a href="#admin-catalogue"><span>01</span> Product catalogue</a><a href="#admin-orders"><span>02</span> Customer orders</a><a href="#admin-gallery"><span>03</span> Gallery management</a><a href="#admin-add-gallery"><span>04</span> Add new gallery photos</a></nav><section className="admin-catalogue-section" id="admin-catalogue"><div className="admin-toolbar"><div><span className="admin-section-kicker">01 / INVENTORY</span><h2>Product catalogue</h2><p>Add collection slots, upload front/back photos, and set your prices in Ghana cedis (GH₵).</p></div><button className="button button-red" onClick={startNew}><Plus size={17} /> Add product</button></div></section>
      <section className="admin-orders-manager" id="admin-orders"><div className="admin-toolbar"><div><span className="admin-section-kicker">02 / SALES</span><h2>Customer orders</h2><p>Tap an order to view the full customer and delivery details. You can delete mistaken orders from inside.</p></div><button className="admin-reset-password" type="button" onClick={() => void loadOrders()}>Refresh orders</button></div>{orders.length ? <div className="admin-order-list">{orders.map((order) => { const expanded = expandedOrderId === order.id; return <article className={expanded ? 'admin-order-card is-expanded' : 'admin-order-card'} key={order.id}><button className="admin-order-summary" type="button" aria-expanded={expanded} onClick={() => setExpandedOrderId((current) => current === order.id ? null : order.id)}><span className="admin-order-summary-main"><strong>{order.orderReference}</strong><small>{order.customer.name} · {new Date(order.createdAt).toLocaleDateString()}</small></span><span className="admin-order-summary-meta"><b>{order.orderStatus}</b><small>GH₵ {Number(order.subtotal || 0).toFixed(2)}</small></span><span className="admin-order-expand">{expanded ? '−' : '+'}</span></button>{expanded && <div className="admin-order-details"><div className="admin-order-heading"><div><strong>Order details</strong><small>{new Date(order.createdAt).toLocaleString()}</small></div><span>{order.orderStatus} · {order.paymentStatus}</span></div><div className="admin-order-references"><div><small>ORDER REFERENCE</small><strong>{order.orderReference || 'Not available'}</strong></div><div><small>PAYSTACK PAYMENT REFERENCE</small><strong>{order.paymentReference || 'Not available'}</strong></div></div><div className="admin-order-customer"><strong>{order.customer.name}</strong><span>{order.customer.phone}{order.customer.email ? ' · ' + order.customer.email : ''}</span><span>{order.delivery.city}, {order.delivery.region}</span><p>{order.delivery.address}</p>{order.delivery.instructions && <small>Delivery note: {order.delivery.instructions}</small>}</div><div className="admin-order-lines">{order.items.map((item, index) => <div key={order.id + '-' + index}><span>{item.name} × {item.quantity}{item.size ? ' · ' + item.size : ''}{item.colour ? ' · ' + item.colour : ''}</span><strong>GH₵ {Number(item.lineTotal || 0).toFixed(2)}</strong></div>)}</div><div className="admin-order-total"><span>Order subtotal</span><strong>GH₵ {Number(order.subtotal || 0).toFixed(2)}</strong></div><div className="admin-order-status-editor"><label>Update order status<select value={orderStatusDrafts[order.id] || order.orderStatus || 'Received'} onChange={(event) => setOrderStatusDrafts((current) => ({ ...current, [order.id]: event.target.value }))}>{ORDER_STATUS_OPTIONS.map((status) => <option key={status} value={status}>{status}</option>)}</select></label><button className="admin-order-status-save" type="button" onClick={() => void updateOrderStatus(order)} disabled={updatingOrderId === order.id || (orderStatusDrafts[order.id] || order.orderStatus) === order.orderStatus}>{updatingOrderId === order.id ? 'Saving status…' : 'Save status'}</button><small>Customers can see this update on the Order Status page using their phone number and order reference.</small></div><div className="admin-order-actions"><small>Deleting removes this order from the customer order list and lookup.</small><button className="admin-order-delete" type="button" onClick={() => void deleteOrder(order)} disabled={deletingOrderId === order.id}>{deletingOrderId === order.id ? 'Deleting…' : <><Trash2 size={15} /> Delete order</>}</button></div></div>}</article>; })}</div> : <div className="empty-state"><Package size={28} /><h3>No customer orders yet</h3><p>New guest checkouts will appear here after customers submit their delivery details.</p></div>}</section>
      
      <section className="admin-gallery-manager" id="admin-gallery"><div className="admin-toolbar"><div><span className="admin-section-kicker">03 / LOOKBOOK</span><h2>Gallery management</h2><p>Review, replace or remove photos currently displayed in the public Lookbook.</p></div></div></section><section className="admin-add-gallery-section" id="admin-add-gallery"><div className="admin-toolbar"><div><span className="admin-section-kicker">04 / NEW UPLOAD</span><h2>Add new gallery photos</h2><p>Choose an image to publish it to the Trapify Lookbook.</p></div></div><div className="product-form-wrap gallery-form-wrap"><form className="product-form gallery-slot-form" onSubmit={(e) => { e.preventDefault(); void saveGallerySlot(); }}><label className="upload-box"><Upload size={20} /> {galleryFile ? galleryFile.name : 'Choose gallery photo'}<input id="gallery-photo-upload" type="file" accept="image/*" onChange={(e) => setGalleryFile(e.target.files?.[0] || null)} /></label><button className="button button-red" type="submit" disabled={gallerySaving}><Plus size={16} /> {gallerySaving ? 'Saving…' : 'Add gallery photo'}</button></form></div></section><section className="admin-gallery-list-section" aria-label="Current gallery photos"><div className="admin-product-list admin-gallery-list">{galleryPhotos.map((photo) => <article className="admin-product admin-gallery-row" key={photo.id || photo.src}><img src={photo.imageUrl || photo.src} alt="" /><div className="admin-product-info"><strong>New gallery photo</strong><span>{photo.title}</span></div>{photo.id && <label className="admin-icon-action" title="Replace photo" aria-label="Replace photo"><Upload size={16} /><input type="file" accept="image/*" disabled={gallerySaving} onChange={(e) => { const file = e.currentTarget.files?.[0] || null; e.currentTarget.value = ''; void replaceGalleryPhoto(photo, file); }} /></label>}{photo.id && <button className="gallery-delete-button" type="button" aria-label={'Delete ' + photo.title} onClick={() => void deleteGallerySlot(photo)} disabled={gallerySaving}><Trash2 size={15} /></button>}</article>)}{!galleryPhotos.length && <div className="empty-state"><Package size={30} /><h3>No gallery photos yet</h3><p>Add your first gallery slot above to publish it to the Lookbook.</p></div>}</div></section>
      <section className="admin-catalogue-inventory" aria-label="Product catalogue inventory">{adminLoading ? <p>Loading products…</p> : <div className="admin-product-list">{products.map((p) => <article className="admin-product" key={p.id}><img src={p.imageUrls?.[0] || p.images?.[0] || '/resources/trapify-logo.png'} alt={p.name} /><div className="admin-product-info"><strong>{p.name}</strong><span>{p.category} · {p.stockStatus}</span><small>{p.images?.length || 0} photo(s) · GH₵ {(p.price ?? 0).toFixed(2)} · Sizes: {p.sizes.join(', ') || 'Not set'} · Colours: {p.colours.join(', ') || 'Not set'}</small></div><button aria-label={`Edit ${p.name}`} onClick={() => startEdit(p)}><Pencil size={17} /></button><button aria-label={`Delete ${p.name}`} onClick={() => void deleteProduct(p)} disabled={busy}><Trash2 size={17} /></button></article>)}
      {!products.length && <div className="empty-state"><Package size={30} /><h3>No products yet</h3><p>Create your first product to publish it to the public catalogue.</p></div>}</div>}
      {formOpen && <div className="product-form-wrap"><form className="product-form" onSubmit={saveProduct}><div className="form-heading"><h2>{editing ? 'Edit product' : 'New product'}</h2><button type="button" onClick={() => setFormOpen(false)} aria-label="Close form"><X /></button></div><label>Product name<input required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label><label>Collection / slot name<input required list="product-categories" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} /><datalist id="product-categories"><option value="TRAPIFY LADIES BASIC TOP" /><option value="TRAPIFY SZN TANK TOP" /><option value="TRAPIFY TRAP SZN TEES" /><option value="TRAPIFY CAP" /><option value="TRAPIFY FIT" /></datalist><small>Choose a collection or type a new name to add another slot.</small></label><label>Description<textarea rows={3} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label><label>Sizes <small>Checkout offers Small through 3XL</small><input placeholder="S, M, L, XL, XXL, XXXL" value={draft.sizes} onChange={(e) => setDraft({ ...draft, sizes: e.target.value })} /></label><label>Colours <small>Checkout offers all 7 standard colours</small><input placeholder="White, Black, Red, Blue, Green, Orange, Brown" value={draft.colours} onChange={(e) => setDraft({ ...draft, colours: e.target.value })} /></label><label>Price (Ghana cedis, GH₵)<input type="number" min="0" step="0.01" required value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} placeholder="e.g. 120.00" /></label><label>Stock status<select value={draft.stockStatus} onChange={(e) => setDraft({ ...draft, stockStatus: e.target.value as Product['stockStatus'] })}><option>In stock</option><option>Out of stock</option></select></label><label className="upload-box"><Upload size={20} /> Add product photos — front and back for tops/tees; one photo for caps/fits<input type="file" accept="image/*" multiple onChange={(e) => void uploadPhotos(e.target.files)} /></label><div className="upload-preview">{draft.images.map((path, i) => <div key={path}><img src={path} alt={`Product photo ${i + 1}`} /><span>Photo {i + 1}</span><button type="button" onClick={() => setDraft((d) => ({ ...d, images: d.images.filter((x) => x !== path) }))}>Remove</button></div>)}</div><p className="no-price-note">Prices are saved in GH₵ and shown on the public product cards. Upload two photos for front/back views where needed.</p><button className="button button-red" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create product'} <ArrowUpRight size={17} /></button></form></div>}
      </section>
      </>}
      {notice && <p className="notice" role="status">{notice}</p>}
    </section><footer className="footer"><a className="footer-brand" href="#"><img src="/resources/trapify-logo.png" alt="" /><span className="brand-wordmark"><strong>TRAPIFY</strong><b>APPAREL</b></span></a><span>PRIVATE ADMIN AREA</span></footer>
  </main>;

  return <main className="site-shell">
    <section className="hero" aria-label="Trapify Apparel brand introduction"><div className="hero-photo" /><div className="hero-shade" /><header className="topbar"><a className="brand" href="#home" aria-label="Trapify Apparel home"><img src="/resources/trapify-logo.png" alt="Trapify Apparel logo" /><span className="brand-wordmark"><strong>TRAPIFY</strong><b>APPAREL</b></span></a><button className="menu-toggle" aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button><nav className={menuOpen ? 'nav nav-open' : 'nav'}><a href="#story" onClick={closeMenu}>Our vibe</a><a href="#lookbook" onClick={closeMenu}>Lookbook</a><a href="#products" onClick={closeMenu}>Products</a><a href="/order-status" onClick={closeMenu}>Order Status</a><a href="#contact" onClick={closeMenu}>Contact</a><a className="nav-cta" href="#products" onClick={closeMenu}>Shop the drop <ArrowUpRight size={16} /></a><button className="cart-nav-button" type="button" onClick={() => { closeMenu(); setCartOpen(true); }} aria-label={`Open shopping cart, ${cartCount} items`}><ShoppingBag size={17} /><span>Cart</span><b>{cartCount}</b></button></nav></header>
    <div className="hero-content" id="home"><p className="eyebrow"><span /> STREETWEAR WITH AN EDGE</p><h1>TRAP SMART</h1><p className="hero-copy">Bold looks. Real attitude. Everyday pieces built to stand out.</p><div className="hero-actions"><a className="button button-red" href="#products">Explore the collection <ArrowUpRight size={18} /></a></div></div><div className="hero-bottom"><span>TRAPIFY APPAREL · GHANA</span><span className="scroll-mark">SCROLL TO EXPLORE <i /></span></div><div className="vertical-label">STREET CULTURE / EST. TRAPIFY</div></section>
    <section className="catalogue-section" id="products"><div className="catalogue-heading"><div><p className="eyebrow"><span /> SHOP THE COLLECTION</p><h2>THE<br /><em>PRODUCTS.</em></h2></div><p>Find your next fit. Graphic tees, tank tops, ladies tops and caps from a Ghanaian streetwear brand, delivered anywhere in Ghana.</p></div>{catalogueLoading ? <p className="catalogue-state">Loading the collection…</p> : products.length ? <div className="catalogue-grid">{products.map((p) => { const photoCount = p.imageUrls?.length || 0; const selectedPhoto = Math.min(productPhotoIndex[p.id] || 0, Math.max(photoCount - 1, 0)); const photoSrc = p.imageUrls?.[selectedPhoto] || '/resources/trapify-logo.png'; const movePhoto = (direction: number) => setProductPhotoIndex((current) => ({ ...current, [p.id]: photoCount ? (selectedPhoto + direction + photoCount) % photoCount : 0 })); return <article className="catalogue-card" key={p.id}><div className="catalogue-image" onClick={() => photoCount > 0 && setProductLightbox({ productId: p.id, index: selectedPhoto })} onTouchStart={(event) => { productTouchStart.current[p.id] = event.touches[0]?.clientX ?? 0; }} onTouchEnd={(event) => { const start = productTouchStart.current[p.id]; const end = event.changedTouches[0]?.clientX ?? start; const distance = end - start; if (photoCount > 1 && Math.abs(distance) > 35) movePhoto(distance < 0 ? 1 : -1); delete productTouchStart.current[p.id]; }}><img src={photoSrc} alt={`${p.name} product view ${selectedPhoto + 1} of ${Math.max(photoCount, 1)}. Tap to view full image`} loading="lazy" />{photoCount > 1 && <><button className="catalogue-image-arrow catalogue-image-prev" type="button" aria-label={`Previous ${p.name} photo`} onClick={() => movePhoto(-1)}><ChevronLeft size={19} /></button><button className="catalogue-image-arrow catalogue-image-next" type="button" aria-label={`Next ${p.name} photo`} onClick={() => movePhoto(1)}><ChevronRight size={19} /></button><div className="catalogue-image-dots" aria-label={`Photo ${selectedPhoto + 1} of ${photoCount}`}>{p.imageUrls?.map((_, index) => <button key={index} type="button" className={index === selectedPhoto ? 'active' : ''} aria-label={`Show photo ${index + 1} of ${p.name}`} aria-pressed={index === selectedPhoto} onClick={() => setProductPhotoIndex((current) => ({ ...current, [p.id]: index }))} />)}</div></>}</div><div className="catalogue-card-copy"><h3>{p.name}</h3><strong className="catalogue-price">GH₵ {(p.price ?? 0).toFixed(2)}</strong><button className="add-cart-button" type="button" disabled={p.stockStatus !== 'In stock'} onClick={() => addToCart(p)}><ShoppingBag size={16} /> {p.stockStatus === 'In stock' ? 'Add to cart' : p.stockStatus}</button></div></article>; })}</div> : <div className="catalogue-state"><Package size={30} /><h3>New drops coming soon.</h3><p>We’re preparing the collection. Follow Trapify on Instagram for updates.</p><a className="button button-red" href={instagram} target="_blank" rel="noreferrer">Follow Trapify <ArrowUpRight size={16} /></a></div>}</section>

    {cartOpen && <div className="cart-overlay" role="presentation" onClick={() => { setCartOpen(false); setCheckoutOpen(false); setCheckoutResult(null); }}><aside className="cart-drawer checkout-drawer" role="dialog" aria-modal="true" aria-label="Your shopping cart and checkout" onClick={(event) => event.stopPropagation()}><div className="cart-drawer-head"><div><span className="category-kicker">TRAPIFY / YOUR ORDER</span><h2>{checkoutResult ? 'ORDER ' : checkoutOpen ? 'DELIVERY ' : 'YOUR '}<em>{checkoutResult ? 'RECEIVED.' : checkoutOpen ? 'DETAILS.' : 'CART.'}</em></h2></div><button type="button" className="cart-close" onClick={() => { setCartOpen(false); setCheckoutOpen(false); setCheckoutResult(null); }} aria-label="Close cart"><X /></button></div>
      {checkoutResult ? <div className="checkout-success"><span className="checkout-success-mark">✓</span><p className="category-kicker">THANK YOU FOR SHOPPING TRAPIFY</p><h3>Your order is in.</h3><p>We have saved your order details. Our team will contact you to confirm delivery and arrange payment.</p><p className="checkout-notification-status">{notificationMessage}</p><div className="checkout-reference"><small>ORDER REFERENCE</small><strong>{checkoutResult.orderReference}</strong></div><div className="checkout-reference"><small>PAYSTACK PAYMENT REFERENCE</small><strong>{checkoutResult.paymentReference}</strong></div><div className="cart-summary"><div><span>Order subtotal</span><strong>GH₵ {checkoutResult.subtotal.toFixed(2)}</strong></div><small>Payment status: {checkoutResult.paymentStatus}. Your payment was processed securely through Paystack Live Mode.</small></div><button className="add-cart-button" type="button" onClick={() => { setCartOpen(false); setCheckoutResult(null); }}>Continue shopping</button></div>
      : checkoutOpen ? <form className="checkout-form" onSubmit={submitCheckout}><p className="checkout-intro">Enter your details and where you would like your order delivered. Trapify will contact you to confirm delivery and payment.</p><label>Full name<input name="customerName" autoComplete="name" required maxLength={100} placeholder="Your full name" /></label><label>Phone number<input name="phone" type="tel" autoComplete="tel" required maxLength={24} placeholder="+233 ..." /></label><label>Email address <small>Required for Paystack</small><input name="email" type="email" autoComplete="email" required maxLength={160} placeholder="you@example.com" /></label><label>Region<select name="region" required defaultValue=""><option value="" disabled>Select your region</option>{['Ahafo','Ashanti','Bono','Bono East','Central','Eastern','Greater Accra','North East','Northern','Oti','Savannah','Upper East','Upper West','Volta','Western','Western North'].map((region) => <option key={region}>{region}</option>)}</select></label><label>Town / city<input name="city" autoComplete="address-level2" required maxLength={100} placeholder="e.g. Accra" /></label><label>Delivery address<input name="address" autoComplete="street-address" required maxLength={500} placeholder="House number, street, area or landmark" /></label><label>Delivery instructions <small>Optional</small><textarea name="instructions" rows={2} maxLength={500} placeholder="Any directions to help us find you" /></label><div className="checkout-order-summary"><div><span>{cartCount} item(s)</span><strong>GH₵ {cartSubtotal.toFixed(2)}</strong></div><small>Delivery fee will be confirmed separately. Payment is not collected on this website yet.</small></div><button className="add-cart-button" type="submit" disabled={checkoutBusy}>{checkoutBusy ? 'Submitting your order…' : 'Place order'}</button><button className="cart-continue" type="button" onClick={() => setCheckoutOpen(false)} disabled={checkoutBusy}>Back to cart</button></form>
      : cart.length ? <><div className="cart-items">{cart.map((item) => <article className="cart-item" key={item.key}><img src={item.image} alt={item.name} /><div className="cart-item-info"><strong>{item.name}</strong>{(item.size || item.colour) && <small>{[item.size && `Size: ${item.size}`, item.colour && `Colour: ${item.colour}`].filter(Boolean).join(' · ')}</small>}<b>GH₵ {(item.price * item.quantity).toFixed(2)}</b><div className="cart-quantity"><button type="button" onClick={() => changeCartQuantity(item.key, -1)} aria-label={`Decrease ${item.name} quantity`}><Minus size={13} /></button><span>{item.quantity}</span><button type="button" onClick={() => changeCartQuantity(item.key, 1)} aria-label={`Increase ${item.name} quantity`}><Plus size={13} /></button><button type="button" className="cart-remove" onClick={() => removeCartItem(item.key)}>Remove</button></div></div></article>)}</div><div className="cart-summary"><div><span>Subtotal</span><strong>GH₵ {cartSubtotal.toFixed(2)}</strong></div><small>Delivery fees are confirmed separately.</small><button className="add-cart-button" type="button" onClick={() => { setCartOpen(false); window.history.pushState({}, '', '/checkout'); setCheckoutPage(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Continue to checkout</button><button className="cart-continue" type="button" onClick={() => setCartOpen(false)}>Continue shopping</button></div></> : <div className="cart-empty"><ShoppingBag size={36} /><h3>Your cart is empty.</h3><p>Find a fit and add it to your bag.</p><button className="add-cart-button" type="button" onClick={() => { setCartOpen(false); document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' }); }}>Explore products</button></div>}</aside></div>}
    <section className="lookbook-section" id="lookbook"><div className="lookbook-heading"><div><p className="eyebrow"><span /> THE TRAPIFY ARCHIVE</p><h2>THE<br /><em>LOOKBOOK.</em></h2></div><p>Explore each collection. Tap any photo to open the full image, then swipe through the complete look.</p></div><div className="lookbook-video-wrap"><div className="lookbook-video-heading"><span className="category-kicker">TRAPIFY / MOTION</span><span className="lookbook-video-label">BEHIND THE LOOK</span></div><video ref={lookbookVideoRef} className="lookbook-video" src="/resources/trapify-lookbook-video.mp4" poster="/resources/trapify-lookbook-poster.jpg" muted={!lookbookSoundOn} loop playsInline controls preload="none" aria-label="Trapify Apparel Lookbook video" onClick={() => { setLookbookSoundOn((enabled) => !enabled); void lookbookVideoRef.current?.play().catch(() => undefined); }}>Your browser does not support HTML video.</video></div><section className="lookbook-category gallery-category" aria-labelledby="gallery-title"><div className="category-heading"><div><span className="category-kicker">01 / THE COLLECTION</span><h3 id="gallery-title">TRAPIFY APPAREL GALLERY</h3></div></div><div className="lookbook-grid category-grid gallery-grid">{galleryPhotos.map((photo, index) => <button type="button" className="lookbook-card photo-tile" key={photo.src} onClick={() => openPhoto(photo)} aria-label={`Open full photo: ${photo.title}`}><img src={photo.src} alt={photo.title} loading="lazy" /><span className="photo-number">GALLERY / 0{index + 1}</span></button>)}</div></section><a className="lookbook-follow" href={instagram} target="_blank" rel="noreferrer">SEE MORE ON INSTAGRAM <ArrowUpRight size={17} /></a></section>
    {productLightbox && selectedLightboxProduct && productLightboxPhotos.length > 0 && <div className="photo-lightbox product-photo-lightbox" role="dialog" aria-modal="true" aria-label={`Full-size ${selectedLightboxProduct.name} product photo viewer`} onClick={() => setProductLightbox(null)} onTouchStart={(event) => { productLightboxTouchStart.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={(event) => { const start = productLightboxTouchStart.current; const end = event.changedTouches[0]?.clientX ?? start; if (start !== null && end !== null && Math.abs(end - start) > 45) moveProductLightbox(end < start ? 1 : -1); productLightboxTouchStart.current = null; }}><button type="button" className="lightbox-close" aria-label="Close product photo viewer" onClick={() => setProductLightbox(null)}><X size={24} /></button>{productLightboxPhotos.length > 1 && <button type="button" className="lightbox-nav lightbox-prev" aria-label="Previous product photo" onClick={(event) => { event.stopPropagation(); moveProductLightbox(-1); }}><ChevronLeft size={30} /></button>}<figure className="lightbox-figure product-lightbox-figure" onClick={(event) => event.stopPropagation()}><img src={productLightboxPhotos[productLightbox.index]} alt={`${selectedLightboxProduct.name} full-size photo ${productLightbox.index + 1}`} /><figcaption><span>TRAPIFY / PRODUCT VIEW</span><strong>{selectedLightboxProduct.name}</strong><small>{productLightbox.index + 1} / {productLightboxPhotos.length}</small></figcaption>{productLightboxPhotos.length > 1 && <div className="product-lightbox-thumbnails" aria-label="All product photos">{productLightboxPhotos.map((src, index) => <button key={`${src}-${index}`} type="button" className={index === productLightbox.index ? 'active' : ''} aria-label={`View product photo ${index + 1}`} aria-pressed={index === productLightbox.index} onClick={() => setProductLightbox((current) => current ? { ...current, index } : null)}><img src={src} alt="" /></button>)}</div>}</figure>{productLightboxPhotos.length > 1 && <button type="button" className="lightbox-nav lightbox-next" aria-label="Next product photo" onClick={(event) => { event.stopPropagation(); moveProductLightbox(1); }}><ChevronRight size={30} /></button>}</div>}
    {activePhoto && <div className="photo-lightbox" role="dialog" aria-modal="true" aria-label="Full-size Trapify photo viewer" onClick={() => setActivePhoto(null)}><button type="button" className="lightbox-close" aria-label="Close photo viewer" onClick={() => setActivePhoto(null)}><X size={24} /></button><button type="button" className="lightbox-nav lightbox-prev" aria-label="Previous photo" onClick={(event) => { event.stopPropagation(); changePhoto(-1); }}><ChevronLeft size={30} /></button><figure className="lightbox-figure" onClick={(event) => event.stopPropagation()}><img src={activePhoto.src} alt={activePhoto.title} /><figcaption><span>{activePhoto.category}</span><strong>{activePhoto.title}</strong><small>{activePhoto.index + 1} / {allPhotos.length}</small></figcaption></figure><button type="button" className="lightbox-nav lightbox-next" aria-label="Next photo" onClick={(event) => { event.stopPropagation(); changePhoto(1); }}><ChevronRight size={30} /></button></div>}
    <section className="statement" id="story"><div className="statement-mark animated-logo-mark" aria-label="Animated Trapify logo"><img className="orbit-logo-image" src="/resources/trapify-orbit-logo.png" alt="Trapify Apparel red brush logo" /></div><div className="statement-copy"><p className="eyebrow dark-eyebrow">THE TRAPIFY VIBE LINE</p><h2>TRAP SMART,<br /><em>LIVE BIGGER.</em></h2><p>TRAPIFY ISN’T JUST CLOTHING. IT’S A SYMBOL OF THE GRIND. A BADGE OF SURVIVAL. A STATEMENT THAT NO MATTER WHERE YOU COME FROM, YOU CAN LIVE BIGGER, DREAM BIGGER, AND ACHIEVE BIGGER.</p><a className="underlined-link" href={tiktok} target="_blank" rel="noreferrer">Follow the movement <ArrowUpRight size={17} /></a></div><div className="statement-note">THE GRIND.<br />THE SURVIVAL.<br />THE STATEMENT.</div></section>
    <section className="faq-section" id="faq" aria-labelledby="faq-title"><div className="faq-heading"><p className="eyebrow"><span /> GOOD TO KNOW</p><h2 id="faq-title">QUESTIONS,<br /><em>ANSWERED.</em></h2><p>Delivery, payment, sizes and orders. Anything else, hit us on WhatsApp.</p></div><div className="faq-list">{FAQS.map((item) => <details className="faq-item" key={item.q}><summary>{item.q}<Plus size={16} aria-hidden="true" /></summary><p>{item.a}</p></details>)}</div></section>
    <section className="social-section" id="contact"><div className="social-heading"><p className="eyebrow"><span /> GET IN TOUCH</p><h2>CONNECT<br /><span>WITH US.</span></h2><p>Follow Trapify or contact us directly.</p></div><div className="social-links"><a href={instagram} target="_blank" rel="noreferrer" className="social-card"><span className="social-icon"><Instagram /></span><span><small>FOLLOW ON</small><strong>Instagram</strong><em>@trapify_apparel</em></span><ArrowUpRight className="social-arrow" /></a><a href={tiktok} target="_blank" rel="noreferrer" className="social-card"><span className="social-icon tiktok-icon">♪</span><span><small>WATCH US ON</small><strong>TikTok</strong><em>@trapify.apparel</em></span><ArrowUpRight className="social-arrow" /></a><a href={whatsapp} target="_blank" rel="noreferrer" className="social-card"><span className="social-icon"><Phone /></span><span><small>CALL / WHATSAPP</small><strong>054 091 2850</strong><em>Let's talk fits</em></span><ArrowUpRight className="social-arrow" /></a><a href="mailto:trapifyapparel@gmail.com" className="social-card"><span className="social-icon"><Mail /></span><span><small>EMAIL US</small><strong>Get in touch</strong><em>trapifyapparel@gmail.com</em></span><ArrowUpRight className="social-arrow" /></a></div></section>
    <footer className="footer"><a className="footer-brand" href="#home"><img src="/resources/trapify-logo.png" alt="" /><span className="brand-wordmark"><strong>TRAPIFY</strong><b>APPAREL</b></span></a><span>BUILT FOR YOUR OWN LANE.</span><span>© {new Date().getFullYear()} TRAPIFY APPAREL</span></footer>
  </main>;
}
export default App;