import {
  collection,
  doc,
  setDoc,
  runTransaction,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  orderBy,
  where,
  limit,
  deleteField,
  serverTimestamp,
} from "firebase/firestore";
import { auth, db } from "../firebase/config";
import type { Article, StoredArticle } from "./articles";
import { changedSince } from "../utils/changedSince";
import { get } from 'svelte/store';
import { t } from 'svelte-i18n';
import { friendlyError, rethrowFriendly } from "./firebaseErrors";
import { ADMIN_LIST_LIMIT } from "../firebase/queryLimits";

const SITE_PROJECT_ID = import.meta.env.VITE_PROJECT_ID || 'teatralo4ka';

// Ліміти мають збігатися з firestore.rules (isValidArticle / isValidTranslationBlock).
const MAX_CONTENT_CHARS = 50000;
const MAX_TITLE_CHARS = 150;

// Клієнтський "cooldown" між збереженнями ОДНОГО документа — дає зрозуміле
// повідомлення замість сирої серверної відмови й запобігає випадковим
// повторним натисканням. Це НЕ жорсткий ліміт (проти скриптів працює App Check).
const SAVE_COOLDOWN_MS = 1500;
const lastSavedAt = new Map<string, number>();

/** Пре-валідація розміру ДО запиту → точне повідомлення ("текст задовгий" тощо). */
function assertArticleWithinLimits(data: Partial<Article>) {
  const tr = data.translations;
  if (!tr) return;
  for (const lang of ['uk', 'en'] as const) {
    const block = tr[lang];
    if (!block) continue;
    if (typeof block.content === 'string' && block.content.length > MAX_CONTENT_CHARS) {
      throw friendlyError('error.tooLarge');
    }
    if (typeof block.title === 'string' && block.title.length > MAX_TITLE_CHARS) {
      throw friendlyError('error.titleTooLong');
    }
  }
}

/**
 * Generates a URL-safe slug from an English title.
 * Spaces → underscore, removes all non [a-z0-9_] characters, lowercases.
 */
export function generateSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');

  const RESERVED_SLUGS = ['admin', 'about', 'admission', 'contacts', 'departments', 'history', 'news', 'projects', 'residents', 'sitemap', 'test', 'api', 'auth', 'login'];
  if (RESERVED_SLUGS.includes(slug)) {
    return `${slug}_page`;
  }

  return slug;
}

/** Returns true if the slug is not used by any other article in the project. */
async function checkSlugUnique(slug: string, excludeId?: string): Promise<boolean> {
  const projectId = await getProjectId();
  const articlesRef = collection(db, 'projects', projectId, 'articles');
  const q = query(articlesRef, where('slug', '==', slug), limit(1));
  const snap = await getDocs(q);
  if (snap.empty) return true;
  if (excludeId && snap.docs[0].id === excludeId) return true;
  return false;
}

async function getProjectId(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error("Not authenticated");

  const token = await user.getIdTokenResult();

  // If superadmin, they can work with any project defined in env
  if (token.claims?.role === "superadmin") {
    return SITE_PROJECT_ID;
  }

  // If regular admin, they must have a projectId claim
  const tokenProjectId = token.claims?.projectId as string | undefined;
  
  if (tokenProjectId) {
    return tokenProjectId;
  }

  // Fallback if no projectId in token (backward compatibility)
  console.warn("No projectId in token claims, using SITE_PROJECT_ID");
  return SITE_PROJECT_ID;
}

export async function fetchAllArticles() {
  const projectId = await getProjectId();
  const articlesRef = collection(db, "projects", projectId, "articles");
  // Межа обов’язкова навіть в адмінці (CLOUD-DATABASE-v9 § 7.1): читання
  // тарифікуються, а цей список відкривається на кожен вхід у розділ.
  const q = query(articlesRef, orderBy("createdAt", "desc"), limit(ADMIN_LIST_LIMIT));
  const snapshot = await getDocs(q);
  const all = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as StoredArticle[];
  return all.filter(a => a.type !== 'page' && a.type !== 'page_project');
}

export async function fetchAllPages() {
  const projectId = await getProjectId();
  const articlesRef = collection(db, "projects", projectId, "articles");
  const q = query(articlesRef, where("type", "==", "page"), orderBy("createdAt", "desc"), limit(ADMIN_LIST_LIMIT));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as StoredArticle[];
}

export async function fetchAllContent() {
  const projectId = await getProjectId();
  const articlesRef = collection(db, "projects", projectId, "articles");
  const q = query(articlesRef, orderBy("createdAt", "desc"), limit(ADMIN_LIST_LIMIT));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as StoredArticle[];
}

export async function getAdminArticleById(id: string) {
  const projectId = await getProjectId();
  const docRef = doc(db, "projects", projectId, "articles", id);
  const docSnap = await getDoc(docRef);
  if (docSnap.exists()) {
    return { id: docSnap.id, ...docSnap.data() } as Article;
  }
  return null;
}

export async function addArticle(data: Omit<Article, "id" | "createdAt" | "updatedAt">) {
  assertArticleWithinLimits(data);
  const projectId = await getProjectId();

  const now = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 8);
  const dateId = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}-${rand}`;

  const docRef = doc(db, "projects", projectId, "articles", dateId);

  // Validate and resolve slug
  const rawSlug = (data.slug ?? '').trim();
  let finalSlug: string | undefined;
  if (rawSlug) {
    const isUnique = await checkSlugUnique(rawSlug);
    if (!isUnique) {
      throw new Error(get(t)('admin.editor.slugUsed', { values: { slug: rawSlug } }));
    }
    finalSlug = rawSlug;
  }

  // Для сумісності з правилами Firestore isValidArticle:
  // Правила очікують title, content, lang, isPublished на верхньому рівні.
  // isPublished = true якщо будь-який переклад опубліковано (для Firestore read rule).
  const ukData = data.translations?.uk || { title: 'No Title', content: '', isPublished: false };
  const enData = data.translations?.en;
  const isPublished = (ukData.isPublished || false) || (enData?.isPublished || false);

  const payloadToSave: Record<string, unknown> = {
    // ТІЛЬКИ ті ключі, які дозволені в firestore.rules:
    title: ukData.title || 'Untitled',
    content: ukData.content || '',
    category: data.category,
    lang: 'uk',
    author: auth.currentUser?.displayName || auth.currentUser?.email || get(t)('admin.editor.defaultAuthor'),
    isPublished,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    coverUrl: ukData.coverUrl || '',
    // Додаткові поля, які були в data (translations, dateMode, customDate)
    translations: data.translations,
    dateMode: data.dateMode,
    customDate: data.customDate,
    ...(data.type ? { type: data.type } : {}),
    ...(data.mediaShape ? { mediaShape: data.mediaShape } : {}),
    ...(data.mediaLayout ? { mediaLayout: data.mediaLayout } : {}),
    ...(data.sortOrder != null ? { sortOrder: data.sortOrder } : {})
  };

  if (finalSlug) {
    payloadToSave.slug = finalSlug;
  }

  try {
    await setDoc(docRef, payloadToSave);
  } catch (error: unknown) {
    console.error("Firestore setDoc Error in addArticle:", error);
    rethrowFriendly(error);
  }

  return docRef;
}

/** Cooldown per-документ: дружнє повідомлення замість серверної відмови throttle. */
function assertCooledDown(articleId: string) {
  const sinceLast = Date.now() - (lastSavedAt.get(articleId) ?? 0);
  if (sinceLast < SAVE_COOLDOWN_MS) {
    throw friendlyError('error.cooldown');
  }
}

/**
 * Опублікувати чи зняти ОДИН переклад, не чіпаючи тексту.
 *
 * Перелік міг завантажитися давно: писати з нього весь `translations` означало б
 * повернути статтю до того, якою вона була тоді. Повертає свіжі переклади з бази.
 */
export async function setArticlePublished(
  articleId: string,
  lang: 'uk' | 'en',
  isPublished: boolean
): Promise<Article['translations']> {
  assertCooledDown(articleId);
  const projectId = await getProjectId();
  const ref = doc(db, "projects", projectId, "articles", articleId);
  try {
    const translations = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw friendlyError('admin.editor.errorNotFound');
      const current = snap.data().translations as Article['translations'];
      const other = current?.[lang === 'uk' ? 'en' : 'uk']?.isPublished === true;
      tx.update(ref, {
        [`translations.${lang}.isPublished`]: isPublished,
        isPublished: isPublished || other,
        updatedAt: serverTimestamp()
      });
      return { ...current, [lang]: { ...current?.[lang], isPublished } };
    });
    lastSavedAt.set(articleId, Date.now());
    return translations;
  } catch (error: unknown) {
    console.error("Firestore error in setArticlePublished:", error);
    rethrowFriendly(error);
  }
}

/**
 * `openedAt` — `updatedAt` статті на мить, коли її відкрили в редакторі. Якщо в
 * базі вже інший, хтось зберіг її між тим, і запис кидає `error.conflict`.
 * Без нього запис іде поверх — так редактор каже «зберегти свою».
 */
export async function updateArticle(articleId: string, data: Partial<Article>, openedAt?: unknown) {
  assertCooledDown(articleId);
  assertArticleWithinLimits(data);

  const projectId = await getProjectId();
  const ref = doc(db, "projects", projectId, "articles", articleId);

  // Extract slug and sortOrder before spreading to handle them separately
  const { slug: rawSlug, sortOrder, ...dataWithoutSlugAndSort } = data;
  const updatePayload: Record<string, unknown> = { ...dataWithoutSlugAndSort, updatedAt: serverTimestamp() };

  // Handle slug update
  if (rawSlug !== undefined) {
    if (rawSlug === '') {
      // Explicitly removed by user — delete field from Firestore
      updatePayload.slug = deleteField();
    } else {
      const isUnique = await checkSlugUnique(rawSlug, articleId);
      if (!isUnique) {
        throw new Error(get(t)('admin.editor.slugUsed', { values: { slug: rawSlug } }));
      }
      updatePayload.slug = rawSlug;
    }
  }

  // Handle sortOrder update: null/undefined → remove field, number → set
  if (sortOrder != null) {
    updatePayload.sortOrder = sortOrder;
  } else if ('sortOrder' in data) {
    updatePayload.sortOrder = deleteField();
  }

  // Якщо оновлюються переклади, треба оновити і кореневі поля для валідації.
  // isPublished = true якщо будь-який переклад опубліковано (для Firestore read rule).
  if (data.translations?.uk) {
    const isPublishedUk = data.translations.uk.isPublished || false;
    const isPublishedEn = data.translations.en?.isPublished || false;
    updatePayload.title = data.translations.uk.title || 'Untitled';
    updatePayload.content = data.translations.uk.content || '';
    updatePayload.lang = 'uk';
    updatePayload.isPublished = isPublishedUk || isPublishedEn;
    updatePayload.coverUrl = data.translations.uk.coverUrl || '';
  }

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw friendlyError('admin.editor.errorNotFound');
      if (changedSince(openedAt, snap.data().updatedAt)) throw friendlyError('error.conflict');
      tx.update(ref, updatePayload);
    });
    lastSavedAt.set(articleId, Date.now());
  } catch (error: unknown) {
    console.error("Firestore error in updateArticle:", error);
    rethrowFriendly(error);
  }
}

export async function deleteArticle(articleId: string) {
  const projectId = await getProjectId();
  const ref = doc(db, "projects", projectId, "articles", articleId);
  try {
    return await deleteDoc(ref);
  } catch (error: unknown) {
    console.error("Firestore deleteDoc Error in deleteArticle:", error);
    rethrowFriendly(error);
  }
}
