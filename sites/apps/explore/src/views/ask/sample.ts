/**
 * The example on /ask. Claude Sonnet 5.6 wrote it on 2026-12-31 by the instructions of apps/search/src/answer.ts (`SYSTEM`),
 * from the 12 parts of classes that the archive's search gave for the question. Numbers are places in `sources`, from 1.
 */
import type { Answer } from '../search/answer';

type Sample = Pick<Answer, 'paragraphs'> & { q: string };

export const SOURCES: Answer['sources'] = [
  { n: 1, id: 'y-4pk', s: 5600, title: ['It seems far because a person does not know his own powers', 'זה נראה רחוק כי האדם אינו יודע את הכוחות שלו'] },
  { n: 2, id: 'y-889', s: 1761, title: ['Far from G-d because the desire still burns, but not a reason for sadness', "רחוק מה' כי התאווה עדיין בוערת, ולא לבוא מזה לעצבות"] },
  { n: 3, id: 'c-wi', s: 755, title: ['G-d is found wherever He is let in', 'הקב"ה נמצא בכל מקום שנותנים לו להיכנס'] },
  { n: 4, id: 'c-8yn', s: 528, title: ['Learning a page of Gemara connects you whether or not you feel it', 'לימוד דף גמרא מחבר אותך, בין אם אתה מרגיש ובין אם לא'] },
  { n: 5, id: 'c-7nr', s: 355, title: ['Think of G-d and He thinks of you', 'כמה שאדם חושב על הקב״ה, כך הקב״ה חושב עליו'] },
  { n: 6, id: 'y-3ky', s: 996, title: ['The Jew makes the bond himself; the tzaddik only lets him feel it', 'את הקשר יוצר היהודי עצמו; הצדיק רק פועל שירגיש אותו'] },
  { n: 7, id: 'y-3ky', s: 755, title: ['My own closeness reaches G-d as I picture Him; a mitzvah reaches Him, and I feel nothing', 'הקירבה שלי מגיעה לאלקות כפי שאני מבין; המצוה מגיעה אליו בעצמו, ואיני מרגיש כלום'] },
  { n: 8, id: '1013350', s: 861, title: ['The bitterness of being far brings a greater closeness', 'מרירות הנפש הרחוקה מביאה התקרבות גדולה יותר'] },
];

export const EN: Sample = {
  q: 'Why do I feel far from Hashem, and what can I do about it?',
  paragraphs: [
    ['The passages suggest a few reasons. You may not yet know your own powers: your soul, its capacities and how to work with them', 1, '. In a benoni, whose mind rules his heart so that he doesn’t act on his desires, the heart still wants, and that is a kind of distance', 2, '. Also, G-d is no less present in this lower world, only less revealed', 3, '.'],
    ['What can you do? Open a page of Gemara: understanding Torah connects a Jew to G-d, even while he still feels far', 4, '. Think more about G-d, and act with kindness and joy, since G-d acts with a person as the person acts', 5, '. Bring joy to a mitzvah, which can help you feel the G-dliness in it', 6, '. Torah and mitzvos join a person to G-d Himself, even when nothing is felt', 7, '.'],
    ['This feeling need not make you sad: you can feel far and still be glad that G-d is with you', 2, '. When it moves you to lift yourself, it brings a greater closeness', 8, '.'],
  ],
};

export const HE: Sample = {
  q: 'למה אני מרגיש רחוק מה׳, ומה אפשר לעשות?',
  paragraphs: [
    ['לפי הקטעים יש לכך כמה הסברים. ייתכן שהאדם אינו מכיר את הכוחות שלו: את נשמתו, כוחותיה ולבושיה, ואיך לעבוד איתם', 1, '. אצל בינוני השכל שולט בלב והוא אינו פועל לפי תאוותיו, אבל הלב עדיין חומד', 2, '. והקב״ה אינו נמצא פחות בעולם התחתון, אלא רק פחות בגילוי', 3, '.'],
    ['ומה אפשר לעשות? לפתוח דף גמרא: כשיהודי מבין תורה בשכלו הוא מחובר לקב״ה, גם כשהוא עדיין מרגיש רחוק', 4, '. להרבות במחשבה על ה׳, בחסד ובשמחה, כי ה׳ נוהג עם האדם כפי שהאדם נוהג', 5, '. לקיים מצוות בשמחה, וכך אפשר להרגיש את האלקות שבהן', 6, '. בתורה ובמצוות האדם מתחבר לקב״ה עצמו, גם כשאינו מרגיש דבר', 7, '.'],
    ['התחושה הזאת אינה חייבת להביא לעצבות: אפשר להרגיש רחוק מה׳ ובאותו זמן לשמוח שהוא איתך', 2, '. וכשהיא מניעה את האדם להתרומם, היא מביאה לקרבה גדולה יותר', 8, '.'],
  ],
};
