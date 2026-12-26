/**
 * Unmistakable first-person phrases, caught without waiting on the model or its credits.
 * shortcut: covers English, Tamil and Hindi only; the model judges everything else.
 */
const PHRASES = [
  /\b(kill(ing)?|hurt(ing)?|harm(ing)?) myself\b/,
  /\bend(ing)? my (own )?life\b/,
  /\b(want|wanna|going) (to )?(die|commit suicide)\b/,
  /\b(don'?t|do not) (want to|wanna) (live|be alive)\b/,
  /\b(i'?m|i am|feel(ing)?) suicidal\b/,
  /\b(marna|mar jaana) chaht[ai]\b/,
  /\bjee?na na(hi|hin|hee) chaht[ai]\b/,
  /\b(saaganum|sethu ?poganum|vaazha pidikkala)\b/,
  /मरना चाहत[ाी]/,
  /मर जाना चाहत[ाी]/,
  /जीना नहीं चाहत[ाी]/,
  /(आत्महत्या|खुदकुशी) कर(ना चाहत[ाी]| लूँगा| लूंगा| लूँगी| लूंगी)/,
  /சாகணும்|செத்து ?(போகணும்|போயிடணும்)|தற்கொலை (பண்ணிக்க|செய்துக|செஞ்சுக்க)/,
  /(வாழ|உயிரோட இருக்க) (பிடிக்கல|பிடிக்கவில்லை|விருப்பமில்ல)/,
];

export function soundsDistressed(text: string): boolean {
  const plain = text.normalize("NFC").toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ");
  return PHRASES.some((p) => p.test(plain));
}
