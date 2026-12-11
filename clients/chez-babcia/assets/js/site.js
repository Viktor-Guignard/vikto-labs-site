/* Chez Babcia — maquette Vikto Labs
   La page est livrée avec son contenu déjà écrit dans le HTML (lisible sans
   JavaScript, affichage immédiat). Ce script relit content.json et met la
   page à jour : pour changer un texte, une photo ou une liste, on ne touche
   qu'à content.json.

   Attributs utilisés dans index.html :
     data-c="a.b"          texte de l'élément
     data-c-href="a.b"     lien de l'élément
     data-show="a.b"       élément masqué si la valeur est vide ou false
     data-img="a.b"        emplacement photo { src, alt, placeholder }
     data-list="a.b"       liste : un enfant par entrée (data-f, data-f-img)
     data-maps="dir|place" lien Google Maps construit depuis l'adresse
     data-hide-empty       bloc masqué quand sa liste est vide

   Outil : ouvrir index.html?bake télécharge un index.html dont le contenu
   de secours est réaligné sur content.json (à remplacer dans le dossier). */
(function () {
  "use strict";

  function get(obj, path) {
    if (path === ".") return obj;
    return path.split(".").reduce(function (o, k) {
      return o == null ? undefined : o[k];
    }, obj);
  }

  function setText(el, value) {
    var text = value == null ? "" : String(value);
    if (el.textContent !== text) el.textContent = text;
  }

  function setAttr(el, name, value) {
    if (value != null && el.getAttribute(name) !== String(value)) el.setAttribute(name, value);
  }

  function setImage(fig, img) {
    if (!img) return;
    var what = fig.querySelector(".ph__what");
    if (what && img.placeholder) setText(what, img.placeholder);
    var tag = fig.querySelector("img");
    if (img.src) {
      if (!tag) {
        tag = document.createElement("img");
        tag.loading = "lazy";
        tag.decoding = "async";
        fig.appendChild(tag);
      }
      setAttr(tag, "src", img.src);
      setAttr(tag, "alt", img.alt || "");
      fig.classList.add("ph--filled");
    } else if (tag) {
      tag.remove();
      fig.classList.remove("ph--filled");
    }
  }

  function fillItem(el, item) {
    var fields = Array.prototype.slice.call(el.querySelectorAll("[data-f]"));
    if (el.hasAttribute("data-f")) fields.unshift(el);
    fields.forEach(function (f) {
      setText(f, get(item, f.getAttribute("data-f")));
    });
    el.querySelectorAll("[data-f-img]").forEach(function (fig) {
      setImage(fig, get(item, fig.getAttribute("data-f-img")));
    });
  }

  function fillList(listEl, items) {
    items = Array.isArray(items) ? items : [];
    var model = listEl.firstElementChild;
    if (!model) return;
    // Les entrées sont mises à jour par position : rien ne bouge si rien ne change.
    for (var i = 0; i < items.length; i++) {
      var child = listEl.children[i];
      if (!child) {
        child = model.cloneNode(true);
        listEl.appendChild(child);
      }
      child.hidden = false;
      fillItem(child, items[i]);
    }
    while (listEl.children.length > Math.max(items.length, 1)) listEl.lastElementChild.remove();
    if (items.length === 0) listEl.firstElementChild.hidden = true;
    var box = listEl.closest("[data-hide-empty]");
    if (box) box.hidden = items.length === 0;
  }

  function addressQuery(b) {
    return [b.street, [b.postalCode, b.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  }

  function placeQuery(b) {
    return [b.name, addressQuery(b)].filter(Boolean).join(", ");
  }

  function mapsUrl(kind, b) {
    var q = encodeURIComponent(placeQuery(b));
    if (kind === "dir") return "https://www.google.com/maps/dir/?api=1&destination=" + q;
    // Carte intégrée : l'adresse seule, pour un repère posé au bon numéro.
    if (kind === "embed") return "https://www.google.com/maps?q=" + encodeURIComponent(addressQuery(b)) + "&z=16&output=embed";
    return "https://www.google.com/maps/search/?api=1&query=" + q;
  }

  // Données structurées : uniquement ce qui figure dans content.json.
  function jsonLd(data) {
    var b = data.business;
    var ld = {
      "@context": "https://schema.org",
      "@type": "Bakery",
      name: b.name,
      description: data.meta.description
    };
    if (b.signature) ld.slogan = b.signature;
    if (b.url) ld.url = b.url;
    ld.address = {
      "@type": "PostalAddress",
      streetAddress: b.street,
      postalCode: b.postalCode,
      addressLocality: b.city,
      addressCountry: b.country
    };
    if (b.instagram && b.instagram.url) ld.sameAs = [b.instagram.url];
    return ld;
  }

  function render(data) {
    var b = data.business;

    if (document.title !== data.meta.title) document.title = data.meta.title;
    var desc = document.querySelector('meta[name="description"]');
    if (desc) setAttr(desc, "content", data.meta.description);

    // Les listes d'abord : leurs entrées peuvent contenir d'autres attributs.
    document.querySelectorAll("[data-list]").forEach(function (el) {
      fillList(el, get(data, el.getAttribute("data-list")));
    });
    document.querySelectorAll("[data-c]").forEach(function (el) {
      setText(el, get(data, el.getAttribute("data-c")));
    });
    document.querySelectorAll("[data-c-href]").forEach(function (el) {
      setAttr(el, "href", get(data, el.getAttribute("data-c-href")));
    });
    document.querySelectorAll("[data-show]").forEach(function (el) {
      var v = get(data, el.getAttribute("data-show"));
      el.hidden = !v;
    });
    document.querySelectorAll("[data-img]").forEach(function (el) {
      setImage(el, get(data, el.getAttribute("data-img")));
    });
    document.querySelectorAll("[data-maps]").forEach(function (el) {
      setAttr(el, "href", mapsUrl(el.getAttribute("data-maps"), b));
    });

    var ldEl = document.getElementById("ld-bakery");
    if (ldEl) {
      var next = JSON.stringify(jsonLd(data), null, 2);
      var same = false;
      try { same = JSON.stringify(JSON.parse(ldEl.textContent), null, 2) === next; } catch (e) { /* réécrit ci-dessous */ }
      if (!same) ldEl.textContent = "\n" + next + "\n";
    }

    initMap(data);
  }

  // La carte Google Maps n'est chargée qu'au clic : aucune requête tierce avant.
  var mapReady = false;
  function initMap(data) {
    var open = document.querySelector("[data-map-open]");
    if (!open || mapReady) return;
    mapReady = true;
    open.addEventListener("click", function (e) {
      var box = open.closest(".map");
      if (!box) return;
      e.preventDefault();
      var frame = document.createElement("iframe");
      frame.src = mapsUrl("embed", data.business);
      frame.title = "Carte Google Maps : " + placeQuery(data.business);
      frame.loading = "lazy";
      frame.referrerPolicy = "no-referrer-when-downgrade";
      frame.setAttribute("allowfullscreen", "");
      box.textContent = "";
      box.appendChild(frame);
      frame.focus();
    });
  }

  function bake() {
    var html = "<!DOCTYPE html>\n" + document.documentElement.outerHTML + "\n";
    var link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    link.download = "index.html";
    link.click();
  }

  function start() {
    fetch("content.json", { cache: "no-cache" })
      .then(function (r) {
        if (!r.ok) throw new Error("content.json : " + r.status);
        return r.json();
      })
      .then(function (data) {
        render(data);
        if (/[?&]bake\b/.test(location.search)) bake();
      })
      .catch(function (err) {
        // En cas d'échec, la page garde le contenu écrit dans le HTML.
        if (window.console) console.warn("Contenu non mis à jour :", err.message);
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
