// Temporizadores de cocina. En la app Casa la alarma la da Android (CasaApp), aunque se cierre la página.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, app = window.CasaApp, CLAVE = 'casa_cocina';
  var COMIDAS = [['Té', 3], ['Huevo a la copa', 4], ['Fideos', 10], ['Huevo duro', 12], ['Arroz', 20], ['Papas', 25], ['Horno', 45]];
  var relojes = [], minutos = 7, audio = null, sonando = null, firma = '', encendida = false;
  try { relojes = JSON.parse(localStorage.getItem(CLAVE)) || []; } catch (e) { relojes = []; }

  function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(relojes)); } catch (e) { /* siguen en pantalla */ } }
  function queda(r) { return r.pausa !== null ? r.pausa : r.fin - Date.now(); }
  function texto(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, dos = function (n) { return ('0' + n).slice(-2); };
    return (h ? h + ':' + dos(m) : m) + ':' + dos(s % 60);
  }
  function programar(r) { if (app) app.programar(r.id, String(r.fin), r.n); }
  function cancelar(r) { if (app) app.cancelar(r.id); }

  // Fuera de la app, el aviso suena desde la página y necesita que siga abierta.
  function pitar() {
    if (!audio) return;
    [0, .25, .5].forEach(function (d) {
      var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d;
      o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.5, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .2);
      o.start(t); o.stop(t + .22);
    });
  }
  function sonido(si) {
    if (app) return;
    if (si && !sonando) { pitar(); sonando = setInterval(pitar, 1500); }
    if (!si && sonando) { clearInterval(sonando); sonando = null; }
  }

  function iniciar(n, min) {
    if (!app && !audio) { var A = window.AudioContext || window.webkitAudioContext; if (A) audio = new A(); }
    if (audio && audio.state === 'suspended') audio.resume();
    var r = { id: Math.floor(Math.random() * 2e9), n: n, fin: Date.now() + min * 6e4, pausa: null };
    relojes.push(r); programar(r); guardar(); pintar();
  }
  function boton(t, fn) { var b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = fn; return b; }
  function quitar(r) {
    var listo = queda(r) <= 0;
    cancelar(r); relojes = relojes.filter(function (x) { return x !== r; }); guardar();
    if (app && listo) app.callar();
    pintar();
  }
  // Vuelve a armar las tarjetas solo si cambió algo más que los segundos, para no perder toques.
  function pintar() {
    var orden = relojes.slice().sort(function (a, b) { return queda(a) - queda(b); });
    var f = orden.map(function (r) { return [r.id, r.pausa !== null, queda(r) <= 0].join(); }).join('|');
    if (f !== firma) {
      firma = f; $('relojes').textContent = '';
      orden.forEach(function (r) {
        var c = document.createElement('div'), h = document.createElement('h3'), t = document.createElement('div'), b = document.createElement('div'), listo = queda(r) <= 0;
        c.className = 'reloj' + (listo ? ' listo' : ''); h.textContent = r.n; t.className = 'tiempo'; t.dataset.id = r.id; b.className = 'botones';
        if (listo) b.appendChild(boton('Parar', function () { quitar(r); }));
        b.appendChild(boton('+1 min', function () {
          if (queda(r) <= 0) { if (app) app.callar(); r.fin = Date.now() + 6e4; } else if (r.pausa !== null) r.pausa += 6e4; else r.fin += 6e4;
          if (r.pausa === null) { cancelar(r); programar(r); }
          guardar(); pintar();
        }));
        if (!listo) {
          b.appendChild(boton(r.pausa !== null ? 'Seguir' : 'Pausar', function () {
            if (r.pausa !== null) { r.fin = Date.now() + r.pausa; r.pausa = null; programar(r); } else { r.pausa = Math.max(1000, queda(r)); cancelar(r); }
            guardar(); pintar();
          }));
          b.appendChild(boton('Quitar', function () { quitar(r); }));
        }
        c.appendChild(h); c.appendChild(t); c.appendChild(b); $('relojes').appendChild(c);
      });
    }
    orden.forEach(function (r) {
      var t = $('relojes').querySelector('[data-id="' + r.id + '"]'), q = queda(r), s = q > 0 ? texto(q) : '¡Listo!';
      if (t && t.textContent !== s) t.textContent = s;
    });
    $('sinRelojes').hidden = relojes.length > 0;
    sonido(relojes.some(function (r) { return queda(r) <= 0; }));
    var activa = relojes.some(function (r) { return r.pausa === null; });
    if (app && activa !== encendida) app.mantener(encendida = activa);
  }

  COMIDAS.forEach(function (c) { $('comidas').appendChild(boton(c[0] + ' · ' + c[1] + ' min', function () { iniciar(c[0], c[1]); })); });
  [1, 5, 10, 15, 30, 60].forEach(function (m) { $('minutos').appendChild(boton(String(m), function () { iniciar(m === 1 ? '1 minuto' : m + ' minutos', m); })); });
  function ajuste() { $('cuanto').textContent = minutos + ' min'; }
  $('menos').onclick = function () { minutos = Math.max(1, minutos - 1); ajuste(); };
  $('mas').onclick = function () { minutos = Math.min(240, minutos + 1); ajuste(); };
  $('partir').onclick = function () { iniciar(minutos === 1 ? '1 minuto' : minutos + ' minutos', minutos); };
  ajuste();

  function reloj() { $('hora').textContent = new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); pintar(); }
  reloj(); setInterval(reloj, 250);
  function version() { Casa.revisarVersion(function () { return !relojes.length; }); }
  version(); setInterval(version, 6e5);
})();
