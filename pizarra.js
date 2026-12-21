// Pizarra para dibujar con el dedo. Se guarda en este equipo y, si se quiere, se muestra en el panel.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, CLAVE = 'casa_pizarra', FONDO = '#101a38';
  var COLORES = [['Blanco', '#ffffff'], ['Amarillo', '#ffd98a'], ['Coral', '#ff8a77'], ['Verde', '#7fe0a8'], ['Celeste', '#8ec5ff']];
  var l = $('lienzo'), g = l.getContext('2d'), trazos = [], color = COLORES[0][1], grueso = false, goma = false, dedos = {}, ocupado = false, apagar;
  var token = localStorage.getItem('casa_token'), llave = localStorage.getItem('casa_llave');
  // Cada trazo es {c: color, a: ancho, p: [x, y, …]}, medido en proporción al ancho de la pizarra.
  try { trazos = JSON.parse(localStorage.getItem(CLAVE)) || []; } catch (e) { trazos = []; }

  function estado(t, mal) {
    clearTimeout(apagar);
    $('estado').textContent = t; $('estado').hidden = !t; $('estado').className = mal ? 'mal' : '';
    if (t && !/…$/.test(t)) apagar = setTimeout(function () { estado(''); }, mal ? 6000 : 2500);
  }
  function guardar() {
    try { localStorage.setItem(CLAVE, JSON.stringify(trazos)); } catch (e) { estado('La pizarra está muy llena y no se pudo guardar. Borra algo.', true); }
  }
  function trazar(g, t, w, desde) {
    var p = t.p, i = Math.max(2, desde || 2);
    g.strokeStyle = g.fillStyle = t.c || FONDO; g.lineWidth = t.a * w; g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    if (p.length === 2) { g.arc(p[0] * w, p[1] * w, t.a * w / 2, 0, 7); g.fill(); return; }
    g.moveTo(p[i - 2] * w, p[i - 1] * w);
    for (; i < p.length; i += 2) g.lineTo(p[i] * w, p[i + 1] * w);
    g.stroke();
  }
  function todo() {
    var e = window.devicePixelRatio || 1, r = l.getBoundingClientRect();
    l.width = Math.round(r.width * e); l.height = Math.round(r.height * e);
    g.fillStyle = FONDO; g.fillRect(0, 0, l.width, l.height);
    trazos.forEach(function (t) { trazar(g, t, l.width); });
  }
  function punto(e) { var r = l.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width].map(function (n) { return Math.round(n * 1e4) / 1e4; }); }
  l.onpointerdown = function (e) {
    e.preventDefault(); try { l.setPointerCapture(e.pointerId); } catch (x) { /* sigue igual */ }
    var t = { c: goma ? '' : color, a: goma ? .06 : grueso ? .016 : .006, p: punto(e) };
    dedos[e.pointerId] = t; trazos.push(t); trazar(g, t, l.width);
  };
  l.onpointermove = function (e) {
    var t = dedos[e.pointerId]; if (!t) return;
    var q = punto(e), n = t.p.length;
    if (Math.abs(q[0] - t.p[n - 2]) + Math.abs(q[1] - t.p[n - 1]) < .002) return;
    t.p.push(q[0], q[1]); trazar(g, t, l.width, n);
  };
  l.onpointerup = l.onpointercancel = function (e) { if (dedos[e.pointerId]) { delete dedos[e.pointerId]; guardar(); } };

  function marcar() {
    Array.from($('colores').children).forEach(function (b) { b.setAttribute('aria-pressed', !goma && b.dataset.c === color); });
    $('goma').setAttribute('aria-pressed', goma); $('grueso').setAttribute('aria-pressed', grueso);
  }
  COLORES.forEach(function (c) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'color'; b.style.backgroundColor = c[1]; b.dataset.c = c[1]; b.setAttribute('aria-label', c[0]);
    b.onclick = function () { color = c[1]; goma = false; marcar(); }; $('colores').appendChild(b);
  });
  $('grueso').onclick = function () { grueso = !grueso; marcar(); };
  $('goma').onclick = function () { goma = !goma; marcar(); };
  $('deshacer').onclick = function () { trazos.pop(); guardar(); todo(); };
  $('borrar').onclick = function () { if (trazos.length && confirm('¿Borrar todo el dibujo?')) { trazos = []; guardar(); todo(); } };

  function explicar(e) {
    if (e.llave || e.estado === 401 || e.estado === 403 || e.estado === 404) return 'La conexión ya no sirve. Revísala en la Lista.';
    if (e instanceof TypeError) return 'Sin conexión. Intenta de nuevo.';
    return 'GitHub no respondió bien. Intenta de nuevo.';
  }
  // Los botones pueden ocupar otra línea y cambiar el alto de la pizarra: se vuelve a dibujar.
  function botones(id) { $('mostrar').textContent = id ? 'Actualizar panel' : 'Mostrar en el panel'; $('ocultar').hidden = !id; todo(); }
  // Cambia el dibujo publicado y borra el anterior.
  async function publicar(id) {
    var viejo = null;
    await Casa.cambiarLista(llave, token, function (d) { viejo = d.pizarra; d.pizarra = id; });
    botones(id);
    if (viejo && viejo !== id) await Casa.borrarFoto(token, viejo).catch(function () { /* queda cifrado y sin uso */ });
  }
  async function hacer(aviso, final, fn) {
    if (ocupado) return;
    if (!token || !llave) { estado('Primero conecta esta pantalla en la Lista.', true); return; }
    ocupado = true; $('mostrar').disabled = $('ocultar').disabled = true; estado(aviso);
    try { await fn(); estado(final); } catch (e) { estado(explicar(e), true); }
    ocupado = false; $('mostrar').disabled = $('ocultar').disabled = false;
  }
  $('mostrar').onclick = function () {
    if (!trazos.length) { estado('Dibuja algo primero.', true); return; }
    hacer('Enviando al panel…', 'Se verá en el panel en unos minutos', async function () {
      var c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 1280; c.height = Math.round(1280 * l.height / l.width);
      x.fillStyle = FONDO; x.fillRect(0, 0, c.width, c.height); trazos.forEach(function (t) { trazar(x, t, c.width); });
      var b = await new Promise(function (ok, mal) { c.toBlob(function (b) { b ? ok(b) : mal(new Error()); }, 'image/jpeg', .9); });
      var id = Array.from(crypto.getRandomValues(new Uint8Array(12))).map(function (n) { return ('0' + n.toString(16)).slice(-2); }).join('');
      await Casa.guardarFoto(llave, token, id, new Uint8Array(await new Response(b).arrayBuffer()));
      await publicar(id);
    });
  };
  $('ocultar').onclick = function () { hacer('Quitando del panel…', 'Listo', function () { return publicar(null); }); };

  function reloj() { $('hora').textContent = new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); }
  reloj(); setInterval(reloj, 1000); marcar(); todo(); window.addEventListener('resize', todo);
  if (token && llave) Casa.leerLista(llave, token).then(function (r) { if (!ocupado) botones(r.doc.pizarra); }, function () { /* se avisa al publicar */ });
  function version() { Casa.revisarVersion(function () { return !ocupado && !Object.keys(dedos).length; }); }
  version(); setInterval(version, 6e5);
})();
