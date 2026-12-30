// Site language: German first, with English as the alternative. The choice is
// kept in a `lang` cookie; `?lang=en` on any page sets it and redirects back.
// Adds t(), money(), num(), monthYear() and season() to every view and to req.
const messages = {
  de: require('../locales/de.json'),
  en: require('../locales/en.json'),
};
const locales = { de: 'de-DE', en: 'en-GB' };
const DEFAULT_LANG = 'de';
const YEAR = 1000 * 60 * 60 * 24 * 365;

const isLang = (lang) => typeof lang === 'string' && Object.hasOwn(messages, lang);

const helpers = (lang) => {
  const locale = locales[lang];
  const t = (key, vars = {}) => {
    const text = messages[lang][key] ?? messages[DEFAULT_LANG][key] ?? key;
    return text.replace(/\{(\w+)\}/g, (match, name) => vars[name] ?? match);
  };
  const money = (n) =>
    new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    }).format(n);
  const num = (n) =>
    n.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const month = (n) =>
    new Date(Date.UTC(2026, n - 1, 1)).toLocaleString(locale, { month: 'long', timeZone: 'UTC' });
  const monthYear = (date) =>
    date.toLocaleString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const season = ({ seasonFrom: from, seasonTo: to }) => {
    if (!from || !to) return null;
    // e.g. 1 to 12, or 5 to 4: every month of the year is covered
    if ((to - from + 13) % 12 === 0) return t('camp.allYear');
    if (from === to) return month(from);
    return t('camp.seasonRange', { from: month(from), to: month(to) });
  };
  const reviews = (n) =>
    n === 1 ? t('rating.one') : t(n ? 'rating.many' : 'rating.none', { n });
  // Mapbox's own button labels and gesture hints
  const mapControls = () => ({
    'Map.Title': t('map.name'),
    'NavigationControl.ZoomIn': t('map.zoomIn'),
    'NavigationControl.ZoomOut': t('map.zoomOut'),
    'NavigationControl.ResetBearing': t('map.north'),
    'ScrollZoomBlocker.CtrlMessage': t('map.ctrlScroll'),
    'ScrollZoomBlocker.CmdMessage': t('map.cmdScroll'),
    'TouchPanBlocker.Message': t('map.twoFingers'),
  });
  return { t, mapControls, money, num, month, monthYear, season, reviews };
};
const byLang = { de: helpers('de'), en: helpers('en') };

const cookieLang = (req) => /(?:^|;\s*)lang=(\w+)/.exec(req.headers.cookie || '')?.[1];

module.exports = (req, res, next) => {
  const url = new URL(req.originalUrl.replace(/^[/\\]+/, '/'), 'http://localhost');
  // Parsing can also produce a leading // (from "/.//x"), which a browser would
  // follow to another site
  const address = (u) => u.pathname.replace(/^\/+/, '/') + u.search;
  const wanted = url.searchParams.get('lang');
  url.searchParams.delete('lang');

  if (wanted !== null && req.method === 'GET') {
    if (isLang(wanted)) {
      res.cookie('lang', wanted, {
        maxAge: YEAR,
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      });
    }
    return res.redirect(address(url));
  }

  const lang = isLang(cookieLang(req)) ? cookieLang(req) : DEFAULT_LANG;
  req.t = byLang[lang].t;
  Object.assign(res.locals, byLang[lang], {
    lang,
    currentPath: url.pathname,
    langUrl: (to) => {
      // A form's own address can't be opened with GET after a failed submit
      const back = new URL(req.method === 'GET' ? url : new URL('/campgrounds', url));
      back.searchParams.set('lang', to);
      return address(back);
    },
    // Safe inside a <script> element, whatever the data contains
    json: (data) => JSON.stringify(data).replace(/</g, '\\u003c'),
    // Defaults, so the error page also renders if the session fails to load
    currentUser: null,
    success: [],
    error: [],
  });
  res.set('Content-Language', lang);
  res.vary('Cookie');
  next();
};
