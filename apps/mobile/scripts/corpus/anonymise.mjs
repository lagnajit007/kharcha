#!/usr/bin/env node
/**
 * Anonymises raw bank SMS (from pull.mjs) so they can live in tests/sms-corpus/. Replaces payee
 * names, UPI IDs, account and card digits, long numbers (refs, phones, OTPs), amounts, balances and
 * dates, keeping each message's wording and format so parsers can be written against it. Prints a
 * summary only. Review the output by eye before committing it.
 *
 *   node scripts/corpus/anonymise.mjs <raw.json> <out.json> [--seed 42]
 */
import { readFileSync, writeFileSync } from "node:fs";

const [input, out, ...rest] = process.argv.slice(2);
if (!input || !out) {
  console.error("usage: anonymise.mjs <raw.json> <out.json> [--seed 42]");
  process.exit(1);
}
let seed = Number(rest[rest.indexOf("--seed") + 1]) || 20261202;
const REDACT = rest.includes("--redact")
  ? rest[rest.indexOf("--redact") + 1]
      .split(",")
      .map((w) => w.trim())
      .filter(Boolean)
  : [];
const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
const randDigits = (n) =>
  Array.from({ length: n }, (_, i) => (i === 0 ? 1 + Math.floor(rand() * 9) : Math.floor(rand() * 10))).join("");
const pick = (list) => list[Math.floor(rand() * list.length)];

const FIRST = [
  "RAVI",
  "ANITA",
  "SURESH",
  "MEENA",
  "ARJUN",
  "KAVYA",
  "ROHAN",
  "PRIYA",
  "VIKRAM",
  "NEHA",
  "AMIT",
  "SNEHA",
  "KIRAN",
  "DEEPA",
  "MANOJ",
  "POOJA",
  "RAHUL",
  "LATA",
  "SANJAY",
  "ASHA",
];
const LAST = [
  "SHARMA",
  "VERMA",
  "IYER",
  "NAIR",
  "PATEL",
  "REDDY",
  "GUPTA",
  "DAS",
  "MEHTA",
  "RAO",
  "SINGH",
  "JOSHI",
  "KUMAR",
  "BOSE",
  "PILLAI",
];
const SHOPS = [
  "SHARMA STORES",
  "NEW BALAJI TEA",
  "GREEN MART",
  "CITY MEDICALS",
  "RAJ FRUITS",
  "ANNAPURNA HOTEL",
  "QUICK FUEL",
  "STAR MOBILES",
];

// Words that are part of bank SMS wording, never names. Case-insensitive.
const VOCAB = new Set(
  `dear upi user customer your a/c ac acct account no debited credited debit credit by to from on at for via ref refno ref.no
   rrn txn transaction trf transfer transferred info not you call sms block report fraud bank sbi hdfc icici axis kotak yes
   canara pnb idfc indusind federal rbl kindly immediately avl bal balance avbl available is was has been of the and or if
   please contact visit helpline toll free card ending using spent value date amt amount rs inr upi/p2p p2a p2m imps neft
   rtgs atm pos ecom online mobile banking net team thank thanks regards www com co in http https link click here now
   get offer loan pre approved apply cashback reward points otp code valid mins minutes do share anyone never asks
   failed declined pending reversed refund refunded successful successfully completed mandate autopay e-mandate created
   setup registered revoke cancelled statement due min total outstanding payment paid received sent request collect
   approve declined vpa id ltd pvt private limited bill emi loan cc credit-card netbanking yono apps app phonepe paytm
   gpay google pay amazon cred navi bhim payments payment services zone ltd. towards against with an as available.
   cr dr debited. credited. -sbi -hdfc -icici -axis -kotak inb x xx xxx xxxx`
    .split(/\s+/)
    .filter(Boolean),
);

const raw = JSON.parse(readFileSync(input, "utf8"));
const dayShift = Math.round(30 + rand() * 300) * 86_400_000; // move every date back the same amount

// Tokens seen across many messages are wording; rare capitalised tokens are likely names.
const msgCount = new Map();
for (const r of raw)
  for (const t of new Set(r.body.toLowerCase().match(/[a-z][a-z.\-/]*/g) ?? []))
    msgCount.set(t, (msgCount.get(t) ?? 0) + 1);
// The phone owner's name shows up after greetings ("Hi RAVI KUMAR,") and then on its own elsewhere,
// often enough to look like wording. Collect greeted names first and redact them everywhere.
for (const r of raw) {
  const m = r.body.match(/\b(?:Hi|Hello|Dear)\s+((?:[A-Z][A-Za-z.'-]*\s?){1,4})/);
  if (!m) continue;
  for (const w of m[1].trim().split(/\s+/)) {
    const t = w.replace(/[.,]$/, "");
    if (t.length > 1 && !VOCAB.has(t.toLowerCase())) REDACT.push(t);
  }
}

const isWording = (t) => VOCAB.has(t.toLowerCase()) || (msgCount.get(t.toLowerCase()) ?? 0) >= 6;

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const shiftDate = (y, mo, d) => {
  const t = new Date(Date.UTC(y, mo, d) - dayShift);
  return [t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()];
};
const p2 = (n) => String(n).padStart(2, "0");
const year4 = (y) => (y < 100 ? 2000 + y : y);

const maps = { upi: new Map(), acct: new Map(), num: new Map(), name: new Map() };
const keep = (m, k, make) => (m.has(k) ? m.get(k) : (m.set(k, make()), m.get(k)));
let stats = { messages: 0, names: 0, upi: 0, accounts: 0, numbers: 0, amounts: 0, dates: 0 };

function anonymise(body) {
  const slots = [];
  const hold = (s) => `\u0000${slots.push(s) - 1}\u0000`;
  let b = body;

  // URLs: keep the host so "visit sbi.co.in" stays readable, drop paths and query strings.
  b = b.replace(/\bhttps?:\/\/([^\s/]+)[^\s]*/gi, (_, host) => hold(`https://${host}/x`));
  // UPI IDs and e-mail-like handles.
  b = b.replace(
    /\b[\w.\-]{2,}@[a-z][\w]{1,15}\b/gi,
    (m) => (
      stats.upi++,
      hold(
        keep(
          maps.upi,
          m.toLowerCase(),
          () => `${pick(FIRST).toLowerCase()}${randDigits(3)}@ok${pick(["axis", "sbi", "hdfcbank", "icici"])}`,
        ),
      )
    ),
  );
  // Amounts with a currency marker; one factor per message keeps amount and balance believable.
  const factor = 0.4 + rand() * 1.4;
  b = b.replace(/(Rs\.?|INR|₹)(\s?)([\d,]+(?:\.\d{1,2})?)/gi, (_, cur, sp, num) => {
    stats.amounts++;
    const v = Number(num.replace(/,/g, ""));
    const nv = Math.max(1, Math.round(v * factor * 100) / 100);
    const decimals = num.includes(".") ? num.split(".")[1].length : 0;
    let s = nv.toFixed(decimals);
    if (num.includes(","))
      s = Number(s).toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    return hold(`${cur}${sp}${s}`);
  });
  // SBI style "debited by 20.0" / "credited by 500.00" without a currency marker.
  b = b.replace(/\b(debited by|credited by|debited for|credited with)\s+([\d,]+\.\d{1,2})\b/gi, (_, w, num) => {
    stats.amounts++;
    return hold(`${w} ${Math.max(1, Number(num.replace(/,/g, "")) * factor).toFixed(num.split(".")[1].length)}`);
  });
  // Dates: 25Nov24, 25-Nov-24, 25 Nov 2024, 25-11-24, 25/11/2024, 2024-11-25.
  b = b.replace(
    /\b(\d{1,2})[- ]?(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[a-z]*[- ]?(\d{2,4})\b/gi,
    (m, d, mon, y) => {
      stats.dates++;
      const [ny, nmo, nd] = shiftDate(year4(Number(y)), MONTHS.indexOf(mon.toUpperCase()), Number(d));
      const sep = m.includes("-") ? "-" : m.includes(" ") ? " " : "";
      const monOut = mon === mon.toUpperCase() ? MONTHS[nmo] : MONTHS[nmo][0] + MONTHS[nmo].slice(1).toLowerCase();
      return hold(`${p2(nd)}${sep}${monOut}${sep}${y.length === 4 ? ny : p2(ny % 100)}`);
    },
  );
  b = b.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, y, mo, d) => {
    stats.dates++;
    const [ny, nmo, nd] = shiftDate(Number(y), Number(mo) - 1, Number(d));
    return hold(`${ny}-${p2(nmo + 1)}-${p2(nd)}`);
  });
  b = b.replace(/\b(\d{1,2})([-/])(\d{1,2})\2(\d{2,4})\b/g, (_, d, sep, mo, y) => {
    stats.dates++;
    const [ny, nmo, nd] = shiftDate(year4(Number(y)), Number(mo) - 1, Number(d));
    return hold(`${p2(nd)}${sep}${p2(nmo + 1)}${sep}${y.length === 4 ? ny : p2(ny % 100)}`);
  });
  // Times stay; they matter for parsing and say little on their own.
  b = b.replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, (m) => hold(m));
  // Masked account and card numbers: XX1234, X1234, **1234, xxxxxx1234.
  b = b.replace(
    /\b([Xx*]{1,12})(\d{3,6})\b/g,
    (_, mask, digits) => (stats.accounts++, hold(mask + keep(maps.acct, digits, () => randDigits(digits.length)))),
  );
  // Mixed letter-and-digit IDs (mandate IDs, short codes): same shape, random characters.
  b = b.replace(/\b(?=[A-Za-z]*\d)(?=\d*[A-Za-z])[A-Za-z\d]{6,}\b/g, (m) => {
    stats.numbers++;
    return hold(
      keep(maps.num, m, () =>
        m
          .replace(/\d/g, () => String(Math.floor(rand() * 10)))
          .replace(/[A-Z]/g, () => String.fromCharCode(65 + Math.floor(rand() * 26)))
          .replace(/[a-z]/g, () => String.fromCharCode(97 + Math.floor(rand() * 26))),
      ),
    );
  });
  // Remaining long numbers (refs, RRNs, phone numbers, OTPs, plain account numbers).
  b = b.replace(/\d{4,}/g, (m) => (stats.numbers++, hold(keep(maps.num, m, () => randDigits(m.length)))));
  // Whole payee spans in known layouts, whatever their case ("trf to Star Mobiles chaurasiya Refno").
  const KNOWN_MERCHANTS = /^(google play|amazon|flipkart|swiggy|zomato|netflix|spotify|youtube|apple|jio|airtel)\b/i;
  const fakeFor = (name) =>
    keep(maps.name, name.toUpperCase(), () => (rand() < 0.3 ? pick(SHOPS) : `${pick(FIRST)} ${pick(LAST)}`));
  const span = (lead, name, tail) => {
    if (KNOWN_MERCHANTS.test(name.trim())) return `${lead}${name}${tail}`;
    stats.names++;
    return `${lead}${hold(fakeFor(name.trim()))}${tail}`;
  };
  b = b.replace(/(\btrf to |\btransfer from |\btransferred to )(.+?)( Ref ?No| Refno| Ref\b)/gi, (_, l, n, t) =>
    span(l, n, t),
  );
  b = b.replace(/(\btowards )(.+?)( for | from )/gi, (_, l, n, t) => span(l, n, t));
  b = b.replace(/(linked to mobile \S+?-)(.+?)( \(IMPS)/gi, (_, l, n, t) => span(l, n, t));
  // Greetings name the phone's owner ("Hi RAVI KUMAR,"), often in many messages, so frequency
  // can't tell it apart from wording. Anything after Hi/Hello/Dear up to wording is a name.
  b = b.replace(/\b(Hi|Hello|Dear)\s+((?:[A-Z][A-Za-z.'\-]*\s?){1,4})/g, (m, lead, run) => {
    const words = run.trim().split(/\s+/);
    let n = 0;
    while (n < words.length && !VOCAB.has(words[n].replace(/[.,]$/, "").toLowerCase())) n++;
    if (!n) return m;
    stats.names++;
    const rest = words.slice(n).join(" ");
    return `${lead} ${hold(fakeFor(words.slice(0, n).join(" ")))}${rest ? " " + rest : ""}${run.endsWith(" ") ? " " : ""}`;
  });
  // Words the person asks to remove everywhere (their own name, city, employer): --redact "A,B".
  const escape = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const w of REDACT) b = b.replace(new RegExp(`\\b${escape(w)}\\b`, "gi"), () => hold(pick(LAST)));
  // Names after "to", "from", "by", "VPA", "towards" up to the next wording word or punctuation.
  b = b.replace(
    /\b(trf to|transfer from|to|from|by|towards|VPA|paid to|received from)\s+((?:[A-Z][A-Za-z&.'\-]*\s?){1,5})/g,
    (m, lead, run) => {
      const words = run.trim().split(/\s+/);
      let n = 0;
      while (n < words.length && !isWording(words[n].replace(/[.,]$/, ""))) n++;
      if (!n) return m;
      stats.names++;
      const name = words.slice(0, n).join(" ");
      const fake = keep(maps.name, name.toUpperCase(), () =>
        rand() < 0.3 ? pick(SHOPS) : `${pick(FIRST)} ${pick(LAST)}`,
      );
      const rest = words.slice(n).join(" ");
      return `${lead} ${hold(name === name.toUpperCase() ? fake : fake.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()))}${rest ? " " + rest : ""}${run.endsWith(" ") ? " " : ""}`;
    },
  );
  // Any other rare word with a capital letter (RAVI, Ravi, xAILLC) is treated as a name too.
  b = b.replace(/\b[A-Za-z][A-Za-z'\-]{2,}\b/g, (m) => {
    if (!/[A-Z]/.test(m) || isWording(m)) return m;
    stats.names++;
    return hold(keep(maps.name, m.toUpperCase(), () => pick(LAST)));
  });

  return b.replace(/\u0000(\d+)\u0000/g, (_, i) => slots[Number(i)]);
}

const result = raw.map((r) => {
  stats.messages++;
  return { sender: r.sender, receivedAt: r.receivedAt - dayShift, body: anonymise(r.body) };
});
writeFileSync(out, JSON.stringify(result, null, 1));
console.log(JSON.stringify(stats));
