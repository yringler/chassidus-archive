/**
 * Page views for stats.torahlearningtools.com: Counterscale, deployed from the torahlearningtools repo's
 * `apps/stats` (no cookies, nothing personal). Every site puts `<script>${STATS_SNIPPET}</script>` in its
 * `<head>`, `statsCspHash()` (from `@tlt/ui/node`) and `STATS_ORIGIN` in its CSP `script-src`, and
 * `STATS_ORIGIN` in `connect-src` (the tracker sends with XHR).
 *
 * After the page loads, the snippet adds the tracker with the page's host as the Counterscale site ID. It
 * does nothing on any other host (localhost, workers.dev previews) and nothing inside the Android or family
 * apps (their store listings promise no analytics). The same snippet is on the torahlearningtools and
 * shaar-hayichud-sections sites; keep them alike.
 */
export const STATS_ORIGIN = 'https://stats.torahlearningtools.com';

export const STATS_SNIPPET =
  '(function(){function load(){' +
  'var h=location.hostname.replace(/^www\\./,"");' +
  'if(!/(^|\\.)(torahlearningtools|shaarhayichudresources)\\.com$/.test(h))return;' +
  'if("TLTFamily"in window||/TorahLearningTools(Android|Family)\\//.test(navigator.userAgent))return;' +
  'var s=document.createElement("script");s.id="counterscale-script";' +
  `s.src="${STATS_ORIGIN}/tracker.js";` +
  's.setAttribute("data-site-id",h);document.head.appendChild(s)}' +
  'if(document.readyState==="complete")load();else addEventListener("load",load)})();';

/** Marks the page (`in-app` on `<html>`) inside one of our own apps, before first paint: hide there what an app store restricts. */
export const IN_APP_SNIPPET =
  'if("TLTFamily"in window||/TorahLearningTools(Android|Family)\\//.test(navigator.userAgent))document.documentElement.classList.add("in-app")';
