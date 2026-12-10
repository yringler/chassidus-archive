# Hosting and tech stack

This was checked on 2026-12-09. The raw evidence (response headers, certificate-transparency lookups, the `/wp-json/` route index) is not committed; [raw/README.md](../raw/README.md) gives the exact requests to recapture it and what they returned.

## Web server [V]
- **DNS:**
  - A record: `66.29.146.71`. `www` points to the same host.
  - Nameservers: `dns1/dns2.namecheaphosting.com`.
  - Mail: MX `mx1/2/3-hosting.jellyfish.systems` (Namecheap mail). The SPF record includes `spf.web-hosting.com`.
- **Host:** the IP resolves to `premium232-4.web-hosting.com`, AS22612 Namecheap, in Phoenix, AZ. That is **Namecheap shared cPanel hosting**.
- **Response headers:**
  - `server: LiteSpeed`
  - `x-powered-by: PHP/7.4.33` (PHP 7.4 is end-of-life)
  - `x-turbo-charged-by: LiteSpeed`
  - LiteSpeed Cache headers
- **No CDN or Cloudflare** sits in front of the site.
- **Domain:** registered 2013-03-03, expires 2027-03-03, registrar Bluehost.
- **TLS:** Let's Encrypt, covering the apex and `www`. This comes from certificate-transparency logs (certspotter: one issuance, Let's Encrypt YR2, 2026-10-18 to 2027-01-16; see [raw/README.md](../raw/README.md)); the live certificate couldn't be inspected through the sandbox proxy.

## Application [V]
- **WordPress 5.9.21** with a custom right-to-left Hebrew theme, `otzar`. Its JavaScript is `/wp-content/themes/otzar/js/theme.js`.
- **Player:** jPlayer plus its playlist add-on, driven by jQuery.
- **Plugins:**
  - Yoast SEO 18.3
  - Google XML Sitemaps
  - LiteSpeed Cache
  - **ILAB Media Cloud**, which offloads uploads to object storage
  - easy-columns
  - j-shortcodes
  - an expiration-date plugin
- **Tracking:**
  - Google Analytics: UA-47464110-1 and G-KQKHMSV2SM
  - a getsitecontrol widget
- **Bot gate:** `POST /wp-admin/admin-ajax.php` returns a "Checking your browser…" page that sets a cookie with JavaScript. A plain POST gets a 745-byte page; [raw/README.md](../raw/README.md) shows how to reproduce it. GET pages and `/wp-json/` are **not** gated.

## Media storage
- **Audio (8,970 files) [V]:**
  - Stored in **Linode Object Storage** (S3-compatible), region us-east-1 (Newark).
  - Bucket: `https://us-east-1.linodeobjects.com/ba754db94f9340e79835a5550ed2f3c9/`
  - Key pattern: `YYYY/MM/<hebrew-filename>.<ext>`, where the year and month are the WordPress upload date.
  - Listing the bucket returns **403**. Individual objects are public, and they send `Accept-Ranges: bytes` and an `ETag`.
- **PDFs, images, 1 MP4 and 1 test MP3 [V]:** on the web server itself, at `https://otzerhachassidus.com/wp-content/uploads/YYYY/MM/…`.
- **Migration to Linode [E]:** every audio object uploaded before 2022 has `Last-Modified` around 9–10 Jan 2022. That suggests a bulk move to Linode then, through Media Cloud.
- **Other hosts:** an old "book library" link points to Box.com: `app.box.com/s/ehz1gb5pwqo5eldxtz7s`. There is no YouTube, Vimeo or archive.org hosting.

## Wayback Machine
- The availability API shows the first capture of `/` on 2014-01-30 and of `/play/` on 2014-03-02, with captures every year through 2026-01 **[V]**.
- The CDX API was blocked by the sandbox's network policy. Full capture history is therefore **not** collected; this is an open item.
