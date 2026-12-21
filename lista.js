(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'], ORDEN = [1, 2, 3, 4, 5, 6, 0];
  var MAX_FOTOS = 60;
  var token = localStorage.getItem('casa_token'), llave = localStorage.getItem('casa_llave');
  var doc = { tareas: [], cumple: [], fotos: [], repetidas: [], compras: [], recado: null }, cola = Promise.resolve(), enCola = 0, vistas = {}, subiendo = false;

  function id() {
    return Array.from(crypto.getRandomValues(new Uint8Array(12))).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  var reloj;
  function estado(t, mal) {
    clearTimeout(reloj);
    $('estado').textContent = t; $('estado').hidden = !t; $('estado').className = mal ? 'mal' : '';
    if (t && !mal && !/…$/.test(t)) reloj = setTimeout(function () { estado(''); }, 2500);
  }
  function explicar(e) {
    if (e.llave) return 'La llave no corresponde a esta lista. Abre el enlace que copiaste del otro celular.';
    if (e.estado === 401) return 'GitHub no aceptó el permiso. Puede haber vencido: desconecta y crea otro.';
    if (e.estado === 403 || e.estado === 404) return 'El permiso no alcanza. Debe incluir panel-casa con Contents en Read and write.';
    if (e.estado) return 'GitHub no respondió bien (' + e.estado + '). Intenta de nuevo.';
    if (e instanceof TypeError) return 'Sin conexión. El cambio no se guardó.';
    return e.message;
  }

  // Aplica el cambio en pantalla y luego sobre la versión más reciente de GitHub.
  function cambiar(fn) {
    fn(doc); pintar(); enCola++; estado('Guardando…');
    cola = cola.then(async function () {
      for (var i = 0; ; i++) {
        var r = await Casa.leerLista(llave, token);
        fn(r.doc);
        try { await Casa.guardarLista(llave, token, r.doc, r.sha); } catch (e) {
          if ((e.estado === 409 || e.estado === 422) && i < 4) continue;
          throw e;
        }
        if (enCola === 1) { doc = r.doc; pintar(); }
        break;
      }
    }).then(function () { enCola--; if (!enCola) estado('Guardado'); }, async function (e) {
      enCola--; estado(explicar(e), true);
      try { doc = (await Casa.leerLista(llave, token)).doc; pintar(); } catch (x) { /* se mantiene lo que hay */ }
    });
    return cola;
  }

  function boton(texto, nombre, fn) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = texto; b.setAttribute('aria-label', texto + ' ' + nombre); b.onclick = fn;
    return b;
  }
  // Dibuja una lista con casillas; "campo" es tareas o compras.
  function casillas(u, campo) {
    doc[campo].forEach(function (t) {
      var li = document.createElement('li'), l = document.createElement('label'), c = document.createElement('input');
      li.className = t.h ? 'hecha' : ''; c.type = 'checkbox'; c.checked = !!t.h;
      c.onchange = function () { var v = c.checked; cambiar(function (d) { d[campo].forEach(function (x) { if (x.id === t.id) x.h = v; }); }); };
      l.appendChild(c); l.appendChild(document.createTextNode(t.t)); li.appendChild(l);
      var q = boton('Quitar', t.t, function () { cambiar(function (d) { d[campo] = d[campo].filter(function (x) { return x.id !== t.id; }); }); });
      q.className = 'quitar'; li.appendChild(q); u.appendChild(li);
    });
  }
  function quitarHechos(campo) {
    var ids = doc[campo].filter(function (t) { return t.h; }).map(function (t) { return t.id; });
    cambiar(function (d) { d[campo] = d[campo].filter(function (t) { return ids.indexOf(t.id) < 0; }); });
  }
  function pintar() {
    var u = $('tareas'), dia = Casa.hoy(), delDia = Casa.tocanHoy(doc); u.textContent = '';
    delDia.forEach(function (t) {
      var li = document.createElement('li'), l = document.createElement('label'), c = document.createElement('input'), s = document.createElement('small');
      var hecha = t.hecha === dia;
      li.className = hecha ? 'hecha' : ''; c.type = 'checkbox'; c.checked = hecha;
      c.onchange = function () { var v = c.checked ? dia : null; cambiar(function (d) { d.repetidas.forEach(function (x) { if (x.id === t.id) x.hecha = v; }); }); };
      l.appendChild(c); l.appendChild(document.createTextNode(t.t)); s.textContent = 'Se repite'; li.appendChild(l); li.appendChild(s); u.appendChild(li);
    });
    casillas(u, 'tareas');
    $('sinTareas').hidden = doc.tareas.length + delDia.length > 0;
    $('limpiar').hidden = !doc.tareas.some(function (t) { return t.h; });
    $('compras').textContent = ''; casillas($('compras'), 'compras');
    $('sinCompras').hidden = doc.compras.length > 0;
    $('limpiarCompras').hidden = !doc.compras.some(function (t) { return t.h; });

    var rec = Casa.recadoVigente(doc);
    $('hayRecado').hidden = !rec;
    if (rec) {
      $('recadoActual').textContent = rec.t;
      $('recadoHasta').textContent = rec.hasta ? 'Se quita solo: ' + new Date(rec.hasta - 1000).toLocaleString('es-CL', { weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : 'Queda hasta que lo quites.';
    }

    u = $('repetidas'); u.textContent = '';
    doc.repetidas.forEach(function (t) {
      var li = document.createElement('li'), s = document.createElement('span'), m = document.createElement('small');
      s.textContent = t.t; m.textContent = t.dias.length === 7 ? 'Todos los días' : ORDEN.filter(function (n) { return t.dias.indexOf(n) >= 0; }).map(function (n) { return DIAS[n]; }).join(', ');
      s.appendChild(m); li.appendChild(s);
      var q = boton('Quitar', t.t, function () { cambiar(function (d) { d.repetidas = d.repetidas.filter(function (x) { return x.id !== t.id; }); }); });
      q.className = 'quitar'; li.appendChild(q); u.appendChild(li);
    });

    u = $('cumples'); u.textContent = '';
    doc.cumple.slice().sort(function (a, b) { return a.m - b.m || a.d - b.d; }).forEach(function (p) {
      var li = document.createElement('li'), s = document.createElement('span');
      s.textContent = p.t + ', ' + p.d + ' de ' + MESES[p.m - 1]; li.appendChild(s);
      var q = boton('Quitar', p.t, function () { cambiar(function (d) { d.cumple = d.cumple.filter(function (x) { return x.id !== p.id; }); }); });
      q.className = 'quitar'; li.appendChild(q); u.appendChild(li);
    });

    u = $('fotos'); u.textContent = '';
    doc.fotos.forEach(function (f, i) {
      var c = document.createElement('div'), im = document.createElement('img');
      im.alt = 'Foto ' + (i + 1); c.appendChild(im); mostrar(f, im);
      c.appendChild(boton('Quitar', 'foto ' + (i + 1), function () {
        if (!confirm('¿Quitar esta foto del panel?')) return;
        cambiar(function (d) { d.fotos = d.fotos.filter(function (x) { return x !== f; }); })
          .then(function () { if (doc.fotos.indexOf(f) < 0) return Casa.borrarFoto(token, f); }).catch(function () { /* queda cifrada y sin uso */ });
      }));
      u.appendChild(c);
    });
    $('secPortal').hidden = !!localStorage.getItem('casa_portal_listo');
  }
  function mostrar(f, im) {
    if (!vistas[f]) vistas[f] = Casa.leerFoto(llave, f).then(function (b) { return URL.createObjectURL(b); });
    vistas[f].then(function (u) { im.src = u; }, function () { delete vistas[f]; });
  }

  // Volver a dibujar la foto en un lienzo elimina la ubicación y demás datos ocultos.
  function achicar(archivo) {
    return new Promise(function (ok, mal) {
      var u = URL.createObjectURL(archivo), im = new Image();
      im.onload = function () {
        var e = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * e); c.height = Math.round(im.naturalHeight * e);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        c.toBlob(function (b) { b ? b.arrayBuffer().then(function (a) { ok(new Uint8Array(a)); }, mal) : mal(new Error('No se pudo preparar la foto.')); }, 'image/jpeg', .8);
      };
      im.onerror = function () { URL.revokeObjectURL(u); mal(new Error('No se pudo abrir "' + archivo.name + '".')); };
      im.src = u;
    });
  }
  $('archivo').onchange = async function () {
    var fs = Array.from(this.files); this.value = '';
    if (doc.fotos.length + fs.length > MAX_FOTOS) { estado('El máximo es de ' + MAX_FOTOS + ' fotos.', true); return; }
    var error = null; subiendo = true;
    for (var i = 0; i < fs.length; i++) {
      estado('Subiendo foto ' + (i + 1) + ' de ' + fs.length + '…');
      try {
        var b = await achicar(fs[i]), n = id();
        await (cola = cola.then(function () { return Casa.guardarFoto(llave, token, n, b); }));
        vistas[n] = Promise.resolve(URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }))); 
        // Se anota cada foto apenas sube, para que no se pierda si se cierra la página.
        await cambiar(function (n, d) { if (d.fotos.indexOf(n) < 0) d.fotos.push(n); }.bind(null, n));
      } catch (e) { error = e; cola = Promise.resolve(); }
    }
    subiendo = false;
    if (error) estado(explicar(error), true);
    buscarSueltas();
  };
  window.addEventListener('beforeunload', function (e) { if (subiendo || enCola) e.preventDefault(); });

  // Fotos que subieron pero no quedaron anotadas en la lista.
  var sueltas = [];
  async function buscarSueltas() {
    if (subiendo || enCola) return;
    try {
      var ids = await Casa.idsSubidos(token);
      sueltas = ids.filter(function (f) { return doc.fotos.indexOf(f) < 0; });
      $('sueltas').hidden = !sueltas.length;
      $('recuperar').textContent = sueltas.length === 1 ? 'Agregar la foto pendiente' : 'Agregar las ' + sueltas.length + ' fotos pendientes';
    } catch (e) { /* se vuelve a revisar al abrir la página */ }
  }
  $('recuperar').onclick = async function () {
    $('sueltas').hidden = true; estado('Revisando fotos…');
    var buenas = [], ids = sueltas.slice(0, Math.max(0, MAX_FOTOS - doc.fotos.length));
    for (var i = 0; i < ids.length; i++) {
      try { await Casa.leerFoto(llave, ids[i]); buenas.push(ids[i]); } catch (e) { /* de otra llave o dañada */ }
    }
    if (!buenas.length) { estado('No se pudieron abrir esas fotos con tu llave.', true); return; }
    await cambiar(function (d) { buenas.forEach(function (f) { if (d.fotos.indexOf(f) < 0) d.fotos.push(f); }); });
  };

  $('fTarea').onsubmit = function (e) {
    e.preventDefault(); var t = $('tarea').value.trim(); if (!t) return;
    var n = { id: id(), t: t }; $('tarea').value = '';
    cambiar(function (d) { if (!d.tareas.some(function (x) { return x.id === n.id; })) d.tareas.push({ id: n.id, t: n.t }); });
  };
  $('limpiar').onclick = function () { quitarHechos('tareas'); };
  $('limpiarCompras').onclick = function () { quitarHechos('compras'); };
  $('fCompra').onsubmit = function (e) {
    e.preventDefault();
    // Separa por comas, salvo en números como 1,5.
    var ns = $('compra').value.split(/,(?!\d)/).map(function (t) { return t.trim(); }).filter(Boolean).map(function (t) { return { id: id(), t: t }; });
    if (!ns.length) return;
    $('compra').value = '';
    cambiar(function (d) { ns.forEach(function (n) { if (!d.compras.some(function (x) { return x.id === n.id; })) d.compras.push({ id: n.id, t: n.t }); }); });
  };
  $('fRecado').onsubmit = function (e) {
    e.preventDefault(); var t = $('recado').value.trim(), v = $('duracion').value, hasta = null; if (!t) return;
    if (v === 'hoy') { var m = new Date(); m.setHours(24, 0, 0, 0); hasta = m.getTime(); } else if (v !== 'siempre') hasta = Date.now() + v * 36e5;
    $('recado').value = '';
    cambiar(function (d) { d.recado = { t: t, hasta: hasta }; });
  };
  $('quitarRecado').onclick = function () { cambiar(function (d) { d.recado = null; }); };
  ORDEN.forEach(function (n) {
    var b = document.createElement('button'); b.type = 'button'; b.textContent = DIAS[n].charAt(0).toUpperCase() + DIAS[n].charAt(1);
    b.setAttribute('aria-label', DIAS[n]); b.setAttribute('aria-pressed', 'false'); b.dataset.dia = n;
    b.onclick = function () { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); };
    $('dias').appendChild(b);
  });
  $('fRepetida').onsubmit = function (e) {
    e.preventDefault(); var t = $('repetida').value.trim(), bs = Array.from($('dias').children), n = id();
    var ds = bs.filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; }).map(function (b) { return +b.dataset.dia; });
    if (!t) return;
    if (!ds.length) { estado('Elige al menos un día.', true); return; }
    $('repetida').value = ''; bs.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
    cambiar(function (d) { if (!d.repetidas.some(function (x) { return x.id === n; })) d.repetidas.push({ id: n, t: t, dias: ds }); });
  };
  $('fCumple').onsubmit = function (e) {
    e.preventDefault(); var t = $('cNombre').value.trim(), d = +$('cDia').value, m = +$('cMes').value; if (!t) return;
    if (d > new Date(2024, m, 0).getDate()) { estado('Esa fecha no existe.', true); return; }
    var n = id(); $('cNombre').value = '';
    cambiar(function (x) { if (!x.cumple.some(function (p) { return p.id === n; })) x.cumple.push({ id: n, t: t, d: d, m: m }); });
  };
  for (var i = 1; i <= 31; i++) $('cDia').add(new Option(i, i));
  MESES.forEach(function (m, k) { $('cMes').add(new Option(m, k + 1)); });

  function base() { return location.origin + location.pathname.replace(/[^/]*$/, ''); }
  function copiar(t, ok) {
    navigator.clipboard.writeText(t).then(function () { estado(ok); }, function () { prompt('Copia esta dirección:', t); });
  }
  $('copiarPortal1').onclick = $('copiarPortal2').onclick = function () { copiar(base() + '#k=' + llave, 'Dirección copiada'); };
  $('copiarTactil').onclick = function () { copiar(base() + 'tactil.html#k=' + llave, 'Enlace copiado'); };
  $('copiarCelular').onclick = function () { copiar(base() + 'lista.html#k=' + llave, 'Enlace copiado'); };
  $('portalListo').onclick = function () { localStorage.setItem('casa_portal_listo', '1'); pintar(); };
  $('salir').onclick = function () {
    if (!confirm('Se borrarán de este celular el permiso y la llave. Si no tienes la llave en otro lugar, no podrás recuperar la lista. ¿Desconectar?')) return;
    ['casa_token', 'casa_llave', 'casa_portal_listo'].forEach(function (k) { localStorage.removeItem(k); }); location.reload();
  };

  $('fToken').onsubmit = async function (e) {
    e.preventDefault(); var t = $('token').value.trim(); $('conectar').disabled = true; estado('Conectando…');
    try {
      if (llave) {
        doc = (await Casa.leerLista(llave, t)).doc;
        localStorage.setItem('casa_token', token = t);
      } else {
        var sha = await Casa.existeLista(t);
        if (sha && !confirm('Ya existe una lista y este celular no tiene su llave. Para usarla, cancela y abre el enlace del otro celular. ¿Prefieres reemplazarla por una vacía?')) { estado(''); return; }
        var k = Casa.nuevaLlave(), nuevo = { tareas: [], cumple: [], fotos: [], repetidas: [], compras: [], recado: null };
        // La llave se guarda antes de subir, para no perderla si se corta la conexión.
        localStorage.setItem('casa_llave', k);
        try { await Casa.guardarLista(k, t, nuevo, sha); } catch (x) { localStorage.removeItem('casa_llave'); throw x; }
        localStorage.setItem('casa_token', token = t); llave = k; doc = nuevo; localStorage.removeItem('casa_portal_listo');
      }
      $('token').value = ''; $('inicio').hidden = true; $('app').hidden = false; pintar(); estado('Conectado');
    } catch (x) { estado(explicar(x), true); } finally { $('conectar').disabled = false; }
  };

  async function refrescar() {
    if (!token || !llave || enCola) return;
    try { var r = await Casa.leerLista(llave, token); if (!enCola) { doc = r.doc; pintar(); if ($('estado').className === 'mal' || $('estado').textContent === 'Cargando…') estado(''); buscarSueltas(); } } catch (e) { estado(explicar(e), true); }
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { refrescar(); version(); } });
  // No recarga si hay algo a medio escribir o guardar.
  function version() {
    Casa.revisarVersion(function () {
      return !subiendo && !enCola && !['token', 'recado', 'tarea', 'compra', 'repetida', 'cNombre'].some(function (c) { return $(c).value; });
    });
  }

  var k = Casa.llaveDeDireccion();
  if (k) {
    history.replaceState(null, '', location.pathname);
    if (!llave || llave === k || confirm('Este celular ya tiene otra lista. ¿Cambiar a la del enlace?')) localStorage.setItem('casa_llave', llave = k);
  }
  if (token && llave) { $('app').hidden = false; pintar(); estado('Cargando…'); refrescar(); } else $('inicio').hidden = false;
  version();
})();
