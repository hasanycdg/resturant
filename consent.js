/*
 * Hagis Pizza & Döner – DSGVO Consent-Manager
 * Lädt nicht-notwendige Dienste (Google Analytics, Curator.io, Elfsight,
 * Google Maps) erst NACH ausdrücklicher Zustimmung. Ablehnen ist
 * gleichwertig möglich. Auswahl wird lokal gespeichert.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "hagis-consent"; // Werte: "accepted" | "rejected"
  var GA_ID = "G-CBM5F1KNLP";

  function getChoice() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }

  function saveChoice(value) {
    try { localStorage.setItem(STORAGE_KEY, value); } catch (e) {}
  }

  // Google Analytics laden + Signal für seitenspezifische Widgets senden
  function loadServices() {
    window.hagisConsent = "accepted";

    var ga = document.createElement("script");
    ga.async = true;
    ga.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
    document.head.appendChild(ga);

    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    window.gtag = gtag;
    gtag("js", new Date());
    gtag("config", GA_ID);

    // Curator, Elfsight und Google Maps hören auf dieses Event
    document.dispatchEvent(new CustomEvent("hagis-consent-granted"));
  }

  function removeBanner() {
    var el = document.getElementById("consent-banner");
    if (el && el.parentNode) { el.parentNode.removeChild(el); }
  }

  function decide(value) {
    saveChoice(value);
    removeBanner();
    if (value === "accepted" && window.hagisConsent !== "accepted") { loadServices(); }
    if (value === "rejected") {
      if (window.hagisConsent === "accepted") { location.reload(); }
      window.hagisConsent = "rejected";
    }
  }

  function buildBanner() {
    var banner = document.createElement("div");
    banner.id = "consent-banner";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-live", "polite");
    var english = document.documentElement.lang === "en";
    banner.setAttribute("aria-label", english ? "Cookies and external services" : "Hinweis zu Cookies und Diensten");

    banner.innerHTML =
      '<div class="consent-inner">' +
        '<div class="consent-text">' +
          (english
            ? '<strong>Cookies at Hagis</strong>With your permission, we load Google Analytics, maps, reviews and social media. This shares data with third parties. <a href="datenschutz.html">Privacy policy</a>'
            : '<strong>Cookies bei Hagis</strong>Nur mit Ihrer Zustimmung laden wir Google Analytics, Karten, Bewertungen und Social Media. Dabei gehen Daten an Dritte. <a href="datenschutz.html">Datenschutz</a>') +
        '</div>' +
        '<div class="consent-actions">' +
          '<button type="button" id="consent-reject" class="consent-btn consent-btn--ghost">' + (english ? 'Reject' : 'Ablehnen') + '</button>' +
          '<button type="button" id="consent-accept" class="consent-btn consent-btn--primary">' + (english ? 'Accept all' : 'Alle akzeptieren') + '</button>' +
        '</div>' +
      '</div>';

    document.body.prepend(banner);


    document.getElementById("consent-accept")
      .addEventListener("click", function () { decide("accepted"); });
    document.getElementById("consent-reject")
      .addEventListener("click", function () { decide("rejected"); });
  }

  document.addEventListener("hagis-language-change", function () {
    if (document.getElementById("consent-banner")) {
      removeBanner();
      buildBanner();
    }
  });

  function showBanner() {
    if (document.body) { buildBanner(); }
    else { document.addEventListener("DOMContentLoaded", buildBanner); }
  }

  // Erlaubt das erneute Öffnen der Auswahl (z. B. Link im Footer)
  window.openConsentSettings = function () {
    removeBanner();
    buildBanner();
    document.getElementById("consent-reject").focus();
  };

  // Footer-Links mit Klasse "js-consent-settings" verdrahten
  function wireSettingsLinks() {
    var links = document.querySelectorAll(".js-consent-settings");
    for (var i = 0; i < links.length; i++) {
      links[i].addEventListener("click", function (e) {
        e.preventDefault();
        window.openConsentSettings();
      });
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wireSettingsLinks);
  } else {
    wireSettingsLinks();
  }

  // Ablauf
  var choice = getChoice();
  if (choice === "accepted") {
    loadServices();
  } else if (choice === "rejected") {
    window.hagisConsent = "rejected";
  } else {
    showBanner();
  }
})();
