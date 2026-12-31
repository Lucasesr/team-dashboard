// Incluir inline no <head>, antes do CSS, para evitar flash de cor.
// Prioridade: ?palette= / ?lang= -> localStorage -> padrão. Valores desconhecidos são ignorados.
(function () {
  // Fora de HTTPS (teste pelo celular em http://192.168...), o navegador não oferece randomUUID.
  if (window.crypto && !crypto.randomUUID) crypto.randomUUID = function () {
    var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
  };
  var P = ['navy-gold', 'ice-gold'];
  var q = new URLSearchParams(location.search);
  function pick(name, allowed) {
    var v = q.get(name), k = 'portfolio:' + name;
    try {
      if (allowed.indexOf(v) >= 0) localStorage.setItem(k, v);
      else v = localStorage.getItem(k);
    } catch (e) {}
    return allowed.indexOf(v) >= 0 ? v : allowed[0];
  }
  document.documentElement.dataset.palette = pick('palette', P);
  // No site o idioma vem da URL; só as demos usam este valor.
  if (document.documentElement.hasAttribute('data-demo')) document.documentElement.lang = { pt: 'pt-BR', en: 'en', es: 'es' }[pick('lang', ['pt', 'en', 'es'])];
})();
