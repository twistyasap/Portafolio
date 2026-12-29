/* Se ejecuta en <head> antes del primer pintado: aplica el tono guardado
   (ambar · cobalto · jade) y marca que JS está activo (los estilos de
   animación dependen de .js). */
(function () {
  var root = document.documentElement;
  var TONES = ['ambar', 'cobalto', 'jade'];
  root.classList.add('js');
  try {
    // Limpia preferencias de diseños anteriores que ya no existen
    ['mm-faction', 'mm-theme-v2', 'mm-curse', 'mm-tech', 'mm-grimoire', 'mm-sky'].forEach(function (k) { localStorage.removeItem(k); });
    var saved = localStorage.getItem('mm-tone');
    root.setAttribute('data-tone', TONES.indexOf(saved) > -1 ? saved : 'ambar');
  } catch (e) { /* almacenamiento no disponible */ }
})();
