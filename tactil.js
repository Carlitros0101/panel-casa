// Lista con botones grandes para usar con el dedo en el navegador del Portal.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var token = localStorage.getItem('casa_token'), llave = localStorage.getItem('casa_llave');
  var FRECUENTES = ['Pan', 'Leche', 'Huevos', 'Fruta', 'Verduras', 'Queso', 'Café', 'Papel higiénico'];
  var VISTO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l5 5L19 7"/></svg>';
  var doc = null, cola = Promise.resolve(), enCola = 0, apagar;

  function id() {
    return Array.from(crypto.getRandomValues(new Uint8Array(12))).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function estado(t, mal) {
    clearTimeout(apagar);
    $('estado').textContent = t; $('estado').hidden = !t; $('estado').className = mal ? 'mal' : '';
    if (t && !mal && !/…$/.test(t)) apagar = setTimeout(function () { estado(''); }, 2000);
  }
  function explicar(e) {
    if (e.llave) return 'El enlace no corresponde a esta lista. Cópialo de nuevo en tu celular.';
    if (e.estado === 401) return 'GitHub no aceptó el permiso. Puede haber vencido: crea otro.';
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
      try { var r = await Casa.leerLista(llave, token); if (!enCola) { doc = r.doc; pintar(); } } catch (x) { /* se mantiene lo que hay */ }
    });
  }

  function fila(u, t, hecho, nota, alTocar) {
    var li = document.createElement('li'), b = document.createElement('button'), i = document.createElement('i'), s = document.createElement('span');
    b.type = 'button'; b.className = 'item'; b.setAttribute('aria-pressed', hecho); i.innerHTML = VISTO; s.textContent = t;
    b.appendChild(i); b.appendChild(s);
    if (nota) { var n = document.createElement('small'); n.textContent = nota; b.appendChild(n); }
    b.onclick = function () { alTocar(!hecho); };
    li.appendChild(b); u.appendChild(li);
  }
  function marcar(campo, t) {
    return function (v) { cambiar(function (d) { d[campo].forEach(function (x) { if (x.id === t.id) x.h = v; }); }); };
  }
  function agregar(campo, textos) {
    var ns = textos.map(function (t) { return { id: id(), t: t }; });
    cambiar(function (d) { ns.forEach(function (n) { if (!d[campo].some(function (x) { return x.id === n.id; })) d[campo].push({ id: n.id, t: n.t }); }); });
  }
  function limpiar(campo) {
    var ids = doc[campo].filter(function (t) { return t.h; }).map(function (t) { return t.id; });
    cambiar(function (d) { d[campo] = d[campo].filter(function (t) { return ids.indexOf(t.id) < 0; }); });
  }
  function pintar() {
    var dia = Casa.hoy(), delDia = Casa.tocanHoy(doc), rec = Casa.recadoVigente(doc), u = $('tareas');
    $('recado').hidden = !rec; $('recado').textContent = rec ? rec.t : '';
    u.textContent = '';
    delDia.forEach(function (t) {
      fila(u, t.t, t.hecha === dia, 'Se repite', function (v) {
        cambiar(function (d) { d.repetidas.forEach(function (x) { if (x.id === t.id) x.hecha = v ? dia : null; }); });
      });
    });
    doc.tareas.forEach(function (t) { fila(u, t.t, !!t.h, '', marcar('tareas', t)); });
    $('sinTareas').hidden = delDia.length + doc.tareas.length > 0;
    $('limpiarTareas').hidden = !doc.tareas.some(function (t) { return t.h; });

    u = $('compras'); u.textContent = '';
    doc.compras.forEach(function (t) { fila(u, t.t, !!t.h, '', marcar('compras', t)); });
    $('sinCompras').hidden = doc.compras.length > 0;
    $('limpiarCompras').hidden = !doc.compras.some(function (t) { return t.h; });

    // Solo ofrece lo que todavía no está en la lista.
    var estan = doc.compras.map(function (t) { return t.t.toLowerCase(); });
    $('rapidas').textContent = '';
    FRECUENTES.forEach(function (f) {
      if (estan.indexOf(f.toLowerCase()) >= 0) return;
      var b = document.createElement('button'); b.type = 'button'; b.textContent = '+ ' + f; b.setAttribute('aria-label', 'Agregar ' + f);
      b.onclick = function () { agregar('compras', [f]); };
      $('rapidas').appendChild(b);
    });
  }

  $('fTarea').onsubmit = function (e) {
    e.preventDefault(); var t = $('tarea').value.trim(); if (!t) return;
    $('tarea').value = ''; agregar('tareas', [t]);
  };
  $('fCompra').onsubmit = function (e) {
    e.preventDefault();
    // Separa por comas, salvo en números como 1,5.
    var ts = $('compra').value.split(/,(?!\d)/).map(function (t) { return t.trim(); }).filter(Boolean); if (!ts.length) return;
    $('compra').value = ''; agregar('compras', ts);
  };
  $('limpiarTareas').onclick = function () { limpiar('tareas'); };
  $('limpiarCompras').onclick = function () { limpiar('compras'); };

  function mostrar() { $('inicio').hidden = true; $('app').hidden = false; pintar(); }
  $('fConectar').onsubmit = async function (e) {
    e.preventDefault();
    var m = $('llave').value.trim().match(/(?:^|[#&]k=)([A-Za-z0-9_-]{43})$/), k = m ? m[1] : llave, t = $('token').value.trim();
    if (!Casa.llaveValida(k)) { estado('Pega el enlace para la lista táctil.', true); return; }
    if (!t) { estado('Pega el permiso de GitHub.', true); return; }
    $('conectar').disabled = true; estado('Conectando…');
    try {
      doc = (await Casa.leerLista(k, t)).doc;
      localStorage.setItem('casa_llave', llave = k); localStorage.setItem('casa_token', token = t);
      $('llave').value = $('token').value = ''; mostrar(); estado('Conectado');
    } catch (x) { estado(explicar(x), true); } finally { $('conectar').disabled = false; }
  };

  async function refrescar() {
    if (!token || !llave || enCola || document.hidden) return;
    try {
      var r = await Casa.leerLista(llave, token);
      if (enCola) return;
      var cambio = !doc || JSON.stringify(doc) !== JSON.stringify(r.doc);
      doc = r.doc; if (cambio || $('app').hidden) mostrar();
      if ($('estado').className === 'mal' || $('estado').textContent === 'Cargando…') estado('');
    } catch (e) { if (!enCola) estado(e instanceof TypeError ? 'Sin conexión. Se reintenta solo.' : explicar(e), true); }
  }
  function version() {
    Casa.revisarVersion(function () { return !enCola && !['llave', 'token', 'tarea', 'compra'].some(function (c) { return $(c).value; }); });
  }
  var dia = Casa.hoy();
  function reloj() {
    $('hora').textContent = new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    if (dia !== Casa.hoy()) { dia = Casa.hoy(); if (doc) pintar(); }
  }

  var k = Casa.llaveDeDireccion();
  if (k) {
    history.replaceState(null, '', location.pathname);
    if (!llave || llave === k || confirm('Esta pantalla ya tiene otra lista. ¿Cambiar a la del enlace?')) localStorage.setItem('casa_llave', llave = k);
  }
  $('pLlave').hidden = !!llave;
  if (token && llave) { estado('Cargando…'); refrescar(); } else $('inicio').hidden = false;
  reloj(); setInterval(reloj, 1000); setInterval(refrescar, 3e4); version(); setInterval(version, 6e5);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { refrescar(); version(); } });
  window.addEventListener('beforeunload', function (e) { if (enCola) e.preventDefault(); });
})();
