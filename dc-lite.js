/* dc-lite: motor leve que desenha as páginas do Casal da Casa (modelo + lógica) e atualiza só o que muda. */
(function () {
  'use strict';
  var pending = false, first = true;
  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (o) { Object.assign(this.state, o || {}); schedule(); };
  DCLogic.prototype.forceUpdate = function () { schedule(); };
  window.DCLogic = DCLogic;

  var logicEl = document.getElementById('logic');
  var defs = {};
  try { defs = JSON.parse(logicEl.getAttribute('data-props') || '{}'); } catch (e) {}
  var props = {};
  Object.keys(defs).forEach(function (k) { if (k.charAt(0) !== '$' && defs[k] && 'default' in defs[k]) props[k] = defs[k].default; });
  var Component = new Function('DCLogic', logicEl.textContent + '\nreturn Component;')(DCLogic);
  var comp = new Component(props);
  if (!comp.props) comp.props = props;
  if (!comp.state) comp.state = {};

  var tpl = document.getElementById('tpl').content;
  var app = document.getElementById('app');
  var kept = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
  var EV = { onclick: 'click', onchange: 'input', oninput: 'input', onsubmit: 'submit', onmouseenter: 'mouseenter', onmouseleave: 'mouseleave', onkeydown: 'keydown' };

  function schedule() { if (!pending) { pending = true; requestAnimationFrame(render); } }
  function lookup(path, scope) {
    path = path.trim();
    if (path === 'true') return true; if (path === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return +path;
    var v = scope, parts = path.split('.');
    for (var i = 0; i < parts.length; i++) { if (v == null) return undefined; v = v[parts[i]]; }
    return v;
  }
  var ONE = /^\{\{\s*([^}]+?)\s*\}\}$/, HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  function interp(str, scope) {
    var m = str.match(ONE); if (m) return lookup(m[1], scope);
    return str.replace(HOLE, function (_, p) { var v = lookup(p, scope); return v == null ? '' : v; });
  }
  function listen(el, type) {
    el.__t = el.__t || {};
    if (el.__t[type]) return;
    el.__t[type] = true;
    el.addEventListener(type, function (e) { var f = el.__h && el.__h[type]; if (typeof f === 'function') f(e); });
  }
  function build(node, scope, out) {
    if (node.nodeType === 3) {
      var tv = node.nodeValue;
      out.appendChild(document.createTextNode(tv.indexOf('{{') >= 0 ? String(interp(tv, scope) == null ? '' : interp(tv, scope)) : tv));
      return;
    }
    if (node.nodeType !== 1) return;
    var tag = node.localName;
    if (tag === 'sc-for') {
      var list = interp(node.getAttribute('list') || '', scope) || [];
      var as = node.getAttribute('as') || 'item';
      for (var i = 0; i < list.length; i++) {
        var sc = Object.create(scope); sc[as] = list[i]; sc.$index = i;
        for (var c = node.firstChild; c; c = c.nextSibling) build(c, sc, out);
      }
      return;
    }
    if (tag === 'sc-if') {
      if (interp(node.getAttribute('value') || '', scope)) for (var c2 = node.firstChild; c2; c2 = c2.nextSibling) build(c2, scope, out);
      return;
    }
    var svgNS = 'http://www.w3.org/2000/svg';
    var el = node.namespaceURI === svgNS ? document.createElementNS(svgNS, tag) : document.createElement(tag);
    if (kept && node.hasAttribute && node.hasAttribute('data-keep')) {
      if (kept.has(node)) { el.__skip = true; out.appendChild(el); return; }
      kept.add(node);
    }
    for (var a = 0; a < node.attributes.length; a++) {
      var at = node.attributes[a], name = at.name, val = at.value;
      if (name.indexOf('hint-') === 0) continue;
      var lname = name.toLowerCase();
      if (EV[lname]) {
        var fn = interp(val, scope);
        if (typeof fn === 'function') { el.__h = el.__h || {}; el.__h[EV[lname]] = fn; listen(el, EV[lname]); }
        continue;
      }
      var v = val.indexOf('{{') >= 0 ? interp(val, scope) : val;
      if (v === false || v == null) continue;
      if (name === 'value' && tag === 'input') el.value = String(v);
      el.setAttribute(name, String(v));
    }
    for (var ch = node.firstChild; ch; ch = ch.nextSibling) build(ch, scope, el);
    out.appendChild(el);
  }
  function morphAttrs(a, b) {
    var i, at;
    for (i = 0; i < b.attributes.length; i++) { at = b.attributes[i]; if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value); }
    for (i = a.attributes.length - 1; i >= 0; i--) { at = a.attributes[i]; if (!b.hasAttribute(at.name)) a.removeAttribute(at.name); }
  }
  function morphChildren(o, n) {
    var oc = Array.prototype.slice.call(o.childNodes), nc = Array.prototype.slice.call(n.childNodes);
    for (var i = 0; i < nc.length; i++) {
      var a = oc[i], b = nc[i];
      if (!a) { o.appendChild(b); continue; }
      if (b.__skip) continue;
      if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { o.replaceChild(b, a); continue; }
      if (a.nodeType === 3) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; continue; }
      if (a.nodeType === 1) {
        morphAttrs(a, b);
        a.__h = b.__h;
        if (b.__h) Object.keys(b.__h).forEach(function (t) { listen(a, t); });
        if (a.localName === 'input' && a.value !== b.value) a.value = b.value;
        morphChildren(a, b);
      }
    }
    for (var j = oc.length - 1; j >= nc.length; j--) o.removeChild(oc[j]);
  }
  function render() {
    pending = false;
    var vals = comp.renderVals ? comp.renderVals() : {};
    var holder = document.createElement('div');
    for (var c = tpl.firstChild; c; c = c.nextSibling) build(c, vals, holder);
    if (first) { while (holder.firstChild) app.appendChild(holder.firstChild); first = false; if (comp.componentDidMount) comp.componentDidMount(); }
    else morphChildren(app, holder);
  }
  render();
  if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(function () { t.scrollIntoView(); }, 60); }
})();
