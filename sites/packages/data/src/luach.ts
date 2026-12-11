/**
 * `calendar/luach.json` (docs/data-layer.md#calendar): per civil date, the Hebrew date
 * as the data's `cal:` sid, the coming Shabbos's parsha in both schedules, named days,
 * and the day's Rambam (one and three chapters) and Tanya Yomi portions from
 * `@hebcal/learning` (owner decision 5).
 */
import { DailyLearning, HDate, HebrewCalendar, Locale, RoshHashanaEvent, flags as HF, gematriya, type Event } from '@hebcal/core';
import '@hebcal/learning';
import type { Vocab } from './inputs';
import type { DailyReading, Luach, LuachDay, LuachEvent, RambamPortion, Sid } from './types';

/** hebcal month (Nisan = 1 … Adar = 12, Adar II = 13) → sid month (Tishrei = 01; Adar and Adar II 06; Adar I 13). */
const MONTH: Record<number, number> = { 1: 7, 2: 8, 3: 9, 4: 10, 5: 11, 6: 12, 7: 1, 8: 2, 9: 3, 10: 4, 11: 5 };

/** hebcal sedra names (letters only, lower case) that the vocabulary spells differently. */
const PARSHA_FIX: Record<string, string> = {
  bereshit: 'bereishis', lechlecha: 'lech_lecha', chayeisara: 'chayei_sarah', toldot: 'toldos', shemot: 'shemos',
  yitro: 'yisro', kitisa: 'ki_sisa', achreimot: 'acharei', bechukotai: 'bechukosai', nasso: 'naso',
  behaalotcha: 'behaaloscha', shlach: 'shlach', chukat: 'chukas', matot: 'matos', vaetchanan: 'vaeschanan',
  kiteitzei: 'ki_seitzei', kitavo: 'ki_savo', vayeilech: 'vayelech', shmini: 'shemini', vezothaberakhah: 'vezos_habracha',
};

/** hebcal holiday descriptions that are named days without a fixed date (on a Shabbos). */
const NAMED_SHABBOS: Record<string, string> = {
  'Shabbat Shekalim': 'parshas_shekalim', 'Shabbat Zachor': 'parshas_zachor', 'Shabbat Parah': 'parshas_parah',
  'Shabbat HaChodesh': 'parshas_hachodesh', 'Shabbat HaGadol': 'shabbos_hagadol', 'Shabbat Chazon': 'shabbos_chazon',
  'Shabbat Nachamu': 'shabbos_nachamu', 'Shabbat Shuva': 'shabbos_shuva',
};

const TANYA_BOOK: Record<string, string> = {
  'Likkutei Amarim': 'likkutei_amarim', 'Shaar HaYichud VehaEmunah': 'shaar_hayichud', 'Iggeret HaTeshuvah': 'igeres_hateshuva',
  'Iggeret HaKodesh': 'igeres_hakodesh', 'Kuntres Acharon': 'kuntres_acharon',
};
/** Tanya Yomi portions that are named, not numbered, mapped to the section's name in the sid. */
const TANYA_SECTION: Record<string, string> = {
  "Compiler's Foreword": 'הקדמת_המלקט', 'Title Page': 'דף_השער', 'Chinukh Katan': 'חינוך_קטן',
};
/** Rambam halachos whose hebcal Hebrew name differs from the data's. */
const RAMBAM_FIX: Record<string, string> = { 'ביכורים_ושאר_מתנות_כהונה_שבגבולין': 'ביכורים_ושאר_מתנות_כהונה' };

const stripNikud = (s: string): string => s.normalize('NFD').replace(/[֑-ׇ]/g, '').normalize('NFC');

/** hebcal's flag names (`CHAG`, `CHANUKAH_CANDLES`, `YOM_KIPPUR_KATAN` …), in hebcal's bit order. */
const FLAG_NAMES = (Object.entries(HF) as [string, number][]).filter(([, v]) => typeof v === 'number' && v > 0).sort((a, b) => a[1] - b[1]);
/** The names of the flags set on an event (`LuachEvent.kinds`). */
export const flagNames = (f: number): string[] => FLAG_NAMES.filter(([, v]) => (f & v) !== 0).map(([k]) => k);

/**
 * An event's name without the year: hebcal's `RoshHashanaEvent` alone renders its year
 * (`Rosh Hashana 5787`); its name is hebcal's `basename()` and that name's translation. Every
 * other event's name is its rendering. No string of hebcal's is split.
 */
export function eventName(e: Event): { en: string; he: string } {
  if (e instanceof RoshHashanaEvent) {
    const b = e.basename();
    return { en: b, he: stripNikud(Locale.gettext(b, 'he')) };
  }
  return { en: e.getDesc(), he: stripNikud(e.render('he')) };
}

interface Reading {
  name?: string;
  perek?: number | string;
  book?: string;
  chap?: number;
  section?: string;
}

function readingsOf(e: Event): Reading[] {
  const x = e as unknown as { reading?: Reading; readings?: Reading[] };
  return x.readings ?? (x.reading ? [x.reading] : []);
}

export interface LuachOptions {
  /** First civil date, `YYYY-MM-DD`. */
  from: string;
  /** Years of days to emit. */
  years: number;
}

export function buildLuach(sids: ReadonlySet<Sid>, vocab: Vocab, opts: LuachOptions): Luach {
  const parshaId = new Map<string, string>();
  const letters = (s: string): string => s.toLowerCase().replace(/[^a-z]/g, '');
  for (const p of vocab.parshiyos) for (const a of [p.id, p.en, ...p.aliases]) parshaId.set(letters(a), p.id);
  const validParsha = new Set(vocab.parshiyos.map((p) => p.id));
  const parshaSid = (name: string): Sid => {
    const k = letters(name);
    let id = PARSHA_FIX[k] ?? parshaId.get(k);
    if (id === undefined || !validParsha.has(id)) id = [...validParsha].find((p) => letters(p) === k);
    if (id === undefined) throw new Error(`luach: hebcal parsha "${name}" has no parsha sid`);
    return `parsha:${id}`;
  };

  // Rambam: halachos name (as in the sid, `_` for spaces) → chapter → sid, and the halachos-level sid.
  const rambamChapter = new Map<string, Map<number, Sid>>();
  const rambamWhole = new Map<string, Sid>();
  for (const sid of sids) {
    let m = /^sec:rambam(?:\/[a-z_]+)?:([^:]+):(\d+)$/.exec(sid);
    if (m) {
      const [, name, ch] = m as unknown as [string, string, string];
      let byCh = rambamChapter.get(name);
      if (!byCh) rambamChapter.set(name, (byCh = new Map()));
      byCh.set(Number(ch), sid);
      continue;
    }
    m = /^sec:rambam(?:\/[a-z_]+)?:([^:]+)$/.exec(sid);
    if (m) rambamWhole.set(m[1] as string, sid);
  }
  const chapters = (perek: number | string | undefined): number[] => {
    if (typeof perek === 'number') return [perek];
    const range = /^(\d+)-(\d+)$/.exec(perek ?? '');
    if (range) {
      const out: number[] = [];
      for (let c = Number(range[1]); c <= Number(range[2]); c++) out.push(c);
      return out;
    }
    return /^\d+$/.test(perek ?? '') ? [Number(perek)] : [];
  };
  const rambamSids = (rs: Reading[]): Sid[] => {
    const out: Sid[] = [];
    for (const r of rs) {
      if (!r.name) continue;
      let name = stripNikud(Locale.gettext(r.name, 'he')).replace(/^הלכות /, '').trim().replace(/ /g, '_');
      name = RAMBAM_FIX[name] ?? name;
      const byCh = rambamChapter.get(name);
      const chs = chapters(r.perek);
      const found = chs.map((c) => byCh?.get(c)).filter((s): s is Sid => s !== undefined);
      if (found.length) out.push(...found);
      else {
        const whole = rambamWhole.get(name);
        if (whole) out.push(whole);
      }
    }
    return [...new Set(out)];
  };
  const tanyaSids = (rs: Reading[]): Sid[] => {
    const r = rs[0];
    const part = r?.book ? TANYA_BOOK[r.book] : undefined;
    if (!r || !part) return [];
    const tail = r.section ? TANYA_SECTION[r.section] : r.chap !== undefined ? String(r.chap) : undefined;
    const sid = tail === undefined ? undefined : `sec:tanya/${part}:${tail}`;
    return sid && sids.has(sid) ? [sid] : [];
  };
  const halachos = (rs: Reading[]): RambamPortion[] =>
    rs.filter((r) => r.name).map((r) => {
      const name = r.name as string;
      const he = stripNikud(Locale.gettext(name, 'he')).trim();
      const chs = chapters(r.perek);
      const g = (n: number): string => gematriya(n).replace(/[׳״]/g, '');
      const range = chs.length === 0 ? '' : chs.length === 1 ? ` פרק ${g(chs[0] as number)}` : ` פרק ${g(chs[0] as number)}–${g(chs[chs.length - 1] as number)}`;
      return { he, en: name, chapters: chs, label_he: he + range };
    });
  const reading = (cycle: string, hd: HDate, map: (rs: Reading[]) => Sid[], rambam = false): DailyReading | null => {
    const e = DailyLearning.lookup(cycle, hd, false);
    if (!e) return null;
    const rs = readingsOf(e);
    const out: DailyReading = { label: { he: stripNikud(e.render('he')), en: e.render('en') }, sids: map(rs) };
    if (rambam) out.halachos = halachos(rs);
    // Tanya Yomi: hebcal's own rendering without the cycle's name ("Likkutei Amarim 33").
    if (cycle === 'tanyaYomi') out.brief = { he: stripNikud(e.renderBrief('he')), en: e.renderBrief('en') };
    return out;
  };
  /** Every hebcal event of the date in both schedules, in hebcal's order (diaspora first). */
  const eventsOf = (hd: HDate, dow: number): LuachEvent[] => {
    const byDesc = new Map<string, { e: Event; dia: boolean; il: boolean }>();
    for (const il of [false, true]) for (const e of HebrewCalendar.getHolidaysOnDate(hd, il) ?? []) {
      const k = e.getDesc();
      const x = byDesc.get(k);
      if (x) x[il ? 'il' : 'dia'] = true;
      else byDesc.set(k, { e, dia: !il, il });
    }
    return [...byDesc.values()].map(({ e, dia, il }) => {
      const desc = e.getDesc();
      const f = e.getFlags();
      const named = NAMED_SHABBOS[desc];
      const sid = desc.startsWith('Rosh Chodesh') ? 'cal:rosh_chodesh' : named && dow === 6 ? `cal:${named}` : desc === 'Pesach I' || desc === 'Pesach II' ? 'cal:pesach_first_days' : null;
      const day = (e as unknown as { chanukahDay?: number }).chanukahDay;
      return {
        desc, he: stripNikud(e.render('he')), cat: (e.getCategories?.() ?? []).join('/'),
        chag: (f & HF.CHAG) !== 0, erev: (f & HF.EREV) !== 0,
        day: typeof day === 'number' ? day : null,
        name: eventName(e), base: e.basename(), kinds: flagNames(f),
        only: dia && il ? null : dia ? 'diaspora' : 'israel',
        sid: sid !== null && sids.has(sid) ? sid : null,
      };
    });
  };

  const sedra = new Map<string, ReturnType<typeof HebrewCalendar.getSedra>>();
  const parshaOf = (sat: HDate, il: boolean): Sid[] => {
    const k = `${sat.getFullYear()}:${il}`;
    let s = sedra.get(k);
    if (!s) sedra.set(k, (s = HebrewCalendar.getSedra(sat.getFullYear(), il)));
    const r = s.lookup(sat);
    return r.chag ? [] : r.parsha.map(parshaSid);
  };

  const [fy, fm, fd] = opts.from.split('-').map(Number) as [number, number, number];
  const start = Date.UTC(fy, fm - 1, fd);
  const end = Date.UTC(fy + opts.years, fm - 1, fd) - 86_400_000;
  const days: LuachDay[] = [];
  for (let t = start; t <= end; t += 86_400_000) {
    const d = new Date(t);
    const hd = new HDate(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const hy = hd.getFullYear();
    const hm = hd.getMonth();
    const hdd = hd.getDate();
    const dow = hd.getDay();
    const leap = HDate.isLeapYear(hy);
    const mm = leap && hm === 12 ? 13 : hm === 12 || hm === 13 ? 6 : (MONTH[hm] as number);
    const cal = `cal:${String(mm).padStart(2, '0')}-${String(hdd).padStart(2, '0')}`;

    const evs = new Set<string>();
    for (const il of [false, true]) for (const e of HebrewCalendar.getHolidaysOnDate(hd, il) ?? []) evs.add(e.getDesc());
    const named: string[] = [];
    for (const e of [...evs].sort()) {
      const n = NAMED_SHABBOS[e];
      if (n && dow === 6) named.push(n);
      if (e.startsWith('Rosh Chodesh')) named.push('rosh_chodesh');
    }
    if (hm === 7 && hdd <= 10) named.push('aseres_yemei_teshuva');
    if (hm === 7 && hdd >= 3 && hdd <= 10 && dow === 6) named.push('shabbos_shuva');
    if (hm === 1 && (hdd === 15 || hdd === 16)) named.push('pesach_first_days');
    if ((hm === 1 && hdd >= 16) || hm === 2 || (hm === 3 && hdd <= 5)) named.push('sefiras_haomer');
    if ((hm === 4 && hdd >= 17) || (hm === 5 && hdd <= 9)) named.push('bein_hametzarim');
    if ((hm === 9 && (hdd === 19 || hdd === 20)) || (hm === 4 && (hdd === 12 || hdd === 13))) named.push('chag_hageula');
    if (dow === 6 && hdd >= 23 && hm !== 6) named.push('shabbos_mevarchim');

    const sat = hd.onOrAfter(6);
    const monthHe = Locale.gettext(hd.getMonthName(), 'he-x-NoNikud');
    days.push({
      d: d.toISOString().slice(0, 10),
      hy,
      cal,
      hd: { he: hd.renderGematriya(true), en: `${hdd} ${hd.getMonthName()} ${hy}` },
      dm: { he: `${gematriya(hdd)} ${monthHe}`, en: `${hdd} ${hd.getMonthName()}` },
      month: { he: monthHe, en: hd.getMonthName() },
      parsha: parshaOf(sat, false),
      parsha_il: parshaOf(sat, true),
      named: [...new Set(named)].map((n) => `cal:${n}`).filter((s) => sids.has(s)),
      learning: {
        rambam1: reading('rambam1', hd, rambamSids, true),
        rambam3: reading('rambam3', hd, rambamSids, true),
        tanya: reading('tanyaYomi', hd, tanyaSids),
      },
      events: eventsOf(hd, dow),
    });
  }
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) throw new Error('luach: no days');
  return { from: first.d, to: last.d, days };
}
