import { ArrowUpRight, Instagram, Mail, Menu, Phone, X, ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Package, LogOut, Upload, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api, auth } from '@appdeploy/client';

type Product = { id: string; name: string; description: string; category: string; sizes: string[]; colours: string[]; stockStatus: 'In stock' | 'Out of stock' | 'Coming soon'; images: string[]; imageUrls?: string[]; price: number };
type GalleryPhoto = { id?: string; src: string; title: string; category: string; image?: string; imageUrl?: string; sortOrder?: number };
const ADMIN_EMAIL = 'trapifyapparel@gmail.com';
const instagram = 'https://www.instagram.com/trapify_apparel?mdxt=MXhlNWVnZmlhc3d3NQ==';
const tiktok = 'https://www.tiktok.com/@trapify.apparel?_r=1&_t=ZS-9AiYZzMiBRn';
const whatsapp = 'https://wa.me/233540912850';

function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activePhoto, setActivePhoto] = useState<{ src: string; title: string; index: number; category: string } | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhoto[]>([]);
  const [galleryFile, setGalleryFile] = useState<File | null>(null);
  const [gallerySaving, setGallerySaving] = useState(false);
  const [productPhotoIndex, setProductPhotoIndex] = useState<Record<string, number>>({});
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [adminMode, setAdminMode] = useState(window.location.hash === '#admin');
  const [userEmail, setUserEmail] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({ name: '', description: '', category: 'TRAPIFY TRAP SZN TEES', sizes: '', colours: '', stockStatus: 'In stock' as Product['stockStatus'], images: [] as string[], price: '' });
  const loadGallery = async (admin = false) => {
    try {
      const result = await api.get(admin ? '/api/admin/gallery' : '/api/gallery');
      const items = (result.data.photos || []) as Array<{ id: string; title: string; image: string; imageUrl: string; sortOrder: number }>;
      setGalleryPhotos(items.length ? items.map((p) => ({ id: p.id, src: p.imageUrl || '', image: p.image, imageUrl: p.imageUrl, title: p.title, category: 'TRAPIFY APPAREL GALLERY', sortOrder: p.sortOrder })) : admin ? [] : [
        { src: '/resources/trapify-gallery-1.jpeg', title: 'Trapify Apparel Gallery 1 — Front & Back Tee', category: 'TRAPIFY APPAREL GALLERY' },
        { src: '/resources/trapify-gallery-2.jpeg', title: 'Trapify Apparel Gallery 2 — Black Tee Outdoors', category: 'TRAPIFY APPAREL GALLERY' },
        { src: '/resources/trapify-gallery-3.jpeg', title: 'Trapify Apparel Gallery 3 — Tee Collection Display', category: 'TRAPIFY APPAREL GALLERY' },
        { src: '/resources/trapify-cap-1.jpg', title: 'Trapify Apparel Gallery 4', category: 'TRAPIFY APPAREL GALLERY' },
      ]);
    } catch { setNotice('The gallery could not load right now.'); }
  };
  const allPhotos = galleryPhotos;
  const closeMenu = () => setMenuOpen(false);
  const refreshProducts = async () => {
    try { const result = await api.get('/api/products'); setProducts(result.data.products || []); }
    catch { setNotice('The catalogue could not load right now. Please refresh to try again.'); }
    finally { setCatalogueLoading(false); }
  };
  const checkUser = async () => {
    if (!auth.isSignedIn()) { setUserEmail(''); return; }
    try { const user = await auth.getUser(); setUserEmail(user?.email?.toLowerCase() || ''); }
    catch { setUserEmail(''); }
  };
  useEffect(() => {
    void refreshProducts();
    void loadGallery(false);
    void checkUser();
    const onHash = () => setAdminMode(window.location.hash === '#admin');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    if (!adminMode || !userEmail || userEmail !== ADMIN_EMAIL) return;
    setAdminLoading(true);
    Promise.all([api.get('/api/admin/products'), loadGallery(true)]).then(([r]) => setProducts(r.data.products || [])).catch(() => setNotice('Could not load admin data. Please sign in again.')).finally(() => setAdminLoading(false));
  }, [adminMode, userEmail]);
  const openPhoto = (photo: typeof allPhotos[number]) => setActivePhoto({ ...photo, index: allPhotos.findIndex((item) => item.src === photo.src) });
  const uploadGalleryFile = async (file: File) => {
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) throw new Error('Choose an image no larger than 5 MB.');
    const base64 = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1] || ''); reader.onerror = () => reject(new Error('Could not read photo.')); reader.readAsDataURL(file); });
    const uploaded = await api.post('/api/admin/uploads', { filename: file.name, contentType: file.type, base64 });
    return uploaded.data.path as string;
  };
  const saveGallerySlot = async () => {
    if (!galleryFile) { setNotice('Choose a photo first.'); return; }
    setGallerySaving(true); setNotice('');
    try { const image = await uploadGalleryFile(galleryFile); const uploadedName = galleryFile.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim(); const title = uploadedName || 'New gallery photo'; await api.post('/api/admin/gallery', { title, image, sortOrder: galleryPhotos.length }); setGalleryFile(null); const fileInput = document.getElementById('gallery-photo-upload') as HTMLInputElement | null; if (fileInput) fileInput.value = ''; await loadGallery(true); await loadGallery(false); setNotice('Gallery photo added and named from the uploaded file.'); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Could not add gallery slot.'); } finally { setGallerySaving(false); }
  };
  const replaceGalleryPhoto = async (photo: GalleryPhoto, file: File | null) => {
    if (!photo.id || !file) return; setGallerySaving(true); setNotice('');
    try { const image = await uploadGalleryFile(file); await api.put('/api/admin/gallery/' + encodeURIComponent(photo.id), { title: photo.title, image }); await loadGallery(true); await loadGallery(false); setNotice('Gallery photo replaced and published.'); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Could not replace gallery photo.'); } finally { setGallerySaving(false); }
  };
  const deleteGallerySlot = async (photo: GalleryPhoto) => {
    if (!photo.id || !window.confirm('Delete gallery slot "' + photo.title + '"? This cannot be undone.')) return;
    setGallerySaving(true); try { await api.delete('/api/admin/gallery/' + encodeURIComponent(photo.id)); await loadGallery(true); await loadGallery(false); setNotice('Gallery slot deleted.'); } catch { setNotice('Could not delete gallery slot.'); } finally { setGallerySaving(false); }
  };
  const changePhoto = (step: number) => setActivePhoto((current) => current ? { ...allPhotos[(current.index + step + allPhotos.length) % allPhotos.length], index: (current.index + step + allPhotos.length) % allPhotos.length } : null);
  const signIn = async () => {
    setAuthLoading(true); setNotice('');
    try {
      const result = await auth.signIn({ scope: 'openid email profile' });
      const email = result.user.email?.toLowerCase() || '';
      if (email !== ADMIN_EMAIL) { await auth.signOut(); setUserEmail(''); setNotice('This email is not authorized to manage Trapify Apparel.'); return; }
      setUserEmail(email); setNotice('Signed in successfully.');
    } catch (e) {
      const code = (e as { code?: string }).code;
      setNotice(code === 'popup_blocked' ? 'Allow the sign-in popup in your browser and try again.' : code === 'popup_closed' ? 'Sign-in was cancelled.' : 'Sign-in did not complete. Please try again.');
    } finally { setAuthLoading(false); }
  };
  const signOut = async () => { await auth.signOut(); setUserEmail(''); setNotice('You have signed out.'); };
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
        const response = await api.post('/api/admin/uploads', { filename: file.name, contentType: file.type, base64 });
        additions.push(response.data.path);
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
      if (editing) await api.put(`/api/admin/products/${encodeURIComponent(editing.id)}`, payload);
      else await api.post('/api/admin/products', payload);
      setNotice(editing ? 'Product updated.' : 'Product created.');
      setFormOpen(false); await refreshProducts();
      const updated = await api.get('/api/admin/products'); setProducts(updated.data.products || []);
    } catch { setNotice('Could not save the product. Please check your sign-in and try again.'); }
    finally { setBusy(false); }
  };
  const deleteProduct = async (p: Product) => {
    if (!window.confirm(`Delete “${p.name}”? This cannot be undone.`)) return;
    setBusy(true); setNotice('');
    try { await api.delete(`/api/admin/products/${encodeURIComponent(p.id)}`); setProducts((items) => items.filter((item) => item.id !== p.id)); setNotice('Product deleted.'); }
    catch { setNotice('Product could not be deleted. Please try again.'); }
    finally { setBusy(false); }
  };

  if (adminMode) return <main className="admin-shell">
    <header className="admin-top"><a className="brand" href="#"><img src="/resources/trapify-logo.png" alt="Trapify logo" /><span className="brand-wordmark"><strong>TRAPIFY</strong><b>APPAREL</b></span></a><a className="admin-back" href="#">← Back to website</a></header>
    <section className="admin-panel">
      <p className="eyebrow"><span /> PRIVATE STORE MANAGEMENT</p><h1 className="admin-title">PRODUCT<br /><em>CONTROL.</em></h1>
      {!userEmail ? <div className="admin-login"><ShieldCheck size={35} /><h2>Admin sign-in</h2><p>Sign in with the authorized email address. A verification link will be sent to your inbox.</p><button className="button button-red" onClick={signIn} disabled={authLoading}>{authLoading ? 'Opening secure sign-in…' : 'Sign in with email link'} <ArrowUpRight size={17} /></button><small>Only {ADMIN_EMAIL} is allowed to manage products.</small></div>
      : userEmail !== ADMIN_EMAIL ? <div className="admin-login"><h2>Access denied</h2><p>This account is not authorized.</p><button className="button button-red" onClick={signOut}>Sign out</button></div>
      : <><div className="admin-toolbar"><div><h2>Product catalogue</h2><p>Add collection slots, upload front/back photos, and set your prices in Ghana cedis (GH₵).</p></div><button className="button button-red" onClick={startNew}><Plus size={17} /> Add product</button><button className="admin-logout" onClick={signOut}><LogOut size={16} /> Sign out</button></div>
      <section className="admin-gallery-manager"><div className="admin-toolbar"><div><h2>Gallery management</h2><p>Add gallery slots, replace photos, or delete slots. Changes appear on the public Lookbook.</p></div></div><div className="product-form-wrap gallery-form-wrap"><form className="product-form gallery-slot-form" onSubmit={(e) => { e.preventDefault(); void saveGallerySlot(); }}><div className="form-heading"><h2>Add new gallery photo</h2></div><label className="upload-box"><Upload size={20} /> {galleryFile ? galleryFile.name : 'Choose gallery photo'}<input id="gallery-photo-upload" type="file" accept="image/*" onChange={(e) => setGalleryFile(e.target.files?.[0] || null)} /></label><button className="button button-red" type="submit" disabled={gallerySaving}><Plus size={16} /> {gallerySaving ? 'Saving…' : 'Add gallery slot'}</button></form></div><div className="admin-product-list admin-gallery-list">{galleryPhotos.map((photo) => <article className="admin-product admin-gallery-row" key={photo.id || photo.src}><img src={photo.imageUrl || photo.src} alt="" /><div className="admin-product-info"><strong>New gallery photo</strong><span>{photo.title}</span></div>{photo.id && <label className="admin-icon-action" title="Replace photo" aria-label="Replace photo"><Upload size={16} /><input type="file" accept="image/*" disabled={gallerySaving} onChange={(e) => { const file = e.currentTarget.files?.[0] || null; e.currentTarget.value = ''; void replaceGalleryPhoto(photo, file); }} /></label>}{photo.id && <button className="gallery-delete-button" type="button" aria-label={'Delete ' + photo.title} onClick={() => void deleteGallerySlot(photo)} disabled={gallerySaving}><Trash2 size={15} /></button>}</article>)}{!galleryPhotos.length && <div className="empty-state"><Package size={30} /><h3>No gallery photos yet</h3><p>Add your first gallery slot above to publish it to the Lookbook.</p></div>}</div></section>
      {adminLoading ? <p>Loading products…</p> : <div className="admin-product-list">{products.map((p) => <article className="admin-product" key={p.id}><img src={p.imageUrls?.[0] || '/resources/trapify-logo.png'} alt={p.name} /><div className="admin-product-info"><strong>{p.name}</strong><span>{p.category} · {p.stockStatus}</span><small>{p.images?.length || 0} photo(s) · GH₵ {(p.price ?? 0).toFixed(2)} · Sizes: {p.sizes.join(', ') || 'Not set'} · Colours: {p.colours.join(', ') || 'Not set'}</small></div><button aria-label={`Edit ${p.name}`} onClick={() => startEdit(p)}><Pencil size={17} /></button><button aria-label={`Delete ${p.name}`} onClick={() => void deleteProduct(p)} disabled={busy}><Trash2 size={17} /></button></article>)}
      {!products.length && <div className="empty-state"><Package size={30} /><h3>No products yet</h3><p>Create your first product to publish it to the public catalogue.</p></div>}</div>}
      {formOpen && <div className="product-form-wrap"><form className="product-form" onSubmit={saveProduct}><div className="form-heading"><h2>{editing ? 'Edit product' : 'New product'}</h2><button type="button" onClick={() => setFormOpen(false)} aria-label="Close form"><X /></button></div><label>Product name<input required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label><label>Collection / slot name<input required list="product-categories" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} /><datalist id="product-categories"><option value="TRAPIFY LADIES BASIC TOP" /><option value="TRAPIFY SZN TANK TOP" /><option value="TRAPIFY TRAP SZN TEES" /><option value="TRAPIFY CAP" /><option value="TRAPIFY FIT" /></datalist><small>Choose a collection or type a new name to add another slot.</small></label><label>Description<textarea rows={3} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label><label>Sizes <small>Separate with commas</small><input placeholder="S, M, L, XL" value={draft.sizes} onChange={(e) => setDraft({ ...draft, sizes: e.target.value })} /></label><label>Colours <small>Separate with commas</small><input placeholder="Black, Red, White" value={draft.colours} onChange={(e) => setDraft({ ...draft, colours: e.target.value })} /></label><label>Price (Ghana cedis, GH₵)<input type="number" min="0" step="0.01" required value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} placeholder="e.g. 120.00" /></label><label>Stock status<select value={draft.stockStatus} onChange={(e) => setDraft({ ...draft, stockStatus: e.target.value as Product['stockStatus'] })}><option>In stock</option><option>Out of stock</option><option>Coming soon</option></select></label><label className="upload-box"><Upload size={20} /> Add product photos — front and back for tops/tees; one photo for caps/fits<input type="file" accept="image/*" multiple onChange={(e) => void uploadPhotos(e.target.files)} /></label><div className="upload-preview">{draft.images.map((path, i) => <div key={path}><img src={editing?.imageUrls?.[i] || ''} alt={`Product photo ${i + 1}`} /><span>Photo {i + 1}</span><button type="button" onClick={() => setDraft((d) => ({ ...d, images: d.images.filter((x) => x !== path) }))}>Remove</button></div>)}</div><p className="no-price-note">Prices are saved in GH₵ and shown on the public product cards. Upload two photos for front/back views where needed.</p><button className="button button-red" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create product'} <ArrowUpRight size={17} /></button></form></div>}
      </>}
      {notice && <p className="notice" role="status">{notice}</p>}
    </section><footer className="footer"><a className="footer-brand" href="#"><img src="/resources/trapify-logo.png" alt="" /><span className="brand-wordmark"><strong>TRAPIFY</strong><b>APPAREL</b></span></a><span>PRIVATE ADMIN AREA</span></footer>
  </main>;

  return <main className="site-shell">
    <section className="hero" aria-label="Trapify Apparel brand introduction"><div className="hero-photo" /><div className="hero-shade" /><header className="topbar"><a className="brand" href="#home" aria-label="Trapify Apparel home"><img src="/resources/trapify-logo.png" alt="Trapify logo" /><span className="brand-wordmark"><strong>TRAPIFY</strong><b>APPAREL</b></span></a><button className="menu-toggle" aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button><nav className={menuOpen ? 'nav nav-open' : 'nav'}><a href="#story" onClick={closeMenu}>Our vibe</a><a href="#lookbook" onClick={closeMenu}>Lookbook</a><a href="#products" onClick={closeMenu}>Products</a><a href="#contact" onClick={closeMenu}>Contact</a><a className="nav-cta" href={instagram} target="_blank" rel="noreferrer" onClick={closeMenu}>Shop the drop <ArrowUpRight size={16} /></a><a className="admin-nav-link" href="#admin" onClick={closeMenu}>Admin</a></nav></header>
    <div className="hero-content" id="home"><p className="eyebrow"><span /> STREETWEAR WITH AN EDGE</p><h1>TRAP SMART</h1><p className="hero-copy">Bold looks. Real attitude. Everyday pieces built to stand out.</p><div className="hero-actions"><a className="button button-red" href="#products">Explore the collection <ArrowUpRight size={18} /></a></div></div><div className="hero-bottom"><span>TRAPIFY APPAREL · GHANA</span><span className="scroll-mark">SCROLL TO EXPLORE <i /></span></div><div className="vertical-label">STREET CULTURE / EST. TRAPIFY</div></section>
    <section className="catalogue-section" id="products"><div className="catalogue-heading"><div><p className="eyebrow"><span /> SHOP THE COLLECTION</p><h2>THE<br /><em>PRODUCTS.</em></h2></div><p>Find your next fit. Message us on WhatsApp for product enquiries and availability.</p></div>{catalogueLoading ? <p className="catalogue-state">Loading the collection…</p> : products.length ? <div className="catalogue-grid">{products.map((p) => { const photoCount = p.imageUrls?.length || 0; const selectedPhoto = Math.min(productPhotoIndex[p.id] || 0, Math.max(photoCount - 1, 0)); const photoSrc = p.imageUrls?.[selectedPhoto] || '/resources/trapify-logo.png'; return <article className="catalogue-card" key={p.id}><div className={`catalogue-image${photoCount > 1 ? ' has-photo-switch' : ''}`}>{photoCount > 1 ? <button type="button" className="catalogue-photo-button" onClick={() => setProductPhotoIndex((current) => ({ ...current, [p.id]: (selectedPhoto + 1) % photoCount }))} aria-label={`Show ${selectedPhoto === 0 ? 'back' : 'front'} photo of ${p.name}`}><img src={photoSrc} alt={`${p.name} ${selectedPhoto === 0 ? 'front' : 'back'} view`} loading="lazy" /><span className="photo-count">TAP TO VIEW {selectedPhoto === 0 ? 'BACK' : 'FRONT'} · {selectedPhoto + 1}/{photoCount}</span><span className="photo-switch-hint">Tap photo to switch view</span></button> : <img src={photoSrc} alt={`${p.name} product photo`} loading="lazy" />}</div>{photoCount > 1 && <div className="product-photo-tabs" aria-label={`${p.name} photo views`}>{Array.from({ length: photoCount }, (_, index) => <button type="button" key={index} className={selectedPhoto === index ? 'active' : ''} aria-pressed={selectedPhoto === index} onClick={() => setProductPhotoIndex((current) => ({ ...current, [p.id]: index }))}>{index === 0 ? 'Front' : index === 1 ? 'Back' : `View ${index + 1}`}</button>)}</div>}<div className="catalogue-card-copy"><span className="product-category">{p.category}</span><h3>{p.name}</h3>{p.description && <p>{p.description}</p>}<strong className="catalogue-price">GH₵ {(p.price ?? 0).toFixed(2)}</strong><div className="product-meta">{p.sizes.length > 0 && <span><b>Sizes</b> {p.sizes.join(' · ')}</span>}{p.colours.length > 0 && <span><b>Colours</b> {p.colours.join(' · ')}</span>}</div><span className={`stock-status ${p.stockStatus.toLowerCase().replaceAll(' ', '-')}`}>{p.stockStatus}</span><a className="enquire-link" href={`${whatsapp}?text=${encodeURIComponent(`Hi Trapify Apparel, I'm interested in ${p.name}.`)}`} target="_blank" rel="noreferrer">Enquire on WhatsApp <ArrowUpRight size={16} /></a></div></article>; })}</div> : <div className="catalogue-state"><Package size={30} /><h3>New drops coming soon.</h3><p>We’re preparing the collection. Follow Trapify on Instagram for updates.</p><a className="button button-red" href={instagram} target="_blank" rel="noreferrer">Follow Trapify <ArrowUpRight size={16} /></a></div>}</section>
    <section className="lookbook-section" id="lookbook"><div className="lookbook-heading"><div><p className="eyebrow"><span /> THE TRAPIFY ARCHIVE</p><h2>THE<br /><em>LOOKBOOK.</em></h2></div><p>Explore each collection. Tap any photo to open the full image, then swipe through the complete look.</p></div><div className="lookbook-video-wrap"><div className="lookbook-video-heading"><span className="category-kicker">TRAPIFY / MOTION</span><span className="lookbook-video-label">BEHIND THE LOOK</span></div><video className="lookbook-video" src="/resources/trapify-lookbook-video.mp4" autoPlay muted loop playsInline controls preload="metadata" aria-label="Trapify Apparel Lookbook video">Your browser does not support HTML video.</video></div><section className="lookbook-category gallery-category" aria-labelledby="gallery-title"><div className="category-heading"><div><span className="category-kicker">01 / THE COLLECTION</span><h3 id="gallery-title">TRAPIFY APPAREL GALLERY</h3></div></div><div className="lookbook-grid category-grid gallery-grid">{galleryPhotos.map((photo, index) => <button type="button" className="lookbook-card photo-tile" key={photo.src} onClick={() => openPhoto({ ...photo, index })} aria-label={`Open full photo: ${photo.title}`}><img src={photo.src} alt={photo.title} loading="lazy" /><span className="photo-number">GALLERY / 0{index + 1}</span></button>)}</div></section><a className="lookbook-follow" href={instagram} target="_blank" rel="noreferrer">SEE MORE ON INSTAGRAM <ArrowUpRight size={17} /></a></section>
    {activePhoto && <div className="photo-lightbox" role="dialog" aria-modal="true" aria-label="Full-size Trapify photo viewer" onClick={() => setActivePhoto(null)}><button type="button" className="lightbox-close" aria-label="Close photo viewer" onClick={() => setActivePhoto(null)}><X size={24} /></button><button type="button" className="lightbox-nav lightbox-prev" aria-label="Previous photo" onClick={(event) => { event.stopPropagation(); changePhoto(-1); }}><ChevronLeft size={30} /></button><figure className="lightbox-figure" onClick={(event) => event.stopPropagation()}><img src={activePhoto.src} alt={activePhoto.title} /><figcaption><span>{activePhoto.category}</span><strong>{activePhoto.title}</strong><small>{activePhoto.index + 1} / {allPhotos.length}</small></figcaption></figure><button type="button" className="lightbox-nav lightbox-next" aria-label="Next photo" onClick={(event) => { event.stopPropagation(); changePhoto(1); }}><ChevronRight size={30} /></button></div>}
    <section className="statement" id="story"><div className="statement-mark animated-logo-mark" aria-label="Animated Trapify logo"><img className="orbit-logo-image" src="/resources/trapify-orbit-logo.png" alt="Trapify red brush logo" /></div><div className="statement-copy"><p className="eyebrow dark-eyebrow">THE TRAPIFY VIBE LINE</p><h2>TRAP SMART,<br /><em>LIVE BIGGER.</em></h2><p>TRAPIFY ISN’T JUST CLOTHING. IT’S A SYMBOL OF THE GRIND. A BADGE OF SURVIVAL. A STATEMENT THAT NO MATTER WHERE YOU COME FROM, YOU CAN LIVE BIGGER, DREAM BIGGER, AND ACHIEVE BIGGER.</p><a className="underlined-link" href={tiktok} target="_blank" rel="noreferrer">Follow the movement <ArrowUpRight size={17} /></a></div><div className="statement-note">THE GRIND.<br />THE SURVIVAL.<br />THE STATEMENT.</div></section>
    <section className="social-section" id="contact"><div className="social-heading"><p className="eyebrow"><span /> GET IN TOUCH</p><h2>CONNECT<br /><span>WITH US.</span></h2><p>Follow Trapify or contact us directly.</p></div><div className="social-links"><a href={instagram} target="_blank" rel="noreferrer" className="social-card"><span className="social-icon"><Instagram /></span><span><small>FOLLOW ON</small><strong>Instagram</strong><em>@trapify_apparel</em></span><ArrowUpRight className="social-arrow" /></a><a href={tiktok} target="_blank" rel="noreferrer" className="social-card"><span className="social-icon tiktok-icon">♪</span><span><small>WATCH US ON</small><strong>TikTok</strong><em>@trapify.apparel</em></span><ArrowUpRight className="social-arrow" /></a><a href={whatsapp} target="_blank" rel="noreferrer" className="social-card"><span className="social-icon"><Phone /></span><span><small>CALL / WHATSAPP</small><strong>054 091 2850</strong><em>Let's talk fits</em></span><ArrowUpRight className="social-arrow" /></a><a href="mailto:trapifyapparel@gmail.com" className="social-card"><span className="social-icon"><Mail /></span><span><small>EMAIL US</small><strong>Get in touch</strong><em>trapifyapparel@gmail.com</em></span><ArrowUpRight className="social-arrow" /></a></div></section>
    <footer className="footer"><a className="footer-brand" href="#home"><img src="/resources/trapify-logo.png" alt="" /><span className="brand-wordmark"><strong>TRAPIFY</strong><b>APPAREL</b></span></a><span>BUILT FOR YOUR OWN LANE.</span><a href="#admin">ADMIN LOGIN</a><span>© {new Date().getFullYear()} TRAPIFY APPAREL</span></footer>
  </main>;
}
export default App;