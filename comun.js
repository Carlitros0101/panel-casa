// Cifrado y acceso a GitHub, compartido por el panel (index.html) y la lista (lista.html).
// Los datos privados viven cifrados (AES-256-GCM) en la rama "datos". La llave nunca se sube:
// va en la dirección después de "#", que el navegador no envía a ningún servidor.
window.Casa = (function () {
  'use strict';
  // Al publicar una versión nueva: subir este número, version.json y los ?v= de los HTML.
  var VERSION = 11;
  var REPO = 'Carlitros0101/panel-casa', RAMA = 'datos', LISTA = 'lista.bin';
  var local = location.hostname === 'localhost';
  var API = (local ? '/api' : 'https://api.github.com') + '/repos/' + REPO + '/';
  var RAW = (local ? '/raw/' : 'https://raw.githubusercontent.com/') + REPO + '/' + RAMA + '/';

  // Sin esto, GitHub firma cada guardado con el correo real de la cuenta y queda público.
  var AUTOR = { name: 'Panel', email: '191132452+Carlitros0101@users.noreply.github.com' };

  function aBase64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(s);
  }
  function deBase64(t) {
    var s = atob(t.replace(/\s/g, '')), b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  function nuevaLlave() {
    return aBase64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  }
  function llaveValida(k) { return /^[A-Za-z0-9_-]{43}$/.test(k || ''); }
  function llaveDeDireccion() {
    var m = location.hash.match(/[#&]k=([A-Za-z0-9_-]+)/);
    return m && llaveValida(m[1]) ? m[1] : null;
  }
  function importar(k) {
    return crypto.subtle.importKey('raw', deBase64(k.replace(/-/g, '+').replace(/_/g, '/') + '='), 'AES-GCM', false, ['encrypt', 'decrypt']);
  }
  // El nombre del archivo queda autenticado: no se puede cambiar un archivo por otro.
  function modo(iv, nombre) { return { name: 'AES-GCM', iv: iv, additionalData: new TextEncoder().encode(nombre) }; }
  async function cifrar(k, nombre, bytes) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var c = new Uint8Array(await crypto.subtle.encrypt(modo(iv, nombre), await importar(k), bytes));
    var r = new Uint8Array(12 + c.length);
    r.set(iv); r.set(c, 12);
    return r;
  }
  async function descifrar(k, nombre, bytes) {
    return new Uint8Array(await crypto.subtle.decrypt(modo(bytes.subarray(0, 12), nombre), await importar(k), bytes.subarray(12)));
  }

  function fallo(estado) { var e = new Error('GitHub respondió ' + estado); e.estado = estado; return e; }
  async function pedir(token, metodo, nombre, cuerpo) {
    var h = { Accept: 'application/vnd.github+json' };
    if (token) h.Authorization = 'Bearer ' + token;
    if (cuerpo) h['Content-Type'] = 'application/json';
    var r = await fetch(API + 'contents/' + nombre + (metodo === 'GET' ? '?ref=' + RAMA : ''), {
      method: metodo, headers: h, cache: 'no-store', body: cuerpo ? JSON.stringify(cuerpo) : undefined
    });
    if (!r.ok) throw fallo(r.status);
    return r.json();
  }
  function subir(token, nombre, bytes, sha) {
    var c = { message: 'Actualizar datos', branch: RAMA, content: aBase64(bytes), author: AUTOR, committer: AUTOR };
    if (sha) c.sha = sha;
    return pedir(token, 'PUT', nombre, c);
  }
  async function borrar(token, nombre) {
    var a = await pedir(token, 'GET', nombre);
    return pedir(token, 'DELETE', nombre, { message: 'Borrar archivo', branch: RAMA, sha: a.sha, author: AUTOR, committer: AUTOR });
  }
  async function crudo(nombre) {
    var r = await fetch(RAW + nombre);
    if (!r.ok) throw fallo(r.status);
    return new Uint8Array(await r.arrayBuffer());
  }

  function ordenar(d) {
    d = d || {};
    // Conserva los campos que esta versión no conozca.
    var r = Object.assign({}, d);
    ['tareas', 'cumple', 'fotos', 'repetidas', 'compras'].forEach(function (c) { if (!Array.isArray(r[c])) r[c] = []; });
    if (!r.recado || typeof r.recado.t !== 'string') r.recado = null;
    return r;
  }
  // GitHub puede alterar los binarios pequeños al leerlos con "contents" (los toma por texto y
  // cambia su codificación). Por eso la lista se guarda como texto base64. Las primeras
  // versiones eran binarias: esas se leen completas desde "git/blobs".
  async function abrirSobre(bytes, sha, token) {
    var t = new TextDecoder().decode(bytes);
    if (/^[A-Za-z0-9+\/=\s]+$/.test(t)) return deBase64(t);
    if (!sha) return bytes;
    var h = { Accept: 'application/vnd.github+json' };
    if (token) h.Authorization = 'Bearer ' + token;
    var r = await fetch(API + 'git/blobs/' + sha, { headers: h });
    if (!r.ok) throw fallo(r.status);
    return deBase64((await r.json()).content);
  }
  // Devuelve {doc, sha}. Sin token usa la copia pública si GitHub limita las consultas.
  async function leerLista(k, token) {
    var bytes, sha = null;
    try {
      var a = await pedir(token, 'GET', LISTA);
      bytes = deBase64(a.content); sha = a.sha;
    } catch (e) {
      if (token || (e.estado !== 403 && e.estado !== 429)) throw e;
      bytes = await crudo(LISTA);
    }
    bytes = await abrirSobre(bytes, sha, token);
    var claro;
    try { claro = await descifrar(k, LISTA, bytes); } catch (e) { var x = new Error('La llave no corresponde a esta lista'); x.llave = true; throw x; }
    return { doc: ordenar(JSON.parse(new TextDecoder().decode(claro))), sha: sha };
  }
  async function guardarLista(k, token, doc, sha) {
    var c = await cifrar(k, LISTA, new TextEncoder().encode(JSON.stringify(ordenar(doc))));
    return subir(token, LISTA, new TextEncoder().encode(aBase64(c)), sha);
  }
  // Aplica "fn" sobre la versión más reciente y reintenta si otro equipo guardó al mismo tiempo.
  async function cambiarLista(k, token, fn) {
    for (var i = 0; ; i++) {
      var r = await leerLista(k, token);
      fn(r.doc);
      try { await guardarLista(k, token, r.doc, r.sha); return r.doc; } catch (e) {
        if ((e.estado !== 409 && e.estado !== 422) || i >= 4) throw e;
      }
    }
  }
  function rutaFoto(id) { return 'fotos/' + id + '.bin'; }
  async function leerFoto(k, id) {
    if (!/^[a-z0-9]{8,40}$/.test(id)) throw new Error('Foto no válida');
    return new Blob([await descifrar(k, rutaFoto(id), await crudo(rutaFoto(id)))], { type: 'image/jpeg' });
  }
  async function guardarFoto(k, token, id, bytes) { return subir(token, rutaFoto(id), await cifrar(k, rutaFoto(id), bytes)); }

  async function idsSubidos(token) {
    try {
      return (await pedir(token, 'GET', 'fotos')).map(function (a) { return a.name.replace(/\.bin$/, ''); });
    } catch (e) { if (e.estado === 404) return []; throw e; }
  }
  async function existeLista(token) {
    try { return (await pedir(token, 'GET', LISTA)).sha; } catch (e) { if (e.estado === 404) return null; throw e; }
  }
  // Fecha local como AAAA-MM-DD.
  function hoy() {
    var f = new Date();
    return f.getFullYear() + '-' + ('0' + (f.getMonth() + 1)).slice(-2) + '-' + ('0' + f.getDate()).slice(-2);
  }
  // Pendientes repetidos que tocan hoy.
  function tocanHoy(doc) {
    var d = new Date().getDay();
    return doc.repetidas.filter(function (r) { return Array.isArray(r.dias) && r.dias.indexOf(d) >= 0; });
  }
  function recadoVigente(doc) { return doc.recado && (!doc.recado.hasta || doc.recado.hasta > Date.now()) ? doc.recado : null; }

  // Si hay una versión publicada más nueva, vuelve a cargar la página sin usar la copia guardada.
  async function revisarVersion(puede) {
    try {
      var r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      var v = (await r.json()).v;
      if (typeof v !== 'number' || v <= VERSION || (puede && !puede())) return;
      var a = JSON.parse(localStorage.getItem('casa_version') || '{}');
      if (a.v === v && Date.now() - a.t < 6e5) return; // ya se intentó hace poco
      localStorage.setItem('casa_version', JSON.stringify({ v: v, t: Date.now() }));
      location.replace(location.pathname + '?v=' + v + location.hash);
    } catch (e) { /* se vuelve a revisar más tarde */ }
  }
  return {
    hoy: hoy, tocanHoy: tocanHoy, recadoVigente: recadoVigente, revisarVersion: revisarVersion,
    nuevaLlave: nuevaLlave, llaveValida: llaveValida, llaveDeDireccion: llaveDeDireccion,
    leerLista: leerLista, guardarLista: guardarLista, cambiarLista: cambiarLista, existeLista: existeLista, idsSubidos: idsSubidos,
    leerFoto: leerFoto, guardarFoto: guardarFoto,
    borrarFoto: function (token, id) { return borrar(token, rutaFoto(id)); }
  };
})();
