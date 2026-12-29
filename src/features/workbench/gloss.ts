const dictionary = `project | திட்டம் | परियोजना
project plan | திட்ட வரைவு | परियोजना योजना
project report | திட்ட அறிக்கை | परियोजना रिपोर्ट
budget | வரவு செலவுத் திட்டம் | बजट
meeting | கூட்டம் | बैठक
meeting notes | கூட்டக் குறிப்புகள் | बैठक के नोट्स
meeting minutes | கூட்ட நடவடிக்கைகள் | बैठक का कार्यवृत्त
agenda | நிகழ்ச்சி நிரல் | कार्यसूची
team | குழு | टीम
decision | முடிவு | निर्णय
approval | ஒப்புதல் | स्वीकृति
approved | அங்கீகரிக்கப்பட்டது | स्वीकृत
rejected | நிராகரிக்கப்பட்டது | अस्वीकृत
pending | நிலுவையில் | लंबित
completed | முடிந்தது | पूर्ण
deadline | காலக்கெடு | समय सीमा
start date | தொடக்க தேதி | आरंभ तिथि
due date | இறுதி தேதி | नियत तिथि
date | தேதி | तारीख
time | நேரம் | समय
name | பெயர் | नाम
address | முகவரி | पता
phone number | தொலைபேசி எண் | फ़ोन नंबर
email | மின்னஞ்சல் | ईमेल
signature | கையொப்பம் | हस्ताक्षर
invoice | விலைப்பட்டியல் | चालान
quantity | அளவு | मात्रा
price | விலை | मूल्य
tax | வரி | कर
discount | தள்ளுபடி | छूट
total | மொத்தம் | कुल
grand total | மொத்தத் தொகை | कुल योग
income | வருமானம் | आय
expenses | செலவுகள் | व्यय
balance | இருப்பு | शेष
document | ஆவணம் | दस्तावेज़
report | அறிக்கை | रिपोर्ट
summary | சுருக்கம் | सारांश
notes | குறிப்புகள் | टिप्पणियाँ
page | பக்கம் | पृष्ठ
table | அட்டவணை | तालिका
thank you | நன்றி | धन्यवाद`;
const tokens = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
export function gloss(text: string, from: number, to: number, extra: string) {
  const entries = new Map<string, string>();
  const lines = (dictionary + '\n' + extra).split(/\r?\n/).filter((s) => s.trim());
  if (lines.length > 242) throw Error();
  for (const line of lines) {
    const row = line.split('|').map((s) => s.trim()),
      words = tokens(row[from]);
    if (
      row.length !== 3 ||
      row.some((v) => !v || v.length > 120) ||
      !words.length ||
      words.length > 10
    )
      throw Error();
    entries.set(words.join(' '), row[to]);
  }
  let cursor = 0,
    count = 0,
    out = '';
  const matches = Array.from(text.matchAll(/[\p{L}\p{N}\p{M}]+/gu));
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index;
    let best = -1,
      replacement = '',
      key = '';
    for (let j = i; j < Math.min(matches.length, i + 10); j++) {
      if (
        j !== i &&
        !/^[ \t]+$/.test(
          text.slice(matches[j - 1].index + matches[j - 1][0].length, matches[j].index),
        )
      )
        break;
      key += (j === i ? '' : ' ') + matches[j][0].normalize('NFC').toLowerCase();
      if (key.length > 140) break;
      const found = entries.get(key);
      if (found) {
        best = j;
        replacement = found;
      }
    }
    if (best < 0) continue;
    out += text.slice(cursor, start) + replacement;
    if (out.length > 200000) throw Error();
    count++;
    cursor = matches[best].index + matches[best][0].length;
    i = best;
  }
  if (out.length + text.length - cursor > 200000) throw Error('Reduce the input or glossary.');
  return { text: out + text.slice(cursor), count };
}
